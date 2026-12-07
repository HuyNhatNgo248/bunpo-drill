import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { recordingAction } from "#tests/helpers/actions";
import { renderRoute } from "#tests/helpers/render";
import type { ReadingGroup, ReadingHomeView } from "~/lib/views";
import { ReadingHome } from ".";

const EMPTY = ([[1, "reading-short"], [2, "reading-mid"], [4, "reading-integrated"], [5, "reading-claim"], [6, "reading-info"]] as const).map(
  ([value, type]): ReadingGroup => ({ value, type, sets: [], missed: [], pace: null }),
);

/** 総合 with one set taken, one started and one not; a 短文 set, which the page leaves out. */
const HOME: ReadingHomeView = {
  level: "N2",
  groups: [
    {
      ...EMPTY[0]!,
      sets: [{ id: "20261106-dddddd", title: "短文 1", questionCount: 2, targetSeconds: 240, answered: null, result: null, seconds: null }],
    },
    ...EMPTY.slice(1),
    {
      value: 7,
      type: "mixed",
      sets: [
        { id: "20261106-aaaaaa", title: "総合 1", questionCount: 20, targetSeconds: 1800, answered: null, result: { score: 15, total: 20 }, seconds: 1700 },
        { id: "20261106-bbbbbb", title: "総合 2", questionCount: 20, targetSeconds: 1800, answered: 6, result: null, seconds: null },
        { id: "20261106-cccccc", title: "総合 3", questionCount: 20, targetSeconds: 1800, answered: null, result: null, seconds: null },
      ],
      missed: [],
      pace: null,
    },
  ],
};

describe("ReadingHome", () => {
  it("shows only the 総合 sets, as cards opening their quiz or results", async () => {
    renderRoute(<ReadingHome home={HOME} />, { url: "/reading?level=N2" });

    expect(await screen.findByRole("heading", { level: 2, name: "総合" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Reading types" })).toBeNull();
    expect(screen.queryByText("短文 1")).toBeNull();
    expect(screen.getAllByRole("definition").map((figure) => figure.textContent)).toEqual(["1 / 3", "75%Under the pass line", "15 / 20"]);
    expect(screen.getByRole("link", { name: "総合 1 15 / 20" })).toHaveAttribute("href", "/tests/20261106-aaaaaa/results");
    expect(screen.getByRole("link", { name: "総合 2 6 / 20 answered" })).toHaveAttribute("href", "/tests/20261106-bbbbbb");
    expect(screen.getByRole("link", { name: "総合 3 Not taken" })).toHaveTextContent("Start");
  });

  it("says how to make a set for a level with no 総合 set", async () => {
    renderRoute(<ReadingHome home={{ level: "N2", groups: [...EMPTY, { ...HOME.groups.at(-1)!, sets: [] }] }} />, { url: "/reading" });

    expect(await screen.findByText("No N2 reading sets yet")).toBeInTheDocument();
  });
});

describe("ReadingHome for the admin", () => {
  /** The page as the admin sees it, with the API route its menu's fetchers reach. */
  function renderAsAdmin() {
    const { action, requests } = recordingAction();
    renderRoute(<ReadingHome home={HOME} isAdmin />, { url: "/reading?level=N2", routes: [{ path: "/api/tests/:id", action }] });
    return requests;
  }

  it("renames a set from its right-click menu", async () => {
    const requests = renderAsAdmin();

    await userEvent.pointer({ keys: "[MouseRight]", target: await screen.findByRole("link", { name: "総合 3 Not taken" }) });
    await userEvent.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const name = within(screen.getByRole("dialog", { name: "Rename the test" })).getByRole("textbox", { name: "Test name" });
    await userEvent.clear(name);
    await userEvent.type(name, "総合 3 改");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(requests).toEqual([{ method: "PATCH", path: "/api/tests/20261106-cccccc", body: { title: "総合 3 改" } }]));
  });

  it("deletes a set from its right-click menu, after asking", async () => {
    const requests = renderAsAdmin();

    await userEvent.pointer({ keys: "[MouseRight]", target: await screen.findByRole("link", { name: "総合 1 15 / 20" }) });
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(requests).toEqual([{ method: "DELETE", path: "/api/tests/20261106-aaaaaa", body: null }]));
  });

  it("gives no menu to anyone else", async () => {
    renderRoute(<ReadingHome home={HOME} />, { url: "/reading?level=N2" });

    await userEvent.pointer({ keys: "[MouseRight]", target: await screen.findByRole("link", { name: "総合 3 Not taken" }) });

    expect(screen.queryByRole("menuitem", { name: "Rename" })).toBeNull();
  });
});
