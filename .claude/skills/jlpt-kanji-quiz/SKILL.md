---
name: jlpt-kanji-quiz
description: Send a chapter of the user's kanji book for any JLPT level, N5 to N1, to the 文法ドリル app as flashcards, and make a kanji mock test on it in that level's real exam format (漢字読み and 表記; 漢字読み only at N1) that the app shows and grades. Use when the user asks for a kanji quiz, kanji test or kanji flashcards in the app, by level and chapter (N3 1章, N5 第3課, 3〜5章), or asks to send a chapter's words or cards. For a quiz right here in the terminal, use jlpt-kanji-quiz-terminal.
argument-hint: "[level, e.g. N5 | N3 | N2] [chapters, e.g. 1章 | 1〜3章 | 第3課] [cards only] [count, e.g. 10 per part]"
---

# JLPT kanji quiz (app), N5 to N1

For each chapter asked for: make sure its notes exist, send its words to the app (they are
the chapter's flashcards), then write one mock test on it and send that too. The app keeps
which words are learned; a quiz miss puts the word back among the cards to learn.

## Levels and books

Every level works the same way; only the book, the notes folder and the exam format change.
`<JLPT>` is `~/Documents/JLPT 🇯🇵`.

| Level | Book | A "chapter" is | Notes folder |
|---|---|---|---|
| N5 | `<JLPT>/N5 & N4/sach kanji I & II/Minna no Nihongo I - Kanji Renshuuchou.pdf` | a 課 (第1〜25課) | `<JLPT>/N5 & N4/N5 漢字 ノート/` |
| N4 | `<JLPT>/N5 & N4/sach kanji I & II/Minna no Nihongo II - Kanji Renshuuchou.pdf` | a 課 (第26〜50課) | `<JLPT>/N5 & N4/N4 漢字 ノート/` |
| N3 | `<JLPT>/N3/N3 漢字マスター.pdf` | a 章 | `<JLPT>/N3/N3 漢字 ノート/` |
| N2 | `<JLPT>/N2/N2 漢字マスター.pdf` | a 章 (1〜19) | `<JLPT>/N2/N2 漢字 ノート/` |
| N1 | none on disk yet | — | `<JLPT>/N1/N1 漢字 ノート/` |

- **N1**: there is no book yet. Ask the user for the PDF's path once, add it to this table,
  and go on. Never make up chapters or words without a book.
- **A book's contents**: the N2 page table is in step 3 of
  `../jlpt-kanji-quiz-terminal/SKILL.md`. For any other book, the first time, read its
  contents pages and save them as `目次.md` in the notes folder: each chapter's number,
  title and lesson pages, and how PDF pages map to book pages. Read `目次.md` after that.
- **Chapter numbers** go in the app as plain numbers: N5 第3課 is chapter 3, N4 第27課 is 27.

## 1. Read the request

Arguments: $ARGUMENTS

- **Level**: N5, N4, N3, N2 or N1. If none is given, use the level of the chapter files
  named, else ask once. Default to N2 only when the user is plainly continuing N2 work.
- **Chapters**: `1章`, `1〜3章`, `第3課`; for N2 also `基本編` (1–10) and `挑戦編` (11–19),
  and skip 19章 (地名) unless asked. If nothing is given, ask once which chapters.
- **cards only** ("just the flashcards", "send the words"): steps 2–3, no test.
- **Count**: per test, about 45 questions (22 漢字読み + 23 表記; at N1 up to 30 漢字読み): every
  kanji of the chapter at least once, then more of its words, each word once. "10 per part"
  → 10 + 10; "20 questions" → 10 + 10. At most 30 per part. A small chapter (a few kanji, as
  in the N5 book) gets fewer: every word it has, once. One test per chapter, never one test over
  several chapters: the app shows each chapter's newest test on its row.
- **Several chapters**: do them one after another yourself. **Never fork** for them: a fork
  starts with a copy of this whole conversation, so each one pays again for everything already
  read.

## 2. The chapter's notes

Notes live in the level's notes folder (table above) as `第N章.md` (`第N課.md` for N5 and
N4). This skill needs the full format: stroke counts, a meaning per word, one `例（word）：`
sentence per word and a 他の漢字 section. **If the file exists and has `例（` lines, don't
open it yet**: step 3 converts it with a script, and step 4 reads only its word lines.

