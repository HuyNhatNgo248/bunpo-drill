import { describe, expect, it } from "vitest";
import { buildChapterWord, buildExample, buildHeadword, buildKanjiChapter, buildLesson, WORD_ID } from "#mocks/factories/kanji";
import { chapterWords, SESSION_SIZE, toFlashcards, toKanjiHome, toPractice } from "./kanji-views.server";

/** 招 with 招待状 and 招く, then 待 with 待合室: two lessons, in the book's order, each word with its sentence. */
const CHAPTER = buildKanjiChapter({
  lessons: [
    buildLesson({
      kanji: [
        buildHeadword({
          words: [buildChapterWord(), buildChapterWord({ word: "招く", reading: "まねく", meaning: "to invite" })],
          examples: [buildExample(), { word: "招く", sentence: "友人を食事に【招いた】。", meaning: "I invited a friend to dinner." }],
        }),
      ],
    }),
    buildLesson({
      title: "待つ",
      page: 21,
      kanji: [buildHeadword({ char: "待", kun: ["ま-つ"], on: ["タイ"], words: [buildChapterWord({ word: "待合室", reading: "まちあいしつ", meaning: "waiting room" })] })],
    }),
  ],
  otherKanji: [
    { char: "状", kun: [], on: ["ジョウ"] },
    { char: "合", kun: ["あ-う"], on: ["ゴウ"] },
    { char: "室", kun: [], on: ["シツ"] },
  ],
});

describe("chapterWords", () => {
  it("lists every word in the book's order, with its id, its headword and its lesson", () => {
    expect(chapterWords(CHAPTER).map(({ id, headword, lesson }) => [id, headword, lesson])).toEqual([
      [WORD_ID, "招", { title: "ギフト", page: 20 }],
      ["n2-c1-招く", "招", { title: "ギフト", page: 20 }],
      ["n2-c1-待合室", "待", { title: "待つ", page: 21 }],
    ]);
  });
});

describe("toFlashcards", () => {
  it("gives the words not learned yet in the book's order, each with its kanji's readings and its headword's other words", () => {
    const view = toFlashcards(CHAPTER, new Set([WORD_ID]), undefined, null);

    expect(view).toMatchObject({ level: "N2", chapter: 1, title: "生活-1", words: 3, learned: 1, quiz: null });
    expect(view.cards.map((card) => card.wordId)).toEqual(["n2-c1-招く", "n2-c1-待合室"]);
    expect(view.cards[1]).toEqual({
      wordId: "n2-c1-待合室",
      word: "待合室",
      reading: "まちあいしつ",
      meaning: "waiting room",
      learned: false,
      repeat: false,
      lesson: { title: "待つ", page: 21 },
      kanji: [
        { char: "待", kun: ["ま-つ"], on: ["タイ"], strokes: 8 },
        { char: "合", kun: ["あ-う"], on: ["ゴウ"], strokes: null },
        { char: "室", kun: [], on: ["シツ"], strokes: null },
      ],
      headword: "待",
      related: [],
      examples: [{ sentence: { before: "友人に結婚式の", word: "待合室", after: "を送った。" }, meaning: "A sentence with 待合室." }],
    });
    expect(view.cards[0]?.related).toEqual([{ word: "招待状", reading: "しょうたいじょう" }]);
  });

  it("shows a card's own sentence first, then its kanji's other words', three at most", () => {
    const words = ["招く", "招待", "招集", "手招き"].map((word) => buildChapterWord({ word, reading: "まねく" }));
    const many = buildKanjiChapter({ lessons: [buildLesson({ kanji: [buildHeadword({ words })] })], otherKanji: [{ char: "待", kun: [], on: [] }, { char: "集", kun: [], on: [] }, { char: "手", kun: [], on: [] }] });

    const card = toFlashcards(many, new Set(), undefined, ["n2-c1-招集"]).cards[0]!;

    expect(card.examples.map(({ sentence }) => sentence.word)).toEqual(["招集", "招く", "招待"]);
  });

  it("gives only the words asked for, a quiz's misses, learned or not", () => {
    const view = toFlashcards(CHAPTER, new Set([WORD_ID]), undefined, [WORD_ID, "n2-c1-ない"]);

    expect(view.cards.map((card) => [card.wordId, card.learned])).toEqual([[WORD_ID, true]]);
  });

  it("gives at most SESSION_SIZE cards", () => {
    const words = Array.from({ length: SESSION_SIZE + 5 }, (_, i) => buildChapterWord({ word: `招${"待".repeat(i + 1)}` }));
    const big = buildKanjiChapter({ lessons: [buildLesson({ kanji: [buildHeadword({ words })] })] });

    expect(toFlashcards(big, new Set(), undefined, null).cards).toHaveLength(SESSION_SIZE);
  });

  it("gives no cards once every word is learned, unless asked to review them", () => {
    const all = new Set(chapterWords(CHAPTER).map((word) => word.id));

    expect(toFlashcards(CHAPTER, all, undefined, null).cards).toEqual([]);
    expect(toFlashcards(CHAPTER, all, undefined, null, null, { review: true }).cards.map((card) => card.wordId).sort()).toEqual([...all].sort());
  });

  it("puts the words of the session just seen after the new ones, marked as repeats", () => {
    const view = toFlashcards(CHAPTER, new Set(), undefined, null, null, { seen: ["n2-c1-招く"] });

    expect(view.cards.map((card) => [card.wordId, card.repeat])).toEqual([
      [WORD_ID, false],
      ["n2-c1-待合室", false],
      ["n2-c1-招く", true],
    ]);
  });

  it("gives only a lesson's words when asked for one, counted by the lesson, with other words from the whole chapter", () => {
    const view = toFlashcards(CHAPTER, new Set(), undefined, null, { title: "待つ", page: 21 });

    expect(view).toMatchObject({ lesson: { title: "待つ", page: 21 }, nextLesson: null, words: 1, learned: 0 });
    expect(toFlashcards(CHAPTER, new Set(), undefined, null, { title: "ギフト", page: 20 }).nextLesson).toEqual({ title: "待つ", page: 21 });
    expect(view.cards.map((card) => card.word)).toEqual(["待合室"]);
  });

  it("gives the chapter's newest quiz", () => {
    expect(toFlashcards(CHAPTER, new Set(), { id: "20261031-aaaaaa", result: null }, null).quiz).toEqual({
      id: "20261031-aaaaaa",
      result: null,
    });
  });
});

