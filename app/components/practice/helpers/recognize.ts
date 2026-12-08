import patternsUrl from "~/lib/kanji-canvas/ref-patterns.json?url";

/** A stroke as the pointer went: its points, in CSS pixels from the box's corner. */
export type Stroke = [number, number][];

/** The one name the strokes are read under; KanjiCanvas keys what it reads by a canvas id. */
const ID = "practice";

let loading: Promise<void> | undefined;
let loaded = false;
// The same strokes array is read once: the box shows the guess, then Check uses it.
const guesses = new WeakMap<Stroke[], string>();

/** Loads KanjiCanvas and its 1.5 MB of patterns, once per page; only a 書き test needs them. */
export function loadRecognizer(): Promise<void> {
  loading ??= Promise.all([import("~/lib/kanji-canvas/kanji-canvas.js"), fetch(patternsUrl).then((response) => response.json())])
    .then(([, patterns]) => {
      window.KanjiCanvas.refPatterns = patterns;
      loaded = true;
    })
    .catch((error: unknown) => {
      loading = undefined; // the next test tries again
      throw error;
    });
  return loading;
}

/**
 * KanjiCanvas's first guess for one kanji's `strokes`: what its recognize() runs, without drawing on a canvas of its own.
 * "" before it is loaded, for no strokes, or when no kanji has about that many strokes.
 */
export function firstGuess(strokes: Stroke[]): string {
  if (!loaded || strokes.length === 0) return "";
  const known = guesses.get(strokes);
  if (known !== undefined) return known;
  const canvas = window.KanjiCanvas;
  canvas[`recordedPattern_${ID}`] = strokes;
  const features = canvas.extractFeatures(canvas.momentNormalize(ID), 20);
  const guess = canvas.fineClassification(features, canvas.coarseClassification(features)).trim().split(/\s+/)[0] ?? "";
  guesses.set(strokes, guess);
  return guess;
}
