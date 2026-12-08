import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { useSubmit } from "react-router";
import { AppHeader } from "~/components/layout/header";
import { PageTitle } from "~/components/PageTitle";
import { ProgressCard } from "~/components/ProgressCard";
import { ProgressHeader } from "~/components/ProgressHeader";
import { homeOf, practiceOf } from "~/lib/links";
import { chapterTitle } from "~/lib/sections";
import type { PracticeView } from "~/lib/views";
import { loadRecognizer } from "./helpers/recognize";
import { Picker } from "./Picker";
import { Question, type Answered } from "./Question";
import { RoundDone } from "./RoundDone";

/**
 * A chapter's 書き・読み page: the picker, or a test on the words picked, in rounds of `view.size` questions. At the end of
 * a round its misses lose their learned mark, so the flashcards bring them back first.
 */
export function Practice({ view }: { view: PracticeView }) {
  const { t } = useLingui();
  const name = chapterTitle(view.title);
  const home = homeOf({ kind: "kanji", ...view });
  const back = { to: home, label: t`Back to lessons` };
  const heading = view.test ? (view.test.direction === "write" ? "書き" : "読み") : "書き・読み";

  return (
    <div className="min-h-screen">
      {view.test ? (
        <Test view={view} test={view.test} heading={heading} back={back} />
      ) : (
        <>
          <AppHeader mobileTitle={`${name} · ${heading}`} back={back} />
          <main className={MAIN}>
            <Title view={view} heading={heading} home={home} />
            <Picker view={view} />
          </main>
        </>
      )}
    </div>
  );
}

const MAIN = "mx-auto flex max-w-205 flex-col gap-3.5 px-4 pt-4 pb-8 md:gap-5 md:px-6 md:pt-8 md:pb-16";

function Title({ view, heading, home }: { view: PracticeView; heading: string; home: string }) {
  return (
    <PageTitle level={view.level} meta={<Trans>Writing and reading</Trans>} back={{ to: home, label: <Trans>← Lessons</Trans> }}>
      <span lang="ja" className="font-jp">
        {chapterTitle(view.title)} · {heading}
      </span>
    </PageTitle>
  );
}

function Test({
  view,
  test,
  heading,
  back,
}: {
  view: PracticeView;
  test: NonNullable<PracticeView["test"]>;
  heading: string;
  back: { to: string; label: string };
}) {
  const { t } = useLingui();
  const submit = useSubmit();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const [answered, setAnswered] = useState<Answered[]>([]);
  const questions = test.questions.slice(round * view.size, (round + 1) * view.size);
  const current = questions[answered.length];
  const left = test.questions.length - (round + 1) * view.size;
  const home = back.to;

  useEffect(() => {
    if (test.direction !== "write") return;
    loadRecognizer().then(
      () => setReady(true),
      () => setFailed(true),
    );
  }, [test.direction]);

  const next = (one: Answered) => {
    const all = [...answered, one];
    setAnswered(all);
    if (all.length < questions.length) return;
    const missed = all.filter((each) => !each.right).map((each) => each.question.wordId);
    if (missed.length) void submit({ missed }, { method: "post", encType: "application/json", navigate: false, fetcherKey: `missed:${round}` });
  };

  const count = `${answered.length} / ${questions.length}`;
  const percent = (answered.length / questions.length) * 100;

  return (
    <>
      <ProgressHeader title={`${chapterTitle(view.title)} · ${heading}`} count={count} percent={percent} label={t`Answered`} back={back} />
      <main className={MAIN}>
        <Title view={view} heading={heading} home={home} />
        <ProgressCard percent={percent} label={t`Answered`}>
          <Trans>
            Answered {answered.length} / {questions.length}
          </Trans>
          {test.questions.length > view.size && (
            <span className="font-normal text-muted-foreground">
              {" · "}
              <Trans>
                Round {round + 1} of {Math.ceil(test.questions.length / view.size)}
              </Trans>
            </span>
          )}
        </ProgressCard>
        {failed ? (
          <p role="alert" className="text-body-sm text-primary-soft-foreground">
            <Trans>The handwriting reader didn't load. Reload the page to try again.</Trans>
          </p>
        ) : current ? (
          <Question key={`${round}:${current.wordId}`} question={current} direction={test.direction} ready={ready} onNext={next} />
        ) : (
          <RoundDone
            answered={answered}
            retry={practiceOf(view.level, view.chapter, { words: answered.filter((each) => !each.right).map((each) => each.question.wordId), dir: test.direction })}
            onNextRound={() => {
              setRound(round + 1);
              setAnswered([]);
            }}
            left={left}
            home={home}
          />
        )}
        {test.direction === "write" && (
          // The recognizer learned from KanjiVG's strokes, whose license (CC BY-SA 3.0) asks for credit.
          <p className="text-center text-xs text-muted-foreground">
            <Trans>
              Handwriting recognizer trained on{" "}
              <a href="https://kanjivg.tagaini.net/" target="_blank" rel="noreferrer">
                KanjiVG
              </a>
            </Trans>
          </p>
        )}
      </main>
    </>
  );
}
