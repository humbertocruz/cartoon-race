import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { ENGINE_VERSION } from '../game/engine.js';

// A largada é assinada pelo servidor: define a semente da pista e quando a corrida pôde começar.
export type Run = { id: string; seed: number; at: number; v: number };
export const MAX_AGE = 12 * 3600e3;

function secret() {
  const s = process.env.RUN_SECRET;
  if (!s) throw new Error('RUN_SECRET não configurado');
  return s;
}
const sign = (body: string) => createHmac('sha256', secret()).update(body).digest();

export function issueRun(now = Date.now()) {
  const run: Run = { id: randomUUID(), seed: randomInt(1, 2 ** 31), at: now, v: ENGINE_VERSION };
  const body = Buffer.from(JSON.stringify(run)).toString('base64url');
  return { seed: run.seed, token: `${body}.${sign(body).toString('base64url')}` };
}
export function readRun(token: string): Run | null {
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const given = Buffer.from(mac, 'base64url'), good = sign(body);
  if (given.length !== good.length || !timingSafeEqual(given, good)) return null;
  return JSON.parse(Buffer.from(body, 'base64url').toString());
}
