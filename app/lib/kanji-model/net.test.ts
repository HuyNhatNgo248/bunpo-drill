import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import golden from "./golden.json";
import spec from "./model.json";
import { readModel, scores, toImage, type ModelSpec, type Stroke } from "./net";

const file = readFileSync(new URL("./model.bin", import.meta.url));
const bin = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
const model = readModel(spec as ModelSpec, bin);

describe("toImage", () => {
  it("draws strokes as synth.py drew them for training, so the model sees what it learned on", () => {
    const image = toImage(golden.draw.strokes as Stroke[], model.size, model.margin);
    const off = Array.from(image, (value, i) => Math.abs(value - golden.draw.image[i]! / 255));
    expect(off.reduce((a, b) => a + b) / off.length).toBeLessThan(0.01);
    expect(Math.max(...off)).toBeLessThan(0.5);
  });

  it("draws nothing for no strokes, and 一 across the middle whatever size it was written", () => {
    expect(toImage([], 48, 2).every((value) => value === 0)).toBe(true);
    for (const stroke of [[[10, 50], [90, 52]], [[300, 900], [340, 901]]] as Stroke[]) {
      const image = toImage([stroke], 48, 2);
      const inked = [...image.keys()].filter((i) => image[i]! > 0.5);
      expect(Math.min(...inked.map((i) => i % 48))).toBeLessThanOrEqual(3);
      expect(Math.max(...inked.map((i) => i % 48))).toBeGreaterThanOrEqual(44);
      expect(inked.every((i) => Math.abs(Math.floor(i / 48) - 23.5) <= 3)).toBe(true);
    }
  });
});

describe("scores", () => {
  it("reads images as export.py's numpy run of the same int8 model does", () => {
    golden.images.forEach((pixels, n) => {
      const all = scores(model, Float32Array.from(pixels, (value) => value / 255));
      const top = [...all.keys()].sort((a, b) => all[b]! - all[a]!).slice(0, 5);
      expect(top).toEqual(golden.top[n]);
      golden.scores[n]!.forEach((score, i) => expect(all[top[i]!]).toBeCloseTo(score, 2));
    });
  });

  it("refuses weights that don't fit the layers", () => {
    expect(() => readModel(spec as ModelSpec, bin.slice(1))).toThrow(/model.bin has/);
  });
});
