import { PASS_PERCENT } from "~/lib/sections";
import type { TestSummary } from "~/lib/views";

export type StatusFilter = "all" | "in-progress" | "not-taken" | "passed";

/** Whether `test` belongs under `filter`. "Passed" is from the pass line up, as the tiles colour it. */
export function matchesStatus(test: TestSummary, filter: StatusFilter): boolean {
  switch (filter) {
    case "in-progress":
      return !test.result && test.answered !== null;
    case "not-taken":
      return !test.result && test.answered === null;
    case "passed":
      return test.result !== null && test.result.percent >= PASS_PERCENT;
    default:
      return true;
  }
}
