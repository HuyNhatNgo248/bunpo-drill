# 書き・読み: kanji writing and reading test

Status: built (2026-12-08). Not live yet: chapters 1–19 must be filled in and sent again with the deploy (see
"Send the chapters again"), and it hasn't been tried on the Galaxy.

Goal: test whether I remember a chapter's kanji, both ways, on my Samsung Galaxy (finger or S Pen). It
works like Skritter, but uses the words and chapters of 漢字マスター.

```
書き (ひらがな → 漢字)   今【てんしょくちゅう】です。   →   I write 転職中      →   ✓ / ✗
読み (漢字 → ひらがな)   今【転職中】です。             →   I type てんしょくちゅう   →   ✓ / ✗
```

## What the app already has

- Every chapter of 漢字マスターN2 (`kanji_chapters`): each kanji with its stroke count, readings, words,
  meanings and `例：` sentences, from the notes in `~/Documents/JLPT 🇯🇵/N2/N2 漢字 ノート/`.
- Flashcards (`/kanji/:level/:chapter/cards`). They already explain each kanji: meaning, readings, stroke
  count, other words with it, and example sentences.
- Learned marks (`learned_words`). A word the mock test gets wrong loses its mark and comes back first
  in the flashcards.

What's missing is this test, plus one sentence for every word (see "Before the test").

## How it works

1. On the Kanji tab, each chapter gets a **書き・読み** button. It opens the chapter's picker.
2. **Picker:** the chapter's lessons (one per book page), each with its kanji as chips. I tap the kanji I
   want, or "whole page", or "whole chapter". Then I pick the direction, **書き** or **読み**, and start.
3. **Question:** one sentence at a time, with the word underlined.
   - **書き:** the word is in hiragana: `ペアのグラスを【おくった】。` Under it is **one box per kanji**, with
     the word's kana printed between them: `[ ]った`. I write each kanji in its box, with buttons to undo a
     stroke or clear a box.
   - **読み:** the word is in kanji: `ペアのグラスを【贈った】。` Under it is a text field, and I type `おくった`.
4. **Check:** the app shows what it read (書き) or what I typed (読み), ✓ or ✗, the right answer, the word's
   meaning and the sentence in English. On ✗ there's a **"count it as right"** button, for a misread or a
   reading the notes don't list. A **"Don't know"** button counts the question as missed and shows the answer.
5. **End of a round:** my score, and each miss with my answer and the right one. Buttons: retry the
   misses, next round, back to the chapter.

## Spec

### Questions

- One question per word of the chosen kanji, using that word's own sentence. Every listed word is
  tested, △ (rare) words included; words marked `⚠要確認` are not, as they never reach the app.
