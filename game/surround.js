// "Surround" para fone e caixas estéreo: abre os lados da música e soma reflexos curtos, como um som vindo
// de toda a cabine. Recebe a música em `input` e devolve um liga/desliga. Só Web Audio, sem arquivos.
const WIDE = 1.9, ECHO = 0.28, ROOM = 0.16;

export function surround(ac, input, out = ac.destination) {
  const gain = (v, ...to) => { const g = ac.createGain(); g.gain.value = v; for (const t of to) g.connect(t); return g; };
  const dry = gain(1, out), wet = gain(0, out);
  input.connect(dry); const feed = gain(1); input.connect(feed);
  feed.channelCount = 2; feed.channelCountMode = 'explicit';
  const split = ac.createChannelSplitter(2), join = ac.createChannelMerger(2); feed.connect(split); join.connect(wet);
  // meio (o que é igual nos dois lados: voz, bumbo) fica onde está; a diferença entre os lados é ampliada
  const mid = gain(1), side = gain(1);
  for (const [ch, sign] of [[0, 1], [1, -1]]) {
    const m = gain(0.5, mid), s = gain(0.5 * sign, side); split.connect(m, ch); split.connect(s, ch);
  }
  mid.connect(join, 0, 0); mid.connect(join, 0, 1);
  const left = gain(WIDE), right = gain(-WIDE); side.connect(left); side.connect(right); left.connect(join, 0, 0); right.connect(join, 0, 1);
  // reflexos cruzados: um lado responde no outro, atrasado e mais abafado
  for (const [from, to, time] of [[0, 1, 0.017], [1, 0, 0.023]]) {
    const d = ac.createDelay(0.1), f = ac.createBiquadFilter(), g = gain(ECHO); d.delayTime.value = time; f.type = 'lowpass'; f.frequency.value = 4500;
    split.connect(d, from); d.connect(f).connect(g); g.connect(join, 0, to);
  }
  // ambiente: cauda curta de ruído, diferente em cada ouvido
  const len = Math.round(ac.sampleRate * 0.7), tail = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0, seed = 7; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 1073741824 - 1) * (1 - i / len) ** 3; } }
  const room = ac.createConvolver(), high = ac.createBiquadFilter(); room.buffer = tail; high.type = 'highpass'; high.frequency.value = 300; // grave sem eco
  feed.connect(high).connect(room).connect(gain(ROOM, wet));
  return on => { const t = ac.currentTime; dry.gain.setTargetAtTime(on ? 0 : 1, t, 0.05); wet.gain.setTargetAtTime(on ? 0.9 : 0, t, 0.05); };
}
