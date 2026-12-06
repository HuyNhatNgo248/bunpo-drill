import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { InfoLink } from "~/components/info/InfoLink";
import { Badge } from "~/components/ui/badge";
import type { TestSummary } from "~/lib/views";
import { Figures } from "./Figures";
import { seriesList } from "./helpers/seriesList";
import type { StatusFilter } from "./helpers/testStatus";
import { SeriesBoard } from "./SeriesBoard";
import { TestFilter } from "./TestFilter";

/**
 * A level's `tests` (at least one) under 総合: a heading with how many tests there are, beside how they went; then pills
 * to narrow them by status, over each series (tests named alike but for a number) as a board of cards. The server sends
 * the tests in order.
 */
export function TestList({ tests, isAdmin = false }: { tests: TestSummary[]; isAdmin?: boolean }) {
  const { t } = useLingui();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const { series } = seriesList(tests);
  const shown = series.flatMap((one) => one.tests.map(({ test }) => test));
  const count = tests[0].questionCount;
  const sameCount = tests.every((test) => test.questionCount === count);

  return (
    <section aria-labelledby="tests-heading" className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="tests-heading" className="text-2xl font-bold md:text-title">
              総合
            </h2>
            <Badge variant="outline" className="bg-muted tabular-nums">
              {sameCount ? t`${tests.length} tests · ${count} questions each` : t`${tests.length} tests`}
            </Badge>
            <InfoLink subject="grammar" />
          </div>
          <p className="text-caption text-subtle-foreground">{t`Mock tests across the weeks of your grammar notes`}</p>
        </div>
        <Figures tests={tests} className="md:shrink-0" />
      </div>
      <TestFilter tests={shown} value={filter} onChange={setFilter} />
      {series.map((one) => (
        <SeriesBoard key={one.name} series={one} filter={filter} isAdmin={isAdmin} />
      ))}
    </section>
  );
}
