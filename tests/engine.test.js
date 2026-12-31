import { test, expect } from 'bun:test';
import { createGame, step, createPilot, CFG, phaseAt } from '../game/engine.js';
const run = (s, drive, secs) => { const ev = []; for (let i = 0; i < secs * 60; i++) ev.push(...step(s, drive(s, 1 / 60), 1 / 60)); return ev; };
const none = { gas: false, brake: false, steer: 0 };

test('acelera até perto da máxima e freia até parar', () => {
  const s = createGame(3); s.rivals = [];
  let top = 0;
  for (let i = 0; i < 900; i++) { s.rivals = []; step(s, { ...none, gas: true, steer: -s.x * 5 }, 1 / 60); top = Math.max(top, s.v); }
  expect(top).toBeGreaterThan(CFG.vmax * 0.9);
  for (let i = 0; i < 180; i++) step(s, { ...none, brake: true }, 1 / 60);
  expect(s.v).toBe(0);
});
test('bater derruba a velocidade e protege por um instante', () => {
  const s = createGame(1); s.v = 80;
  s.rivals = [{ id: 1, rel: 5, x: 0, lane: 1, v: 34, passed: false, signal: 0, think: Infinity, tint: 0 }];
  const ev = []; for (let i = 0; i < 6; i++) ev.push(...step(s, none, 1 / 60));
  expect(ev.filter(e => e.type === 'crash').length).toBe(1);
  expect(s.v).toBeLessThan(20);
});
test('ultrapassar soma e ser ultrapassado desconta', () => {
  const s = createGame(1); s.v = 80; s.x = 0.62;
  const r = { id: 1, rel: 3, x: -0.62, lane: 0, v: 34, passed: false, signal: 0, think: Infinity, tint: 0 };
  s.rivals = [r]; for (let i = 0; i < 6; i++) step(s, none, 1 / 60);
  expect(s.passed).toBe(1);
  s.v = 0; for (let i = 0; i < 20; i++) step(s, none, 1 / 60);
  expect(s.passed).toBe(0);
});
test('sem cota o dia acaba o jogo; com cota começa o dia seguinte', () => {
  const a = createGame(1); a.clock = CFG.dayLength - 0.01; step(a, none, 0.02);
  expect(a.over).toBe(true);
  const b = createGame(1); b.clock = CFG.dayLength - 0.01; b.met = true; b.passed = b.quota + 10; step(b, none, 0.02);
  expect([b.over, b.day, b.quota]).toEqual([false, 2, CFG.quotas[1] - 5]);
});
test('as sete fases passam em ordem', () => {
  const s = createGame(1); s.met = true;
  const ids = run(s, () => none, CFG.dayLength - 1).filter(e => e.type === 'phase').map(e => e.phase.id);
  expect(ids).toEqual(['neve', 'entardecer', 'chuva', 'noite', 'neblina', 'amanhecer']);
  expect(phaseAt(0).id).toBe('dia');
});
test('o estado sobrevive a JSON e continua igual', () => {
  const s = createGame(9); run(s, () => ({ ...none, gas: true }), 5);
  const c = JSON.parse(JSON.stringify(s));
  run(s, () => none, 3); run(c, () => none, 3);
  expect(c.dist).toBe(s.dist); expect(c.seed).toBe(s.seed);
});
test('parado e ultrapassado, faltam mais carros do que a cota', () => {
  const s = createGame(5); let lost = 0;
  for (let i = 0; i < 20 * 120; i++) lost += step(s, { gas: false, brake: true, steer: 0 }, 1 / 120).filter(e => e.type === 'lost').length;
  expect(lost).toBeGreaterThan(1);
  expect(s.passed).toBe(-lost);
  expect(s.quota - s.passed).toBe(45 + lost);
});

const sprint = (choose, goal = 75) => { const s = createGame(1); s.rivals = []; let t = 0; while (s.v < goal && t < 60) { s.rivals = []; s.x = 0; step(s, { gas: true, brake: false, steer: 0, ...choose(s) }, 1 / 120); t += 1 / 120; } return t; };
test('câmbio manual bem usado ganha do automático, mal usado perde', () => {
  const top = CFG.gears, auto = sprint(() => ({}));
  const good = sprint(s => ({ manual: true, shift: s.v > top[s.gear - 1] * .94 ? 1 : 0 }));
  const lazy = sprint(s => ({ manual: true, shift: s.gear < 6 ? 1 : 0 }));
  expect(good).toBeLessThan(auto); expect(good).toBeGreaterThan(auto * .85); expect(lazy).toBeGreaterThan(auto * 1.2);
  const stuck = createGame(1); for (let i = 0; i < 120 * 10; i++) { stuck.rivals = []; stuck.x = 0; step(stuck, { gas: true, brake: false, steer: 0, manual: true }, 1 / 120); }
  expect(stuck.gear).toBe(1); expect(stuck.v).toBeLessThanOrEqual(top[0] * 1.01);
});
test('automático passa pelas 6 marchas e não reduz com giro alto no manual', () => {
  const s = createGame(1), seen = new Set(); for (let i = 0; i < 120 * 20; i++) { s.rivals = []; s.x = 0; step(s, { gas: true, brake: false, steer: 0 }, 1 / 120); seen.add(s.gear); }
  expect([...seen]).toEqual([1, 2, 3, 4, 5, 6]);
  const ev = step(s, { gas: true, brake: false, steer: 0, manual: true, shift: -1 }, 1 / 120); expect(ev[0].type).toBe('grind'); expect(s.gear).toBe(6);
});
const bend = () => { const s = createGame(1); s.road = [{ start: -200, len: 9000, c: 0.003 }]; s.hills = [{ start: -300, len: 100, h: 0 }, { start: 9000, len: 100, h: 0 }]; s.dist = 200; s.v = 78; return s; };
const slideRun = drive => { const s = bend(), ev = []; for (let i = 0; i < 120 * 6; i++) { s.rivals = []; if (!s.skid) s.x = 0; ev.push(...step(s, { gas: true, brake: false, steer: s.skid ? drive(s) : 1 }, 1 / 120).map(e => e.type)); if (ev.includes('saved') || ev.includes('spin')) break; } return ev; };
test('derrapagem: golpe e contragolpe salvam, quem não reage roda', () => {
  const ok = slideRun(s => s.skidStep ? -s.skid : s.skid); expect(ok).toContain('skid'); expect(ok).toContain('saved');
  const bad = slideRun(() => 0); expect(bad).toContain('spin'); expect(bad).not.toContain('saved');
});
test('lombada faz saltar em alta e não em baixa velocidade', () => {
  const hop = v => { const s = createGame(1), ev = []; s.road = [{ start: -200, len: 9000, c: 0 }]; s.hills = [{ start: 100, len: 150, h: 4 }, { start: 9000, len: 100, h: 0 }];
    for (let i = 0; i < 120 * 12; i++) { s.rivals = []; if (!s.air) s.v = v; ev.push(...step(s, none, 1 / 120).map(e => e.type)); } expect(s.y).toBe(0); return ev; };
  expect(hop(80)).toContain('land'); expect(hop(35)).not.toContain('jump');
});
