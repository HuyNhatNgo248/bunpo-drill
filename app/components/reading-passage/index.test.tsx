import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReadingRuns } from ".";

const RUNS = [
  { text: "仕事は、", underline: false, evidence: false },
  { text: "②そこ", underline: true, evidence: false },
  { text: "を基準にすれば", underline: false, evidence: false },
];

describe("ReadingRuns", () => {
  it("puts an underline's number before the line, not underlined, in a question", () => {
    const { container } = render(<p>{ReadingRuns({ runs: RUNS })}</p>);
    expect(container.textContent).toBe("仕事は、②そこを基準にすれば");
    const underlined = [...container.querySelectorAll(".underline")].map((node) => node.textContent);
    expect(underlined).toEqual(["そこ"]);
  });

  it("puts the number under the line in a passage", () => {
    const { container } = render(<p>{ReadingRuns({ runs: RUNS, numberBelow: true })}</p>);
    const below = container.querySelector("[aria-hidden]");
    expect(below?.textContent).toBe("②");
    expect(below?.className).toContain("top-full");
    expect(container.querySelector(".underline")?.textContent).toBe("②そ②こ");
  });

  it("leaves an underline without a number as it is", () => {
    const { container } = render(<p>{ReadingRuns({ runs: [{ text: "うれしいこと", underline: true, evidence: false }], numberBelow: true })}</p>);
    expect(container.querySelector("[aria-hidden]")).toBeNull();
    expect(container.querySelector(".underline")?.textContent).toBe("うれしいこと");
  });
});
