// Som sintetizado na hora com Web Audio: motor, vento e efeitos. Nenhum arquivo de áudio.
export function createSound() {
  let ac, out, e1, e2, eg, lp, wg, rg, sg, sq, noise, muted = false;
  function start() {
    if (ac) { ac.resume(); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    ac = new AC(); out = ac.createGain(); out.gain.value = muted ? 0 : .5; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    lp = ac.createBiquadFilter(); lp.type = 'lowpass'; eg = ac.createGain(); eg.gain.value = 0; lp.connect(eg).connect(out);
    e1 = ac.createOscillator(); e1.type = 'sawtooth'; e2 = ac.createOscillator(); e2.type = 'square'; e1.connect(lp); e2.connect(lp); e1.start(); e2.start();
    const w = ac.createBufferSource(); w.buffer = noise; w.loop = true; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; wg = ac.createGain(); wg.gain.value = 0; w.connect(bp).connect(wg).connect(out); w.start();
    const r = ac.createBufferSource(); r.buffer = noise; r.loop = true; const rf = ac.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 1800; rg = ac.createGain(); rg.gain.value = 0; r.connect(rf).connect(rg).connect(out); r.start();
    // pneu cantando: chiado estreito somado a um tom agudo e instável
    const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1250; nf.Q.value = 5;
    sq = ac.createOscillator(); sq.type = 'triangle'; const sv = ac.createGain(); sv.gain.value = .3; sg = ac.createGain(); sg.gain.value = 0;
    n.connect(nf).connect(sg); sq.connect(sv).connect(sg); sg.connect(out); n.start(); sq.start();
  }
  const tone = (type, f0, f1, len, vol, at = 0) => { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); };
  const burst = (f0, f1, len, vol, pan = 0) => { const t = ac.currentTime, b = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); b.buffer = noise; b.loop = true; fl.type = 'bandpass'; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); p.pan.value = pan; b.connect(fl).connect(g).connect(p).connect(out); b.start(t); b.stop(t + len); };
  return {
    start,
    mute(m) { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : .5, ac.currentTime, .02); },
    squeal(level) { if (ac) { sg.gain.setTargetAtTime(level * .42, ac.currentTime, .05); sq.frequency.setTargetAtTime(840 + Math.random() * 130 + level * 90, ac.currentTime, .04); } },
    rain(level) { if (ac) rg.gain.setTargetAtTime(level * .09, ac.currentTime, .3); },
    engine(ratio, gear, revs, gas, on) {
      if (!ac) return;
      const t = ac.currentTime, hz = 40 + (.3 + .7 * revs) * 78 + gear * 6;
      e1.frequency.setTargetAtTime(hz, t, .05); e2.frequency.setTargetAtTime(hz / 2, t, .05); lp.frequency.setTargetAtTime(260 + ratio * 900 + (gas ? 350 : 0), t, .08);
      eg.gain.setTargetAtTime(on ? (gas ? .15 : .1) : 0, t, .06); wg.gain.setTargetAtTime(on ? ratio * ratio * .1 : 0, t, .1);
    },
    play(e) {
      if (!ac || muted) return;
      if (e.type === 'light') tone('square', e.go ? 880 : 440, e.go ? 880 : 440, e.go ? .7 : .25, .22);
      if (e.type === 'pass') burst(1300, 320, .22, .28, e.side * .7);
      if (e.type === 'crash') { burst(900, 90, .55, .9 * e.force + .2); tone('square', 130, 38, .4, .35); }
      if (e.type === 'gear') { burst(e.up ? 700 : 480, 120, .09, .22); if (e.up) tone('square', 90, 48, .08, .12, .03); }
      if (e.type === 'spin') { burst(1700, 500, .9, .8); tone('square', 120, 40, .3, .25, .1); }
      if (e.type === 'saved') [494, 740].forEach((f, i) => tone('triangle', f, f, .14, .28, i * .08));
      if (e.type === 'jump') burst(260, 900, .45, .25);
      if (e.type === 'land') { burst(320, 70, .3, .5 + e.force * .4); tone('sine', 95, 40, .22, .5); }
      if (e.type === 'grind') burst(2400, 1500, .22, .2);
      if (e.type === 'thunder') { burst(420, 50, 2.8, .9); burst(160, 40, 3.2, .7); }
      if (e.type === 'edge') burst(300, 160, .15, .4);
      if (e.type === 'lost') tone('triangle', 300, 190, .14, .2);
      if (e.type === 'quota') [392, 494, 587, 784].forEach((f, i) => tone('triangle', f, f, .2, .3, i * .1));
      if (e.type === 'day') [523, 659, 784].forEach((f, i) => tone('triangle', f, f, .26, .3, i * .13));
      if (e.type === 'over') [330, 262, 196].forEach((f, i) => tone('triangle', f, f, .35, .3, i * .22));
    },
  };
}