**If it has untagged `例：` lines instead** (the older format: three sentences per kanji), fill
it in before step 3. Kanji by kanji, tag each existing sentence with the word in its 【…】
(`例：` → `例（贈る）：`), then write a sentence for each word that has none, following step 3 of
`../jlpt-kanji-quiz-terminal/SKILL.md` (its rules for the `例` lines). Keep the sentences that
are there. Run `chapter.py` (step 3) after: it names any word still without its sentence.
Then show the user the new sentences of the chapter in a few lines each, as they are new and
the user should skim them.

Only if the file is missing, or is in an older format without stroke counts or meanings, follow step 3 of
`../jlpt-kanji-quiz-terminal/SKILL.md` (next to this skill) for the notes format and the
rules for reading the scan, with the level in place of N2: example sentences at the level,
using only kanji of the level or below. Read the chapter's pages and write or complete it.

The book is a scan, read with the Read tool's `pages` parameter. If Read says `pdftoppm is
not installed`, ask the user to run `! brew install poppler` and wait.

Never send a word marked `⚠要確認`.

## 3. Send the chapter's words

**Never write the chapter JSON by hand.** `chapter.py` (next to this file) converts the notes
into it (the contract is `chapter.schema.json`, generated from `app/lib/kanji-payload.ts`).
It keeps the book's order, sets `rare` for △ words, keeps every reading after the first as `otherReadings`,
copies each `例（word）：` line as that word's example and drops words marked `⚠要確認` with
their sentences. From the app's folder
(`~/Downloads/bunpo-drill`):

```sh
python3 .claude/skills/jlpt-kanji-quiz/chapter.py <level> "<notes folder>/第N章.md" > "$TMPDIR/kanji-chapter-<level>-<N>.json" \
  && bash .claude/skills/jlpt-kanji-quiz/post.sh chapter "$TMPDIR/kanji-chapter-<level>-<N>.json"
```

If `chapter.py` names a line it can't read or a word without its sentence, or the server
rejects the chapter (a word without its headword, a word twice, a kanji without readings, a
sentence without one 【…】 that starts with its word up to the last kanji), fix that line in
the notes and run it again.

Sending a chapter again replaces its words and keeps their learned marks, so resend it
whenever the notes change.

## 4. Write the questions

Read the chapter's words without the `例` lines, which are most of the file and may not be
reused: `grep -v '^  - 例' "<notes folder>/第N章.md"`.

Read the level's format file once per request, not once per chapter. `../jlpt-kanji-quiz-terminal/kanji-format.md` is N2's,
from the official sample. For another level, read `kanji-format-<level>.md` next to it; if
it is missing, write it the same way from that level's official sample test
(`https://www.jlpt.jp/samples/forlearners.html`, the 言語知識 PDF and its answers): the
questions per part, the instructions word for word, the sample questions and their traps,
and how the sentences are written. What changes by level:

- **N5 and N4**: the parts are 「かんじよみ」 and 「ひょうき」. Sentences are short and
  everyday, with spaces between phrases as the paper prints them, and any word above the
  level in hiragana. Traps are simpler: voicing, long vowels, っ, and look-alike kanji of
  the same level.
- **N3 and N2**: the same parts and traps as `kanji-format.md`; N3 has its own counts and
  sample, so it gets its own file too.
- **N1**: 漢字読み only. There is no 表記 part in the N1 exam, so send one section.

Then:

- **漢字読み** (`kanji-reading`): a natural sentence with one chapter word in 【 】, written
  in kanji (a verb may be conjugated: 【届けて】). 4 readings in hiragana: the right one and
  traps from the format file (2×2 grids of long vowel / っ / voicing, look-alike on
  readings, same-okurigana verbs).
- **表記** (`kanji-writing`, not at N1): a natural sentence with one chapter word in 【 】, written in
  hiragana. 4 spellings, each with kanji: the right one and same-sound or same-shape swaps.
- Write every sentence new: never the book's example phrases, not even with a word swapped,
  nor the notes' `例` sentences, which the flashcards show and the 書き・読み test asks.
- Words at the test's level; skip △ words unless the chapter runs short. Outside 【 】, use
  only kanji at the level or below. Spread the questions over the
  chapter's lessons, and test each word once per test.
