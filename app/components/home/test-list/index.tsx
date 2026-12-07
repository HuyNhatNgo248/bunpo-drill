import { useState } from "react";
import { InfoLink } from "~/components/info/InfoLink";
import { Figures } from "./Figures";
import { seriesList } from "./helpers/seriesList";
import type { Attempt, StatusFilter } from "./helpers/testStatus";
import { SeriesBoard } from "./SeriesBoard";
import { TestFilter } from "./TestFilter";

/**
 * A level's `tests` (at least one) under 総合, mock tests on the grammar notes or reading sets: how they went, then pills to narrow them
 * by status, over each series (tests named alike but for a number) as a board of cards; the reading sets,
 * all 総合, are one board. The server sends the tests in order.
 */
export function TestList({ tests, subject = "grammar", isAdmin = false }: { tests: Attempt[]; subject?: "grammar" | "reading"; isAdmin?: boolean }) {
  const [filter, setFilter] = useState<StatusFilter>("all");
  const series = subject === "reading" ? [{ name: "総合", tests: tests.map((test, number) => ({ test, number })) }] : seriesList(tests).series;
  const shown = series.flatMap((one) => one.tests.map(({ test }) => test));

  return (
    <section aria-labelledby="tests-heading" className="flex min-w-0 flex-col gap-6">
      {/* The tab already says where we are; the heading stays for screen readers. */}
      <h2 id="tests-heading" className="sr-only">
        総合
      </h2>
      <Figures tests={tests} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TestFilter tests={shown} value={filter} onChange={setFilter} />
        <InfoLink subject={subject} />
      </div>
      {series.map((one) => (
        <SeriesBoard key={one.name} series={one} filter={filter} isAdmin={isAdmin} />
      ))}
    </section>
  );
}
