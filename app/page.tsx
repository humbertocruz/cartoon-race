import { Boot } from './boot';

// A tela é HTML fixo; o jogo (game/main.js) assume os elementos pelo id depois de carregar.
export default function Page() {
  return (
    <>
      <div id="splash" aria-hidden="true"><img src="/logo-abertura.webp" width={1344} height={1008} alt="" fetchPriority="high" /></div>
      <main id="view">
        <canvas id="c" aria-label="Pista de corrida vista de trás do carro" />
        <img id="logo" src="/logo.webp" width={600} height={364} alt="CarToon Race" />
        <dl id="info" aria-label="Informações da corrida">
          <div><dt>Fase</dt><dd id="lv">1</dd><dd className="sub" id="lvname">Manhã</dd></div>
          <div id="rec"><dt>Recorde</dt><dd id="reclv">Fase 1</dd><dd className="sub" id="reckm">0,0 km</dd></div>
          <div className="more"><dt>Ultrapassados</dt><dd id="passes">0</dd></div>
          <div className="more"><dt>Sem bater</dt><dd id="clean">0</dd></div>
        </dl>
        <div id="toast" role="status"><span><b /><i /></span></div>
        <div id="stage" role="status"><small /><b /><i /></div>
        <div id="skid" aria-hidden="true"><span>Derrapou!</span><b /><b /></div>
        <div id="radio" role="group" aria-label="Rádio">
          <button id="prev" aria-label="Música anterior">‹</button>
          <div><small>Rádio</small><span id="song" aria-live="polite" /></div>
          <button id="next" aria-label="Próxima música">›</button>
          <button id="wide" type="button" aria-pressed="true">3D</button>
        </div>
        <div id="touch">
          <div id="gearpad"><button data-g="-1" aria-label="Reduzir a marcha">Marcha −</button><button data-g="1" aria-label="Subir a marcha">Marcha +</button></div>
          <button data-k="left" aria-label="Virar à esquerda">Esq.</button>
          <button className="b" data-k="brake">Freio</button>
          <button data-k="right" aria-label="Virar à direita">Dir.</button>
        </div>
        <section id="card">
          <div id="intro">
            <h1 id="title" className="brand">CarToon Race</h1>
            <p id="text">Ultrapasse 45 carros antes de o dia acabar. Bater custa velocidade, e devagar você é ultrapassado e perde a contagem.</p>
            <p id="how">Para entrar no ranking, termine a corrida ou pause e escolha “Encerrar e salvar”.</p>
            <div id="result" hidden>
              <form id="send" hidden>
                <label htmlFor="nick">Digite seu apelido para salvar no ranking</label>
                <div><input id="nick" maxLength={16} autoComplete="nickname" spellCheck={false} /><button id="sendgo">Salvar</button></div>
              </form>
              <p id="sendnote" role="status" />
            </div>
            <dl className="keys">
              <dt><kbd>↑</kbd></dt><dd>acelerar (ou W, ou espaço)</dd>
              <dt><kbd>←</kbd><kbd>→</kbd></dt><dd>virar (ou A e D)</dd>
              <dt><kbd>↓</kbd></dt><dd>frear (ou S)</dd>
              <dt><kbd>P</kbd><kbd>M</kbd></dt><dd>pausar, ligar ou desligar o som</dd>
              <dt><kbd>G</kbd></dt><dd>câmbio automático ou manual</dd>
              <dt><kbd>Q</kbd><kbd>E</kbd></dt><dd>reduzir ou subir a marcha, no manual</dd>
              <dt><kbd>R</kbd></dt><dd>trocar a música do rádio</dd>
            </dl>
            <p className="taps">O carro acelera sozinho. Use os botões para virar e frear.</p>
            <div className="acts"><button id="go" disabled>Carregando…</button><button id="end" hidden>Encerrar e salvar</button><div id="ride"><div id="tabs"><button id="tabcar" type="button" aria-pressed="true">Carro</button><button id="tabrim" type="button" aria-pressed="false">Rodas</button></div><div id="cars" role="group" aria-label="Modelo do carro"><button id="carprev" type="button" aria-label="Carro anterior">‹</button><button id="look" type="button" title="Ver de todos os ângulos"><canvas id="shot" width={300} height={150} aria-hidden="true" /><span><span id="model" aria-live="polite" /><small>Ver de perto</small></span></button><button id="carnext" type="button" aria-label="Próximo carro">›</button></div><div id="colors" role="radiogroup" aria-label="Cor do carro" /><div id="wheels" role="group" aria-label="Estilo da roda"><button id="rimprev" type="button" aria-label="Roda anterior">‹</button><span id="rim" aria-live="polite" /><button id="rimnext" type="button" aria-label="Próxima roda">›</button></div><div id="tints" role="radiogroup" aria-label="Cor da roda" /><button id="done" type="button">Pronto</button></div></div>
            <div id="more"><button id="morehow" type="button" aria-expanded="false">Como jogar</button><button id="morerank" type="button" aria-expanded="false">Ranking</button><button id="install" type="button" hidden>Instalar o jogo</button></div>
            <p id="best" />
          </div>
          <aside id="rank" aria-label="Ranking">
            <div role="tablist" aria-label="Período do ranking">
              <button role="tab" data-t="week" aria-selected="true" aria-controls="board">Ranking da semana</button>
              <button role="tab" data-t="all" aria-selected="false" aria-controls="board">Ranking geral</button>
            </div>
            <ol id="board" />
            <p id="boardnote">Carregando…</p>
          </aside>
        </section>
        <div id="btns" role="group" aria-label="Controles">
          <button id="pause" title="Pausar (P)" aria-label="Pausar"><svg viewBox="0 0 24 24" aria-hidden="true"><path className="f" d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg></button>
          <button id="box"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14M12 5v14M19 5v7H5" /><g className="f"><circle cx="5" cy="4.500" r="2.200" /><circle cx="12" cy="4.500" r="2.200" /><circle cx="19" cy="4.500" r="2.200" /><circle cx="5" cy="19.500" r="2.200" /><circle cx="12" cy="19.500" r="2.200" /></g></svg><b>A</b></button>
          <button id="mute"><svg viewBox="0 0 24 24" aria-hidden="true"><path className="f" d="M3 9h4l5-4.500v15L7 15H3z" /><path className="yes" d="M15.500 8.500a5 5 0 0 1 0 7M18.200 5.800a9 9 0 0 1 0 12.400" /><path className="no" d="M16 9.500l5 5M21 9.500l-5 5" /></svg></button>
          <button id="gfx"><svg viewBox="0 0 24 24" aria-hidden="true"><path className="f" d="M10 4l2 5.500L17.500 12 12 14.500 10 20l-2-5.500L2.500 12 8 9.500z" /><path className="f yes" d="M18.500 2.500l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1z" /></svg></button>
        </div>
      </main>
      <footer id="dash">
        <div><div className="n"><span id="speed">0</span><small>km/h</small></div><div className="l">velocidade</div></div>
        <div><div className="n" id="gear">1</div><div id="revs" aria-hidden="true" /><div className="l">marcha</div></div>
        <div><div className="n" id="met">45</div><div className="l" id="metl">carros a passar</div></div>
        <div id="day"><div id="bar"><div id="mark" /></div><div className="l"><span id="phase">Dia 1, manhã</span></div></div>
        <div><div className="n"><span id="km">0,0</span><small>km</small></div><div className="l">distância</div></div>
      </footer>
      <Boot />
    </>
  );
}
