// Rádio do carro: o piloto escolhe a música, e no fim dela a próxima entra por cima, sem silêncio.
import { surround } from './surround.js';
const $ = id => document.getElementById(id);
export const SONGS = [
  { name: 'Brisa do Litoral', file: 'brisa-do-litoral' },
  { name: 'Avenida Neon', file: 'avenida-neon' },
  { name: 'Pé na Tábua', file: 'pe-na-tabua' },
  { name: 'Turbo 16 Bits', file: 'turbo-16-bits' },
  { name: 'Reta Final', file: 'reta-final' },
];
const VOLUME = 0.45, FADE = 3; // segundos em que uma música some e a outra aparece

export function createRadio(store) {
  const decks = [new Audio(), new Audio()]; for (const d of decks) d.preload = 'none';
  const saved = store.get('radio'), at = SONGS.findIndex(s => s.file === saved);
  let i = saved === 'off' ? SONGS.length : Math.max(0, at), muted = false, low = false, awake = false; // a última posição é o rádio desligado
  let live = 0, fading = false, mix = 1;
  const level = () => decks.forEach((d, k) => {
    const share = k === live ? Math.sin(mix * Math.PI / 2) : Math.cos(mix * Math.PI / 2);
    d.volume = Math.max(0, Math.min(1, VOLUME * (low ? 0.35 : 1) * share)); d.muted = muted;
  });
  // Surround: a música passa pelo Web Audio. Só ligamos isso depois que o navegador libera o som (num clique),
  // porque um tocador ligado a um contexto parado ficaria mudo.
  let wide = store.get('surround') !== 'off', ac = null, setWide = null, wiring = false;
  function wire() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    if (setWide) { if (ac.state !== 'running') ac.resume(); return; }
    if (!wide || wiring) return;
    ac ??= new AC(); wiring = true;
    ac.resume().then(() => {
      const bus = ac.createGain(); for (const d of decks) ac.createMediaElementSource(d).connect(bus);
      setWide = surround(ac, bus); setWide(wide);
    }).catch(() => {}).finally(() => { wiring = false; });
  }
  const shown = () => { const b = $('wide'), text = wide ? 'Surround ligado' : 'Surround desligado'; b.setAttribute('aria-pressed', String(wide)); b.title = text; b.setAttribute('aria-label', text); };
  const src = k => `/music/${SONGS[k].file}.mp3`;
  const label = () => { $('song').textContent = SONGS[i] ? SONGS[i].name : 'Desligado'; };
  const load = (d, k) => { if (!d.src.endsWith(src(k))) d.src = src(k); };
  const go = d => d.play().catch(() => { /* o navegador só deixa tocar depois de um clique */ });
  function tune() {
    label(); if (!awake) return;
    wire();
    if (fading) { fading = false; mix = 1; decks[1 - live].pause(); }
    if (!SONGS[i]) return decks[live].pause();
    load(decks[live], i); level(); go(decks[live]);
  }
  // Safari só libera um tocador que já tenha tocado num clique, então o segundo é acordado sem som.
  function unlock() {
    const d = decks[1 - live]; if (d.src) return;
    load(d, SONGS[i] ? (i + 1) % SONGS.length : 0); d.muted = true;
    d.play().then(() => { if (!fading) { d.pause(); d.currentTime = 0; } }).catch(() => {});
  }
  function follow() {
    const old = decks[live]; fading = true; live = 1 - live; i = (i + 1) % SONGS.length; mix = 0; label();
    const d = decks[live]; load(d, i); d.currentTime = 0; level(); go(d);
    const timer = setInterval(() => {
      if (!fading) return clearInterval(timer);
      mix = Math.min(1, d.currentTime / FADE); if (old.ended) mix = Math.max(mix, 0.7);
      if (mix >= 1) { fading = false; old.pause(); clearInterval(timer); }
      level();
    }, 50);
  }
  for (const d of decks) {
    d.addEventListener('timeupdate', () => { if (d === decks[live] && !fading && d.duration && d.duration - d.currentTime < FADE + 0.3) follow(); });
    d.addEventListener('ended', () => { if (d === decks[live] && !fading && SONGS[i]) follow(); });
  }
  function next(d) {
    i = (i + d + SONGS.length + 1) % (SONGS.length + 1); store.set('radio', SONGS[i]?.file ?? 'off'); awake = true; unlock(); tune();
  }
  $('prev').addEventListener('click', e => { e.currentTarget.blur(); next(-1); });
  $('next').addEventListener('click', e => { e.currentTarget.blur(); next(1); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) decks.forEach(d => d.pause()); else if (awake) tune(); });
  $('wide').addEventListener('click', e => { e.currentTarget.blur(); wide = !wide; store.set('surround', wide ? 'on' : 'off'); shown(); wire(); setWide?.(wide); });
  label(); shown();
  return { next, start() { wire(); if (awake && !decks[live].paused) return; awake = true; unlock(); tune(); }, mute(m) { muted = m; level(); }, duck(on) { low = on; level(); } };
}
