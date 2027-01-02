// Estilo dos carros, na garagem: cada jogador escolhe linha, sombra, brilho e proporção. Fica salvo no navegador.
const NOW = { line: 1, ink: '#140c24', tone: 3, shine: 0, long: 0, tall: 1 };
const PRESETS = [['Padrão', NOW], ['Brinquedo', { line: 1.3, ink: '#140c24', tone: 4, shine: 1, long: -.15, tall: 1.05 }], ['Suave', { line: .5, ink: '#5a3a2e', tone: 5, shine: .35, long: .3, tall: .97 }], ['Mais real', { line: 0, ink: '#140c24', tone: 48, shine: .8, long: 1, tall: .92 }]];
const INKS = [['Preta', '#140c24'], ['Marrom', '#5a3a2e'], ['Azul', '#1b3a8a'], ['Branca', '#ffffff']];
const TONES = [['2', 2], ['3', 3], ['4', 4], ['5', 5], ['Suave', 48]];

const LOOKS = [['Desenho', 'desenho'], ['Massinha', 'massinha'], ['Papel', 'papel'], ['Bolhas', 'bolhas']];

export function createLab(host, view, store) {
  let look = LOOKS.some(l => l[1] === store.get('visual')) ? store.get('visual') : 'desenho';
  let now = { ...NOW }; try { now = { ...NOW, ...JSON.parse(store.get('estilo') || '{}') }; } catch { /* valor antigo */ }
  const lab = document.createElement('details'); lab.id = 'lab'; lab.open = innerWidth > 760 && innerHeight > 480;
  const slider = (key, name, min, max, low, high) => `<label>${name}<input type="range" data-k="${key}" min="${min}" max="${max}" step="0.05"><small><span>${low}</span><span>${high}</span></small></label>`;
  const picks = (key, name, list, dot) => `<div class="pick" role="group" aria-label="${name}"><span>${name}</span><div>${list.map(([t, v]) => `<button type="button" data-k="${key}" data-v="${v}"${dot ? ` class="dot" style="--c:${v}" title="${t}" aria-label="${t}"` : ''}>${dot ? '' : t}</button>`).join('')}</div></div>`;
  lab.innerHTML = `<summary>Estilo</summary><div class="body">
    <div class="pick" role="group" aria-label="Visual do jogo"><span>Visual do jogo</span><div class="looks">${LOOKS.map(([t, v]) => `<button type="button" data-look="${v}">${t}</button>`).join('')}</div></div>
    <div class="sets">${PRESETS.map(([t], i) => `<button type="button" data-p="${i}">${t}</button>`).join('')}</div>
    <div class="toon">${slider('line', 'Linha', 0, 2.5, 'sem linha', 'grossa')}${picks('ink', 'Cor da linha', INKS, true)}${picks('tone', 'Tons da sombra', TONES)}
    ${slider('shine', 'Brilho', 0, 1, 'fosco', 'polido')}</div>${slider('long', 'Formato', -.3, 1, 'gordinho', 'real')}${slider('tall', 'Altura', .75, 1.25, 'achatado', 'alto')}</div>`;
  function show() {
    view.restyle(now); store.set('estilo', JSON.stringify(now));
    view.look(look); store.set('visual', look);
    lab.querySelector('.toon').hidden = look !== 'desenho'; // linha, tons e brilho são só do desenho
    for (const el of lab.querySelectorAll('[data-look]')) el.setAttribute('aria-pressed', el.dataset.look === look);
    for (const el of lab.querySelectorAll('[data-k]')) if (el.tagName === 'INPUT') el.value = now[el.dataset.k]; else el.setAttribute('aria-pressed', String(now[el.dataset.k]) === el.dataset.v);
    for (const el of lab.querySelectorAll('[data-p]')) el.setAttribute('aria-pressed', Object.entries(PRESETS[el.dataset.p][1]).every(([k, v]) => now[k] === v));
  }
  lab.addEventListener('input', e => { now[e.target.dataset.k] = +e.target.value; show(); });
  lab.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.look) look = b.dataset.look; else if (b.dataset.p) now = { ...PRESETS[b.dataset.p][1] }; else now[b.dataset.k] = b.dataset.k === 'tone' ? +b.dataset.v : b.dataset.v;
    show();
  });
  host.append(lab); show();
}
