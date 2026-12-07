#!/usr/bin/env python3
"""Turn reading sets written in the short text format (see SKILL.md) into the app's JSON, check them, and send them.

    python3 build.py sets.txt [more.txt …]          # build, check, then POST each set with post.sh
    python3 build.py --dry sets.txt                 # build and check only

Each set is written to $TMPDIR/reading-<title>.json. A set with a problem is reported and not sent.
"""
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.realpath(__file__))
TYPES = {"short": "reading-short", "mid": "reading-mid", "long": "reading-long", "int": "reading-integrated", "claim": "reading-claim", "info": "reading-info"}
LEVELS = {"N5", "N4", "N3", "N2", "N1"}
ORDER = list(TYPES.values())
TRAPS = {"cd": "changed-detail", "op": "opposite", "ni": "not-in-text", "tn": "true-not-answer", "og": "over-general", "mc": "missed-condition"}
KINDS = {"理由", "指示語", "主張", "詳細", "比較", "条件"}
# Lengths in characters, measured on the official samples (reading-format.md). 統合理解 is per text.
LENGTH = {
    "N2": {"reading-short": (180, 240), "reading-mid": (430, 600), "reading-integrated": (250, 290), "reading-claim": (780, 900), "reading-info": (650, 1000)},
    "N3": {"reading-short": (180, 240), "reading-mid": (370, 450), "reading-long": (540, 650), "reading-info": (500, 800)},
}
CIRCLED = "①②③④⑤⑥⑦⑧⑨"
CIRCLED_ALL = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳"
N2_KANJI = (0.22, 0.40)  # the sample's 中文/統合/主張 run 24–39%, plus a margin; 短文 goes lower, so it isn't checked
EASY_TRAPS = {"opposite", "not-in-text"}
# Words that make a choice easy to throw out without reading. The real exam gives all four choices the same tone.
STRONG = re.compile(r"べき|すべて|全て|いちばん|一番|だけ|すぐに|できるだけ|必ず|決して|一切|どんな|ずっと|完全に|まったく|絶対")
PUNCT = re.compile(r"[\s、。，．「」『』（）・？！]")
COPY_LIMIT = 10  # a right answer sharing this many characters in a row with the passage copies it; the exam rewords


def run_shared(a, b):
    """The longest run of characters a and b share."""
    best, prev = 0, [0] * (len(b) + 1)
    for x in a:
        cur = [0] * (len(b) + 1)
        for j, y in enumerate(b, 1):
            if x == y:
                cur[j] = prev[j - 1] + 1
                best = max(best, cur[j])
        prev = cur
    return best


assert run_shared("友達と山へ行った", "明子ちゃんと山へ行った") == 6 and run_shared("", "あ") == 0


