// Liga teclado, toque, som, painel e telas ao motor do jogo.
import { createGame, step, createPilot, CFG, PHASES, phaseAt, rainAt, revsOf, groundAt } from './engine.js';
import { createRecorder, HZ } from './replay.js';
import { createRanking } from './ranking.js';
import { createRenderer, CARS, WHEELS } from './render-arcade.js';
import { createSound } from './sound.js';
import { createRadio } from './radio.js';

export async function startGame() {
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const sound = createSound();
let view;
try { view = await createRenderer($('c'), { calm, onThunder: () => mode === 'race' && sound.play({ type: 'thunder' }) }); }
catch (e) { $('text').textContent = 'Não consegui abrir o 3D neste navegador. Recarregue a página ou tente em outro.'; $('go').hidden = true; throw e; }
$('go').disabled = false; $('go').textContent = 'Largar';
// Botões de ícone: o nome e o estado ficam na dica do mouse e para leitores de tela.
const icon = (id, label, on) => { const b = $(id); b.title = label; b.setAttribute('aria-label', label); b.classList.toggle('off', !on); };
const looks = lite => icon('gfx', lite ? 'Gráficos leves' : 'Gráficos altos', !lite);
const store = { get(k) { try { return localStorage.getItem('endurance.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('endurance.' + k, v); } catch { /* sem armazenamento */ } } };

// Cor do carro: bolinhas no menu, com o carro pintado na hora. A escolha fica guardada no navegador.
const COLORS = [['Vermelho', '#ff2233'], ['Laranja', '#ff7a00'], ['Amarelo', '#ffd21f'], ['Verde', '#18c25a'], ['Azul', '#1479ff'], ['Roxo', '#9a3cff'], ['Rosa', '#ff4fa8'], ['Branco', '#f7f7ff'], ['Grafite', '#3a3f55']];
const RIMS = [['Amarela', '#ffe25a'], ['Prata', '#cfd6e6'], ['Branca', '#ffffff'], ['Grafite', '#59607c'], ['Bronze', '#b8763a'], ['Vermelha', '#ff3347'], ['Azul', '#2f8dff'], ['Verde', '#35d873'], ['Rosa', '#ff6fb8']];
// Fileira de bolinhas: escolhe com clique ou setas e guarda no navegador.
function swatches(host, list, key, apply) {
  const use = k => { apply(list[k][1]); store.set(key, list[k][0]); view.photo($('shot')); [...host.children].forEach((b, n) => { b.setAttribute('aria-checked', n === k); b.tabIndex = n === k ? 0 : -1; }); };
  list.forEach(([name, hex], k) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.title = name; b.setAttribute('aria-label', name); b.style.setProperty('--c', hex);
    b.addEventListener('click', () => use(k));
    b.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code]; if (!d) return;
      e.preventDefault(); e.stopPropagation(); const n = (k + d + list.length) % list.length; use(n); host.children[n].focus();
    });
    host.append(b);
  });
  use(Math.max(0, list.findIndex(c => c[0] === store.get(key))));
}
let wheel = Math.max(0, WHEELS.findIndex(w => w[0] === store.get('roda')));
function fitWheels(k) { wheel = (k + WHEELS.length) % WHEELS.length; const [id, name] = WHEELS[wheel]; $('rim').textContent = name; view.wheels(id); store.set('roda', id); view.photo($('shot')); }
$('rimprev').addEventListener('click', () => fitWheels(wheel - 1)); $('rimnext').addEventListener('click', () => fitWheels(wheel + 1));
// Abas da garagem: carro ou rodas. Nas rodas a câmera vai para o lado.
function tab(rims) { $('ride').classList.toggle('rims', rims); $('tabcar').setAttribute('aria-pressed', !rims); $('tabrim').setAttribute('aria-pressed', rims); }
$('tabcar').addEventListener('click', () => tab(false)); $('tabrim').addEventListener('click', () => { tab(true); view.face(1.2); });
// Modelo do carro: setas trocam, a foto mostra o escolhido na cor escolhida.
let car = Math.max(0, CARS.findIndex(c => c[0] === store.get('carro')));
async function pick(k) {
  car = (k + CARS.length) % CARS.length; const mine = car; $('model').textContent = CARS[car][1];
  try { await view.car(CARS[car][0]); } catch { if (mine === car && car) return pick(0); }
  if (mine === car) { store.set('carro', CARS[car][0]); view.photo($('shot')); }
}
// Garagem: some o menu e fica só o carro, que gira sozinho ou arrastando.
let garage = false, grab = null;
function showroom(on) {
  garage = on; if (!on) tab(false); view.garage(on); $('view').classList.toggle('garage', on); if (!on) view.photo($('shot'));
  $(on ? 'done' : 'look').focus({ preventScroll: true });
}
// Estilo dos carros: aparece na garagem, para qualquer jogador.
(await import('./style-lab.js')).createLab($('view'), view, store);
$('look').addEventListener('click', () => showroom(true)); $('done').addEventListener('click', () => showroom(false));
$('card').addEventListener('pointerdown', e => { if (garage && !e.target.closest('button')) { grab = [e.clientX, e.clientY]; $('card').setPointerCapture(e.pointerId); } });
$('card').addEventListener('pointermove', e => { if (!grab) return; view.turn((e.clientX - grab[0]) * .009, (e.clientY - grab[1]) * .006); grab = [e.clientX, e.clientY]; });
for (const x of ['pointerup', 'pointercancel']) $('card').addEventListener(x, () => { grab = null; });
$('carprev').addEventListener('click', () => pick(car - 1)); $('carnext').addEventListener('click', () => pick(car + 1));
view.resize(); await pick(car);
swatches($('colors'), COLORS, 'cor', view.paint); swatches($('tints'), RIMS, 'cor-roda', view.rims); fitWheels(wheel);

if (store.get('graficos') === 'leves' && !view.lite) view.toggleLite();
looks(view.lite);

const ranking = createRanking(store), radio = createRadio(store);
let manual = store.get('cambio') === 'manual', shift = 0;
let mode = 'demo', left = 0, hold = 0, light = '', recorder = null, run = null, game, pilot = createPilot({ react: .2 }), last = 0, toastTimer;
let muted = store.get('mute') === '1', best = JSON.parse(store.get('best') || 'null');
const held = new Set();
const KEYS = { ArrowUp: 'gas', KeyW: 'gas', Space: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const seed = () => (Math.random() * 2 ** 31) | 0;
const km = d => (d / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function demo() { game = createGame(seed()); game.v = 60; game.clock = CFG.dayLength * .03; }
function read() {
  if (mode === 'demo') return pilot(game, 1 / 60);
  const brake = held.has('brake');
  return { manual, gas: !brake && (coarse || held.has('gas')), brake, steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0) };
}
function toast(title, text) {
  const el = $('toast'); el.querySelector('b').textContent = title; el.querySelector('i').textContent = text;
  el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2200);
}
// Aviso grande de fim de dia, com a próxima fase.
function stage(day, quota, bonus) {
  const el = $('stage'), [a, b, c] = el.children;
  a.textContent = `Dia ${day - 1} completo!`; b.textContent = `Fase ${day}`; c.textContent = `Agora passe ${quota} carros` + (bonus ? ` (${bonus} a menos de bônus)` : '');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); $('toast').classList.remove('on');
}
function gears(on) { manual = on; store.set('cambio', on ? 'manual' : 'auto'); icon('box', on ? 'Câmbio manual (G)' : 'Câmbio automático (G)', true); $('box').querySelector('b').textContent = on ? 'M' : 'A'; $('view').classList.toggle('manual', on); }
// No celular o menu é pequeno: "Como jogar" e "Ranking" abrem só quando pedidos, um de cada vez.
function more(which) {
  for (const k of ['how', 'rank']) { const on = k === which && !$('card').classList.contains('show-' + k); $('card').classList.toggle('show-' + k, on); $('more' + k).setAttribute('aria-expanded', on); }
}
$('morehow').addEventListener('click', () => more('how')); $('morerank').addEventListener('click', () => more('rank'));
function card(title, text, button) {
  more(); $('card').dataset.mode = mode;
  $('how').hidden = mode !== 'demo'; $('end').hidden = mode !== 'pause';
  $('title').className = ''; $('title').textContent = title; $('text').textContent = text; $('go').textContent = button;
  $('best').textContent = best ? `Seu recorde: ${km(best.dist)} km, dia ${best.day}.` : '';
  $('card').hidden = false; $('touch').classList.remove('on');
  if (mode === 'pause') $('go').focus({ preventScroll: true });
}
// Semáforo da largada: o jogo só começa a contar (e a gravar os comandos) no verde.
const LIGHTS = 3;
function countdown(dt) {
  hold -= dt; left = 0; shift = 0;
  const next = hold > 1.2 ? 'red' : hold > 0 ? 'yellow' : '';
  if (next === light) return;
  light = next; sound.play({ type: 'light', go: !light });
  if (!light) { hold = 0; view.go(); setTimeout(() => mode === 'race' && game.day === 1 && toast('Dia 1', `Passe ${game.quota} carros`), 1200); }
}
function play() {
  sound.start(); radio.start(); shift = 0;
  if (mode !== 'pause') {
    run = ranking.takeRun(); recorder = createRecorder(); left = 0; // sem conexão, vale só para o recorde local
    game = createGame(run ? run.seed : seed()); crashes = since = 0; hold = LIGHTS; light = ''; $('toast').classList.remove('on');
  }
  mode = 'race'; radio.duck(false); $('stage').classList.remove('on'); ranking.hideResult(); held.clear(); more(); $('card').hidden = true; $('touch').classList.add('on'); $('go').blur();
}
function pause() {
  if (mode !== 'race') return;
  mode = 'pause'; held.clear(); radio.duck(true); card('Pausa', `Dia ${game.day}, ${km(game.dist)} km rodados.`, 'Continuar');
}
function finish(title, text) {
  mode = 'over';
  if (!best || game.dist > best.dist) { best = { dist: game.dist, day: game.day }; store.set('best', JSON.stringify(best)); }
  card(title, `${text}Você rodou ${km(game.dist)} km e ultrapassou ${Math.max(0, game.total)} ${game.total === 1 ? 'carro' : 'carros'}.`, 'Correr de novo');
  ranking.finish(run, recorder.finish(), { days: game.day - 1, passed: game.total }); run = null; focusResult();
}
// Espera soltar as teclas da corrida, para não escrever no apelido nem largar de novo sem querer.
function focusResult() { if (mode === 'over' && !held.size) $(ranking.waiting ? 'nick' : 'go').focus({ preventScroll: true }); }
function mute() { muted = !muted; sound.mute(muted); radio.mute(muted); store.set('mute', muted ? '1' : '0'); icon('mute', muted ? 'Som desligado (M)' : 'Som ligado (M)', !muted); }

