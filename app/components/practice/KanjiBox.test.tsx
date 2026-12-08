import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithCatalog } from "#tests/helpers/render";
import { KanjiBox } from "./KanjiBox";
import type { Stroke } from "./helpers/recognize";

/** The box with `strokes` written; `changes()` gives the strokes after each change it asked for. */
function renderBox(strokes: Stroke[] = []) {
  const onChange = vi.fn<(change: (strokes: Stroke[]) => Stroke[]) => void>();
  const { rerender } = renderWithCatalog(<KanjiBox strokes={strokes} onChange={onChange} disabled={false} label="Kanji 1 of 1" />);
  const box = screen.getByRole("img", { name: "Kanji 1 of 1" });
  box.setPointerCapture = vi.fn();
  return {
    box,
    changes: () => onChange.mock.calls.map(([change]) => change(strokes)),
    /** The box again, now with `next` written. */
    rewrite: (next: Stroke[]) => rerender(<KanjiBox strokes={next} onChange={onChange} disabled={false} label="Kanji 1 of 1" />),
  };
}

const TOP: Stroke = [[10, 10], [90, 10]];
const BOTTOM: Stroke = [[10, 80], [90, 80]];

describe("KanjiBox", () => {
  it("adds a stroke when the pointer goes up", () => {
    const { box, changes } = renderBox();
    fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(box, { pointerId: 1, buttons: 0, clientX: 20, clientY: 20 });
    expect(changes()).toEqual([[[[10, 10], [20, 20]]]]);
  });

  it("ends the stroke when the pen hovers with no pointerup, so hovering draws nothing", () => {
    const { box, changes } = renderBox();
    fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 0, clientX: 90, clientY: 90 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 0, clientX: 95, clientY: 95 });
    expect(changes()).toEqual([[[[10, 10], [20, 20]]]]);
  });

  it("ends the stroke when the box loses the pointer", () => {
    const { box, changes } = renderBox();
    fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.lostPointerCapture(box, { pointerId: 1 });
    expect(changes()).toEqual([[[[10, 10]]]]);
  });

  it("erases the strokes the pen touches with its side button held, and draws none", () => {
    const { box, changes } = renderBox([TOP, BOTTOM]);
    fireEvent.pointerDown(box, { pointerId: 1, buttons: 2, clientX: 50, clientY: 45 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 2, clientX: 50, clientY: 13 });
    fireEvent.pointerUp(box, { pointerId: 1, buttons: 0, clientX: 50, clientY: 13 });
    expect(changes()).toEqual([[BOTTOM]]);
  });

  it("erases what a finger or pen touches while the Eraser is on, and turns it off once the box is empty", async () => {
    const { box, changes, rewrite } = renderBox([TOP, BOTTOM]);
    const eraser = screen.getByRole("button", { name: "Eraser, Kanji 1 of 1" });
    await userEvent.click(eraser);
    expect(eraser).toHaveAttribute("aria-pressed", "true");

    fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: 50, clientY: 12 });
    fireEvent.pointerUp(box, { pointerId: 1, buttons: 0, clientX: 50, clientY: 12 });
    expect(changes()).toEqual([[BOTTOM]]);

    rewrite([]);
    expect(eraser).toHaveAttribute("aria-pressed", "false");
  });

  it("drops the stroke being drawn when the side button is pressed mid-stroke, then erases", () => {
    const { box, changes } = renderBox([TOP, BOTTOM]);
    fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: 50, clientY: 45 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 3, clientX: 50, clientY: 78 });
    fireEvent.pointerUp(box, { pointerId: 1, buttons: 0, clientX: 50, clientY: 78 });
    expect(changes()).toEqual([[TOP]]);
  });
});