- Each wrong choice must be wrong for anyone who knows the word; skip words with two
  accepted readings. Spread the answers over 1–4, with at most 3 of the same number in a row.

An audit against the official N2V/N3V samples (https://www.jlpt.jp/samples/sample2012/pdf/N2V.pdf)
found traps that give the answer away. These rules fix that:

- **Believable readings only.** Every wrong reading is one a learner could really say: a real
  reading of that kanji, or a long vowel / っ / voicing change of one. Never a made-up string
  (`むずきょく` for 難局, `こまなん` for 困難, `はいぬの` for 配布).
- **Cross two traps, like the exam.** Build the 4 choices as a 2×2 grid of two traps
  (`しっきゅう / ちっきゅう / しきゅう / ちきゅう`: し/ち × っ/no っ). Don't change one different
  part in each wrong choice (`郵便曲 / 郵便極 / 郵便局 / 郵使局`): then the answer is just the
  choice that shares the most with the others.
- **No second right answer.** A wrong spelling must not be a real way to write the same sound
  that fits the sentence (`熱い/厚い`, `止めた/辞めた`, `踊った/躍った`). Use one only when the
  sentence clearly rules it out (`厚くて重い本`), or pick another trap.
- **Level.** Wrong-choice kanji are at the test's level or below (no `嵩`, `暈` at N2). Never test
  place names or proper nouns.
- **Natural sentences.** Read each sentence as a native speaker would say it (not
  `ご連絡して恐縮です`).
- Give every question an `explanation`: one or two English sentences on why the answer is
  right and which trap the others set (`渡航 is とこう: 渡 is a short ト. A long-vowel trap.`).

## 5. Send the test

The contract is `test.schema.json`. Shape, cut down to 1 + 1 questions:

```json
{
  "version": 1,
  "kind": "kanji",
  "title": "1章 生活-1",
  "level": "N2",
  "chapter": 1,
  "words": [
    { "id": "n2-c1-招待状", "word": "招待状", "reading": "しょうたいじょう" },
    { "id": "n2-c1-乗車券", "word": "乗車券", "reading": "じょうしゃけん" }
  ],
  "sections": [
    {
      "type": "kanji-reading",
      "questions": [
        { "id": "q1", "wordId": "n2-c1-招待状", "prompt": "取引先から新年会の【招待状】をいただいた。", "choices": ["しょたいじょう", "しょだいじょう", "しょうたいじょう", "しょうだいじょう"], "answerIndex": 2, "explanation": "招待 is しょうたい, with a long しょう. A long-vowel trap." }
      ]
    },
    {
      "type": "kanji-writing",
      "questions": [
        { "id": "q2", "wordId": "n2-c1-乗車券", "prompt": "駅の窓口で【じょうしゃけん】を買った。", "choices": ["乗車巻", "乗者券", "乗車券", "乗者巻"], "answerIndex": 2, "explanation": "券 (ticket) has 刀 at the bottom; 巻 (roll) has 己. A look-alike trap." }
      ]
    }
  ]
}
```

- `words` lists exactly the words the test uses, written and read as in the chapter. A
  word's id is `<level>-c<chapter>-<word>` in lower case: `n2-c1-招待状`, `n5-c3-学校`.
- `sections` is `[kanji-reading, kanji-writing]`; at N1 only `[kanji-reading]`.
- Ids run q1, q2, … through both parts with no gaps.
- **Title**: the chapter and its title: `1章 生活-1`, `第3課`.
- The server also checks that the chapter was sent (step 3) and that every word is in it.

Write it to `$TMPDIR/kanji-test-<level>-<N>.json` and run
`bash .claude/skills/jlpt-kanji-quiz/post.sh test "$TMPDIR/kanji-test-<level>-<N>.json"`.

For either kind of file:

- **`check failed` or `POST … failed (400)`**: fix each listed path and run it again.
- **Exit 2**: the app isn't running. Ask the user to start it with `pnpm dev` in
  `~/Downloads/bunpo-drill`, then retry.
- **`refused the API token`**: ask the user to set `BUNPO_API_TOKEN` in the repo's `.env`.
  Don't read or print the token yourself.

## 6. Reply

For each chapter: the flashcards link and the test link from `post.sh`, the number of words
sent, and the question counts. **Don't reveal the answers in chat.** The user is about to
take the test.
