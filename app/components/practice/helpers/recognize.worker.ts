import spec from "~/lib/kanji-model/model.json";
import { best, readModel, type KanjiModel, type ModelSpec, type Stroke } from "~/lib/kanji-model/net";

/**
 * The recognizer's own thread. Reading a box takes a moment (more on a phone), and on the page's thread the next
 * stroke wouldn't be drawn until it was done.
 */
let model: KanjiModel | undefined;

/** The answer to one message: model.bin's bytes load the model (""), a box's strokes get its first guess. */
export function reply(data: ArrayBuffer | Stroke[]): string {
  if (!Array.isArray(data)) {
    model = readModel(spec as ModelSpec, data);
    return "";
  }
  return model ? (best(model, data, 1)[0] ?? "") : "";
}

// Only in a worker: the tests run reply() in happy-dom's window, whose messages aren't for it.
if ("WorkerGlobalScope" in globalThis) onmessage = ({ data }: MessageEvent<ArrayBuffer | Stroke[]>) => postMessage(reply(data));
