import { useLingui } from "@lingui/react/macro";
import { cn } from "~/lib/utils";
import type { TestSummary } from "~/lib/views";
import { matchesStatus, type StatusFilter } from "./helpers/testStatus";

/** Pills that narrow the boards to the tests under way, not taken or passed, each with how many there are. */
export function TestFilter({ tests, value, onChange }: { tests: TestSummary[]; value: StatusFilter; onChange: (filter: StatusFilter) => void }) {
  const { t } = useLingui();
  const pills: { filter: StatusFilter; label: string; dot?: string }[] = [
    { filter: "all", label: t`All` },
    { filter: "in-progress", label: t`In progress`, dot: "bg-primary" },
    { filter: "not-taken", label: t`Not taken`, dot: "bg-faint" },
    { filter: "passed", label: t`Passed`, dot: "bg-success" },
  ];
  return (
    <div role="group" aria-label={t`Filter by status`} className="flex flex-wrap items-center gap-1.5">
      {pills.map(({ filter, label, dot }) => {
        const selected = filter === value;
        return (
          <button
            key={filter}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(filter)}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-full border px-3 text-caption font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40",
              selected ? "border-input bg-secondary font-semibold text-foreground shadow-piece" : "bg-card text-subtle-foreground hover:bg-muted/60",
            )}
          >
            {dot && <span aria-hidden="true" className={cn("size-1.5 rounded-full", dot)} />}
            {label}
            <span className="tabular-nums opacity-70">({tests.filter((test) => matchesStatus(test, filter)).length})</span>
          </button>
        );
      })}
    </div>
  );
}
