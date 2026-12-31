// CarToon Racing: regras do jogo, sem tela, som nem teclado.
// O estado é JSON puro, então serve igual no navegador, em testes e em React Native.
// Distâncias em metros, velocidades em m/s. x vai de -1 (borda esquerda) a 1 (borda direita).

// Suba este número sempre que mudar uma regra: corridas de outra versão não entram no ranking.
export const ENGINE_VERSION = 3;

export const CFG = {
  dayLength: 120,        // segundos de um dia completo
  vmax: 84,              // 84 m/s aparecem como 302 km/h
  accel: 26, brake: 58, coast: 7,
  steer: 1.55,           // meias-pistas por segundo em alta
  drift: 0.022,          // quanto a curva empurra para fora
  rivalSpeed: 34,
  view: 340,             // até onde existem rivais à frente
  lanes: [-0.62, 0, 0.62],
  carW: 0.34, carL: 4.4, // caixa de colisão
  crashSpeed: 16, crashShield: 1.5,
  quotas: [45, 58, 68, 78, 86, 94, 100],
  gravity: 13, clearance: 1.1,      // altura livre para passar por cima de um rival no salto
  skidLoad: 14.5, skidHeat: 0.75,   // força da curva que solta a traseira, e quanto tempo ela aguenta
  skidWindow: 0.8, skidLimit: 2.4,  // tempo para o golpe contrário e tempo total antes de rodar
  gears: [17, 30, 44, 58, 71, 84], // velocidade final de cada marcha
};

export const PHASES = [
  { at: 0,    id: 'dia',        name: 'Manhã',      tip: 'Pista seca, pé embaixo' },
  { at: 0.18, id: 'neve',       name: 'Neve',       tip: 'O carro escorrega' },
  { at: 0.34, id: 'entardecer', name: 'Entardecer', tip: 'A luz está acabando' },
  { at: 0.49, id: 'chuva',      name: 'Tempestade', tip: 'Asfalto molhado, freie antes' },
  { at: 0.68, id: 'noite',      name: 'Noite',      tip: 'Siga as lanternas' },
  { at: 0.82, id: 'neblina',    name: 'Neblina',    tip: 'Eles aparecem em cima da hora' },
  { at: 0.95, id: 'amanhecer',  name: 'Amanhecer',  tip: 'Últimos segundos do dia' },
];
export const phaseAt = t => PHASES.findLast(p => t >= p.at) ?? PHASES[0];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Giro do motor, de 0 a 1 (1 = limite da marcha). */
export const revsOf = s => clamp(s.v / CFG.gears[s.gear - 1], 0, 1);
// Math.exp e ** podem variar no último dígito entre navegadores, e o servidor refaz a corrida
// inteira para conferir o placar. Só contas básicas e raiz quadrada, que são iguais em todos.
const pow16 = a => { const r = Math.sqrt(a), q = Math.sqrt(Math.sqrt(Math.sqrt(r))); return a * r * q * Math.sqrt(q); }; // ~a^1.6
const expNeg = a => { let sum = 1; for (let n = 14; n > 0; n--) sum = 1 - a / n * sum; return sum; };                    // e^-a, a pequeno
const smooth = t => t * t * (3 - 2 * t);
export const snowAt = t => smooth(clamp(Math.min((t - 0.16) / 0.04, (0.36 - t) / 0.04), 0, 1));
export const rainAt = t => smooth(clamp(Math.min((t - 0.47) / 0.04, (0.70 - t) / 0.04), 0, 1));

