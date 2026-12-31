import { createHash } from 'node:crypto';
import { ENGINE_VERSION } from '@/game/engine.js';
import { HZ, MAX_BYTES, replay } from '@/game/replay.js';
import { db } from '@/lib/db';
import { limited } from '@/lib/limit';
import { checkNickname } from '@/lib/nickname';
import { bestOf, getBoards, rankOf, weekStart } from '@/lib/ranking';
import { MAX_AGE, readRun } from '@/lib/run-token';
import { Prisma } from '@/generated/prisma/client';

export const maxDuration = 30;
const unique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
// final: reenviar a mesma corrida não adianta
const refuse = (status: number, error: string, final = false) => Response.json({ error, final }, { status });

export async function GET() {
  return Response.json(await getBoards(), { headers: { 'cache-control': 'public, max-age=0, s-maxage=20, stale-while-revalidate=60' } });
}

export async function POST(req: Request) {
  if (limited(req, 12)) return refuse(429, 'Muitos envios seguidos. Espere um minuto.');
  const text = await req.text();
  if (text.length > MAX_BYTES * 1.4) return refuse(413, 'Corrida grande demais.', true);
  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { return refuse(400, 'Envio inválido.', true); }
  const { token, inputs, name, key } = body ?? {};
  if (typeof token !== 'string' || typeof inputs !== 'string' || typeof name !== 'string' || typeof key !== 'string' || !/^[0-9a-f]{48}$/.test(key))
    return refuse(400, 'Envio inválido.', true);

  const nick = checkNickname(name);
  if ('error' in nick) return refuse(422, nick.error);

  const run = readRun(token);
  if (!run) return refuse(403, 'Não consegui validar esta corrida.', true);
  const age = Date.now() - run.at;
  if (age > MAX_AGE) return refuse(403, 'Esta corrida ficou aberta tempo demais para o ranking.', true);
  if (run.v !== ENGINE_VERSION) return refuse(409, 'O jogo foi atualizado durante a corrida. Recarregue a página.', true);

  // A corrida não pode ter mais tempo de pista do que passou no relógio do servidor.
  let score;
  try { score = replay(run.seed, Buffer.from(inputs, 'base64'), Math.ceil((age / 1000 + 2) * HZ)); }
  catch (e) { console.warn('corrida recusada', run.id, e instanceof Error ? e.message : e); return refuse(403, 'Não consegui validar esta corrida.', true); }
  if (score.passed < 1) return refuse(422, 'Ultrapasse pelo menos um carro para entrar no ranking.', true);

  const keyHash = createHash('sha256').update(key).digest('hex');
  let player;
  try {
    player = await db().player.upsert({ where: { keyHash }, create: { keyHash, name: nick.name, nameKey: nick.key }, update: { name: nick.name, nameKey: nick.key } });
  } catch (e) { if (unique(e)) return refuse(409, 'Esse apelido já é de outra pessoa. Escolha outro.'); throw e; }

  const saved = { days: score.days, passed: score.passed, distance: score.distance, crashes: score.crashes };
  try { await db().score.create({ data: { ...saved, runId: run.id, playerId: player.id, engine: run.v } }); }
  catch (e) { if (unique(e)) return refuse(409, 'Esta corrida já está no ranking.', true); throw e; }

  const since = weekStart(), ever = new Date(0);
  const [bestAll, bestWeek, boards] = await Promise.all([bestOf(player.id, ever), bestOf(player.id, since), getBoards()]);
  const [all, week] = await Promise.all([rankOf(player.id, bestAll!, ever), rankOf(player.id, bestWeek!, since)]);
  return Response.json({ name: player.name, score: saved, improved: bestAll!.runId === run.id, rank: { all, week }, boards });
}
