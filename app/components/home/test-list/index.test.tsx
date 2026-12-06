import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { buildTestSummary } from "#mocks/factories/views";
import { renderRoute } from "#tests/helpers/render";
import type { TestSummary } from "~/lib/views";
import { TestList } from ".";

const NOT_TAKEN = buildTestSummary({ id: "20261027-aaaaaa", title: "第1週 1日目", weeks: [1] });

const TAKEN = buildTestSummary({ id: "20261027-bbbbbb", title: "第1週 3日目", weeks: [1], result: { score: 1, total: 3, percent: 33 } });

const renderList = (tests: TestSummary[], url = "/") => renderRoute(<TestList tests={tests} />, { url });

/** Test `number` of the 総合 series, taken (with `score` of 90) or not. */
const ofSeries = (number: number, score?: number) =>
  buildTestSummary({
    id: `20261124-00000${number}`,
    title: `第1〜8週 総合 ${number}`,
    questionCount: 90,
    weeks: [1, 2, 3, 4, 5, 6, 7, 8],
    result: score === undefined ? null : { score, total: 90, percent: Math.round((score / 90) * 100) },
  });

describe("TestList", () => {
  it("lists every test under 総合, with no weeks to pick from", async () => {
    renderList([ofSeries(1, 85), ofSeries(2)]);

    expect(await screen.findByRole("heading", { level: 2, name: "総合" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Weeks" })).toBeNull();
    expect(screen.getByRole("link", { name: "第1〜8週 総合 1 85 / 90" })).toHaveAttribute("href", "/tests/20261124-000001/results");
  });

  it("shows how many tests are taken, their average and the best score", async () => {
    renderList([NOT_TAKEN, TAKEN, { ...TAKEN, id: "20261027-dddddd", result: { score: 3, total: 3, percent: 100 } }]);

    await screen.findByRole("heading", { level: 2, name: "総合" });
    expect(screen.getAllByRole("definition").map((figure) => figure.textContent)).toEqual(["2 / 3", "67%", "3 / 3"]);
  });

  it("shows dashes for the average and best before any test is taken", async () => {
    renderList([NOT_TAKEN]);

    await screen.findByRole("heading", { level: 2, name: "総合" });
    expect(screen.getAllByRole("definition").map((figure) => figure.textContent)).toEqual(["0 / 1", "—", "—"]);
  });

  it("puts the test under way up, to continue", async () => {
    const left = { ...ofSeries(2), answered: 1 };
    renderList([ofSeries(1, 85), left, ofSeries(3)]);

    const next = within(await screen.findByRole("region", { name: "In progress" }));
    expect(next.getByRole("link", { name: "第1〜8週 総合 2" })).toHaveAttribute("href", `/tests/${left.id}`);
    expect(next.getByText("Continue")).toBeInTheDocument();
  });

  it("else puts up the first test not taken, in the order the page shows them", async () => {
    renderList([NOT_TAKEN, ofSeries(1, 85), ofSeries(2)]);

    const next = within(await screen.findByRole("region", { name: "Next test" }));
    expect(next.getByRole("link", { name: "第1〜8週 総合 2" })).toHaveAttribute("href", "/tests/20261124-000002");
    expect(next.getByText("Start")).toBeInTheDocument();
  });

  it("has no test to take next once every test is taken", async () => {
    renderList([TAKEN]);

    await screen.findByRole("heading", { level: 2, name: "総合" });
    expect(screen.queryByRole("region", { name: /^(Next test|In progress)$/ })).toBeNull();
  });

  it("shows a series as numbered tiles with their scores and how many are taken, ", async () => {
    renderList([ofSeries(2), ofSeries(1, 85), ofSeries(3, 60)]);

    const board = within(await screen.findByRole("region", { name: "第1〜8週 総合 2 / 3" }));
    const tiles = board.getAllByRole("link");
    expect(tiles.map((tile) => tile.textContent)).toEqual(["185/90", "2", "360/90"]);
    expect(tiles.map((tile) => tile.getAttribute("aria-label"))).toEqual([
      "第1〜8週 総合 1 85 / 90",
      "第1〜8週 総合 2 Not taken",
      "第1〜8週 総合 3 60 / 90",
    ]);
    expect(tiles[0]).toHaveAttribute("href", "/tests/20261124-000001/results");
  });

  it("says how far a test in progress got, to continue it", async () => {
    renderList([ofSeries(1), { ...ofSeries(2), answered: 1 }]);

    const tile = await screen.findByRole("link", { name: "第1〜8週 総合 2 1 / 90 answered" });
    expect(tile).toHaveAttribute("href", "/tests/20261124-000002");
  });
});
