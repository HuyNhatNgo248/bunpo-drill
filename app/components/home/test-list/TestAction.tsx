import { useLingui } from "@lingui/react/macro";
import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import type { Attempt } from "./helpers/testStatus";

/** The button of a test, one look for each thing it does: Continue is red and filled, Start is filled paper, Review is outlined and quiet (nothing left to do). */
export function TestAction({ test, label, className }: { test: Attempt; label: string; className?: string }) {
  const { t } = useLingui();
  const { answered, result } = test;
  const inProgress = !result && answered !== null;
  const text = result ? t`Review` : inProgress ? t`Continue` : t`Start`;
  return (
    <Button
      asChild
      size="sm"
      variant={inProgress ? "default" : result ? "outline" : "secondary"}
      className={cn(inProgress && "font-semibold", !result && !inProgress && "border-input font-semibold text-foreground", result && "text-muted-foreground", className)}
    >
      <Link to={result ? `/tests/${test.id}/results` : `/tests/${test.id}`} prefetch="intent" aria-label={`${test.title} ${label}`}>
        {text}
      </Link>
    </Button>
  );
}
