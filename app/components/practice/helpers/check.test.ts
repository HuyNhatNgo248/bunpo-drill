import { describe, expect, it } from "vitest";
import { isRightReading, normalizeReading, readAs } from "./check";

describe("normalizeReading", () => {
  it("reads katakana, half-width kana and spaces the same as hiragana, and drops a final 。", () => {
    expect([" テンショク　ちゅう。", "ﾃﾝｼｮｸちゅう", "てんしょくちゅう"].map(normalizeReading)).toEqual(["てんしょくちゅう", "てんしょくちゅう", "てんしょくちゅう"]);
  });
});

describe("isRightReading", () => {
  it("accepts any of the word's readings, and nothing else", () => {
    expect(["きぞう", "キソウ", "きそ", ""].map((typed) => isRightReading(typed, ["きぞう", "きそう"]))).toEqual([true, true, false, false]);
  });
});

describe("readAs", () => {
  const boxes = [
    { text: "気", box: true },
    { text: "を", box: false },
    { text: "配", box: true },
    { text: "って", box: false },
  ];

  it("puts each box's guess in its place, the kana as printed, and ？ where it read nothing", () => {
    expect([readAs(boxes, ["気", "配"]), readAs(boxes, ["気", ""])]).toEqual(["気を配って", "気を？って"]);
  });
});
