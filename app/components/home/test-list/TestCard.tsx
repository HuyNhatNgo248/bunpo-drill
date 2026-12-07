import { useLingui } from "@lingui/react/macro";
import { Badge } from "~/components/ui/badge";
import { PASS_PERCENT } from "~/lib/sections";
import { cn } from "~/lib/utils";
import type { Attempt } from "./helpers/testStatus";
import { TestAction } from "./TestAction";
import { TestMenu } from "./TestMenu";

/** One test as a card: its title and a status pill over its score (or how far it got), and a full-width button to review, continue or start it. */
export function TestCard({ test, isAdmin = false }: { test: Attempt; isAdmin?: boolean }) {
  const { t } = useLingui();
  const { answered, result } = test;
  const total = test.questionCount;
  const inProgress = !result && answered !== null;
  const passed = result !== null && result.percent >= PASS_PERCENT;
  const status = result ? `${result.score} / ${result.total}` : inProgress ? t`${answered} / ${total} answered` : t`Not taken`;

  const card = (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 shadow-piece",
        inProgress && "border-primary-border bg-primary-soft/50",
        passed && "border-success-border bg-success-soft/40",
        result && !passed && "border-warning/50",
      )}
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold">{test.title}</span>
          {result ? (
            <Badge variant="outline" className={cn("font-semibold", passed ? "border-success-border bg-success-soft text-success" : "border-warning/50 text-warning")}>
              {passed ? t`Passed` : t`Below the pass line`}
            </Badge>
          ) : inProgress ? (
            <Badge variant="outline" className="border-primary-border bg-primary-soft font-semibold text-primary-soft-foreground">
              {t`In progress`}
            </Badge>
          ) : (
            <Badge variant="count" className="font-medium">
              {t`Not taken`}
            </Badge>
          )}
        </div>
        {result ? (
          <div className="flex items-baseline justify-between">
            <span className={cn("text-lg font-bold tabular-nums", passed ? "text-success" : "text-warning")}>
              {result.score}
              <span className="text-caption font-normal text-muted-foreground"> / {result.total}</span>
            </span>
            <span className="text-caption font-semibold text-muted-foreground tabular-nums">{result.percent}%</span>
          </div>
        ) : inProgress ? (
          <div className="flex flex-col gap-1">
            <span className="text-caption font-semibold text-primary tabular-nums">
              {answered} / {total}
            </span>
            <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((answered / total) * 100)}%` }} />
            </div>
          </div>
        ) : (
          <span className="text-caption text-muted-foreground tabular-nums">{t`${total} questions`}</span>
        )}
      </div>
      <TestAction test={test} label={status} className="w-full" />
    </div>
  );
  return isAdmin ? <TestMenu test={test}>{card}</TestMenu> : card;
}