function rnd(s) { // mulberry32 com a semente guardada no estado
  s.seed = (s.seed + 0x6D2B79F5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (s, a, b) => a + rnd(s) * (b - a);
export const quotaFor = day => CFG.quotas[day - 1] ?? CFG.quotas.at(-1) + (day - CFG.quotas.length) * 4;

export function createGame(seed = 1) {
  const s = {
    seed: seed | 0, over: false, day: 1, clock: 0, dist: 0,
    x: 0, vx: 0, v: 0, shield: 0, offroad: false, gear: 1, cut: 0,
    passed: 0, total: 0, quota: quotaFor(1), met: false, crashes: 0,
    rivals: [], nextId: 1, nextGap: 0, lastOpen: 1, lastDouble: false,
    road: [{ start: -50, len: 330, c: 0 }], hills: [{ start: -200, len: 100, h: 0 }],
    y: 0, vy: 0, air: 0,                                       // altura, velocidade vertical e tempo no ar
    skid: 0, skidStep: 0, skidT: 0, skidHold: 0, heat: 0, tired: 0, // skid: lado para onde a traseira escapa
  };
  extendRoad(s);
  for (let r = 90; r < CFG.view;) r = spawnRow(s, r);
  return s;
}

// Lombadas curtas fazem o carro saltar; subidas e vales longos só mudam a paisagem.
function extendHills(s) {
  while (s.hills.length > 1 && s.hills[0].start + s.hills[0].len < s.dist - 60) s.hills.shift();
  for (;;) {
    const last = s.hills.at(-1), end = last.start + last.len;
    if (end > s.dist + 1500) return;
    const jump = rnd(s) < 0.5;
    s.hills.push(jump
      ? { start: end + between(s, 260, 760), len: between(s, 130, 175), h: between(s, 2.8, 4.2) }
      : { start: end + between(s, 160, 520), len: between(s, 280, 420), h: (rnd(s) < 0.5 ? -1 : 1) * between(s, 3, 5) });
  }
}
/** Altura da pista, em metros, no ponto z. */
export function groundAt(s, z) {
  for (const h of s.hills) if (z < h.start + h.len) return z <= h.start ? 0 : h.h * smooth(1 - Math.abs(2 * (z - h.start) / h.len - 1));
  return 0;
}
// Acompanha o chão e decola quando ele desce mais rápido do que a gravidade puxa.
function fly(s, from, dt, events) {
  const ground = groundAt(s, s.dist), climb = (ground - from) / dt, fall = s.vy - CFG.gravity * dt;
  if (!s.air && fall <= climb) { s.y = ground; s.vy = climb; return; }
  const was = s.air; s.air += dt; s.vy = fall; s.y += fall * dt;
  if (was < 0.2 && s.air >= 0.2) events.push({ type: 'jump' });
  if (s.y > ground) return;
  if (s.air >= 0.2) events.push({ type: 'land', force: clamp((climb - fall) / 9, 0.2, 1), air: s.air });
  s.y = ground; s.vy = climb; s.air = 0;
}
// Derrapagem: a traseira escapa para fora em curva forte com velocidade. Para recuperar, vire para o lado
// em que o carro escorrega e, logo depois, dê o golpe contrário. Quem demora vê a traseira chicotear e roda.
function slide(s, input, slick, dt, events) {
  s.tired = Math.max(0, s.tired - dt);
  if (!s.skid) {
    const c = curveAt(s, s.dist), side = c > 0 ? 1 : -1, load = Math.abs(c) * s.v * s.v;
    const over = load - CFG.skidLoad * (1 - 0.3 * slick);
    if (over > 0 && !s.tired && !s.air && !input.brake && input.steer * side > -0.5) s.heat += dt * (input.gas ? 1 : 0.3) * (input.steer * side > 0.5 ? 1.5 : 0.7);
    else s.heat = Math.max(0, s.heat - dt * 2);
    if (s.heat < CFG.skidHeat) return;
    s.skid = -side; s.skidStep = s.skidT = s.skidHold = s.heat = 0;
    events.push({ type: 'skid', side: s.skid });
  }
  s.skidT += dt; s.skidHold += dt;
  if (!s.skidStep) { if (input.steer * s.skid > 0.5) { s.skidStep = 1; s.skidHold = 0; events.push({ type: 'counter' }); } }
  else if (s.skidHold > 0.08 && input.steer * s.skid < -0.5) { endSlide(s); events.push({ type: 'saved' }); return; }
  else if (s.skidHold > CFG.skidWindow) { s.skid = -s.skid; s.skidStep = 0; s.skidHold = 0; events.push({ type: 'skid', side: s.skid }); }
  if (s.skidT > CFG.skidLimit) {
    endSlide(s); s.v = Math.min(s.v, CFG.crashSpeed); s.shield = CFG.crashShield;
    events.push({ type: 'spin' });
  }
}
function endSlide(s) { s.skid = s.skidStep = s.skidT = s.skidHold = s.heat = 0; s.tired = 5; }

function extendRoad(s) {
  extendHills(s);
  while (s.road[0].start + s.road[0].len < s.dist - 50) s.road.shift();
  for (;;) {
    const last = s.road.at(-1), end = last.start + last.len;
    if (end > s.dist + 1500) return;
    const straight = last.c !== 0 && rnd(s) < 0.45;
    const hard = clamp(0.55 + s.day * 0.08, 0, 1);
    s.road.push({
      start: end, len: straight ? between(s, 120, 380) : between(s, 220, 620),
      c: straight ? 0 : (rnd(s) < 0.5 ? -1 : 1) * between(s, 0.0011, 0.0022 + 0.0014 * hard),
    });
  }
}
export function curveAt(s, z) {
  for (const r of s.road) if (z < r.start + r.len) {
    return r.c * smooth(clamp(Math.min((z - r.start) / 80, (r.start + r.len - z) / 80), 0, 1));
  }
  return 0;
}

function addRival(s, rel, lane, behind) {
  s.rivals.push({
    id: s.nextId++, rel, x: CFG.lanes[lane], lane, tint: Math.floor(rnd(s) * 6),
    v: CFG.rivalSpeed, passed: !!behind, signal: 0,
    think: rnd(s) < clamp((s.day - 1) * 0.14 + 0.08, 0, 0.5) ? between(s, 1, 5) : 1e9,
  });
}
// Cada fileira deixa sempre uma faixa aberta; duas fileiras duplas seguidas ganham espaço para trocar.
function spawnRow(s, rel) {
  const tight = clamp(1 - (s.day - 1) * 0.07, 0.62, 1);
  const double = rnd(s) < clamp(0.3 + s.day * 0.05, 0, 0.6);
  let gap = between(s, 42, 92) * tight, open = Math.floor(rnd(s) * 3);
  if (double) {
    if (s.lastDouble) gap = Math.max(gap, 48 + 30 * Math.abs(open - s.lastOpen));
    [0, 1, 2].filter(l => l !== open).forEach((l, i) => addRival(s, rel + gap + i * between(s, 0, 7), l));
    s.lastOpen = open;
  } else addRival(s, rel + gap, open);
  s.lastDouble = double;
  return rel + gap;
}

function moveRivals(s, dt, events) {
  for (const r of s.rivals) {
    r.rel += (r.v - s.v) * dt;
    // Quem vem de trás desvia do jogador lento.
    if (r.rel < -5 && r.rel > -34 && Math.abs(CFG.lanes[r.lane] - s.x) < 0.45)
      r.lane = CFG.lanes.reduce((b, l, i) => Math.abs(l - s.x) > Math.abs(CFG.lanes[b] - s.x) ? i : b, 0);
    if (r.signal) {
      r.think -= dt;
      if (r.think <= 0) { if (laneFree(s, r, r.lane + r.signal)) r.lane += r.signal; r.signal = 0; r.think = between(s, 3, 7); }
    } else if (r.rel > 40 && (r.think -= dt) <= 0) {
      const dir = r.lane === 0 ? 1 : r.lane === 2 ? -1 : rnd(s) < 0.5 ? -1 : 1;
      if (laneFree(s, r, r.lane + dir)) { r.signal = dir; r.think = 0.8; } else r.think = 1.5;
    }
    const goal = CFG.lanes[r.lane], step = 0.75 * dt;
    r.x += clamp(goal - r.x, -step, step);

    if (!r.passed && r.rel < 0) {
      r.passed = true; s.passed++; s.total++;
      events.push({ type: 'pass', side: Math.sign(r.x - s.x) });
      if (!s.met && s.passed >= s.quota) { s.met = true; events.push({ type: 'quota' }); }
    } else if (r.passed && r.rel > 0) {
      r.passed = false;
      // Pode ficar negativo: quem é ultrapassado antes de passar alguém tem mais carros a passar do que a cota.
      if (!s.met) { s.passed--; s.total--; events.push({ type: 'lost' }); }
    }
  }
  s.rivals = s.rivals.filter(r => r.rel > -90 && r.rel < CFG.view + 120);
  let far = -Infinity, near = Infinity;
  for (const r of s.rivals) { far = Math.max(far, r.rel); near = Math.min(near, r.rel); }
  if (s.v > CFG.rivalSpeed && far < CFG.view) spawnRow(s, Math.max(far, CFG.view - 60));
  if (s.v < CFG.rivalSpeed - 3 && near > -25) addRival(s, -80, Math.floor(rnd(s) * 3), true);
}
// Só troca se a faixa estiver vaga e se ainda sobrar passagem ao redor.
function laneFree(s, me, lane) {
  if (lane < 0 || lane > 2) return false;
  const used = new Set([lane, me.lane]);
  for (const o of s.rivals) if (o !== me && Math.abs(o.rel - me.rel) < 38) used.add(o.lane + (o.signal || 0)), used.add(o.lane);
  return used.size < 3 && !s.rivals.some(o => o !== me && Math.abs(o.rel - me.rel) < 26 && (o.lane === lane || o.lane + o.signal === lane));
}

// Câmbio. No automático a força é sempre a mesma. No manual, cada marcha rende mais que o automático
// perto do giro certo, quase nada com o giro baixo, e para de acelerar no limite.
function gearbox(s, input, dt, events) {
  const top = CFG.gears; s.cut = Math.max(0, s.cut - dt);
  if (!input.manual) {
    const was = s.gear;
    while (s.gear < 6 && s.v > top[s.gear - 1] * 0.97) s.gear++;
    while (s.gear > 1 && s.v < top[s.gear - 2] * 0.82) s.gear--;
    if (s.gear !== was) events.push({ type: 'gear', gear: s.gear, up: s.gear > was });
    return 1;
  }
  const next = s.gear + (input.shift || 0);
  if (next !== s.gear && next >= 1 && next <= 6) {
    if (next < s.gear && s.v > top[next - 1] * 1.04) events.push({ type: 'grind' }); // reduzir cedo demais estouraria o motor
    else { events.push({ type: 'gear', gear: next, up: next > s.gear }); s.gear = next; s.cut = 0.1; }
  }
  if (s.cut) return 0.15;
  const r = s.v / top[s.gear - 1];
  if (s.gear < 6 && r > 0.95) return Math.max(0, (1 - r) / 0.05) * 1.2;
  return s.gear === 1 ? 1.2 : 0.3 + 0.9 * clamp((r - 0.2) / 0.4, 0, 1);
}

/** Avança o jogo. input: { gas, brake, steer: -1..1, manual, shift: -1..1 }. Devolve a lista de eventos do passo. */
export function step(s, input, dt) {
  const events = [];
  if (s.over) return events;
  const before = phaseAt(s.clock / CFG.dayLength).id;
  s.clock += dt;
  const t = Math.min(1, s.clock / CFG.dayLength), snow = snowAt(t), rain = rainAt(t), slick = Math.max(snow, rain * 0.5);

  const pull = gearbox(s, input, dt, events);
  if (s.air) s.v -= 1.5 * dt; // no ar não há tração nem freio
  else if (input.brake) s.v -= CFG.brake * (1 - slick * 0.45) * dt;
  else if (input.gas) s.v += pull * CFG.accel * (1 - pow16(s.v / CFG.vmax)) * dt;
  else s.v -= CFG.coast * dt;
  s.v = clamp(s.v, 0, CFG.vmax);

  const grip = 11 - 8 * slick, ratio = s.v / CFG.vmax;
  slide(s, input, slick, dt, events);
  if (s.skid) s.v = Math.max(0, s.v - 7 * dt);
  const target = input.steer * CFG.steer * Math.min(1, ratio * 2.6) * (s.skid ? 0.25 : 1) + s.skid * 0.15;
  s.vx += (target - s.vx) * (1 - expNeg((s.air ? 1.2 : grip) * dt));
  s.x += s.vx * dt - curveAt(s, s.dist) * s.v * s.v * CFG.drift * (1 + slick * 0.35) * dt;

  const wasOff = s.offroad;
  s.offroad = Math.abs(s.x) > 0.9;
  if (s.offroad) {
    s.x = clamp(s.x, -1.02, 1.02);
    if (s.v > 40 && !s.air) s.v -= 34 * dt;
    if (!wasOff) events.push({ type: 'edge' });
  }

  const from = groundAt(s, s.dist);
  s.dist += s.v * dt;
  fly(s, from, dt, events);
  s.shield = Math.max(0, s.shield - dt);
  extendRoad(s);
  moveRivals(s, dt, events);

  if (!s.shield) {
    const hit = s.rivals.find(r => Math.abs(r.rel) < CFG.carL && Math.abs(r.x - s.x) < CFG.carW
      && s.y - groundAt(s, s.dist + r.rel) < CFG.clearance); // no salto dá para passar por cima
    if (hit) {
      const side = Math.sign(s.x - hit.x) || 1;
      events.push({ type: 'crash', force: clamp((s.v - hit.v) / 50, 0.3, 1) });
      s.v = Math.min(s.v, CFG.crashSpeed); s.vx = side * 0.9; s.shield = CFG.crashShield; s.crashes++; endSlide(s);
      hit.rel = Math.max(hit.rel, CFG.carL);
    }
  }

  if (t >= 1) {
    if (s.met) {
      const extra = s.passed - s.quota, bonus = Math.min(20, Math.floor(extra / 2));
      s.day++; s.clock = 0; s.passed = 0; s.met = false; s.quota = quotaFor(s.day) - bonus;
      events.push({ type: 'day', day: s.day, bonus });
    } else { s.over = true; events.push({ type: 'over' }); }
  } else {
    const p = phaseAt(t);
    if (p.id !== before) events.push({ type: 'phase', phase: p });
  }
  return events;
}

/** Piloto automático: dirige a demonstração da abertura e mede a dificuldade nos testes. */
export function createPilot({ react = 0.25, sight = 1.9, slip = 0 } = {}) {
  let wait = 0, goal = 0, brake = false;
  return (s, dt) => {
    if ((wait -= dt) <= 0) {
      wait = react * (0.7 + Math.random() * 0.6);
      const close = Math.max(1, s.v - CFG.rivalSpeed), foggy = phaseAt(s.clock / CFG.dayLength).id === 'neblina';
      const range = foggy ? 45 : 260;
      const free = CFG.lanes.map(l => {
        let d = range;
        for (const r of s.rivals) if (r.rel > -5 && r.rel < d && (Math.abs(r.x - l) < 0.42 || Math.abs(CFG.lanes[r.lane] - l) < 0.1)) d = Math.max(0, r.rel);
        return d;
      });
      const score = free.map((d, i) => Math.min(d, close * sight) - Math.abs(CFG.lanes[i] - s.x) * 22);
      let i = score.indexOf(Math.max(...score));
      if (Math.random() < slip) i = Math.floor(Math.random() * 3);
      goal = CFG.lanes[i];
      brake = s.v > 45 && s.rivals.some(r => r.rel > 0 && r.rel < close * 0.55 && Math.abs(r.x - s.x) < 0.38);
    }
    if (s.skid && s.skidHold > react) return { gas: true, brake: false, steer: s.skidStep ? -s.skid : s.skid };
    return { gas: !brake, brake, steer: clamp((goal - s.x) * 6, -1, 1) };
  };
}
