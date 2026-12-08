import { desc, eq, and, inArray, sql } from "drizzle-orm";
import { orm } from "./db.server";
import { chapterNotFound } from "./errors";
import { kanjiChapterSchema, type KanjiChapter } from "./kanji-payload";
import { LEVELS, type Level } from "./payload";
import { kanjiChapters, learnedWords, progress, tests } from "./schema.server";

/**
 * Storage for the kanji side: a `kanji_chapters` row per chapter of 漢字マスター (its words, sent again to update
 * them), which every user shares, a `learned_words` row per word a user marked learned on a flashcard, and the kanji
 * tests, which live in `tests` with the grammar ones (tests.server.ts).
 */

/** Saves a chapter, or replaces it when it was sent before. Its words' learned marks stay. */
export async function saveChapter(chapter: KanjiChapter): Promise<void> {
  const row = { level: chapter.level, chapter: chapter.chapter, payload: JSON.stringify(chapter), updatedAt: new Date().toISOString() };
  await (await orm())
    .insert(kanjiChapters)
    .values(row)
    .onConflictDoUpdate({ target: [kanjiChapters.level, kanjiChapters.chapter], set: { payload: row.payload, updatedAt: row.updatedAt } });
}

export async function getChapter(level: Level, chapter: number): Promise<KanjiChapter | null> {
  const [row] = await (await orm())
    .select({ payload: kanjiChapters.payload })
    .from(kanjiChapters)
    .where(and(eq(kanjiChapters.level, level), eq(kanjiChapters.chapter, chapter)));
  return row ? toChapter(row.payload) : null;
}

/** The level of /kanji/:level/…, or a 404. */
export function levelOf(params: { level: string }): Level {
  const level = LEVELS.find((candidate) => candidate === params.level);
  if (!level) throw chapterNotFound();
  return level;
}

/** The chapter of /kanji/:level/:chapter/…, or a 404 when its words haven't been sent. */
export async function chapterOf(params: { level: string; chapter: string }): Promise<KanjiChapter> {
  const level = levelOf(params);
  const number = Number(params.chapter);
  const chapter = Number.isInteger(number) ? await getChapter(level, number) : null;
  if (!chapter) throw chapterNotFound();
  return chapter;
}

/** A level's chapters, first chapter first. */
export async function listChapters(level: Level): Promise<KanjiChapter[]> {
  const rows = await (await orm())
    .select({ payload: kanjiChapters.payload })
    .from(kanjiChapters)
    .where(eq(kanjiChapters.level, level))
    .orderBy(kanjiChapters.chapter);
  return rows.map((row) => toChapter(row.payload)).filter((chapter): chapter is KanjiChapter => chapter !== null);
}

/** The levels that have a chapter, easiest first. */
export async function chapterLevels(): Promise<Level[]> {
  const rows = await (await orm()).selectDistinct({ level: kanjiChapters.level }).from(kanjiChapters);
  return LEVELS.filter((level) => rows.some((row) => row.level === level));
}

/** The ids of every word `userId` marked learned. */
export async function learnedIds(userId: number): Promise<Set<string>> {
  const rows = await (await orm()).select({ wordId: learnedWords.wordId }).from(learnedWords).where(eq(learnedWords.userId, userId));
  return new Set(rows.map((row) => row.wordId));
}

/** Marks a word learned for `userId`; marking it twice keeps the first time. */
export async function markLearned(userId: number, id: string): Promise<void> {
  await (await orm()).insert(learnedWords).values({ userId, wordId: id, learnedAt: new Date().toISOString() }).onConflictDoNothing();
}

/** Takes words off `userId`'s learned list: an undone Got it, or a reset. */
export async function markUnlearned(userId: number, ids: string[]): Promise<void> {
  if (ids.length) await (await orm()).delete(learnedWords).where(and(eq(learnedWords.userId, userId), inArray(learnedWords.wordId, ids)));
}

/** A chapter's newest kanji test: its score once taken. */
export type LatestKanjiTest = { id: string; result: { score: number; total: number } | null };

/** The newest kanji test of each of a level's chapters, by chapter, with `userId`'s result. */
export async function latestKanjiTests(level: Level, userId: number): Promise<Map<number, LatestKanjiTest>> {
  const payload = sql`(CASE WHEN json_valid(${tests.payload}) THEN ${tests.payload} END)`;
  const submission = sql`(CASE WHEN json_valid(${progress.submission}) THEN ${progress.submission} END)`;
  const rows = await (await orm())
    .select({
      id: tests.id,
      chapter: sql<number>`${payload} ->> '$.chapter'`,
      score: sql<number | null>`${submission} ->> '$.score'`,
      total: sql<number | null>`${submission} ->> '$.total'`,
    })
    .from(tests)
    .leftJoin(progress, and(eq(progress.testId, tests.id), eq(progress.userId, userId)))
    .where(and(sql`${payload} ->> '$.kind' = 'kanji'`, sql`${payload} ->> '$.level' = ${level}`))
    .orderBy(desc(tests.createdAt), desc(tests.id));
  const latest = new Map<number, LatestKanjiTest>();
  for (const row of rows) {
    if (latest.has(row.chapter)) continue;
    latest.set(row.chapter, {
      id: row.id,
      result: row.score === null || row.total === null ? null : { score: row.score, total: row.total },
    });
  }
  return latest;
}

/** A saved chapter, or null when it is in no current format (an older one, or edited by hand). */
function toChapter(json: string): KanjiChapter | null {
  try {
    const parsed = kanjiChapterSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}
