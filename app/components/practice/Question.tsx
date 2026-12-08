import { Trans, useLingui } from "@lingui/react/macro";
import { Check, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { UnderlinedSentence } from "~/components/UnderlinedSentence";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { cn } from "~/lib/utils";
import type { PracticeDirection, PracticeQuestion } from "~/lib/views";
import { isRightReading, normalizeReading, readAs } from "./helpers/check";
import { firstGuess, type Stroke } from "./helpers/recognize";
import { KanjiBox } from "./KanjiBox";
import { ReadingField } from "./ReadingField";

/** A question answered: what was written (as read) or typed, "" for Don't know, and whether it counts as right. */
export type Answered = { question: PracticeQuestion; given: string; right: boolean };

/**
 * One question: the word's sentence, the word underlined, then a box per kanji to write it (書き) or a field to type its
 * reading (読み). Check shows what was read or typed, ✓ or ✗, the answer, its meaning and the sentence in English.
 * Don't know counts it missed and shows the answer. Next goes on.
 */
export function Question({
  question,
  direction,
  ready,
  onNext,
}: {
  question: PracticeQuestion;
  direction: PracticeDirection;
  /** 書き: the recognizer has loaded. */
  ready: boolean;
  onNext: (answered: Answered) => void;
}) {
  const { t } = useLingui();
  const write = direction === "write";
  const [typed, setTyped] = useState("");
  const [strokes, setStrokes] = useState<Stroke[][]>(() => question.boxes.filter((part) => part.box).map(() => []));
  const [checked, setChecked] = useState<{ given: string; right: boolean } | null>(null);
  // 書き: the boxes are being read (in the recognizer's worker, a moment on a phone).
  const [checking, setChecking] = useState(false);
  const blank = write ? !ready || strokes.some((box) => box.length === 0) : normalizeReading(typed) === "";
  const right = checked?.right ?? false;
  // Each box's place among the boxes, by its place in the word.
  const boxIndex = question.boxes.map((_, i) => question.boxes.slice(0, i).filter((part) => part.box).length);
  const boxCount = strokes.length;

  const check = async () => {
    setChecking(true);
    const given = write ? readAs(question.boxes, await Promise.all(strokes.map(firstGuess))) : typed.trim();
    setChecked({ given, right: write ? given === question.answers[0] : isRightReading(typed, question.answers) });
  };

  // Enter checks the answer, then goes on.
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (checked) onNext({ question, given: checked.given, right });
    else if (!blank && !checking) void check();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5 md:gap-5">
      <Card className="flex flex-col gap-5 p-4 md:p-6">
        <p lang="ja" className="font-jp text-prompt leading-sentence md:text-xl">
          <UnderlinedSentence sentence={question.sentence} />
        </p>
        {write ? (
          <div className="flex flex-wrap items-start justify-center gap-x-1 gap-y-3">
            {question.boxes.map((part, i) => {
              if (!part.box) {
                return (
                  <span key={i} lang="ja" className="flex h-28 items-center font-jp text-title md:h-36">
                    {part.text}
                  </span>
                );
              }
              const box = boxIndex[i]!;
              return (
                <KanjiBox
                  key={i}
                  strokes={strokes[box]!}
                  onChange={(change) => setStrokes((all) => all.map((each, j) => (j === box ? change(each) : each)))}
                  disabled={checked !== null}
                  label={t`Kanji ${box + 1} of ${boxCount}`}
                />
              );
            })}
          </div>
        ) : (
          <ReadingField value={typed} onChange={setTyped} disabled={checked !== null} />
        )}
        {write && !ready && (
          <p className="text-center text-caption text-muted-foreground">
            <Trans>Loading the handwriting reader…</Trans>
          </p>
        )}
      </Card>

      {checked ? (
        <>
          <Card role="status" className={cn("flex flex-col gap-2 p-4 md:p-6", right ? "border-success-border bg-success-soft" : "border-primary-border bg-primary-soft")}>
            <p className={cn("flex items-center gap-1.5 font-semibold", right ? "text-success" : "text-primary-soft-foreground")}>
              {right ? <Check aria-hidden="true" className="size-5" /> : <X aria-hidden="true" className="size-5" />}
              {right ? <Trans>Right</Trans> : checked.given ? <Trans>Not right</Trans> : <Trans>Missed</Trans>}
            </p>
            {checked.given && (
              <p className="text-body-sm">
                {write ? <Trans>It read</Trans> : <Trans>You typed</Trans>}{" "}
                <span lang="ja" className="font-jp text-prompt font-semibold">
                  {checked.given}
                </span>
              </p>
            )}
            <p className="text-body-sm">
              <Trans>Answer</Trans>{" "}
              <span lang="ja" className="font-jp text-prompt font-semibold">
                {question.answers.join("／")}
              </span>
            </p>
            <p className="text-body-sm">
              <span lang="ja" className="font-jp">
                {question.word}（{question.reading}）
              </span>{" "}
              {question.meaning}
            </p>
            <p className="text-body-sm text-subtle-foreground">{question.translation}</p>
          </Card>
          <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
            <Button type="submit" autoFocus className="font-semibold md:px-6">
              <Trans>Next</Trans>
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button type="button" variant="outline" onClick={() => setChecked({ given: "", right: false })}>
            <Trans>Don't know</Trans>
          </Button>
          <Button type="submit" disabled={blank || checking} className="font-semibold md:px-6">
            <Trans>Check</Trans>
          </Button>
        </div>
      )}
    </form>
  );
}
