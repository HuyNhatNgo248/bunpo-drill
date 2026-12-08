import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  buildChapterWord,
  buildExample,
  buildHeadword,
  buildKanjiChapter,
  buildKanjiReadingQuestion,
  buildKanjiTestPayload,
  buildKanjiWritingQuestion,
  buildLesson,
  buildReadingSection,
  buildWritingSection,
  WORD_ID,
} from "#mocks/factories/kanji";
import { boxesOf, hiraganaOf, kanjiChapterSchema, kanjiTestPayloadSchema, splitTarget, wordId } from "./kanji-payload";

/** The paths and messages a schema reports, or a failure when it accepts the input. */
function issuesOf(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) throw new Error("expected the schema to reject the input");
  return result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
}

/** A test whose two questions are `reading` and `writing`. */
const testWith = (reading: Partial<Parameters<typeof buildKanjiReadingQuestion>[0]>, writing: Partial<Parameters<typeof buildKanjiWritingQuestion>[0]> = {}) =>
  buildKanjiTestPayload({
    sections: [buildReadingSection({ questions: [buildKanjiReadingQuestion(reading)] }), buildWritingSection({ questions: [buildKanjiWritingQuestion(writing)] })],
  });

describe("kanjiChapterSchema", () => {
  it("accepts a chapter that keeps every rule", () => {
    const chapter = buildKanjiChapter();

    expect(kanjiChapterSchema.parse(chapter)).toEqual(chapter);
  });

  describe("rule 1: the words", () => {
    it("reports a word that does not contain its headword", () => {
      const chapter = buildKanjiChapter({ lessons: [buildLesson({ kanji: [buildHeadword({ char: "贈" })] })] });

      expect(issuesOf(kanjiChapterSchema, { ...chapter, otherKanji: [...chapter.otherKanji, { char: "招", kun: [], on: [] }] })).toEqual([
        { path: "lessons.0.kanji.0.words.0.word", message: '"招待状" does not contain 贈.' },
      ]);
    });

    it("reports a word that is in the chapter twice", () => {
      const twice = buildHeadword({ words: [buildChapterWord(), buildChapterWord()], examples: [buildExample()] });

      expect(issuesOf(kanjiChapterSchema, buildKanjiChapter({ lessons: [buildLesson({ kanji: [twice] })] }))).toEqual([
        { path: "lessons.0.kanji.0.words.1.word", message: '"招待状" is in the chapter twice.' },
      ]);
    });
  });

  describe("rule 2: the readings of every kanji", () => {
    it("reports a kanji that is neither a headword nor in otherKanji, so a card would miss its readings", () => {
      expect(issuesOf(kanjiChapterSchema, buildKanjiChapter({ otherKanji: [{ char: "待", kun: ["ま-つ"], on: ["タイ"] }] }))).toEqual([
        { path: "lessons.0.kanji.0.words.0.word", message: "Add 状 to otherKanji." },
      ]);
    });

    it("does not ask for readings of the repeat mark 々", () => {
      const doudou = buildHeadword({ char: "堂", words: [buildChapterWord({ word: "堂々", reading: "どうどう" })] });
      const chapter = buildKanjiChapter({ lessons: [buildLesson({ kanji: [doudou] })], otherKanji: [] });

      expect(kanjiChapterSchema.parse(chapter)).toEqual(chapter);
    });
  });

  describe("rule 3: a sentence for every word", () => {
    /** The chapter with 招's words 招待状 and 招く, given `examples`. */
    const withExamples = (...examples: { word: string; sentence: string }[]) =>
      buildKanjiChapter({
        lessons: [
          buildLesson({
            kanji: [
              buildHeadword({
                words: [buildChapterWord(), buildChapterWord({ word: "招く", reading: "まねく" })],
                examples: examples.map((example) => ({ ...example, meaning: "…" })),
              }),
            ],
          }),
        ],
      });

    it("accepts one sentence per word, its 【】 conjugated, or with its own reading", () => {
      const chapter = withExamples({ word: "招待状", sentence: "【招待状】が届いた。" }, { word: "招く", sentence: "友人を食事に【招いた｜まねいた】。" });

      expect(kanjiChapterSchema.parse(chapter)).toEqual(chapter);
    });

    it("reports a word without a sentence, a word with two, and a sentence for a word the kanji doesn't list", () => {
      const chapter = withExamples(
        { word: "招待状", sentence: "【招待状】が届いた。" },
        { word: "招待状", sentence: "【招待状】を送った。" },
        { word: "招待", sentence: "【招待】された。" },
      );

      expect(issuesOf(kanjiChapterSchema, chapter)).toEqual([
        { path: "lessons.0.kanji.0.examples.1.word", message: '"招待状" has two sentences.' },
        { path: "lessons.0.kanji.0.examples.2.word", message: '"招待" is not one of 招\'s words.' },
        { path: "lessons.0.kanji.0.words.1.word", message: '"招く" has no example sentence.' },
      ]);
    });

    it("reports a sentence without one 【】 that starts with the word up to its last kanji", () => {
      const message = "The sentence must contain one 【…】 around 招く, starting with 招 (or with its reading after ｜: 【招…｜…】).";
      for (const sentence of ["友人を招いた。", "【招いた】と【招く】", "【手招き】した。", "【招待状】を送った。"]) {
        expect(issuesOf(kanjiChapterSchema, withExamples({ word: "招待状", sentence: "【招待状】が届いた。" }, { word: "招く", sentence }))).toEqual([
          { path: "lessons.0.kanji.0.examples.1.sentence", message },
        ]);
      }
    });
  });
});

