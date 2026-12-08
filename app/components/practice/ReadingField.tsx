import { useLingui } from "@lingui/react/macro";
import { INPUT_CLASS } from "~/components/form/styles";
import { cn } from "~/lib/utils";

/**
 * 読み's answer: the reading, typed. No autocorrect or suggestions, so the keyboard can't offer a reading it doesn't know;
 * Enter checks it (the form's submit).
 */
export function ReadingField({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled: boolean }) {
  const { t } = useLingui();
  return (
    <input
      lang="ja"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      aria-label={t`Reading, in hiragana`}
      placeholder={t`Reading, in hiragana`}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      enterKeyHint="done"
      autoFocus
      className={cn(INPUT_CLASS, "h-14 w-full font-jp text-title md:h-14 md:text-title")}
    />
  );
}
