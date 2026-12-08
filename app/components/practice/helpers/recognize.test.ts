import { afterEach, describe, expect, it, vi } from "vitest";
import patterns from "~/lib/kanji-canvas/ref-patterns.json";
import { firstGuess, loadRecognizer, type Stroke } from "./recognize";

/** A kanji's reference pattern drawn the way a box records it: shrunk into a box 112 pixels wide, away from its corner. */
function drawn(char: string): Stroke[] {
  const [, , strokes] = (patterns as [string, number, Stroke[]][]).find(([each]) => each === char)!;
  return strokes.map((stroke) => stroke.map(([x, y]) => [x * 0.4 + 6, y * 0.4 + 9] as [number, number]));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("firstGuess", () => {
  it("reads nothing before the patterns are loaded", () => {
    expect(firstGuess(drawn("贈"))).toBe("");
  });

  it("reads a kanji written at a box's size, KanjiCanvas's internals working as recognize() runs them", async () => {
    vi.stubGlobal("fetch", async () => ({ json: async () => patterns }));
    await loadRecognizer();

    expect(["贈", "職", "識", "妓", "一"].map((char) => firstGuess(drawn(char)))).toEqual(["贈", "職", "識", "妓", "一"]);
    expect(firstGuess([])).toBe("");
  });
});
