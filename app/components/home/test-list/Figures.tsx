import { useLingui } from "@lingui/react/macro";
import { Card } from "~/components/ui/card";
import { PASS_PERCENT } from "~/lib/sections";
import { cn } from "~/lib/utils";
import type { TestSummary } from "~/lib/views";

/** How a level's tests went: how many are taken, their average, and the best score; a dash before any is taken. */
export function Figures({ tests, className }: { tests: TestSummary[]; className?: string }) {
  const { t } = useLingui();
  const results = tests.flatMap((test) => (test.result ? [test.result] : []));
  const average = results.length > 0 ? Math.round(results.reduce((sum, result) => sum + result.percent, 0) / results.length) : null;
  const best = results.reduce<(typeof results)[number] | null>((top, result) => (!top || result.percent > top.percent ? result : top), null);
  const figures = [
    { label: t`Taken`, value: results.length, of: tests.length },
    {
      label: t`Average`,
      value: average === null ? "—" : `${average}%`,
      tone: average !== null && (average >= PASS_PERCENT ? "text-success" : "text-warning"),
    },
    { label: t`Best`, value: best ? best.score : "—", of: best?.total },
  ];
  return (
    <Card className={cn("px-1 py-3", className)}>
      <dl className="grid grid-cols-3 divide-x">
        {figures.map(({ label, value, of, tone }) => (
          <div key={label} className="flex flex-col gap-0.5 px-4 md:px-6">
            <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
            <dd className={cn("text-lg font-bold tabular-nums", tone)}>
              {value}
              {of !== undefined && <span className="text-caption font-normal text-muted-foreground"> / {of}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
