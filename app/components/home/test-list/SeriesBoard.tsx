import { useId } from "react";
import { Badge } from "~/components/ui/badge";
import type { Series } from "./helpers/seriesList";
import { matchesStatus, type StatusFilter } from "./helpers/testStatus";
import { TestCard } from "./TestCard";

/** A series: its name and how many of its tests are taken, over its tests as rows or cards. */
export function SeriesBoard({ series, filter = "all", isAdmin = false }: { series: Series; filter?: StatusFilter; isAdmin?: boolean }) {
  const id = useId();
  const taken = series.tests.filter(({ test }) => test.result).length;
  const shown = series.tests.filter(({ test }) => matchesStatus(test, filter));
  if (shown.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <h3 id={id} className="flex items-center gap-2 text-caption font-semibold text-subtle-foreground">
        {series.name}{" "}
        <Badge variant="count">
          {taken} / {series.tests.length}
        </Badge>
      </h3>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map(({ test }) => (
          <li key={test.id}>
            <TestCard test={test} isAdmin={isAdmin} />
          </li>
        ))}
      </ul>
    </section>
  );
}
