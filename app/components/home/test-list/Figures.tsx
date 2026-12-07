import { useLingui } from "@lingui/react/macro";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Card } from "~/components/ui/card";
import { PASS_PERCENT } from "~/lib/sections";
import { cn } from "~/lib/utils";
import type { Attempt } from "./helpers/testStatus";

/**
 * How a level's tests went, in a bar across the page: how many are taken (with a bar), their average (against the pass
 * line), and the best score ("Perfect" when it is full marks); a dash before any is taken.
 */
export function Figures({ tests, className }: { tests: Attempt[]; className?: string }) {
  const { t } = useLingui();
  const results = tests.flatMap((test) => (test.result ? [test.result] : []));
  const average = results.length > 0 ? Math.round(results.reduce((sum, result) => sum + result.percent, 0) / results.length) : null;
  const best = results.reduce<(typeof results)[number] | null>((top, result) => (!top || result.percent > top.percent ? result : top), null);
  const passing = average !== null && average >= PASS_PERCENT;
  const perfect = best !== null && best.score === best.total;

  return (
    <Card className={cn("px-1 py-4 shadow-raised", className)}>
      <dl className="grid grid-cols-2 gap-y-4 divide-x md:grid-cols-4">
        <div className="col-span-2 flex flex-col gap-1 px-4 max-md:border-b max-md:pb-4 md:px-6">
          <dt className="text-caption text-muted-foreground">{t`Taken`}</dt>
          <dd className="flex flex-col gap-2">
            <span className="text-2xl font-bold tabular-nums">
              {results.length}
              <span className="text-body-sm font-normal text-muted-foreground"> / {tests.length}</span>
            </span>
            {/* The numbers say it; the bar is for the eye. */}
            <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-success/50" style={{ width: `${(results.length / tests.length) * 100}%` }} />
            </span>
          </dd>
        </div>
        <div className="flex flex-col gap-1 px-4 max-md:border-l-0 md:px-6">
          <dt className="text-caption text-muted-foreground">{t`Average`}</dt>
          <dd className="flex flex-col gap-1">
            <span className={cn("text-2xl font-bold tabular-nums", average !== null && (passing ? "text-success" : "text-warning"))}>
              {average === null ? "—" : `${average}%`}
            </span>
            {average !== null && (
              <span className={cn("flex items-center gap-1 text-caption", passing ? "text-success" : "text-warning")}>
                {passing ? <CircleCheck aria-hidden="true" className="size-3.5" /> : <CircleAlert aria-hidden="true" className="size-3.5" />}
                {passing ? t`Above the pass line` : t`Under the pass line`}
              </span>
            )}
          </dd>
        </div>
        <div className="flex flex-col gap-1 px-4 md:px-6">
          <dt className="text-caption text-muted-foreground">{t`Best`}</dt>
          <dd className="flex items-center gap-3">
            <span className="flex flex-col gap-1">
              <span className="text-2xl font-bold tabular-nums">
                {best ? best.score : "—"}
                {best && <span className="text-body-sm font-normal text-muted-foreground"> / {best.total}</span>}
              </span>
              {perfect && <span className="text-caption text-warning">{t`Perfect`}</span>}
            </span>
          </dd>
        </div>
      </dl>
    </Card>
  );
}
