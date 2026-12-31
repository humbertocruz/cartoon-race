// Grava os comandos da corrida e refaz a corrida a partir deles. Usado no navegador e no servidor.
import { createGame, step } from './engine.js';

export const HZ = 120;
export const MAX_BYTES = 600_000;
const MAX_TICKS = HZ * 120 * 60; // 60 dias de jogo, 2 horas de pista

const CODES = 72; // 12 combinações de pedal e volante, 3 de troca de marcha, câmbio manual ou não
const pack = i => (i.steer + 1) * 4 + (i.gas ? 2 : 0) + (i.brake ? 1 : 0) + 12 * ((i.shift || 0) + 1) + (i.manual ? 36 : 0);
const unpack = c => { const p = c % 12; return { steer: (p >> 2) - 1, gas: !!(p & 2), brake: !!(p & 1), shift: Math.floor(c / 12) % 3 - 1, manual: c >= 36 }; };

/** Cada trecho com o mesmo comando vira um número (duração * 128 + comando), em base 128. */
export function createRecorder() {
  const bytes = []; let code = -1, len = 0;
  const flush = () => { if (!len) return; let n = len * 128 + code; while (n > 127) { bytes.push(n % 128 + 128); n = Math.floor(n / 128); } bytes.push(n); len = 0; };
  return {
    push(input) { const c = pack(input); if (c !== code) { flush(); code = c; } len++; },
    finish() { flush(); return Uint8Array.from(bytes); },
  };
}

export function* decode(bytes) {
  for (let i = 0; i < bytes.length;) {
    let n = 0, k = 1, b;
    do { if (i >= bytes.length || k > 2 ** 35) throw new Error('gravação inválida'); b = bytes[i++]; n += (b & 127) * k; k *= 128; } while (b > 127);
    const code = n % 128, len = Math.floor(n / 128);
    if (code >= CODES || !len) throw new Error('gravação inválida');
    yield { input: unpack(code), len };
  }
}

/** Refaz a corrida até o último comando gravado. Quem encerra pela pausa fica com o placar daquele momento. */
export function replay(seed, bytes, maxTicks = MAX_TICKS) {
  let ticks = 0;
  const parts = [...decode(bytes)];
  for (const p of parts) ticks += p.len;
  if (ticks > Math.min(maxTicks, MAX_TICKS)) throw new Error('corrida longa demais para o tempo decorrido');
  const s = createGame(seed); let done = 0;
  for (const { input, len } of parts) for (let i = 0; i < len; i++) {
    if (s.over) throw new Error('comandos depois do fim');
    step(s, input, 1 / HZ); done++;
  }
  if (!done) throw new Error('corrida vazia');
  return { days: s.day - 1, passed: s.total, distance: Math.round(s.dist), crashes: s.crashes, ticks: done };
}
