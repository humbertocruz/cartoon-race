import { test, expect } from 'bun:test';
import { createGame, step, createPilot, CFG } from '../game/engine.js';
import { createRecorder, decode, replay, HZ } from '../game/replay.js';

export function race(seed, opts = { react: .2 }) {
  const s = createGame(seed), drive = createPilot(opts), rec = createRecorder();
  let input = { gas: true, brake: false, steer: 0 }, n = 0;
  while (!s.over && s.day < 9) {
    if (n++ % 2 === 0) { const p = drive(s, 2 / HZ); input = { ...p, steer: Math.abs(p.steer) < .3 ? 0 : Math.sign(p.steer) }; }
    rec.push(input); step(s, input, 1 / HZ);
  }
  if (!s.over) while (!s.over) { rec.push({ gas: false, brake: true, steer: 0 }); step(s, { gas: false, brake: true, steer: 0 }, 1 / HZ); }
  return { s, bytes: rec.finish(), ticks: n };
}
test('refazer a corrida dá exatamente o mesmo placar', () => {
  for (const seed of [3, 77, 991]) {
    const { s, bytes } = race(seed), r = replay(seed, bytes);
    expect(r).toMatchObject({ days: s.day - 1, passed: s.total, distance: Math.round(s.dist), crashes: s.crashes });
  }
});
test('recusa corrida vazia, com sobra, lixo ou rápida demais', () => {
  const { bytes } = race(5, { react: .9, slip: .3 });
  expect(() => replay(5, new Uint8Array())).toThrow();
  expect(() => replay(5, Uint8Array.from([...bytes, 128 + 14, 1]))).toThrow();
  expect(() => replay(5, Uint8Array.from([255, 255]))).toThrow();
  expect(() => replay(5, bytes, 60 * HZ)).toThrow();
  expect(() => [...decode(Uint8Array.from([255, 255, 255, 255, 255, 255, 255, 1]))]).toThrow();
});
test('corrida encerrada na pausa vale o placar daquele momento', () => {
  const s = createGame(77), drive = createPilot({ react: .2 }), rec = createRecorder();
  for (let i = 0; i < 40 * HZ; i++) { const p = drive(s, 1 / HZ), input = { ...p, steer: Math.sign(Math.round(p.steer)) }; rec.push(input); step(s, input, 1 / HZ); }
  expect(s.over).toBe(false);
  expect(s.total).toBeGreaterThan(0);
  expect(replay(77, rec.finish())).toMatchObject({ days: 0, passed: s.total, distance: Math.round(s.dist) });
});
test('trocas de marcha manuais são gravadas e refeitas igual', () => {
  const s = createGame(12), drive = createPilot({ react: .2 }), rec = createRecorder();
  for (let i = 0; i < 60 * HZ; i++) {
    const p = drive(s, 1 / HZ), r = s.v / CFG.gears[s.gear - 1];
    const input = { ...p, steer: Math.sign(Math.round(p.steer)), manual: i > 5 * HZ, shift: r > .94 ? 1 : s.gear > 1 && s.v < CFG.gears[s.gear - 2] * .7 ? -1 : 0 };
    rec.push(input); step(s, input, 1 / HZ);
  }
  expect(replay(12, rec.finish())).toMatchObject({ passed: s.total, distance: Math.round(s.dist), crashes: s.crashes });
});
