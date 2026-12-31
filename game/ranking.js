// Painel do ranking: busca a lista, pede o apelido e envia a corrida.
const $ = id => document.getElementById(id);
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const plural = (n, one, many) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;

export function createRanking(store) {
  let next = null, nextAt = 0, tab = 'week', boards = null, pending = null, sending = false;
  let key = store.get('key');
  if (!key) { key = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join(''); store.set('key', key); }
  $('nick').value = store.get('nick') || '';

  async function prepare() { // deixa a próxima largada pronta, para o botão responder na hora
    try { const r = await fetch('/api/run', { method: 'POST' }); if (r.ok) { next = await r.json(); nextAt = Date.now(); } } catch { /* sem conexão */ }
  }
  async function load() {
    try { const r = await fetch('/api/scores'); if (!r.ok) throw 0; boards = await r.json(); } catch { boards ??= { error: true }; }
    render();
  }
  function render() {
    for (const t of document.querySelectorAll('#rank [role=tab]')) t.setAttribute('aria-selected', String(t.dataset.t === tab));
    const list = $('board'), note = $('boardnote'), rows = boards?.[tab] ?? [];
    list.replaceChildren(...rows.map((r, i) => {
      const li = document.createElement('li'), pos = document.createElement('b'), who = document.createElement('span'), pts = document.createElement('span');
      pos.textContent = i + 1; who.textContent = r.name; who.className = 'who';
      pts.textContent = `${plural(r.days, 'dia', 'dias')}, ${plural(r.passed, 'carro', 'carros')}`; pts.className = 'pts';
      if (r.name === store.get('nick')) li.className = 'me';
      li.append(pos, who, pts); return li;
    }));
    note.textContent = !boards ? 'Carregando…' : boards.error ? 'Não consegui carregar o ranking agora.' : rows.length ? '' : tab === 'week' ? 'Ninguém correu nesta semana ainda. A primeira posição está livre.' : 'O ranking está vazio. A primeira posição está livre.';
  }
  const say = text => { $('sendnote').textContent = text; };
  function form(on) { $('send').hidden = !on; $('card').classList.toggle('saving', on); } // com o campo aberto, salvar é o botão principal

  async function submit() {
    if (!pending || sending) return;
    const name = $('nick').value.trim();
    if (!name) { say('Escolha um apelido para entrar no ranking.'); return $('nick').focus(); }
    sending = true; $('sendgo').disabled = true; say('Conferindo a corrida…');
    try {
      const r = await fetch('/api/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: pending.token, inputs: pending.inputs, name, key }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        store.set('nick', data.name); $('nick').value = data.name; pending = null; boards = data.boards; form(false);
        const w = data.rank.week, a = data.rank.all;
        say(data.improved ? `Você está em ${w}º na semana e ${a}º no geral.` : `Corrida salva. Sua melhor corrida ainda vale mais: ${a}º no geral.`);
        render();
      } else {
        say(data.error || 'Não consegui enviar agora. Tente de novo.');
        form(!data.final); if (data.final) pending = null;
      }
    } catch { say('Sem conexão. Sua corrida continua aqui, tente enviar de novo.'); form(true); }
    sending = false; $('sendgo').disabled = false;
  }

  for (const t of document.querySelectorAll('#rank [role=tab]')) t.addEventListener('click', () => { tab = t.dataset.t; render(); });
  $('send').addEventListener('submit', e => { e.preventDefault(); submit(); });
  prepare(); load();

  return {
    takeRun() {
      const run = next && Date.now() - nextAt < 6 * 3600e3 ? next : null;
      next = null; prepare(); return run;
    },
    hideResult() { $('result').hidden = true; form(false); pending = null; },
    get waiting() { return !$('send').hidden; },
    finish(run, bytes, score) {
      $('result').hidden = false;
      if (!run) { form(false); return say('Esta corrida começou sem conexão, então vale só para o seu recorde.'); }
      if (score.passed < 1) { form(false); return say('Ultrapasse pelo menos um carro para entrar no ranking.'); }
      pending = { token: run.token, inputs: b64(bytes) };
      form(true); say('');
      if (store.get('nick')) submit();
    },
  };
}
