import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithCatalog } from "#tests/helpers/render";
import { KanjiBox } from "./KanjiBox";
import type { Stroke } from "./helpers/recognize";

function renderBox() {
  const onChange = vi.fn<(change: (strokes: Stroke[]) => Stroke[]) => void>();
  renderWithCatalog(<KanjiBox strokes={[]} onChange={onChange} ready={false} disabled={false} label="Kanji 1 of 1" />);
  const box = screen.getByRole("img", { name: "Kanji 1 of 1" });
  box.setPointerCapture = vi.fn();
  return { box, added: () => onChange.mock.calls.map(([change]) => change([])) };
}

describe("KanjiBox", () => {
  it("adds a stroke when the pointer goes up", () => {
    const { box, added } = renderBox();
    fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(box, { pointerId: 1, buttons: 0, clientX: 20, clientY: 20 });
    expect(added()).toEqual([[[[10, 10], [20, 20]]]]);
  });

  it("ends the stroke when the pen hovers with no pointerup, so hovering draws nothing", () => {
    const { box, added } = renderBox();
    fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 0, clientX: 90, clientY: 90 });
    fireEvent.pointerMove(box, { pointerId: 1, buttons: 0, clientX: 95, clientY: 95 });
    expect(added()).toEqual([[[[10, 10], [20, 20]]]]);
  });

  it("ends the stroke when the box loses the pointer", () => {
    const { box, added } = renderBox();
    fireEvent.pointerDown(box, { pointerId: 1, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.lostPointerCapture(box, { pointerId: 1 });
    expect(added()).toEqual([[[[10, 10]]]]);
  });
});
