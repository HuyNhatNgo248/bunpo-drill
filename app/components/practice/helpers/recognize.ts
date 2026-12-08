import spec from "~/lib/kanji-model/model.json";
import weightsUrl from "~/lib/kanji-model/model.bin?url";
import { best, readModel, type KanjiModel, type ModelSpec, type Stroke } from "~/lib/kanji-model/net";

export type { Stroke };

let loading: Promise<void> | undefined;
let model: KanjiModel | undefined;
// The same strokes array is read once: the box shows the guess, then Check uses it.
const guesses = new WeakMap<Stroke[], string>();

/** Loads the recognizer's weights (about 4 MB), once per page; only a 書き test needs them. */
export function loadRecognizer(): Promise<void> {
  loading ??= fetch(weightsUrl)
    .then((response) => {
      if (!response.ok) throw new Error(`The recognizer's weights didn't load (${response.status}).`);
      return response.arrayBuffer();
    })
    .then((weights) => {
      model = readModel(spec as ModelSpec, weights);
    })
    .catch((error: unknown) => {
      loading = undefined; // the next test tries again
      throw error;
    });
  return loading;
}

/** The recognizer's first guess for one kanji's `strokes`; "" before it has loaded or for no strokes. */
export function firstGuess(strokes: Stroke[]): string {
  if (!model || strokes.length === 0) return "";
  const known = guesses.get(strokes);
  if (known !== undefined) return known;
  const [guess = ""] = best(model, strokes, 1);
  guesses.set(strokes, guess);
  return guess;
}
