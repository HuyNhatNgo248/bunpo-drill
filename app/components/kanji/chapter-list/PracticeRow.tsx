import { Trans } from "@lingui/react/macro";
import { Link } from "react-router";
import { buttonVariants } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { practiceOf } from "~/lib/links";
import type { Level } from "~/lib/payload";

/** The way to a chapter's 書き・読み test, as a row like its quiz's. The whole row opens the picker. */
export function PracticeRow({ level, chapter }: { level: Level; chapter: number }) {
  return (
    <div className="relative flex min-h-16 items-center gap-4 rounded-xl border bg-card px-5 py-3 transition-colors hover:bg-muted/60">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link
          to={practiceOf(level, chapter)}
          prefetch="intent"
          lang="ja"
          className="truncate font-jp text-base font-semibold text-foreground no-underline after:absolute after:inset-0"
        >
          書き・読み
        </Link>
        <span className="text-caption text-muted-foreground">
          <Trans>Write the kanji, or type the reading</Trans>
        </span>
      </div>
      <span className={cn(buttonVariants({ variant: "outline" }))}>
        <Trans>Pick kanji</Trans>
      </span>
    </div>
  );
}
