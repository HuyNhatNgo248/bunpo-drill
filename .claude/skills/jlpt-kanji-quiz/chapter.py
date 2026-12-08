#!/usr/bin/env python3
"""Turn a chapter's notes (第N章.md / 第N課.md, the format in jlpt-kanji-quiz-terminal step 3) into the app's chapter JSON.

    python3 chapter.py N2 "<notes folder>/第1章.md" > "$TMPDIR/kanji-chapter-N2-1.json"

Words marked ⚠要確認 are left out, with their sentences. Every other word needs exactly one sentence,
`  - 例（word）：…【…】…｜English`. Exits 1 on a line it can't parse, or on a word without its sentence, so nothing
half-built is sent.
"""
import json, re, sys

HEAD = re.compile(r"^- \*\*(.)\*\*（(\d+)）([^／]*)／(.*?) — (.*)$")
OTHER = re.compile(r"^- \*\*(.)\*\* ([^／]*)／(.*)$")
WORD = re.compile(r"(△?)([^、（]+)（([^｜）]+)｜([^）]*)）")
EXAMPLE = re.compile(r"^  - 例（([^）]+)）：(.*)$")


def readings(s):
    return [r for r in s.strip().split("・") if r]


def parse(level, text):
    m = re.search(r"^# 第(\d+)([章課])\s*(.*)$", text, re.M)
    if not m:
        sys.exit("chapter.py: no '# 第N章 …' heading")
    chapter, unit, title = int(m[1]), m[2], re.sub(r"（.*$", "", m[3]).strip()
    out = {"version": 1, "level": level, "chapter": chapter, "title": title or f"第{chapter}{unit}", "lessons": [], "otherKanji": []}
    lesson = kanji = None
    other = False
    heads = []  # (line, headword, its ⚠ words) for the check at the end
    for n, line in enumerate(text.splitlines(), 1):
        if line.startswith("## "):
            other = line.strip() == "## 他の漢字"
            if not other:
                h = re.match(r"^## (.+?)（p\.(\d+)）", line)
                if not h:
                    sys.exit(f"chapter.py: line {n}: lesson heading without （p.N）: {line}")
                lesson = {"title": h[1].strip(), "page": int(h[2]), "kanji": []}
                out["lessons"].append(lesson)
        elif line.startswith("  - 例"):
            e = EXAMPLE.match(line)
            # The English follows the ｜ after the last 】: a 【来た｜きた】 holds a ｜ of its own.
            cut = e[2].find("｜", e[2].rfind("】") + 1) if e and "】" in e[2] else -1
            if kanji is None or cut < 0:
                sys.exit(f"chapter.py: line {n}: write a sentence as '  - 例（word）：…【…】…｜English': {line}")
            word, rest = e[1].strip(), e[2]
            if word in heads[-1][2]:
                continue
            if word not in [w["word"] for w in kanji["words"]]:
                sys.exit(f"chapter.py: line {n}: 例（{word}） is not one of {kanji['char']}'s words: {line}")
            if word in [x["word"] for x in kanji["examples"]]:
                sys.exit(f"chapter.py: line {n}: {word} has a sentence already: {line}")
            kanji["examples"].append({"word": word, "sentence": rest[:cut].strip(), "meaning": rest[cut + 1 :].strip()})
        elif line.startswith("- **"):
            if other:
                o = OTHER.match(line)
                if not o:
                    sys.exit(f"chapter.py: line {n}: can't read 他の漢字 line: {line}")
                out["otherKanji"].append({"char": o[1], "kun": readings(o[2]), "on": readings(o[3])})
                continue
            h = HEAD.match(line)
            if not h or lesson is None:
                sys.exit(f"chapter.py: line {n}: can't read headword line: {line}")
            found = WORD.findall(h[5])
            if len(found) != h[5].count("｜"):  # a word the regex skipped would vanish from the cards
                sys.exit(f"chapter.py: line {n}: read {len(found)} of {h[5].count('｜')} words: {line}")
            words, unsure = [], set()
            for rare, word, reading, meaning in found:
                if "⚠" in word + reading + meaning:
                    unsure.add(word.replace("⚠要確認", "").strip())
                    continue
                first, *others = [r.strip() for r in reading.split("／")]
                w = {"word": word.strip(), "reading": first}
                if others:
                    w["otherReadings"] = others
                w["meaning"] = meaning.strip()
                if rare:
                    w["rare"] = True
                words.append(w)
            kanji = {"char": h[1], "strokes": int(h[2]), "kun": readings(h[3]), "on": readings(h[4]), "words": words, "examples": []}
            lesson["kanji"].append(kanji)
            heads.append((n, kanji, unsure))
    missing = [
        f"line {n}: no 例（{w['word']}）： sentence"
        for n, k, _ in heads
        for w in k["words"]
        if w["word"] not in [x["word"] for x in k["examples"]]
    ]
    if missing:
        sys.exit("chapter.py: every word needs one sentence:\n" + "\n".join(missing))
    return out


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in {"N5", "N4", "N3", "N2", "N1"}:
        sys.exit("usage: chapter.py <N5..N1> <第N章.md>")
    with open(sys.argv[2], encoding="utf-8") as f:
        print(json.dumps(parse(sys.argv[1], f.read()), ensure_ascii=False))
