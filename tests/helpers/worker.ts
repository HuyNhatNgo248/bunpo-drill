import { readFileSync } from "node:fs";
import { vi } from "vitest";
import { reply } from "~/components/practice/helpers/recognize.worker";

/** recognize.ts's worker, run in the test's own thread: happy-dom has no Worker. */
class RecognizerWorker {
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;

  postMessage(data: Parameters<typeof reply>[0]) {
    // A worker answers later, never during postMessage.
    setTimeout(() => {
      try {
        this.onmessage?.({ data: reply(data) });
      } catch (error) {
        this.onerror?.({ message: String(error) });
      }
    });
  }

  terminate() {}
}

/**
 * Lets the 書き test load the real recognizer: the weights come from model.bin on disk, and they are read in this thread.
 * Undo it with `vi.unstubAllGlobals()`.
 */
export function stubRecognizer() {
  vi.stubGlobal("Worker", RecognizerWorker);
  vi.stubGlobal("fetch", async () => new Response(readFileSync("app/lib/kanji-model/model.bin")));
}
