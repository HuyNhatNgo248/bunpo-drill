import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
// KanjiVG's strokes (https://kanjivg.tagaini.net/, by Ulrich Apel, CC BY-SA 3.0), in its 109-unit square.
import kanjivg from "#mocks/kanjivg-strokes.json";
import { firstGuess, loadRecognizer, type Stroke } from "./recognize";

const weights = readFileSync("app/lib/kanji-model/model.bin");

/** A kanji drawn the way a box records it: in pixels of a 112-pixel box, away from its corner. */
function drawn(char: keyof typeof kanjivg): Stroke[] {
  return (kanjivg[char] as Stroke[]).map((stroke) => stroke.map(([x, y]) => [x * 0.9 + 6, y * 0.9 + 9] as [number, number]));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("firstGuess", () => {
  it("reads nothing before the weights are loaded", () => {
    expect(firstGuess(drawn("贈"))).toBe("");
  });

  it("reads kanji written at a box's size, look-alikes apart", async () => {
    vi.stubGlobal("fetch", async () => new Response(weights));
    await loadRecognizer();

    expect((["贈", "職", "識", "一"] as const).map((char) => firstGuess(drawn(char)))).toEqual(["贈", "職", "識", "一"]);
    expect(firstGuess([])).toBe("");
  });
});