function handle(e) {
  if (mode !== 'race') return;
  sound.play(e);
  view.event(e);
  if (e.type === 'crash' && view.crash(e.force, game.vx)) for (const ms of [420, 1150]) setTimeout(() => mode === 'race' && sound.play({ type: 'land', force: .8 }), ms);
  if (e.type === 'phase') toast(e.phase.name, e.phase.tip);
  if (e.type === 'quota') toast('Cota cumprida', 'Cada 2 carros a mais tiram 1 da cota de amanhã');
  if (e.type === 'day') stage(e.day, game.quota, e.bonus);
  if (e.type === 'grind') toast('Giro alto', 'Freie antes de reduzir a marcha');
  if (e.type === 'over') {
    const n = game.quota - game.passed;
    finish('Fim do dia', `Faltou passar ${n} ${n === 1 ? 'carro' : 'carros'} no dia ${game.day}. `);
  }
}

$('bar').insertAdjacentHTML('afterbegin', PHASES.map((p, i) => `<div style="background:${['#7fae3f', '#eef3f4', '#ff9a5c', '#4a6fb0', '#15101f', '#8d929b', '#ffd0b0'][i]};flex:${(PHASES[i + 1]?.at ?? 1) - p.at}"></div>`).join(''));
const put = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
// Quadro da esquerda. "Sem bater" conta os carros ultrapassados desde a última batida.
let crashes = 0, since = 0;
function info(t) {
  if (game.crashes !== crashes) { crashes = game.crashes; since = game.total; }
  const record = mode === 'race' && !!best && game.dist > best.dist, top = !best || record ? game : best;
  put('lv', String(game.day)); put('lvname', phaseAt(t).name);
  put('reclv', `Fase ${Math.max(top.day, best?.day ?? 1)}`); put('reckm', record ? 'novo recorde!' : `${km(top.dist)} km`); $('rec').classList.toggle('new', record);
  put('passes', String(Math.max(0, game.total))); put('clean', String(Math.max(0, game.total - since)));
}
function panel() {
  const t = Math.min(1, game.clock / CFG.dayLength);
  info(t);
  put('speed', String(Math.round(game.v * 3.6))); put('km', km(game.dist));
  const revs = revsOf(game); put('gear', String(game.gear)); $('revs').style.setProperty('--r', revs.toFixed(3)); $('revs').classList.toggle('red', manual && revs > .93 && game.gear < 6);
  put('met', game.met ? `+${game.passed - game.quota}` : String(game.quota - game.passed)); put('metl', game.met ? 'cota cumprida' : 'carros a passar');
  // Setas da derrapagem: primeiro para o lado em que o carro escorrega, depois o golpe contrário.
  const skid = mode === 'race' ? game.skid : 0; $('skid').classList.toggle('on', !!skid);
  if (skid) { const first = skid < 0 ? '←' : '→', then = skid < 0 ? '→' : '←', [, a, b] = $('skid').children; a.textContent = first; b.textContent = then; a.className = game.skidStep ? 'done' : 'now'; b.className = game.skidStep ? 'now' : ''; }
  for (const b of document.querySelectorAll('#touch button[data-k]')) b.classList.toggle('hint', !!skid && b.dataset.k === ((game.skidStep ? -skid : skid) < 0 ? 'left' : 'right'));
  put('phase', `Dia ${game.day}, ${phaseAt(t).name.toLowerCase()}`); $('mark').style.left = t * 100 + '%';
}

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyM' && !e.repeat) return mute();
  if (garage) {
    if (e.code === 'Escape') return showroom(false);
    const d = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.code]; if (d) { e.preventDefault(); view.turn(...d); }
    return;
  }
  if (e.code === 'KeyG' && !e.repeat) return gears(!manual);
  if (e.code === 'KeyR' && !e.repeat) return radio.next(1);
  if ((e.code === 'KeyE' || e.code === 'KeyQ') && !e.repeat && mode === 'race') { if (manual) shift = e.code === 'KeyE' ? 1 : -1; return; }
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) return mode === 'pause' ? play() : pause();
  const k = KEYS[e.code];
  if (mode === 'race' && k) { held.add(k); e.preventDefault(); }
  else if (e.code === 'Enter' && mode !== 'race' && !e.repeat && e.target.tagName !== 'BUTTON') { if (ranking.waiting) $('nick').focus(); else play(); }
  else if (k && e.code !== 'Space') e.preventDefault();
});
addEventListener('keyup', e => { const k = KEYS[e.code]; if (k && held.delete(k)) focusResult(); });
addEventListener('blur', () => { pause(); held.clear(); });
document.addEventListener('visibilitychange', () => document.hidden && pause());
for (const b of document.querySelectorAll('#gearpad button')) b.addEventListener('pointerdown', e => { e.preventDefault(); shift = +b.dataset.g; });
for (const b of document.querySelectorAll('#touch button[data-k]')) {
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held.add(b.dataset.k); });
  for (const x of ['pointerup', 'pointercancel']) b.addEventListener(x, () => held.delete(b.dataset.k));
}
$('go').addEventListener('click', play);
$('end').addEventListener('click', () => { if (mode === 'pause') finish('Corrida encerrada', ''); });
$('gfx').addEventListener('click', e => { e.currentTarget.blur(); const lite = view.toggleLite(); looks(lite); store.set('graficos', lite ? 'leves' : 'altos'); });
$('box').addEventListener('click', e => { e.currentTarget.blur(); gears(!manual); });
$('pause').addEventListener('click', e => { e.currentTarget.blur(); if (mode === 'pause') play(); else pause(); });
$('mute').addEventListener('click', e => { e.currentTarget.blur(); mute(); });
icon('mute', 'Som ligado (M)', true); if (muted) { muted = false; mute(); }
gears(manual);
new ResizeObserver(() => view.resize()).observe($('view'));

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const input = read();
  // Passo fixo: a mesma sequência de comandos sempre dá a mesma corrida, aqui e no servidor.
  if (mode === 'race' && hold > 0) countdown(dt);
  else if (mode === 'race' || mode === 'demo') {
    left += dt;
    while (left >= 1 / HZ && (mode === 'race' || mode === 'demo')) {
      left -= 1 / HZ;
      const now = shift && mode === 'race' ? { ...input, shift } : input; shift = 0; // a troca vale por um passo só
      if (mode === 'race') recorder.push(now);
      for (const e of step(game, now, 1 / HZ)) handle(e);
    }
    if (mode === 'demo' && (game.over || game.clock > CFG.dayLength * .14)) demo();
  }
  const waiting = mode === 'race' && hold > 0;
  sound.engine(game.v / CFG.vmax, game.gear, waiting && input.gas ? .8 : revsOf(game), input.gas, mode === 'race');
  sound.squeal(mode !== 'race' || game.air ? 0 : game.skid ? 1 : Math.min(.45, game.heat / CFG.skidHeat * .5));
  sound.rain(mode === 'race' ? rainAt(Math.min(1, game.clock / CFG.dayLength)) : 0);
  view.draw({ ...ahead(game, left), light: hold > 0 && mode !== 'demo' ? light || 'red' : '', intro: hold > 0 && mode !== 'demo' ? hold / LIGHTS : 0 }, input, now); panel();
  requestAnimationFrame(frame);
}
// Adianta só o desenho pelo resto do tempo que ainda não virou passo, para o movimento ficar liso.
function ahead(s, t) {
  const dist = s.dist + s.v * t;
  return { ...s, dist, y: s.air ? s.y + s.vy * t : groundAt(s, dist), x: s.x + s.vx * t, rivals: s.rivals.map(r => ({ ...r, rel: r.rel + (r.v - s.v) * t })) };
}

// Abertura: a arte fica um instante na tela depois que o jogo carregou; tecla ou toque pula.
{
  const el = $('splash'), hide = () => { el.classList.add('off'); removeEventListener('keydown', hide); };
  addEventListener('keydown', hide); el.addEventListener('pointerdown', hide);
  el.firstElementChild.decode().catch(() => {}).then(() => setTimeout(hide, 1800));
}
demo(); $('go').focus({ preventScroll: true });
if (best) $('best').textContent = `Seu recorde: ${km(best.dist)} km, dia ${best.day}.`;
view.resize(); requestAnimationFrame(t => { last = t; frame(t); });
if (process.env.NODE_ENV !== 'production') globalThis.__endurance = { get game() { return game; }, set drive(p) { pilot = p; }, get mode() { return mode; }, get light() { return light; } };
}