def parse(text):
    sets, s, p, q = [], None, None, None
    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#!") or line.startswith("//"):
            continue
        where = f"line {n}"
        if line.startswith("### "):
            s = {"title": line[4:].strip(), "level": "N2", "passages": []}
            sets.append(s)
            p = q = None
            continue
        if line.startswith("@"):
            kind = line[1:].strip()
            if kind not in TYPES:
                sys.exit(f"{where}: unknown type @{kind}")
            p = {"type": TYPES[kind], "P": [], "A": [], "B": [], "info": [], "notes": [], "questions": [], "lead": None, "tip": None}
            s["passages"].append(p)
            q = None
            continue
        key, _, value = line.partition(":")
        key, value = key.strip(), value.strip()
        if key == "LEVEL" and s is not None:
            if value not in LEVELS:
                sys.exit(f"{where}: LEVEL must be one of {' '.join(sorted(LEVELS))}")
            s["level"] = value
            continue
        if p is None:
            sys.exit(f"{where}: write @type before the passage")
        if key in ("P", "A", "B"):
            p[key].append(value)
        elif key == "L":
            p["lead"] = value
        elif key == "T":
            p["tip"] = value
        elif key == "N":
            word, _, gloss = value.partition("=")
            p["notes"].append({"word": word.strip(), "gloss": gloss.strip()})
        # A new TH starts another table; F lines go under the block above them.
        elif key == "TH":
            p["info"].append({"kind": "table", "head": [c.strip() for c in value.split("|")], "rows": []})
        elif key == "TR":
            if not p["info"] or p["info"][-1]["kind"] != "table":
                sys.exit(f"{where}: TR must follow its TH")
            p["info"][-1]["rows"].append([c.strip() for c in value.split("|")])
        elif key == "F":
            if p["info"] and p["info"][-1]["kind"] == "text":
                p["info"][-1]["text"] += "\n" + value
            else:
                p["info"].append({"kind": "text", "text": value})
        elif key == "Q":
            q = {"prompt": value, "choices": [], "traps": [], "answer": None, "kind": None, "evidence": None, "explanation": None}
            p["questions"].append(q)
        elif re.fullmatch(r"[1-4]\*?", key):
            if q is None:
                sys.exit(f"{where}: a choice before its Q")
            choice, _, trap = value.partition("~")
            if key.endswith("*"):
                q["answer"] = len(q["choices"])
                q["traps"].append(None)
            else:
                code = trap.strip()
                if code not in TRAPS:
                    sys.exit(f"{where}: wrong choice needs a trap ~ {'/'.join(TRAPS)}")
                q["traps"].append(TRAPS[code])
            q["choices"].append(choice.strip())
        elif key in ("K", "E", "X"):
            if q is None:
                sys.exit(f"{where}: {key} before its Q")
            q[{"K": "kind", "E": "evidence", "X": "explanation"}[key]] = value
        else:
            sys.exit(f"{where}: unknown line {key}:")
    return sets


def blocks_of(p):
    if p["A"] or p["B"]:
        return [{"kind": "text", "label": "A", "text": "\n".join(p["A"])}, {"kind": "text", "label": "B", "text": "\n".join(p["B"])}]
    blocks = []
    if p["P"]:
        blocks.append({"kind": "text", "text": "\n".join(p["P"])})
    blocks.extend(p["info"])
    return blocks