describe("hiraganaOf", () => {
  it("reads the 【】 part as the word's reading says, the conjugation as written", () => {
    // The table in docs/kanji-writing-test.md.
    expect(
      [
        ["贈る", "おくる", "贈った"],
        ["届ける", "とどける", "届けて"],
        ["気を配る", "きをくばる", "気を配って"],
        ["盛ん", "さかん", "盛んな"],
        ["転職中", "てんしょくちゅう", "転職中"],
        ["引っ越し", "ひっこし", "引っ越し"],
        ["カツ丼", "かつどん", "カツ丼"],
        ["堂々", "どうどう", "堂々と"],
      ].map(([word, reading, target]) => hiraganaOf(word!, reading!, target!)),
    ).toEqual(["おくった", "とどけて", "きをくばって", "さかんな", "てんしょくちゅう", "ひっこし", "かつどん", "どうどうと"]);
  });

  it("takes a reading the sentence gives, where the conjugation changes the kanji's (来る → 来た)", () => {
    expect(hiraganaOf("来る", "くる", "来た｜きた")).toBe("きた");
  });

  it("gives null when the part doesn't start with the word, or a kanji would be left", () => {
    expect([hiraganaOf("贈る", "おくる", "送った"), hiraganaOf("招待", "しょうたい", "招待状")]).toEqual([null, null]);
  });
});

describe("boxesOf", () => {
  it("makes each kanji a box and prints the kana, 々 included", () => {
    const parts = (written: string) => boxesOf(written).map(({ text, box }) => (box ? `[${text}]` : text)).join("");

    expect(["贈った", "気を配って", "引っ越し", "転職中", "堂々と"].map(parts)).toEqual(["[贈]った", "[気]を[配]って", "[引]っ[越]し", "[転][職][中]", "[堂]々と"]);
  });
});

