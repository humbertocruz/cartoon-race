import { test, expect } from 'bun:test';
import { checkNickname } from '../lib/nickname';
import { weekStart } from '../lib/ranking';
process.env.RUN_SECRET = 'teste';
const { issueRun, readRun } = await import('../lib/run-token');

test('largada assinada: lê a original e recusa a alterada', () => {
  const { token, seed } = issueRun(1000);
  expect(readRun(token)).toMatchObject({ seed, at: 1000 });
  const [body, mac] = token.split('.'), run = JSON.parse(Buffer.from(body, 'base64url').toString());
  const fake = Buffer.from(JSON.stringify({ ...run, at: 0 })).toString('base64url');
  expect(readRun(`${fake}.${mac}`)).toBeNull();
  expect(readRun('x')).toBeNull();
});
test('apelidos', () => {
  expect(checkNickname('  José  Silva ')).toEqual({ name: 'José Silva', key: 'josesilva' });
  for (const bad of ['a', 'x'.repeat(17), '<b>oi</b>', '...', 'Hítler']) expect(checkNickname(bad)).toHaveProperty('error');
});
test('a semana vira segunda à meia-noite de Brasília', () => {
  expect(weekStart(new Date('2026-12-28T02:59:00Z')).toISOString()).toBe('2026-12-21T03:00:00.000Z');
  expect(weekStart(new Date('2026-12-28T03:00:00Z')).toISOString()).toBe('2026-12-28T03:00:00.000Z');
  expect(weekStart(new Date('2027-01-03T12:00:00Z')).toISOString()).toBe('2026-12-28T03:00:00.000Z');
});
