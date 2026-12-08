import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { practiceOf } from "~/lib/links";
import { chapterTitle } from "~/lib/sections";
import { cn } from "~/lib/utils";
import type { PracticeDirection, PracticeView } from "~/lib/views";

const DIRECTIONS: PracticeDirection[] = ["write", "read"];

const TOGGLE = "outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40";
const ON = "border-primary-border bg-primary-soft text-primary-soft-foreground";

/**
 * What a 書き・読み test asks: its direction, and the kanji whose words it asks, picked one by one, a lesson (a page of the
 * book) at a time, or the whole chapter. Start opens the test.
 */
export function Picker({ view }: { view: PracticeView }) {
  const { t } = useLingui();
  const [direction, setDirection] = useState<PracticeDirection>("write");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const all = view.lessons.flatMap((lesson) => lesson.kanji);
  const questions = all.filter(({ char }) => picked.has(char)).reduce((sum, { words }) => sum + words, 0);
  const asks = { write: t`Reading → kanji`, read: t`Kanji → reading` };
  const names = { write: "書き", read: "読み" };

  const has = (chars: string[]) => chars.every((char) => picked.has(char));
  /** Picks `chars`, or takes them all back when they are all picked. */
  const toggle = (chars: string[]) =>
    setPicked((now) => {
      const next = new Set(now);
      const on = !chars.every((char) => now.has(char));
      for (const char of chars) on ? next.add(char) : next.delete(char);
      return next;
    });
  const chapterChars = all.map(({ char }) => char);

  return (
    <>
      <div role="group" aria-label={t`Direction`} className="rounded-lg border bg-card p-1">
        <div className="grid grid-cols-2">
          {DIRECTIONS.map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={each === direction}
              onClick={() => setDirection(each)}
              className={cn(
                "flex h-14 flex-col items-center justify-center rounded-md px-3.5",
                TOGGLE,
                each === direction ? "bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span lang="ja" className="font-jp text-base font-semibold">
                {names[each]}
              </span>
              <span className="text-xs">{asks[each]}</span>
            </button>
          ))}
        </div>
      </div>

      <Card className="flex flex-col divide-y">
        {view.lessons.map((lesson) => {
          const chars = lesson.kanji.map(({ char }) => char);
          return (
            <section key={lesson.page} aria-labelledby={`lesson-${lesson.page}`} className="flex flex-col gap-3 px-4 py-3.5 md:px-5">
              <div className="flex items-center justify-between gap-3">
                <h2 id={`lesson-${lesson.page}`} className="text-base font-semibold">
                  <span lang="ja" className="font-jp">
                    {chapterTitle(lesson.title)}
                  </span>{" "}
                  <span className="text-caption font-normal text-muted-foreground">p.{lesson.page}</span>
                </h2>
                <Button type="button" variant="outline" size="sm" aria-pressed={has(chars)} className={cn(has(chars) && ON)} onClick={() => toggle(chars)}>
                  <Trans>Whole page</Trans>
                </Button>
              </div>
              <ul lang="ja" className="flex flex-wrap gap-2">
                {lesson.kanji.map(({ char }) => (
                  <li key={char}>
                    <button
                      type="button"
                      aria-pressed={picked.has(char)}
                      onClick={() => toggle([char])}
                      className={cn(
                        "flex size-12 items-center justify-center rounded-box border bg-card font-jp text-xl hover:bg-muted",
                        TOGGLE,
                        picked.has(char) && `${ON} hover:bg-primary-soft`,
                      )}
                    >
                      {char}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </Card>

      {/* Pinned to the bottom of a phone's screen, under the thumb, as the kanji list is long. */}
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t bg-background px-4 py-3 md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
        <span className="mr-auto text-caption text-muted-foreground tabular-nums" aria-live="polite">
          <Plural value={picked.size} one="# kanji" other="# kanji" />
          {" · "}
          <Plural value={questions} one="# question" other="# questions" />
        </span>
        <Button type="button" variant="outline" aria-pressed={has(chapterChars)} className={cn(has(chapterChars) && ON)} onClick={() => toggle(chapterChars)}>
          <Trans>Whole chapter</Trans>
        </Button>
        {picked.size > 0 ? (
          <Button asChild className="font-semibold md:px-6">
            <Link to={practiceOf(view.level, view.chapter, { kanji: chapterChars.filter((char) => picked.has(char)), dir: direction })}>
              <Trans>Start</Trans>
            </Link>
          </Button>
        ) : (
          <Button type="button" disabled className="font-semibold md:px-6">
            <Trans>Start</Trans>
          </Button>
        )}
      </div>
    </>
  );
}