describe("kanjiTestPayloadSchema", () => {
  it("accepts a test that keeps every rule", () => {
    const payload = buildKanjiTestPayload();

    expect(kanjiTestPayloadSchema.parse(payload)).toEqual(payload);
  });

  describe("rule 1: the words", () => {
    it("reports a word id that does not match the level, the chapter and the word", () => {
      const payload = buildKanjiTestPayload({ words: [{ id: "n2-c2-招待状", word: "招待状", reading: "しょうたいじょう" }] });

      expect(issuesOf(kanjiTestPayloadSchema, payload)).toContainEqual({
        path: "words.0.id",
        message: `Expected "${WORD_ID}" for this level, chapter and word.`,
      });
    });

    it("reports a word that no question tests", () => {
      const payload = buildKanjiTestPayload({
        words: [
          { id: WORD_ID, word: "招待状", reading: "しょうたいじょう" },
          { id: "n2-c1-招く", word: "招く", reading: "まねく" },
        ],
      });

      expect(issuesOf(kanjiTestPayloadSchema, payload)).toEqual([{ path: "words.1", message: '"n2-c1-招く" is not tested by any question.' }]);
    });
  });

  describe("rule 2: the questions", () => {
    it("reports question ids that are out of order", () => {
      expect(issuesOf(kanjiTestPayloadSchema, testWith({}, { id: "q3" }))).toEqual([
        { path: "sections.1.questions.0.id", message: 'Expected "q2" (ids run q1, q2, … in order).' },
      ]);
    });

    it("reports a question on a word that is not listed", () => {
      expect(issuesOf(kanjiTestPayloadSchema, testWith({ wordId: "n2-c1-贈答品" }))).toEqual([
        { path: "sections.0.questions.0.wordId", message: '"n2-c1-贈答品" is not in words.' },
      ]);
    });
  });

  describe("rule 3: the 【】 in a prompt", () => {
    it("reports a prompt without 【】, or with two", () => {
      const message = "The prompt must contain one 【…】 around the tested word.";

      expect(issuesOf(kanjiTestPayloadSchema, testWith({ prompt: "招待状をいただいた。" }))).toEqual([{ path: "sections.0.questions.0.prompt", message }]);
      expect(issuesOf(kanjiTestPayloadSchema, testWith({ prompt: "【招待状】と【招待状】" }))).toEqual([{ path: "sections.0.questions.0.prompt", message }]);
    });

    it("reports a 漢字読み target without the word's kanji, and a reading written in kanji", () => {
      expect(issuesOf(kanjiTestPayloadSchema, testWith({ prompt: "【招く】" }))).toEqual([
        { path: "sections.0.questions.0.prompt", message: "【招く】 must be 招待状 in kanji." },
      ]);
      expect(issuesOf(kanjiTestPayloadSchema, testWith({ choices: ["しょたいじょう", "しょだいじょう", "しょうたいじょう", "招待"] }))).toEqual([
        { path: "sections.0.questions.0.choices", message: "Readings are written without kanji." },
      ]);
    });

    it("lets a 漢字読み target be a conjugated verb", () => {
      const words = [{ id: "n2-c1-届ける", word: "届ける", reading: "とどける" }];
      const reading = buildKanjiReadingQuestion({ wordId: "n2-c1-届ける", prompt: "荷物を【届けて】ください。", choices: ["とどけて", "ととけて", "あずけて", "うけて"], answerIndex: 0 });
      const writing = buildKanjiWritingQuestion({ wordId: "n2-c1-届ける", prompt: "書類を【とどけた】。", choices: ["届けた", "屈けた", "居けた", "庙けた"], answerIndex: 0 });

      expect(kanjiTestPayloadSchema.safeParse(buildKanjiTestPayload({ words, sections: [buildReadingSection({ questions: [reading] }), buildWritingSection({ questions: [writing] })] })).success).toBe(true);
    });

    it("reports a 表記 target in kanji, and a spelling without kanji", () => {
      expect(issuesOf(kanjiTestPayloadSchema, testWith({}, { prompt: "【招待状】を送った。" }))).toEqual([
        { path: "sections.1.questions.0.prompt", message: "【招待状】 must be 招待状 in hiragana, without kanji." },
      ]);
      expect(issuesOf(kanjiTestPayloadSchema, testWith({}, { choices: ["招待状", "招持状", "紹待状", "しょうたいじょう"] }))).toEqual([
        { path: "sections.1.questions.0.choices", message: "Every spelling must use kanji." },
      ]);
    });
  });

  describe("rule 4: the choices", () => {
    it("reports a right 表記 choice that is not written with the word's kanji", () => {
      expect(issuesOf(kanjiTestPayloadSchema, testWith({}, { answerIndex: 1 }))).toEqual([
        { path: "sections.1.questions.0.answerIndex", message: "The right choice must be written with 招待状's kanji." },
      ]);
    });

    it("reports a question whose 4 choices are not all different", () => {
      expect(issuesOf(kanjiTestPayloadSchema, testWith({ choices: ["しょうたいじょう", "しょうたいじょう", "しょたいじょう", "しょだいじょう"] }))).toEqual([
        { path: "sections.0.questions.0", message: "The 4 options must all be different." },
      ]);
    });
  });
});

describe("wordId", () => {
  it("joins the level, the chapter and the word", () => {
    expect(wordId("N2", 12, "贈答品")).toBe("n2-c12-贈答品");
  });
});

describe("splitTarget", () => {
  it("splits a prompt around its 【】 word", () => {
    expect(splitTarget("駅で【じょうしゃけん】を買った。")).toEqual({ before: "駅で", word: "じょうしゃけん", after: "を買った。" });
  });

  it("gives empty text before or after a word at the start or the end", () => {
    expect(splitTarget("【渡航】")).toEqual({ before: "", word: "渡航", after: "" });
  });
});

describe("the kanji skill's schema files", () => {
  // After a change to a schema, `pnpm schema` rewrites the files.
  it("match the chapter schema, so Claude and the app agree on the format", async () => {
    const schema = {
      ...z.toJSONSchema(kanjiChapterSchema, { target: "draft-2020-12", unrepresentable: "any" }),
      $id: "https://bunpo-drill.local/schema/kanji-chapter.v1.json",
    };

    await expect(`${JSON.stringify(schema, null, 2)}\n`).toMatchFileSnapshot("../../.claude/skills/jlpt-kanji-quiz/chapter.schema.json");
  });

  it("match the kanji test schema", async () => {
    const schema = {
      ...z.toJSONSchema(kanjiTestPayloadSchema, { target: "draft-2020-12", unrepresentable: "any" }),
      $id: "https://bunpo-drill.local/schema/kanji-test.v1.json",
    };

    await expect(`${JSON.stringify(schema, null, 2)}\n`).toMatchFileSnapshot("../../.claude/skills/jlpt-kanji-quiz/test.schema.json");
  });
});
