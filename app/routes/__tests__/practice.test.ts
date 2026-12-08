import { beforeEach, describe, expect, it } from "vitest";
import { buildChapterWord, buildHeadword, buildKanjiChapter, buildLesson, WORD_ID } from "#mocks/factories/kanji";
import { resetDatabase } from "#tests/helpers/db";
import { metaArgs, routeArgs } from "#tests/helpers/route";
import { ensureUser, signedInRequest } from "#tests/helpers/session";
import { thrownBy } from "#tests/helpers/thrown";
import { learnedIds, markLearned, saveChapter } from "~/lib/kanji.server";
import { action, loader, meta, shouldRevalidate } from "../practice";

/** The signed-in user, whose learned marks the action takes back. */
const USER_ID = 1;

const INVITE_ID = "n2-c1-招く";

/** 1章 with 招待状 and 招く under 招, and 待つ under 待 on the next page. */
const CHAPTER = buildKanjiChapter({
  lessons: [
    buildLesson({ kanji: [buildHeadword({ words: [buildChapterWord(), buildChapterWord({ word: "招く", reading: "まねく", meaning: "to invite" })] })] }),
    buildLesson({ title: "料理", page: 21, kanji: [buildHeadword({ char: "待", words: [buildChapterWord({ word: "待つ", reading: "まつ", meaning: "to wait" })] })] }),
  ],
});

const practiceUrl = (search = "", chapter = "1") => `https://bunpo.test/kanji/N2/${chapter}/practice${search}`;

/** Runs the loader for chapter 1's page with `search`. */
const load = async (search?: string, chapter = "1") =>
  loader(routeArgs<Parameters<typeof loader>[0]>(await signedInRequest(USER_ID, practiceUrl(search, chapter)), { level: "N2", chapter }));

/** Sends a round's misses the way the page does: JSON. */
async function send(body: string) {
  const request = await signedInRequest(USER_ID, practiceUrl(), { method: "POST", headers: { "Content-Type": "application/json" }, body });
  return action(routeArgs<Parameters<typeof action>[0]>(request, { level: "N2", chapter: "1" }));
}

beforeEach(async () => {
  await resetDatabase();
  await ensureUser(USER_ID);
  await saveChapter(CHAPTER);
});

describe("practice loader", () => {
  it("gives the picker without a test", async () => {
    const { practice } = await load();

    expect(practice).toMatchObject({ level: "N2", chapter: 1, test: null });
    expect(practice.lessons.map((lesson) => lesson.kanji)).toEqual([[{ char: "招", words: 2 }], [{ char: "待", words: 1 }]]);
  });

  it("gives a test on the words of ?kanji= in ?dir=, or on ?words= only", async () => {
    const write = await load(`?kanji=${encodeURIComponent("招,待")}&dir=write`);
    const retry = await load(`?words=${encodeURIComponent(INVITE_ID)}&dir=read`);

    expect(write.practice.test?.direction).toBe("write");
    expect(write.practice.test?.questions.map((question) => question.word).sort()).toEqual(["招く", "招待状", "待つ"].sort());
    expect(retry.practice.test).toMatchObject({ direction: "read", questions: [{ wordId: INVITE_ID, answers: ["まねく"] }] });
  });

  it("shows the picker without a direction, and goes back to it for a test with no question", async () => {
    expect((await load(`?kanji=${encodeURIComponent("招")}`)).practice.test).toBeNull();

    const response = await thrownBy(() => load(`?kanji=${encodeURIComponent("贈")}&dir=read`));
    expect(response).toBeInstanceOf(Response);
    expect((response as Response).headers.get("Location")).toBe("/kanji/N2/1/practice");
  });

  it("throws a 404 for a chapter that is not saved", async () => {
    expect(await thrownBy(() => load("", "2"))).toMatchObject({ data: "Chapter not found", init: { status: 404 } });
  });
});

describe("practice action", () => {
  it("takes the learned mark off a round's misses", async () => {
    await markLearned(USER_ID, WORD_ID);
    await markLearned(USER_ID, INVITE_ID);

    expect(await send(JSON.stringify({ missed: [WORD_ID] }))).toEqual({ unlearned: [WORD_ID] });
    expect(await learnedIds(USER_ID)).toEqual(new Set([INVITE_ID]));
  });

  it("answers 400 for a body that is not words of the chapter, and changes nothing", async () => {
    await markLearned(USER_ID, WORD_ID);

    for (const body of ["not json", JSON.stringify({ missed: [] }), JSON.stringify({ missed: [WORD_ID, "n2-c2-招待状"] })]) {
      expect(await send(body)).toMatchObject({ init: { status: 400 } });
    }
    expect(await learnedIds(USER_ID)).toEqual(new Set([WORD_ID]));
  });
});

describe("practice shouldRevalidate", () => {
  it("keeps the shuffled questions after a round's misses are saved, and loads them again on a visit", () => {
    const args = (formMethod?: "POST") => ({ formMethod, defaultShouldRevalidate: true }) as Parameters<typeof shouldRevalidate>[0];

    expect([shouldRevalidate(args("POST")), shouldRevalidate(args())]).toEqual([false, true]);
  });
});

describe("practice meta", () => {
  it("names the page after the chapter", () => {
    expect(meta(metaArgs<Parameters<typeof meta>[0]>({ loaderData: { practice: { title: "生活-1" } } }))).toEqual([
      { title: "生活 ① · Writing and reading · 文法ドリル" },
    ]);
  });
});
