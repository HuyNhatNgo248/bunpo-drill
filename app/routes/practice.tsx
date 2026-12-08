import { msg } from "@lingui/core/macro";
import { data, redirect, useLocation, type ShouldRevalidateFunction } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/practice";
import { Practice } from "~/components/practice";
import { requireUserId } from "~/lib/auth.server";
import { localeFromMatches, translate } from "~/lib/i18n";
import { chapterOf, markUnlearned } from "~/lib/kanji.server";
import { chapterWords, toPractice } from "~/lib/kanji-views.server";
import { practiceOf } from "~/lib/links";
import { chapterTitle } from "~/lib/sections";

export function meta({ matches, loaderData }: Route.MetaArgs) {
  const name = translate(localeFromMatches(matches), msg`Writing and reading`);
  return [{ title: loaderData ? `${chapterTitle(loaderData.practice.title)} · ${name} · 文法ドリル` : `${name} · 文法ドリル` }];
}

/**
 * The picker; `?kanji=贈,渡&dir=write` (or `dir=read`) a test on those kanji's words, `?words=` on those words only. A test
 * that would have no question goes back to the picker.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  await requireUserId(request);
  const chapter = await chapterOf(params);
  const search = new URL(request.url).searchParams;
  const dir = search.get("dir");
  const kanji = search.get("kanji")?.split(",") ?? [];
  const wordIds = search.get("words")?.split(",") ?? [];
  const direction = dir === "write" || dir === "read" ? dir : null;
  const practice = toPractice(chapter, direction && (kanji.length || wordIds.length) ? { direction, kanji, wordIds } : null);
  if (practice.test?.questions.length === 0) throw redirect(practiceOf(chapter.level, chapter.chapter));
  return { practice };
}

const BODY = z.strictObject({ missed: z.array(z.string()).min(1) });

/** POST {"missed": [wordId…]}: the words a round got wrong lose their learned mark, so the flashcards bring them back first. */
export async function action({ request, params }: Route.ActionArgs) {
  const chapter = await chapterOf(params);
  const body = BODY.safeParse(await request.json().catch(() => null));
  const ids = new Set(chapterWords(chapter).map((word) => word.id));
  if (!body.success || !body.data.missed.every((id) => ids.has(id))) {
    return data({ error: 'Body must be {"missed": [wordId…]}, words of this chapter.' }, { status: 400 });
  }
  await markUnlearned(await requireUserId(request), body.data.missed);
  return { unlearned: body.data.missed };
}

/** Saving a round's misses changes nothing the page shows; loading again would shuffle the questions. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ formMethod, defaultShouldRevalidate }) =>
  formMethod === "POST" ? false : defaultShouldRevalidate;

export default function PracticeRoute({ loaderData }: Route.ComponentProps) {
  // Each visit starts afresh: a retry of the misses is a new test on the same page.
  return <Practice key={useLocation().key} view={loaderData.practice} />;
}
