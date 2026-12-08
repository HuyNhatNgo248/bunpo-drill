import { toHiragana } from "~/lib/utils";
import type { PracticeQuestion } from "~/lib/views";

/**
 * A reading as 読み compares it: NFKC (full-width letters, half-width kana and spaces made plain), katakana as hiragana,
 * without spaces or a final 。.
 *
 * @example
 * normalizeReading(" テンショク　ちゅう。"); // -> "てんしょくちゅう"
 */
export const normalizeReading = (text: string) =>
  toHiragana(text.normalize("NFKC"))
    .replace(/\s/g, "")
    .replace(/。$/, "");

/** Whether a typed reading is one of the question's readings. */
export const isRightReading = (typed: string, answers: string[]) =>
  answers.some((answer) => normalizeReading(answer) === normalizeReading(typed));

/**
 * What 書き read: the written word with each box's first guess in its place, ？ for a box it read nothing in. Right when it
 * is the word itself.
 *
 * @example
 * readAs([{ text: "贈", box: true }, { text: "った", box: false }], ["増"]); // -> "増った"
 */
export function readAs(boxes: PracticeQuestion["boxes"], guesses: string[]): string {
  let box = 0;
  return boxes.map((part) => (part.box ? guesses[box++] || "？" : part.text)).join("");
}
