import { Trans } from "@lingui/react/macro";
import { EmptyState } from "~/components/EmptyState";
import { TestList } from "~/components/home/test-list";
import { useTabLoading } from "~/components/SubjectTabs";
import { cn } from "~/lib/utils";
import type { ReadingHomeView } from "~/lib/views";

/**
 * The reading page for one level: its 総合 sets, laid out as the mock tests are. A level with none yet says how to make
 * one. The admin renames or deletes a set from the menu of a right click on it.
 */
export function ReadingHome({ home, isAdmin = false }: { home: ReadingHomeView; isAdmin?: boolean }) {
  const { level, groups } = home;
  // Another tab or level is loading: this page fades, so the click shows at once.
  const switching = useTabLoading();
  const sets = (groups.find((group) => group.type === "mixed")?.sets ?? []).map((set) => ({
    ...set,
    result: set.result && { ...set.result, percent: Math.round((set.result.score / set.result.total) * 100) },
  }));
  return (
    <>
      {/* The Reading tab says it on screen; the heading stays for screen readers. */}
      <h1 className="sr-only">
        <Trans>Reading</Trans>
      </h1>

      <div aria-busy={switching} className={cn("transition-opacity duration-200", switching && "opacity-50")}>
        {sets.length ? (
          <TestList tests={sets} subject="reading" isAdmin={isAdmin} />
        ) : (
          <EmptyState title={<Trans>No {level} reading sets yet</Trans>}>
            <Trans>A set shows up here once Claude sends one, with /jlpt-reading-quiz {level} 総合.</Trans>
          </EmptyState>
        )}
      </div>
    </>
  );
}
