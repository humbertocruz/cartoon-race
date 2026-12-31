import { createGame, step, createPilot } from '../game/engine.js';
const pilots = { 'ótimo': { react: .12 }, 'bom': { react: .35, slip: .03 }, 'médio': { react: .55, sight: 1.4, slip: .08 }, 'iniciante': { react: .8, sight: 1, slip: .15 } };
for (const [n, p] of Object.entries(pilots)) {
  const days = [], first = [], cr = [], v = [];
  for (let k = 0; k < 60; k++) {
    const s = createGame(k * 77 + 1), d = createPilot(p); let done = false, sum = 0, c = 0;
    while (!s.over && s.day < 12) {
      const pass = s.passed;
      for (const e of step(s, d(s, 1 / 60), 1 / 60)) if (!done && (e.type === 'over' || e.type === 'day')) { first.push(pass); cr.push(s.crashes); v.push(s.dist / 120 * 3.6); done = true; }
    }
    days.push(s.day);
  }
  const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  console.log(n.padEnd(10), 'passes dia1', avg(first), 'min', Math.min(...first), '| batidas', avg(cr), '| km/h', avg(v), '| dia final', avg(days), 'dia1 perdido', days.filter(x => x === 1).length + '/60');
}
