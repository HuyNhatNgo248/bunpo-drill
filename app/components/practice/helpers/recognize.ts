import weightsUrl from "~/lib/kanji-model/model.bin?url";
import type { Stroke } from "~/lib/kanji-model/net";

export type { Stroke };

let worker: Worker | undefined;
let loading: Promise<void> | undefined;
/** Who waits for each of the worker's answers: it answers its messages in the order they came. */
const waiting: { resolve: (answer: string) => void; reject: (error: Error) => void }[] = [];
// The same strokes array is read once: the box shows the guess, then Check uses it.
const guesses = new WeakMap<Stroke[], Promise<string>>();

/** Sends `message` to recognize.worker.ts, started on first use, and waits for its answer. */
function ask(message: ArrayBuffer | Stroke[]): Promise<string> {
  if (!worker) {
    const started = new Worker(new URL("./recognize.worker.ts", import.meta.url), { type: "module" });
    started.onmessage = ({ data }: MessageEvent<string>) => waiting.shift()?.resolve(data);
    // Its file didn't load or a message threw: answers no longer match their messages, so everyone waiting gets the
    // error, and the next load starts a new worker.
    started.onerror = (event) => {
      started.terminate();
      worker = undefined;
      loading = undefined;
      for (const each of waiting.splice(0)) each.reject(new Error(event.message || "The handwriting reader stopped."));
    };
    worker = started;
  }
  return new Promise((resolve, reject) => {
    waiting.push({ resolve, reject });
    worker!.postMessage(message);
  });
}

/** Loads the recognizer's weights (about 4 MB) into its worker, once per page; only a 書き test needs them. */
export function loadRecognizer(): Promise<void> {
  loading ??= fetch(weightsUrl)
    .then((response) => {
      if (!response.ok) throw new Error(`The recognizer's weights didn't load (${response.status}).`);
      return response.arrayBuffer();
    })
    .then(async (weights) => {
      await ask(weights);
    })
    .catch((error: unknown) => {
      loading = undefined; // the next test tries again
      throw error;
    });
  return loading;
}

/** The recognizer's first guess for one kanji's `strokes`; "" without loadRecognizer() or for no strokes. */
export function firstGuess(strokes: Stroke[]): Promise<string> {
  if (!loading || strokes.length === 0) return Promise.resolve("");
  let guess = guesses.get(strokes);
  if (!guess) {
    guess = ask(strokes).catch(() => "");
    guesses.set(strokes, guess);
  }
  return guess;
}
