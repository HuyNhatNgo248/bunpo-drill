import { Plural, Trans } from "@lingui/react/macro";
import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import type { Answered } from "./Question";

/**
 * The end of a round: the score, and each miss with what was given and the answer. The ways on: the misses again, the
 * next round, or back to the chapter; the first of them in colour.
 */
export function RoundDone({
  answered,
  retry,
  onNextRound,
  left,
  home,
}: {
  answered: Answered[];
  /** The test again on the misses. */
  retry: string;
  onNextRound: () => void;
  /** Questions after this round. */
  left: number;
  home: string;
}) {
  const missed = answered.filter((each) => !each.right);
  const right = answered.length - missed.length;
  const total = answered.length;
  const ways = [
    missed.length > 0 && (
      <Link key="retry" to={retry}>
        <Plural value={missed.length} one="Retry the miss" other="Retry the # misses" />
      </Link>
    ),
    left > 0 && (
      <button key="next" type="button" onClick={onNextRound}>
        <Trans>Next round</Trans>
      </button>
    ),
    <Link key="home" to={home}>
      <Trans>Back to the chapter</Trans>
    </Link>,
  ].filter((way) => way !== false);
  const [main, ...rest] = ways;

  return (
    <>
      <Card className="flex flex-col gap-1 p-4 md:p-6">
        <h2 className="text-xl font-bold tracking-tight">
          <Trans>Round done</Trans>
        </h2>
        <p className="text-caption text-muted-foreground">
          <Trans>
            {right} / {total} right
          </Trans>
          {left > 0 && (
            <>
              {" · "}
              <Plural value={left} one="# question left" other="# questions left" />
            </>
          )}
        </p>
      </Card>

      {missed.length > 0 && (
        <Card className="flex flex-col gap-2.5 p-4 md:p-6">
          <h2 className="text-base font-semibold">
            <Trans>Missed ({missed.length})</Trans>
          </h2>
          <ul className="flex flex-col divide-y">
            {missed.map(({ question, given }) => (
              <li key={question.wordId} className="flex flex-col gap-0.5 py-2">
                <span lang="ja" className="font-jp">
                  <span className="font-semibold">{question.answers.join("／")}</span>
                  {question.answers[0] !== question.word && (
                    <span className="text-muted-foreground">
                      {" "}
                      {question.word}（{question.reading}）
                    </span>
                  )}
                </span>
                <span className="text-caption text-muted-foreground">
                  {given ? (
                    <Trans>
                      Your answer: <span lang="ja" className="font-jp">{given}</span>
                    </Trans>
                  ) : (
                    <Trans>Didn't know</Trans>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-caption text-muted-foreground">
            <Trans>They are back on your list to learn, first in the flashcards.</Trans>
          </p>
        </Card>
      )}

      {/* The ways on at the right, the one in colour last; on a phone they stack, the one in colour on top. */}
      <div className="flex flex-col-reverse gap-2 md:flex-row md:items-center md:justify-end">
        {rest.map((way) => (
          <Button key={way.key} asChild variant="outline">
            {way}
          </Button>
        ))}
        <Button asChild className="font-semibold md:px-6">
          {main}
        </Button>
      </div>
    </>
  );
}