describe("toPractice", () => {
  /** 贈 with 贈る and 寄贈 (read きぞう or きそう), and 届 with 届ける, each in its sentence. */
  const GIFTS = buildKanjiChapter({
    lessons: [
      buildLesson({
        kanji: [
          buildHeadword({
            char: "贈",
            words: [buildChapterWord({ word: "贈る", reading: "おくる", meaning: "to give" }), buildChapterWord({ word: "寄贈", reading: "きぞう", otherReadings: ["きそう"], meaning: "donation" })],
            examples: [
              { word: "贈る", sentence: "ペアのグラスを【贈った】。", meaning: "I gave a pair of glasses." },
              { word: "寄贈", sentence: "本を図書館に【寄贈】した。", meaning: "I donated books to the library." },
            ],
          }),
        ],
      }),
      buildLesson({ title: "配達", page: 21, kanji: [buildHeadword({ char: "届", words: [buildChapterWord({ word: "届ける", reading: "とどける", meaning: "to deliver" })] })] }),
    ],
    otherKanji: [{ char: "寄", kun: ["よ-る"], on: ["キ"] }],
  });

  it("gives the picker the chapter's lessons and kanji, each with how many words it has", () => {
    expect(toPractice(GIFTS, null)).toEqual({
      level: "N2",
      chapter: 1,
      title: "生活-1",
      lessons: [
        { title: "ギフト", page: 20, kanji: [{ char: "贈", words: 2 }] },
        { title: "配達", page: 21, kanji: [{ char: "届", words: 1 }] },
      ],
      size: SESSION_SIZE,
      test: null,
    });
  });

  it("asks 書き on each word of the kanji picked, in its sentence in hiragana, the answer as the sentence writes it", () => {
    const { test } = toPractice(GIFTS, { direction: "write", kanji: ["贈"], wordIds: [] });

    expect(test?.direction).toBe("write");
    expect(test?.questions.find((question) => question.word === "贈る")).toEqual({
      wordId: "n2-c1-贈る",
      word: "贈る",
      reading: "おくる",
      meaning: "to give",
      sentence: { before: "ペアのグラスを", word: "おくった", after: "。" },
      translation: "I gave a pair of glasses.",
      answers: ["贈った"],
      boxes: [
        { text: "贈", box: true },
        { text: "った", box: false },
      ],
    });
    expect(test?.questions.map((question) => question.word).sort()).toEqual(["寄贈", "贈る"]);
  });

  it("asks 読み in the sentence as written, any of the word's readings counting", () => {
    const question = toPractice(GIFTS, { direction: "read", kanji: ["贈"], wordIds: [] }).test?.questions.find(({ word }) => word === "寄贈");

    expect(question).toMatchObject({ sentence: { before: "本を図書館に", word: "寄贈", after: "した。" }, answers: ["きぞう", "きそう"] });
  });

  it("asks only the words of a round's misses, whatever their kanji", () => {
    const { test } = toPractice(GIFTS, { direction: "read", kanji: [], wordIds: ["n2-c1-届ける"] });

    expect(test?.questions.map((question) => [question.word, question.answers])).toEqual([["届ける", ["とどける"]]]);
  });
});

describe("toKanjiHome", () => {
  it("sums up each chapter and each of its lessons, with the chapter's newest quiz", () => {
    const latest = new Map([[1, { id: "20261031-aaaaaa", result: { score: 1, total: 2 } }]]);

    const home = toKanjiHome("N2", [CHAPTER, buildKanjiChapter({ chapter: 2 })], new Set([WORD_ID]), latest);

    expect(home).toEqual({
      level: "N2",
      chapters: [
        {
          chapter: 1,
          title: "生活-1",
          words: 3,
          learned: 1,
          lessons: [
            { title: "ギフト", page: 20, words: 2, learned: 1 },
            { title: "待つ", page: 21, words: 1, learned: 0 },
          ],
          quiz: { id: "20261031-aaaaaa", result: { score: 1, total: 2 } },
        },
        { chapter: 2, title: "生活-1", words: 1, learned: 0, lessons: [{ title: "ギフト", page: 20, words: 1, learned: 0 }], quiz: null },
      ],
    });
  });
});
