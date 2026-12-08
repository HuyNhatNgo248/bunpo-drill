import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
// KanjiVG's strokes (https://kanjivg.tagaini.net/, by Ulrich Apel, CC BY-SA 3.0).
import kanjivg from "#mocks/kanjivg-strokes.json";
import { buildChapterWord, buildHeadword, buildKanjiChapter, buildLesson } from "#mocks/factories/kanji";
import { buildPracticeView } from "#mocks/factories/views";
import { recordingAction } from "#tests/helpers/actions";
import { renderRoute } from "#tests/helpers/render";
import { stubRecognizer } from "#tests/helpers/worker";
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

  it("counts a Don't know as missed", async () => {
    const requests = renderTest("read");

    await answer("ショウタイジョウ");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await userEvent.click(await screen.findByRole("button", { name: "Don't know" }));
    expect(screen.getByRole("status")).toHaveTextContent("Missed");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("1 / 2 right")).toBeInTheDocument();
    await waitFor(() => expect(requests.map((request) => request.body)).toEqual([{ missed: [INVITE_ID] }]));
  });

  it("gives 書き a box per kanji with the kana printed between them, and checks only once every box is written", async () => {
    stubRecognizer();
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

  it("reads the boxes when Check is pressed, and nothing before", async () => {
    stubRecognizer();
    renderTest("write");
    await userEvent.click(await screen.findByRole("button", { name: "Don't know" }));
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    const box = await screen.findByRole("img", { name: "Kanji 1 of 1" });
    box.setPointerCapture = vi.fn();
    for (const [first, ...rest] of kanjivg["招"] as [number, number][][]) {
      fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: first![0], clientY: first![1] });
      for (const [x, y] of rest) fireEvent.pointerMove(box, { pointerId: 1, buttons: 1, clientX: x, clientY: y });
      fireEvent.pointerUp(box, { pointerId: 1, buttons: 0 });
    }
    expect(screen.queryByText("招")).toBeNull();

    const check = screen.getByRole("button", { name: "Check" });
    await waitFor(() => expect(check).toBeEnabled());
    await userEvent.click(check);
    expect(await screen.findByRole("status")).toHaveTextContent("It read 招く");
    expect(screen.getByRole("status")).not.toHaveTextContent("Not right");
  });

  it("asks every word picked in one round, however many there are", async () => {
    const words = Array.from({ length: 25 }, (_, i) => buildChapterWord({ word: `招${"待".repeat(i + 1)}` }));
    const big = buildKanjiChapter({ lessons: [buildLesson({ kanji: [buildHeadword({ words })] })] });
    renderRoute(<Practice view={toPractice(big, { direction: "read", kanji: ["招"], wordIds: [] })} />, { url: "/kanji/N2/1/practice" });

    expect(await screen.findByText("Answered 0 / 25")).toBeInTheDocument();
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
