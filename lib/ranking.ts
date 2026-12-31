import { db } from './db';

export type Row = { name: string; days: number; passed: number };
export type Boards = { week: Row[]; all: Row[] };
type Points = { days: number; passed: number; distance: number };

/** Segunda-feira, 0h de Brasília (UTC-3 o ano todo). */
export function weekStart(now = new Date()) {
  const local = new Date(now.getTime() - 3 * 3600e3);
  const back = (local.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - back, 3));
}

// A melhor corrida de cada jogador desde uma data.
const top = (since: Date) => db().$queryRaw<Row[]>`
  SELECT p."name", b."days", b."passed" FROM (
    SELECT DISTINCT ON ("playerId") * FROM "Score" WHERE "createdAt" >= ${since}
    ORDER BY "playerId", "days" DESC, "passed" DESC, "distance" DESC, "createdAt"
  ) b JOIN "Player" p ON p."id" = b."playerId"
  ORDER BY b."days" DESC, b."passed" DESC, b."distance" DESC, b."createdAt" LIMIT 10`;

export async function getBoards(): Promise<Boards> {
  const [week, all] = await Promise.all([top(weekStart()), top(new Date(0))]);
  return { week, all };
}

const order = [{ days: 'desc' }, { passed: 'desc' }, { distance: 'desc' }, { createdAt: 'asc' }] as const;
export const bestOf = (playerId: string, since: Date) =>
  db().score.findFirst({ where: { playerId, createdAt: { gte: since } }, orderBy: [...order] });

/** Posição = quantos outros jogadores têm uma corrida melhor, mais um. */
export async function rankOf(playerId: string, best: Points, since: Date) {
  const [{ n }] = await db().$queryRaw<{ n: number }[]>`
    SELECT COUNT(DISTINCT "playerId")::int AS n FROM "Score"
    WHERE "createdAt" >= ${since} AND "playerId" <> ${playerId}
      AND ("days", "passed", "distance") > (${best.days}::int, ${best.passed}::int, ${best.distance}::int)`;
  return n + 1;
}