def build(s):
    problems, sections, num = [], {}, 0
    for i, p in enumerate(s["passages"], 1):
        blocks = blocks_of(p)
        texts = [re.sub(r"</?u>", "", b["text"]) for b in blocks if b["kind"] == "text"] + [c for b in blocks if b["kind"] == "table" for r in b["rows"] for c in r]
        for note in p["notes"]:
            if not any(note["word"] in t for t in texts):
                problems.append(f"{s['title']} passage {i}: （注）「{note['word']}」 is not in the passage")
        if p["type"] in LENGTH.get(s["level"], {}):
            lo, hi = LENGTH[s["level"]][p["type"]]
            prose = [re.sub(r"\s", "", t) for t in texts]
            for t in prose if p["type"] == "reading-integrated" else ["".join(prose)]:
                if not lo <= len(t) <= hi:
                    problems.append(f"{s['title']} passage {i}: {len(t)} characters; {s['level']} needs {lo}–{hi}")
            if s["level"] == "N2" and p["type"] != "reading-short":
                body = "".join(prose)
                share = len(re.findall(r"[一-鿿々]", body)) / max(len(body), 1)
                if not N2_KANJI[0] <= share <= N2_KANJI[1]:
                    problems.append(f"{s['title']} passage {i}: kanji {share:.1%}; the N2 sample runs 24–39%")
        # The exam numbers underlines only when a passage has several, ① first; each one is asked about.
        lines = [u for b in blocks if b["kind"] == "text" for u in re.findall(r"<u>(.*?)</u>", b["text"])]
        if len(lines) == 1 and lines[0][:1] in CIRCLED:
            problems.append(f"{s['title']} passage {i}: one underline has no number: <u>{lines[0][1:]}</u>")
        if len(lines) > 1:
            for n, line in enumerate(lines):
                if line[:1] != CIRCLED[n]:
                    problems.append(f"{s['title']} passage {i}: underline {n + 1} must start with {CIRCLED[n]}: <u>{line}</u>")
        asked = {u for q in p["questions"] for u in re.findall(r"<u>(.*?)</u>", q["prompt"])}
        for line in lines:
            if line not in asked:
                problems.append(f"{s['title']} passage {i}: no question asks about <u>{line}</u>")
        questions = []
        for q in p["questions"]:
            num += 1
            where = f"{s['title']} passage {i} q{num}"
            if len(q["choices"]) != 4 or q["answer"] is None:
                problems.append(f"{where}: needs 4 choices, one marked *")
            if q["kind"] not in KINDS:
                problems.append(f"{where}: K must be one of {' '.join(sorted(KINDS))}")
            found = sum(t.count(q["evidence"] or "\0") for t in texts)
            if found != 1:
                problems.append(f"{where}: evidence found {found} times: {q['evidence']}")
            for word in re.findall(r"<u>(.*?)</u>", q["prompt"]):
                if word not in lines:
                    problems.append(f"{where}: underlined 「{word}」 is not an underline of the passage; copy it whole")
            if sum(t in EASY_TRAPS for t in q["traps"]) > 2:
                problems.append(f"{where}: at most 2 wrong choices may be op or ni; make at least one cd, tn or mc")
            if q["traps"].count("over-general") > 1:
                problems.append(f"{where}: at most 1 og wrong choice; sweeping words give the answer away")
            if p["type"] != "reading-info" and q["answer"] is not None and len(q["choices"]) == 4:
                right = q["choices"][q["answer"]]
                strong = [bool(STRONG.search(c)) for c in q["choices"]]
                if not strong[q["answer"]] and sum(strong) >= 2:
                    problems.append(f"{where}: the right answer is the only mild choice ({sum(strong)} wrong ones say べき/だけ/必ず…); give all four the same tone")
                shared = run_shared(PUNCT.sub("", right), PUNCT.sub("", "".join(texts)))
                if shared >= COPY_LIMIT:
                    problems.append(f"{where}: the answer copies {shared} characters of the passage in a row; reword it and keep one anchor word")
            questions.append({"id": f"q{num}", "prompt": q["prompt"], "choices": q["choices"], "answerIndex": q["answer"], "kind": q["kind"],
                              "traps": q["traps"], "evidence": q["evidence"], "explanation": q["explanation"] or "See the evidence."})
        passage = {"blocks": blocks, "notes": p["notes"], "questions": questions}
        if p["lead"]:
            passage["lead"] = p["lead"]
        if p["tip"]:
            passage["tip"] = p["tip"]
        sections.setdefault(p["type"], []).append(passage)
    # Sections in the exam's order; ids follow that order.
    ordered = [{"type": t, "passages": sections[t]} for t in ORDER if t in sections]
    num = 0
    for section in ordered:
        for passage in section["passages"]:
            for question in passage["questions"]:
                num += 1
                question["id"] = f"q{num}"
    answers = [q["answerIndex"] for sec in ordered for p in sec["passages"] for q in p["questions"]]
    # The real exam's choices are about the same length, so "pick the longest" must not win.
    longest = [q["id"] for sec in ordered for p in sec["passages"] for q in p["questions"]
               if q["answerIndex"] is not None and all(len(q["choices"][q["answerIndex"]]) > len(c) for j, c in enumerate(q["choices"]) if j != q["answerIndex"])]
    if len(longest) > len(answers) * 0.3:
        problems.append(f"{s['title']}: the answer is the longest choice in {len(longest)} of {len(answers)} questions ({' '.join(longest)}); at most 30%. Even out the choice lengths.")
    shortest = [q["id"] for sec in ordered for p in sec["passages"] for q in p["questions"]
                if q["answerIndex"] is not None and all(len(q["choices"][q["answerIndex"]]) < len(c) for j, c in enumerate(q["choices"]) if j != q["answerIndex"])]
    if len(shortest) > len(answers) * 0.3:
        problems.append(f"{s['title']}: the answer is the shortest choice in {len(shortest)} of {len(answers)} questions ({' '.join(shortest)}); at most 30%. Even out the choice lengths.")
    # Strong words and made-up wrong choices, set by set; 情報検索 choices are plans and prices, so they're left out.
    prose = [q for sec in ordered if sec["type"] != "reading-info" for p in sec["passages"] for q in p["questions"]]
    if prose:
        right_strong = sum(bool(STRONG.search(q["choices"][q["answerIndex"]])) for q in prose) / len(prose)
        wrong = [(c, t) for q in prose for c, t in zip(q["choices"], q["traps"]) if t]
        wrong_strong = sum(bool(STRONG.search(c)) for c, _ in wrong) / len(wrong)
        # Either way round is a tell: the reader learns to pick the mild choice, or the strong one.
        if abs(wrong_strong - right_strong) > 0.10:
            problems.append(f"{s['title']}: {wrong_strong:.0%} of wrong choices but {right_strong:.0%} of right ones carry べき/だけ/必ず…; keep them within 10 points so tone gives nothing away")
        made_up = sum(t == "not-in-text" for _, t in wrong) / len(wrong)
        if made_up > 0.25:
            problems.append(f"{s['title']}: {made_up:.0%} of wrong choices are ni; at most 25%. Build them from the text: cd, tn, mc")
    # A key that repeats a run (4-1-3-2, 4-1-3-2, …) can be learned within one set.
    key = "".join(str(a + 1) for a in answers)
    cycles = sorted({key[i:i + 4] for i in range(len(key) - 3) if key.count(key[i:i + 4]) >= 3})
    if cycles:
        problems.append(f"{s['title']}: the answer key repeats {' '.join(cycles)} three times or more; reorder some choices")
    # The exam lists number choices from smallest to largest (N3 sample q39).
    for sec in ordered:
        for p in sec["passages"]:
            for q in p["questions"]:
                nums = [re.sub(r"[,，円人分時]", "", c).strip() for c in q["choices"]]
                # Prices and counts, or row numbers ①–⑳.
                nums = [int(n) if n.isascii() and n.isdecimal() else CIRCLED_ALL.find(n) if len(n) == 1 and n in CIRCLED_ALL else None for n in nums]
                if None not in nums and nums != sorted(nums):
                    problems.append(f"{q['id']}: list number choices from smallest to largest, as the exam does")
                if s["level"] in ("N3", "N4", "N5") and "筆者" in q["prompt"]:
                    problems.append(f"{q['id']}: N3 and below ask 「この文章を書いた人は…」, not 筆者")
    # The answers spread over 1–4 about evenly, as the exam's do.
    target = round(len(answers) / 4)
    spread = [answers.count(k) for k in range(4)]
    if any(not target - 2 <= n <= target + 2 for n in spread):
        problems.append(f"{s['title']}: answers per position 1–4 are {spread}; keep each within {target - 2}–{target + 2}")
    return {"version": 1, "kind": "reading", "title": s["title"], "level": s["level"], "sections": ordered}, problems, answers


def main():
    args = sys.argv[1:]
    dry = "--dry" in args
    files = [a for a in args if a != "--dry"]
    if not files:
        sys.exit(__doc__)
    tmp = os.environ.get("TMPDIR", "/tmp")
    failed = False
    for name in files:
        for s in parse(open(name, encoding="utf-8").read()):
            payload, problems, answers = build(s)
            spread = " ".join(str(a + 1) for a in answers)
            if problems:
                failed = True
                print(f"✗ {s['title']}\n  " + "\n  ".join(problems))
                continue
            path = os.path.join(tmp, f"reading-{s['title'].replace(' ', '-')}.json")
            with open(path, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=1)
            if dry:
                print(f"✓ {s['title']} ({len(answers)} questions, answers {spread}) → {path}")
                continue
            result = subprocess.run(["bash", os.path.join(HERE, "post.sh"), path], capture_output=True, text=True)
            if result.returncode:
                failed = True
                print(f"✗ {s['title']}\n{result.stdout}{result.stderr}")
            else:
                print(f"✓ {s['title']} ({len(answers)} questions) {result.stdout.strip().splitlines()[-1]}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
