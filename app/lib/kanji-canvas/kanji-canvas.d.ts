/** kanji-canvas.js sets window.KanjiCanvas when it loads. These are the parts of it the app calls. */
type Pattern = [number, number][][];

declare global {
  interface Window {
    KanjiCanvas: {
      /** [kanji, stroke count, features] for each kanji it knows: ref-patterns.json. */
      refPatterns: [string, number, Pattern][];
      momentNormalize(id: string): Pattern;
      extractFeatures(pattern: Pattern, interval: number): Pattern;
      coarseClassification(features: Pattern): [number, number][];
      /** The 10 best kanji, each followed by two spaces. */
      fineClassification(features: Pattern, candidates: [number, number][]): string;
      [recorded: `recordedPattern_${string}`]: Pattern;
    };
  }
}

export {};
