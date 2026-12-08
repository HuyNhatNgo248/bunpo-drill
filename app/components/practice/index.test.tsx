import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildChapterWord, buildHeadword, buildKanjiChapter, buildLesson } from "#mocks/factories/kanji";
import { buildPracticeView } from "#mocks/factories/views";
import { recordingAction } from "#tests/helpers/actions";
import { renderRoute } from "#tests/helpers/render";
import { toPractice } from "~/lib/kanji-views.server";
import type { PracticeDirection } from "~/lib/views";
import { Practice } from ".";

const INVITE_ID = "n2-c1-招く";

/** 招 with 招待状 and 招く, and 待 with 待つ on the next page. */
const CHAPTER = buildKanjiChapter({
  lessons: [
    buildLesson({ kanji: [buildHeadword({ words: [buildChapterWord(), buildChapterWord({ word: "招く", reading: "まねく", meaning: "to invite" })] })] }),
    buildLesson({ title: "料理", page: 21, kanji: [buildHeadword({ char: "待", words: [buildChapterWord({ word: "待つ", reading: "まつ", meaning: "to wait" })] })] }),
  ],
});

/** A test on 招's words, 招待状 first and 招く second (the loader shuffles them). */
function testView(direction: PracticeDirection) {
  const view = toPractice(CHAPTER, { direction, kanji: ["招"], wordIds: [] });
  view.test!.questions.sort((a, b) => b.word.length - a.word.length);
  return view;
}

/** The test page, with the route action a round's misses reach. */
function renderTest(direction: PracticeDirection) {
  const { action, requests } = recordingAction();
  renderRoute(<Practice view={testView(direction)} />, { url: "/kanji/N2/1/practice", action });
  return requests;
}

/** Types `reading` in the field and checks it with Enter. */
async function answer(reading: string) {
  await userEvent.type(await screen.findByRole("textbox", { name: "Reading, in hiragana" }), `${reading}{Enter}`);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Practice", () => {
  it("asks each word in its sentence, checks the reading typed, and saves the round's misses at its end", async () => {
    const requests = renderTest("read");

    expect(await screen.findByText("招待状")).toBeInTheDocument();
    await answer("ショウタイジョウ");
    expect(screen.getByRole("status")).toHaveTextContent("Right");
    await userEvent.keyboard("{Enter}");

    await answer("しょうたい");
    expect(screen.getByRole("status")).toHaveTextContent("Not right");
    expect(screen.getByRole("status")).toHaveTextContent("You typed しょうたい");
    expect(screen.getByRole("status")).toHaveTextContent("Answer まねく");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByRole("heading", { name: "Round done" })).toBeInTheDocument();
    expect(screen.getByText("1 / 2 right")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retry the miss" })).toHaveAttribute("href", `/kanji/N2/1/practice?words=${encodeURIComponent(INVITE_ID)}&dir=read`);
    await waitFor(() => expect(requests).toEqual([{ method: "POST", path: "/kanji/N2/1/practice", body: { missed: [INVITE_ID] } }]));
  });

  it("counts a wrong answer as right when asked, and a Don't know as missed", async () => {
    const requests = renderTest("read");

    await answer("しょうだいじょう");
    await userEvent.click(screen.getByRole("button", { name: "Count it as right" }));
    expect(screen.getByRole("status")).toHaveTextContent("Counted as right");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await userEvent.click(await screen.findByRole("button", { name: "Don't know" }));
    expect(screen.getByRole("status")).toHaveTextContent("Missed");
    expect(screen.queryByRole("button", { name: "Count it as right" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("1 / 2 right")).toBeInTheDocument();
    await waitFor(() => expect(requests.map((request) => request.body)).toEqual([{ missed: [INVITE_ID] }]));
  });

  it("gives 書き a box per kanji with the kana printed between them, and checks only once every box is written", async () => {
    vi.stubGlobal("fetch", async () => new Response(readFileSync("app/lib/kanji-model/model.bin")));
    renderTest("write");

    expect(await screen.findByText("しょうたいじょう")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /^Kanji \d of 3$/ })).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Don't know" }));
    expect(screen.getByRole("status")).toHaveTextContent("招待状");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("まねく")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /^Kanji \d of 1$/ })).toHaveLength(1);
    expect(screen.getByText("く")).toBeInTheDocument();
  });

  it("starts a test on the kanji picked, by page or one by one, in the direction picked", async () => {
    renderRoute(<Practice view={toPractice(CHAPTER, null)} />, { url: "/kanji/N2/1/practice" });

    expect(await screen.findByRole("button", { name: "Start" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "招" }));
    await userEvent.click(screen.getByRole("button", { name: /読み/ }));
    expect(screen.getByText("1 kanji · 2 questions")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start" })).toHaveAttribute("href", `/kanji/N2/1/practice?kanji=${encodeURIComponent("招")}&dir=read`);

    await userEvent.click(screen.getAllByRole("button", { name: "Whole page" })[1]!);
    expect(screen.getByText("2 kanji · 3 questions")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Whole chapter" }));
    expect(screen.getByText("0 kanji · 0 questions")).toBeInTheDocument();
  });

  it("names the chapter on its picker", async () => {
    renderRoute(<Practice view={buildPracticeView()} />, { url: "/kanji/N2/1/practice" });

    expect(await screen.findByRole("heading", { name: /書き・読み/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "招" })).toHaveAttribute("aria-pressed", "false");
  });
});