- Random order, in **rounds of 20** (the flashcards' `SESSION_SIZE`). 6 kanji make about 30 questions,
  and a whole chapter about 150.
- **One direction per test.** Mixing them would give answers away: a 読み question shows the kanji that a
  書き question asks for, and a 書き question shows the reading that a 読み question asks for.
- The 【…】 part is tested as the sentence writes it, conjugation included: `贈った`/`おくった`, not
  `贈る`/`おくる`.
  - **書き:** the prompt is the 【…】 part in hiragana; the answer is the 【…】 part as the notes write it.
    Only its kanji are written: each kanji gets a box, and its kana (okurigana, conjugation, っ, を) and 々
    are printed in place: `【おくった】` → `[ ]った`, `【きをくばって】` → `[ ]を[ ]って`,
    `【ひっこし】` → `[ ]っ[ ]し`.
  - **読み:** the prompt is the 【…】 part as written; the answer is its hiragana.

### Turning the 【…】 part into hiragana

Both directions need it: the 書き prompt and the 読み answer. The app works it out from the word's
reading, so the notes don't need to store it:

1. The word's tail is the kana after its last kanji: 贈る → `る`, 引っ越し → `し`, 転職中 → nothing.
2. Its stem is the word without the tail (`贈`), and the stem's reading is the reading without the tail (`おく`).
3. The 【…】 text starts with the stem; swap the stem for its reading: `贈った` → `おくった`.

| Word | Reading | 【…】 | Hiragana |
| --- | --- | --- | --- |
| 贈る | おくる | 贈った | おくった |
| 届ける | とどける | 届けて | とどけて |
| 気を配る | きをくばる | 気を配って | きをくばって |
| 盛ん | さかん | 盛んな | さかんな |
| 転職中 | てんしょくちゅう | 転職中 | てんしょくちゅう |

The rule fails when conjugation changes the kanji's reading (来る → 来た is きた, not くた). For those,
a sentence may give the reading itself: `【来た｜きた】`. The server rejects a sentence whose 【…】 doesn't
start with the word's stem, so a bad sentence fails when it's sent, not during a test.

### Checking

- **書き:** each box is read on its own, and only its **first** guess counts. Accepting "the kanji is
  somewhere in the guesses" would let similar kanji through (識 for 職), which is the mistake this test
  should catch. In the research below, "first 2" accepted 36% of look-alike mistakes and "first 3" accepted
  50%, against 8% for "first only". The answer is right when every box's first guess is its kanji.
- **読み:** my text and the answer are normalized (NFKC, katakana to hiragana, spaces and a trailing `。`
  removed), then must match exactly. Any of the word's listed readings counts: 寄贈 accepts both きぞう and
  きそう.
- No "Count it as right": removed 2026-12-09, as it let a wrong answer pass. A misread is a miss, and comes back next round.
- Answers are checked in the browser. It's a self-test, so the answers being in the page is fine.

### Progress

- A word missed in either direction loses its learned mark (`markUnlearned`), so the flashcards bring it
  back first. That is the same rule as the mock test.
- A right answer changes nothing. Learned marks are still set by the flashcards.
- No new table: v1 keeps no history of scores.

### The kanji boxes (書き)

- **No online service.** Each box is read in the browser by
  [KanjiCanvas](https://github.com/asdfjkl/kanjicanvas) (MIT), copied into the repo, so nothing is sent
  anywhere and nothing can be switched off from outside.
- **The boxes are our own canvases; KanjiCanvas only reads them.** Its own canvas listens to touch and
  mouse only (no pointer events, no `touchcancel`), so each box records its strokes with pointer events
  (finger, S Pen, mouse) and `touch-action: none`. To read a box, the app puts its strokes in
  `KanjiCanvas["recordedPattern_<id>"]` and runs what `recognize` runs, minus the redraw: `momentNormalize`,
  `extractFeatures(…, 20)`, `coarseClassification`, `fineClassification`. These are undocumented internals,
  but the copy in the repo doesn't change. Remove its leftover debug `console.log` (it logs whenever 委 is a
  candidate).
- **Read the boxes only on Check** (changed 2026-12-09). Reading each box as soon as writing stopped, with
  what it read shown under the box, made strokes lag on the phone with our own model (2026-12-08). I didn't
  need it anyway. Reading runs in a Web Worker (`recognize.worker.ts`), so the page never waits for it.
- **Patterns:** ship them as JSON with the coordinates rounded to whole numbers: 0.47 MB gzipped instead of
  2.3 MB, with the same results (see research). Import the file as an asset, so it gets a hashed name and
  `server.ts` serves it with a one-year cache. Load it only on the test page.
- **Missing kanji:** the patterns cover every headword, but not 妓 (舞妓) or 吾 (吾輩). Done: both are taken from
  PR #14 (see `app/lib/kanji-canvas/LICENSE.txt`). Add those two
  patterns (draw them with the project's jTegaki tool, or take them from the KanjiVG patterns in its PR #14),
  or skip those two words in 書き.
- **Stroke count:** it only considers kanji within 2 fewer to 1 more strokes than I drew. A kanji written
  with 3 or more strokes joined together can't be read.
- **No text field for 書き.** A keyboard's input method (Gboard's 手書き included) suggests whole words as
  you write (転 → 転職), which gives the answer away.

### The text field (読み)

- A plain `<input lang="ja">` with autocorrect, autocapitalize and spellcheck off, in a large font. Enter
  checks the answer.
- Typing is used here because the test is about knowing the reading, not about writing kana. Typing is
  exact, so nothing can be misread, and the keyboard can't suggest a reading you don't know.

## Before the test: a sentence for every word

The notes give 3 `例：` sentences per kanji, but a kanji has 4–6 words. On 2026-12-07, the 19 chapters
listed about 2,775 words and had about 1,620 sentences, so about **1,150 words have no sentence**.
(Counted with a quick script over the notes, so the numbers are close but not exact.)
A reading on its own can't be a question, because readings repeat (こうか is 効果, 高価, 硬貨…).

- [x] **Notes format:** one sentence per word, tagged with its word: `  - 例（贈答品）：お中元の【贈答品】には…｜English`.
      Change the format in `.claude/skills/jlpt-kanji-quiz-terminal/SKILL.md` (step 3).
- [x] **`chapter.py`:** read `例（word）：`, and fail on a word without a sentence or a sentence whose word
      isn't listed. Keep every reading of a word, not only the first (`寄贈（きぞう／きそう）`).
- [x] **`jlpt-kanji-quiz` skill (step 2):** it needs a sentence for every word. Add a "fill in" step: if a
      chapter's notes already have `例：` lines, tag the existing ones with their word and write only the
      missing ones. Today the skill leaves a file with `例：` lines alone.
- [x] **`app/lib/kanji-payload.ts`:** each example gets a `word`, and each word gets its other readings
      (`otherReadings`, optional). New rules: every word has exactly one example, and its 【…】 starts with
      the word's stem. Raise `examples` from 5 to 12 (the most words a kanji has). Then `pnpm schema`.
- [ ] **Send the chapters again:** fill in and send chapters 1–19, one skill run each, and skim the new
      sentences. Ship the schema change and the new chapters together: `toChapter` hides a saved chapter
      that no longer matches the schema, so the old chapters would disappear from the app until they're
      sent again.
- [x] **Flashcards:** a card shows its own word's sentence first, not all of the kanji's sentences
      (`toFlashcards` in `app/lib/kanji-views.server.ts`). It shows its own sentence, then two of its kanji's other words'.

The mock test's rule stays as it is: its questions never reuse the notes' `例：` sentences.

## App work

- [x] `app/lib/kanji-payload.ts`: `hiraganaOf(word, reading, target)` (the 【…】 part in hiragana), shared
      with the new server rule, plus a test with the table above.
- [x] `app/lib/kanji-views.server.ts`: `toPractice(chapter, kanji, direction)` builds the questions: word
      id, sentence before and after, prompt, accepted answers, meanings. Plus a test.
- [x] `app/lib/kanji-payload.ts`: `boxesOf(answer)` splits an answer into kanji boxes and printed kana
      (`気を配って` → 気, を, 配, って), plus a test.
- [x] KanjiCanvas: copy `kanji-canvas.js` (without its debug logs) with its MIT license, and its patterns as
      JSON with whole-number coordinates, plus 妓 and 吾 if those words stay in.
- [x] `app/routes/practice.tsx` at `/kanji/:level/:chapter/practice`:
  - Without `?kanji=`, it shows the picker. `?kanji=贈,渡,配&dir=write` (or `dir=read`) runs a test, and
    `?words=` retries the misses.
  - The action takes `{ "missed": [wordId…] }` and calls `markUnlearned`.
  - Add it to `app/routes.ts`, and add `practiceOf()` to `app/lib/links.ts`.
- [x] `app/components/practice/`: `Picker` (kanji and direction), `KanjiBox` (one KanjiCanvas canvas, undo
      stroke, clear), `ReadingField`, `Question`, `RoundDone`. Reuse `UnderlinedSentence`, `ProgressHeader` and the
      card-session pieces where they fit.
- [x] `app/components/kanji/chapter-list/`: the 書き・読み button on each chapter.
- [x] Translations: `pnpm i18n:extract`, the English and Japanese text in `app/locales/*.po`, then
      `pnpm i18n:check`.
- [x] Colors only from the theme tokens in `app/tailwind.css`, no raw palette colors.
- [x] Route test in `app/routes/__tests__/`. `pnpm precommit` passes.
- [ ] Try it on the Galaxy with a finger and with the S Pen: both directions, a whole page, a misread,
      the retry of misses.

## Order

1. A sentence for every word: notes format, skills, `chapter.py`, schema, chapters 1–19 sent again.
2. Hiragana helper and question builder, with their tests.
3. Try KanjiCanvas on the Galaxy before building anything for 書き. No code is needed: its
   [demo page](https://asdfjkl.github.io/kanjicanvas/) works on a phone (Erase, Undo, Recognize). Write
   about 30 kanji from one chapter the way I'd write them in a test, once with a finger and once with the S
   Pen, and count how often the first guess is right. Speed and size are already measured (see research).
4. Picker, both question types, end of round.
5. Translations, theme check, `pnpm precommit`.
6. Try it on the Galaxy and adjust.

## Not in v1

- Checking stroke order or stroke shape.
- Online recognizers, such as Google's. They send the writing away and can stop working.
- Both directions in one test. They give each other's answers away.
- Writing the okurigana in 書き. The kana are printed, so only the kanji are tested.
- Writing the reading by hand. 読み is typed.
- Review intervals (spaced repetition) like Skritter. For now, retrying misses and the learned marks are enough.
- A history of scores on the chapter rows.

## Risks

- **Misreads add up over a word.** In the research, KanjiCanvas read 81–89% of single kanji right first
  time. At that rate, a correctly written 3-kanji word passes only 55–70% of the time. Reading each box as
  I finish it, so I can rewrite it, is the main fix. "Count it as right" covers the rest. (Both were dropped
  on 2026-12-09: our own model reads 99.5% right, so a misread is just a miss.)
- **How well it reads my own finger writing is still unknown.** The research used generated writing.
  Step 3 checks my real writing. If it reads too badly: a self-check for 書き, where the app shows my
  writing next to the answer and I mark ✓ or ✗ myself. That needs no recognizer at all.
- **Misreads.** The "count it as right" button covers this.
- **The boxes give a small hint:** their number is the number of kanji in the word.
- **Sentence quality.** About 1,150 new sentences, written by Claude: skim each chapter after it's filled.
- **Switching the schema.** The old chapters vanish from the app until they're sent again in the new format.

## KanjiCanvas research (2026-12-07)

Measured on a 2020 MacBook Pro (Intel i7-1068NG7) with KanjiCanvas `a921410` (2024-07-21). The scripts were
throwaway and aren't kept.

**How it works:** one reference drawing per kanji (2,213 kanji, all jōyō except 𠮟), drawn by the author.
There are no kana: the author says kana have too few strokes to read reliably ("usually in the top 10, but
not one of the first hits", issue #5).

**Speed:** about 40 ms per kanji in Chrome on that Mac (8–50 ms; p95 47 ms), plus about 0.3 s for the very
first read on a page. A Galaxy S24 is about 1.6× faster per core than that Mac, and an A54 or A55 about 0.8×
as fast, so expect roughly 25–60 ms per kanji. Speed is not a problem.

**Size and load:**

| Patterns | Raw | gzip | Parse |
| --- | --- | --- | --- |
| Original `ref-patterns.js` | 6.4 MB | 2.3 MB | ~60 ms |
| JSON, whole-number coordinates | 1.5 MB | 0.47 MB | ~35 ms |

Rounding changed the first guess in 1 of 180 test kanji (85.0% vs 85.6% right). The app already gzips
responses (`compression` in `server.ts`).

**Accuracy:** I couldn't test real finger writing, so I generated it. Every headword in the notes (539
kanji) was drawn from [KanjiVG](https://kanjivg.tagaini.net/) stroke data (a different source from the
author's drawings), then made messy. "Neat" means slightly rotated and stretched, with strokes shifted a
little. "Messy" means more of all that, plus wobble and strokes that start or stop early.

| Writing | First guess right | In first 3 | In first 10 |
| --- | --- | --- | --- |
| Clean (KanjiVG as is) | 85.3% | 95.5% | 99.1% |
| Neat | 89.4% | 96.8% | 99.4% |
| Messy | 81.4% | 91.5% | 96.6% |
| Messy, stroke order shuffled, 30% of strokes drawn backwards | 57.0% | 68.6% | 78.5% |
| Messy, some strokes joined without lifting | 70.5% | 81.4% | 88.5% |

- Simple kanji are read worst: 69% for 1–6 strokes, against 81–88% for 7 or more.
- Stroke order matters more than "stroke order free" suggests. Writing in the normal order helps.
- Joining strokes is fine up to 2 strokes; with 3 or more joined, 3% were read right.
- Typical misses are real look-alikes: 専→事, 賃→貸, 刃→刀, 討→計, 阪→限, 穴→六, 丁→下, 即→郎.
- The [KanjiVG-based patterns](https://github.com/asdfjkl/kanjicanvas/pull/14) in an open pull request
  (about 6,000 kanji plus kana, 7.9 MB gzipped) couldn't be tested fairly, because my test writing comes from
  KanjiVG too. They're an option if step 3 goes badly.

**What this doesn't tell:** how my own finger writing compares with the generated writing. That's step 3.

## Our own recognizer (2026-12-08)

On the real app, KanjiCanvas read my writing badly. It compares strokes, in order, with one drawing per kanji, so
stroke order and joined strokes throw it off (57% and 70% in the research above). It's replaced by a small image
recognizer of our own: it reads the shape of what I wrote, so order and joins don't matter.

- **Data:** [ETL9B](https://etlcdb.db.aist.go.jp/) (200 people's handwriting) was the plan, but its site didn't
  answer from any network on 2026-12-08. So the data is generated: [KanjiVG](https://kanjivg.tagaini.net/)'s
  strokes for each kanji (CC BY-SA 3.0, credited on the 書き page), redrawn 120 times the way a finger writes them
  (shaky, shifted, uneven width, ends cut short or run on, now and then two strokes joined), plus the Mac's
  Japanese fonts: 教科書体, Tsukushi Maru, Hiragino, Yu, Toppan, Osaka. ETL9B can be added later with `etl.py`.
- **Characters:** 2,207: all jōyō kanji and every kanji in the notes (丼 included).
- **Held out:** the Klee font, the one most like handwriting, to measure on a style training never saw.
- **Model:** 6 convolution layers on a 48x48 image of the box, 3.9M parameters, about 78M multiply-adds. Each
  box is scaled to fill the image and centred, the same way in training and in the app, so writing size and place
  don't matter. Training also bends, stretches, thickens and thins each sample.
- **Training:** on this Mac's CPU, about half an hour an epoch, 10 epochs. No cost.
- **In the app:** `app/lib/kanji-model/`: int8 weights (`model.bin`, about 4 MB, fetched when a 書き test
  starts) and `net.ts`, which draws the strokes and runs the model in plain JS, no library. A dot-product layout
  runs it in 130 ms per kanji on this Mac (a naive loop took 327 ms), so 100–200 ms on a phone. Its tests compare
  it with `golden.json`, which `export.py` writes: the Python model's best 5 for a few images, and an image the
  Python side drew, so the app draws exactly what training drew. Only the first guess counts, as before.
- **Code:** `scripts/kanji-model/`: `synth.py` makes the data, `etl.py` reads ETL9B if it's ever available,
  `train.py` trains, and `export.py` writes the app's files and checks that the int8 model reads like the trained
  one. The Python 3.12 + PyTorch 2.2.2 venv, KanjiVG, the data and the checkpoints are in `~/kanji-model`.

Steps:

- [x] Generate the data and train (`caffeinate -i`; a stopped run carries on from its last epoch). 348,703
  drawings, 10 epochs of about 32 minutes; Klee, the font held out, is read 100% right from epoch 4.
- [x] Export to `app/lib/kanji-model/` (3.5 MB). Measure on KanjiCanvas's reference drawings, which a person drew and
  training never saw: 99.5% right first of 2,207, 99.6% of the 1,139 kanji in the notes. The misses are look-alikes
  (社→祉, 肝→肢, 液→涼, 衛→街, 析→林).
- [ ] Try it on the Galaxy, with a finger and the S Pen.

## Open questions

- Should 書き test the okurigana too? That needs boxes for kana as well, and a check that KanjiCanvas
  reads kana (its repo has kana folders).
- Show the sentence's English as a hint before answering, or only after?
- Should a right answer on the first try mark the word learned, like the flashcards do?
- Is it worth keeping a score per chapter and direction on the Kanji tab?
