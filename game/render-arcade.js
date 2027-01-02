// Desenho "arcade" da corrida: 3D com cores chapadas, contornos e exagero de desenho animado.
// Só lê o estado do jogo, nunca altera. Mesma interface do render3d.js.
import { createLooks } from './looks.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createScenery, blocked, RIVER } from './scenery.js';
import { createLights } from './lights.js';
import { CFG, curveAt, groundAt, snowAt, rainAt } from './engine.js';

// Carros do jogador: só mudam o visual. Lugar do retrovisor em metros: lado, altura, frente.
export const CARS = [['classico', 'Clássico', 'sport', 1.17, 1.0, -0.66], ['muscle', 'Muscle', 'muscle', 1.16, 1.12, -0.42], ['drift', 'Drift japonês', 'drift', 1.17, 1.02, -0.62], ['alemao', 'Cupê alemão', 'coupe', 1.13, 1.04, -0.62], ['buggy', 'Buggy', 'buggy', 0.78, 1.2, -0.3]];
// Rodas do jogador: também só visual. A primeira é a que já vem no modelo.
export const WHEELS = [['original', 'Cinco raios'], ['duplos', 'Raios duplos'], ['multi', 'Multirraios'], ['tres', 'Três pontas'], ['turbina', 'Turbina'], ['disco', 'Disco furado']];
const START = 4; // metros à frente do carro na largada
const HALF = 6, BEND = 0.8, STEP = 10, BACK = 20, N = 34;
const clamp = THREE.MathUtils.clamp;
const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const C = c => new THREE.Color(c);

// ---------- Paletas por hora do dia ----------
const pal = (top, low, g1, g2, r1, r2, h1, h2, leaf, sun, near, far, night) =>
  ({ top: C(top), low: C(low), g1: C(g1), g2: C(g2), r1: C(r1), r2: C(r2), h1: C(h1), h2: C(h2), leaf: C(leaf), sun: C(sun), near, far, night });
//             céu alto   horizonte  grama 1    grama 2    pista 1    pista 2    serra longe serra perto copa       sol       neblina      noite
const DAY   = pal('#1e9bff', '#bdf1ff', '#63d63c', '#4cbc2e', '#666a86', '#5d617c', '#7fb8ff', '#3fc58a', '#1f9e46', '#fff27a', 140, 360, 0);
const SNOW  = pal('#6fa8ee', '#eaf6ff', '#ffffff', '#dcecff', '#8d9cc0', '#8493b8', '#b6cdf5', '#90b4ea', '#4fb0a0', '#ffffff', 60, 260, 0);
const DUSK  = pal('#4a1f8f', '#ff8a3c', '#d9567a', '#c2456e', '#57396b', '#4e3261', '#9a3f9e', '#6a2a80', '#3b1f5c', '#ffd93d', 100, 340, 0.4);
const STORM = pal('#111c46', '#4668b0', '#1f7a68', '#186656', '#38457a', '#323e70', '#2a3f7d', '#1d2e62', '#10493f', '#c8d8ff', 50, 250, 0.8);
const NIGHT = pal('#08052a', '#4a1f8a', '#1a1d66', '#151754', '#2a2c5e', '#252754', '#2c1c6e', '#1c1250', '#0f6f7a', '#fdf6d8', 90, 320, 1);
const FOG   = pal('#aab2cc', '#c6ccdf', '#7d8a94', '#727f8a', '#6a7088', '#62687f', '#b0b8cf', '#a2aac2', '#53706a', '#eef0ff', 6, 50, 0.6);
const DAWN  = pal('#5a78ff', '#ffc9a0', '#7ad04a', '#66b83c', '#63607f', '#5a5775', '#b98ad8', '#8a6cc0', '#2f8a52', '#ffe9a0', 110, 340, 0.15);
// O dia começa e termina no amanhecer, para um dia emendar no outro sem salto.
const KEYS = [[0, DAWN], [.06, DAY], [.12, DAY], [.22, SNOW], [.30, SNOW], [.40, DUSK], [.44, DUSK], [.53, STORM], [.63, STORM], [.73, NIGHT], [.77, NIGHT], [.86, FOG], [.92, FOG], [.99, DAWN], [1, DAWN]];
const ease = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const now_ = pal(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
function palette(t) {
  let i = KEYS.findIndex(k => k[0] >= t); if (i < 1) i = 1;
  const [ta, a] = KEYS[i - 1], [tb, b] = KEYS[i], k = ease(t, ta, tb);
  for (const n in now_) now_[n] = a[n].isColor ? now_[n].copy(a[n]).lerp(b[n], k) : n === 'night' ? a[n] + (b[n] - a[n]) * k : a[n] * Math.pow(b[n] / a[n], k); // a neblina fecha e abre aos poucos
  return now_;
}

export async function createRenderer(canvas, { calm = false, onThunder = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const looks = createLooks(renderer, { calm }); // desenho, massinha, papel ou bolhas
  let lite = false;
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#000', 100, 340);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 900); scene.add(camera);
  const hemi = new THREE.HemisphereLight('#ffffff', '#6a5a8a', 1.6); scene.add(hemi);
  const sunLight = new THREE.DirectionalLight('#ffffff', 1.8); sunLight.position.set(-20, 30, 25); scene.add(sunLight);

  const ramp = new THREE.DataTexture(new Uint8Array([90, 160, 255]), 3, 1, THREE.RedFormat); ramp.needsUpdate = true;
  const toon = (color, o) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...o });
  const flat = (color, o) => new THREE.MeshBasicMaterial({ color, ...o });
  const INK = '#140c24';
  const ink = width => { const m = flat(INK, { side: THREE.BackSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${width.toFixed(3)};`); }; m.customProgramCacheKey = () => 'ink' + width; return m; };
  // Estilo dos carros: linha, tons de sombra, brilho e proporção. O painel de teste (style-lab.js) mexe aqui.
  const styleOf = { line: { value: 0.055 }, shine: { value: 0 } }, shape = { long: 0, tall: 1 };
  const carInk = flat(INK, { side: THREE.BackSide });
  carInk.onBeforeCompile = s => { s.uniforms.uLine = styleOf.line; s.vertexShader = 'uniform float uLine;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * uLine;'); };
  const carMats = [], carToon = (color, o) => { const m = toon(color, o); carMats.push(m); return m; };
  const tones = n => { const t = new THREE.DataTexture(new Uint8Array(n === 3 ? [90, 160, 255] : Array.from({ length: n }, (_, i) => 80 + 175 * i / (n - 1))), n, 1, THREE.RedFormat); t.needsUpdate = true; return t; };
  // pintura: reflexo do céu e um brilho de verniz, os dois com borda de desenho
  const glossy = m => { m.onBeforeCompile = s => { s.uniforms.uShine = styleOf.shine;
    s.fragmentShader = 'uniform float uShine;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 eye = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), sunward = normalize((viewMatrix * vec4(-.45, .75, .5, 0.)).xyz);
      float sky = dot(reflect(-eye, normal), up), rim = pow(1. - max(dot(normal, eye), 0.), 3.);
      float spot = smoothstep(.955, .97, dot(normal, normalize(eye + sunward)));
      outgoingLight = mix(outgoingLight, vec3(.8, .93, 1.), uShine * (.34 * smoothstep(.42, .5, sky) * smoothstep(1., .75, sky) + .3 * rim));
      outgoingLight += uShine * spot * .75; }
      #include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'gloss'; return m; };
  const treeInk = ink(0.06);
  const smoothed = g => { const c = g.clone(); c.deleteAttribute('normal'); if (c.attributes.uv) c.deleteAttribute('uv'); const m = mergeVertices(c); m.computeVertexNormals(); return m; };
  const outlined = (geo, mat, line = treeInk) => { const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat), new THREE.Mesh(smoothed(geo), line)); return g; };

  // ---------- Carros do Blender, achatados e gordinhos ----------
  const shared = {
    glass: carToon('#4fd2ff', { emissive: '#0a3a66' }), trim: carToon('#2a2238'), tire: carToon('#1c1826'), rim: carToon('#ffe25a'), plate: carToon('#fff6d0'),
    tail: flat('#ff2b3d'), head: flat('#fffbe0'), amber: flat('#ffb020'),
  };
  const paints = ['#ffc300', '#1479ff', '#f4f4ff', '#18c27a', '#a14cff', '#ff7a00'].map(c => glossy(carToon(c)));
  const heroPaint = glossy(carToon('#ff2233', { emissive: '#3a0008' })), stripe = flat('#fff6d0');
  const loader = new GLTFLoader();
  shared.stripe = stripe;
  const models = {};
  const load = async name => { if (models[name]) return;
    const src = (await loader.loadAsync(`/models/${name}.glb`)).scene; src.updateMatrixWorld(true);
    const groups = {}, wheels = [];
    for (const node of src.children) {
      if (node.name.startsWith('wheel')) { wheels.push(node); continue; }
      node.traverse(o => { if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
        for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
        (groups[o.material.name] ??= []).push(g); });
    }
    const parts = Object.entries(groups).map(([m, list]) => { const geo = mergeGeometries(list); return [m, geo, ['paint', 'glass'].includes(m) ? smoothed(geo) : null]; });
    models[name] = { parts, wheels };
  };
  await Promise.all(['sport', 'sedan', 'hatch', 'pickup'].map(load));
  const blob = flat('#000', { transparent: true, opacity: 0.3, depthWrite: false }), disc = new THREE.CircleGeometry(1, 24);
  // Aro desenhado de frente e depois deitado no eixo da roda. `side` diz para que lado é o lado de fora.
  function rimOf(style, rr, side, face) {
    const TAU = Math.PI * 2, cut = (shape, depth, back = 0) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 }); g.translate(0, 0, -depth - back); return g; };
    const at = (r, a) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r), hole = (r, x = 0, y = 0) => new THREE.Path().absarc(x, y, r, 0, TAU, true), disc = r => new THREE.Shape().absarc(0, 0, r, 0, TAU);
    const ring = disc(rr); ring.holes.push(hole(rr * 0.85)); const list = [cut(ring, 0.065)];
    // raio: largura no miolo e na borda, e quanto torce até a borda
    const spokes = (n, w0, w1, twist = 0, shift = 0) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.PI / 2 + shift, b = a + twist * side, m = (a + b) / 2 - twist * side * 0.18;
      const p = (r, t, w) => at(r, t).add(at(w, t + Math.PI / 2)), s = new THREE.Shape(), mid = (w0 + w1) / 2, from = p(rr * 0.1, a, w0 * rr), end = p(rr * 0.88, b, -w1 * rr), c1 = p(rr * 0.5, m, mid * rr), c2 = p(rr * 0.5, m, -mid * rr), out = p(rr * 0.88, b, w1 * rr), back = p(rr * 0.1, a, -w0 * rr);
      s.moveTo(from.x, from.y).quadraticCurveTo(c1.x, c1.y, out.x, out.y).lineTo(end.x, end.y).quadraticCurveTo(c2.x, c2.y, back.x, back.y); list.push(cut(s, 0.03, 0.008)); } };
    if (style === 'duplos') { spokes(5, 0.06, 0.05, 0, 0.17); spokes(5, 0.06, 0.05, 0, -0.17); }
    if (style === 'multi') spokes(12, 0.035, 0.04);
    if (style === 'tres') spokes(3, 0.17, 0.27);
    if (style === 'turbina') spokes(9, 0.05, 0.1, 0.75);
    if (style === 'disco') { const d = disc(rr * 0.88); for (let i = 0; i < 8; i++) { const c = at(rr * 0.62, i / 8 * TAU); d.holes.push(hole(rr * 0.13, c.x, c.y)); } list.push(cut(d, 0.03, 0.008)); }
    list.push(cut(disc(rr * 0.2), 0.045));
    const g = mergeGeometries(list); g.rotateY(side * Math.PI / 2); g.translate(face, 0, 0); return g;
  }
  const heroRim = glossy(carToon('#ffe25a')), rims = new Map(); let wheelStyle = 'original';
  function shoe(car) {
    for (const w of car.userData.wheels) w.traverse(o => { if (o.material !== heroRim) return;
      const first = o.userData.first ??= o.geometry; if (wheelStyle === 'original') { o.geometry = first; return; }
      first.computeBoundingBox(); const { min, max } = first.boundingBox, side = Math.sign(min.x + max.x), face = side > 0 ? max.x : min.x, key = [wheelStyle, max.y.toFixed(3), face.toFixed(3)].join();
      if (!rims.has(key)) rims.set(key, rimOf(wheelStyle, max.y, side, face)); o.geometry = rims.get(key); });
    if (shown) shown.of = null;
  }
  const lights = createLights({ scene, camera });
  // freio aceso: a lanterna do jogador tem material próprio, para não acender as dos outros
  const heroTail = flat('#c3182a'), lampsAt = {};
  function spots(kind) { // onde ficam faróis e lanternas de cada modelo
    return lampsAt[kind] ??= Object.fromEntries(['head', 'tail'].map(name => { const geo = models[kind].parts.find(p => p[0] === name)?.[1], out = [];
      if (geo) for (const side of [-1, 1]) { const box = new THREE.Box3(), v = new THREE.Vector3(), a = geo.attributes.position;
        for (let i = 0; i < a.count; i++) if (a.getX(i) * side > 0) box.expandByPoint(v.fromBufferAttribute(a, i));
        if (!box.isEmpty()) { const c = box.getCenter(new THREE.Vector3()); c.z = name === 'tail' ? box.max.z + 0.12 : box.min.z - 0.12; out.push(c); } }
      return [name, out]; }));
  }
  const built = [];
  function makeCar(kind, paint, hero) {
    const car = new THREE.Group(), body = new THREE.Group(), m = models[kind];
    for (const [name, geo, shell] of m.parts) { body.add(new THREE.Mesh(geo, name === 'paint' ? paint : name === 'tail' && paint === heroPaint ? heroTail : shared[name])); if (shell) body.add(new THREE.Mesh(shell, carInk)); }
    if (hero) for (const x of [-0.22, 0.22]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.62), stripe); s.position.set(x, 1.325, 0.15); body.add(s); }
    body.position.y = 0.05;
    car.userData.wheels = m.wheels.map(w => { const c = w.clone(true); c.traverse(o => { if (o.isMesh) o.material = o.material.name === 'rim' && paint === heroPaint ? heroRim : shared[o.material.name] ?? o.material; });
      c.userData.home = c.position.clone(); car.add(c); return c; });
    const shadow = new THREE.Mesh(disc, blob); shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1.5, 2.4, 1); shadow.position.y = 0.03;
    car.add(body, shadow); car.userData.body = body; car.userData.shadow = shadow; car.userData.spots = spots(kind); built.push(car); fit(car); scene.add(car); return car;
  }
  // gordinho (0) até comprimento e largura reais (1)
  function fit(car) {
    const k = shape.long, mix = (a, b) => a + (b - a) * k; Object.assign(shape, { x: mix(1.18, 1), y: 1.14 * shape.tall, z: mix(0.84, 1) });
    car.userData.body.scale.set(shape.x, shape.y, shape.z); car.userData.shadow.scale.y = mix(2.4, 2.8);
    for (const w of car.userData.wheels) { const h = w.userData.home; w.position.set(h.x * mix(1.22, 1.03), h.y * mix(1.2, 1.05), h.z * shape.z); w.scale.set(mix(1.35, 1.05), mix(1.2, 1.05), mix(1.2, 1.05)); }
  }
  function restyle({ line, ink: color, tone, shine, long, tall }) {
    styleOf.line.value = 0.055 * line; carInk.visible = line > 0; carInk.color.set(color); styleOf.shine.value = shine;
    const map = tones(tone); for (const m of carMats) m.gradientMap = map;
    shape.long = long; shape.tall = tall; built.forEach(fit); if (shown) shown.of = null;
  }
  let hero = makeCar('sport', heroPaint, true);
  const garage = { classico: hero };
  function rewheel(style) { wheelStyle = style; shoe(hero); }
  function repaint(hex) { // carro claro ganha faixa escura
    heroPaint.color.set(hex); heroPaint.emissive.set(hex).multiplyScalar(0.12);
    const { r, g, b } = heroPaint.color; stripe.color.set(r * 0.3 + g * 0.6 + b * 0.1 > 0.45 ? '#2a2238' : '#fff6d0');
  }
  // Retrovisores de desenho: um espelhinho pintado com céu, pista correndo e o carro que vem atrás daquele lado.
  const mirrorSky = { top: { value: C(0) }, low: { value: C(0) }, grass: { value: C(0) }, tar: { value: C(0) }, run: { value: 0 } };
  const SLIM = 0.075; // o espelho é estreito: chega mais perto da porta que a medida de CARS
  const mirrors = [-1, 1].map(side => {
    const own = { side: { value: side }, near: { value: 0 }, car: { value: C(0) } };
    const g = outlined(new THREE.BoxGeometry(0.25, 0.17, 0.11), heroPaint, carInk); g.position.set(side * (1.17 - SLIM), 1.0, -0.66);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.215, 0.135), new THREE.ShaderMaterial({
      uniforms: { ...mirrorSky, ...own },
      vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 top,low,grass,tar,car; uniform float run,side,near; varying vec2 v;
        void main(){
          float down=(.56-v.y)/.56, x=(v.x-.5)*side; // x cresce para fora do carro
          vec3 col=mix(low,top,smoothstep(.56,1.,v.y));
          if(down>0.){
            float mid=-.06-.12*down, wide=.05+.42*down;
            col=mix(grass,tar,step(abs(x-mid),wide));
            float dash=step(.5,fract(1.2/(down+.12)+run));
            col=mix(col,vec3(1.),step(abs(x-mid-wide*.25),.012+.045*down)*dash);
          }
          // carro de trás: um bloco com vidro e faróis que cresce ao chegar perto
          vec2 p=vec2(x+.02,v.y-(.52-.2*near))/(.1+.3*near);
          if(near>0.){
            if(abs(p.x)<.62&&p.y>-.05&&p.y<.5) col=car;
            if(abs(p.x)<.42&&p.y>=.5&&p.y<.95) col=vec3(.07,.32,.5);
            if(abs(abs(p.x)-.42)<.14&&abs(p.y-.26)<.11) col=vec3(1.,.95,.6);
          }
          float shine=v.x+v.y*.45; col=mix(col,vec3(1.),.38*(step(.28,shine)*step(shine,.42)+step(.48,shine)*step(shine,.53)));
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`,
    }));
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.055, 0.05), shared.trim); arm.position.set(-side * 0.2, -0.085, -0.02); arm.rotation.z = side * 0.35; g.add(arm); // braço até a porta
    face.position.z = 0.06; g.add(face); hero.userData.body.add(g); own.mesh = g; return own;
  });
  let wanted = 'classico';
  async function swapCar(id) { // baixa o modelo só quando alguém escolhe
    const [, , kind, side, up, ahead] = CARS.find(c => c[0] === id); wanted = id;
    await load(kind); if (wanted !== id) return;
    hero.visible = false; hero = garage[id] ??= makeCar(kind, heroPaint); hero.visible = true; shoe(hero);
    for (const m of mirrors) { m.mesh.position.set(m.side.value * (side - SLIM), up, ahead); hero.userData.body.add(m.mesh); }
  }
  // Foto do carro para o menu: desenha num canto da tela e copia; o próximo quadro cobre.
  const booth = new THREE.Scene(), boothCam = new THREE.PerspectiveCamera(16.5, 1, 0.1, 50), boothSun = new THREE.DirectionalLight('#ffffff', 2);
  const wine = C('#4a1220'), hall = C('#8fdcff'); boothSun.position.set(-6, 10, 9); booth.add(new THREE.HemisphereLight('#ffffff', '#6a5a8a', 1.7), boothSun);
  // Garagem: o carro num palco redondo, para girar com o dedo ou o mouse.
  const stage = new THREE.Group(); booth.add(stage);
  { const flatDisc = (r, color, y) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), flat(color)); m.rotation.x = -Math.PI / 2; m.position.y = y; stage.add(m); };
    flatDisc(200, '#5d617c', -0.2); flatDisc(4.1, INK, -0.1); flatDisc(3.4, '#7b80a0', 0);
    const tiles = [[], []]; for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 48; i++) tiles[(i + ring) % 2].push(new THREE.RingGeometry(3.4 + ring * 0.32, 3.72 + ring * 0.32, 2, 1, i * Math.PI / 24, Math.PI / 24));
    tiles.forEach((list, i) => { const m = new THREE.Mesh(mergeGeometries(list), flat(i ? '#ffffff' : INK)); m.rotation.x = -Math.PI / 2; m.position.y = 0.01; stage.add(m); }); }
  let shown = null, turn = 0.7, tilt = 0.24, idle = 0;
  // Cópia do carro parada e reta: sem a inclinação da curva, o freio ou a capotagem que estavam no desenho da pista.
  function parked() {
    const model = hero.clone(true), at = part => model.children[hero.children.indexOf(part)]; // as rodas vêm antes na lista
    const body = at(hero.userData.body), shadow = at(hero.userData.shadow);
    model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); model.visible = true;
    body.rotation.set(0, 0, 0); body.scale.set(shape.x, shape.y, shape.z); shadow.visible = true; shadow.position.y = 0.03;
    return model;
  }
  function garageFrame(dt) {
    if (shown?.of !== hero) { if (shown) booth.remove(shown.model); const model = parked(); booth.add(model); shown = { of: hero, model }; }
    idle += dt; if (idle > 1.2 && !calm) turn += dt * 0.55;
    booth.background = hall; stage.visible = true;
    const far = W / H < 0.9 ? 13.5 : 10.5; boothCam.fov = W / H < 0.9 ? 40 : 30; boothCam.aspect = W / H;
    if (H < 420 && W > H) boothCam.setViewOffset(W, H, W * 0.18, 0, W, H); else boothCam.clearViewOffset(); // celular deitado: painel fica à direita
    boothCam.position.set(Math.sin(turn) * Math.cos(tilt) * far, 0.7 + Math.sin(tilt) * far, Math.cos(turn) * Math.cos(tilt) * far);
    boothCam.lookAt(0, H < 420 && W > H ? 0.7 : 0.35, 0); boothCam.updateProjectionMatrix(); looks.draw(booth, boothCam, lite);
  }
  function photo(out) {
    if (shown) { booth.remove(shown.model); shown = null; }
    booth.background = wine; stage.visible = false; boothCam.fov = 16.5; boothCam.clearViewOffset();
    const w = Math.min(out.width, canvas.width), h = Math.round(w * out.height / out.width), k = renderer.getPixelRatio(), model = parked();
    model.rotation.y = 0.62; booth.add(model);
    boothCam.aspect = w / h; boothCam.position.set(0, 3.1, 10.2); boothCam.lookAt(0, 0.8, 0); boothCam.updateProjectionMatrix();
    renderer.setViewport(0, 0, w / k, h / k); renderer.setScissor(0, 0, w / k, h / k); renderer.setScissorTest(true);
    renderer.render(booth, boothCam);
    out.getContext('2d').drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, out.width, out.height);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); booth.remove(model);
  }
  const under = new THREE.Mesh(disc, blob); under.rotation.x = -Math.PI / 2; under.scale.set(1.5, 2.4, 1); under.visible = false; scene.add(under); // sombra enquanto capota
  const fleet = new Map(), spare = new Map();

  // ---------- Pista ----------
  const uOff = new Float32Array(N);
  const offAt = rel => { const p = clamp((rel + BACK) / STEP, 0, N - 1.001), i = p | 0; return uOff[i] + (uOff[i + 1] - uOff[i]) * (p - i); };
  const uUp = new Float32Array(N); // altura da pista em relação ao chão embaixo do carro
  const upAt = rel => { const p = clamp((rel + BACK) / STEP, 0, N - 1.001), i = p | 0; return uUp[i] + (uUp[i + 1] - uUp[i]) * (p - i); };
  const tiltAt = rel => Math.atan((upAt(rel + 3) - upAt(rel - 3)) / 6);
  const slopeAt = rel => (offAt(rel + 4) - offAt(rel - 4)) / 8;
  const RU = { uOff: { value: uOff }, uUp: { value: uUp }, uDist: { value: 0 }, uNight: { value: 0 }, uNear: { value: 100 }, uFar: { value: 340 }, uFlash: { value: 0 }, uStart: { value: 0 },
    uRiver: { value: 999 }, uTime: { value: 0 }, uBeam: { value: 0 }, uCar: { value: 0 }, uWater: { value: C(0) },
    g1: { value: C(0) }, g2: { value: C(0) }, r1: { value: C(0) }, r2: { value: C(0) }, uFog: { value: C(0) } };
  const road = new THREE.Mesh(new THREE.PlaneGeometry(1800, 560, 1, 280), new THREE.ShaderMaterial({
    uniforms: RU,
    vertexShader: `uniform float uUp[${N}]; varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz;
      float q=clamp((-vW.z+${BACK}.)/${STEP}.,0.,${N - 1}.001); int k=int(min(q,${N - 2}.)); vW.y+=mix(uUp[k],uUp[k+1],clamp(q-float(k),0.,1.)); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `uniform float uOff[${N}],uDist,uNight,uNear,uFar,uFlash,uStart,uRiver,uTime,uBeam,uCar; uniform vec3 g1,g2,r1,r2,uFog,uWater; varying vec3 vW;
      float line(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a,w+a,d); }
      void main(){
        float rel=-vW.z, q=clamp((rel+${BACK}.)/${STEP}.,0.,${N - 1}.001); int k=int(min(q,${N - 2}.));
        float lx=vW.x-mix(uOff[k],uOff[k+1],clamp(q-float(k),0.,1.)), ax=abs(lx), y=vW.z-uDist;
        float far=smoothstep(90.,200.,rel);
        float band=mix(step(fract(y/14.),.5), .5, far);
        vec3 col=mix(g1,g2,band);
        col=mix(col, mix(r1,r2,band), line(ax,${HALF}.));
        // zebras grossas; de noite viram neon
        vec3 kerb=mix(mix(vec3(.93,.05,.1), vec3(1.), mix(step(fract(y/6.),.5),.5,far)), mix(vec3(.0,.9,1.), vec3(1.,.1,.8), step(0.,lx)), uNight);
        col=mix(col, kerb, line(abs(ax-${HALF + 0.45}),.5));
        float lane=line(abs(ax-1.9),.17)*mix(step(fract(y/9.),.5),.5,far);
        col=mix(col, mix(vec3(1.),vec3(1.,.85,.2),uNight), max(lane, line(abs(ax-${HALF - 0.4}),.14)));
        // largada: faixa xadrez de seis fileiras
        float into=rel-uStart; vec2 sq=floor(vec2(lx+${HALF}.,into)/.8);
        if(into>0. && into<4.8 && ax<${HALF}.) col=vec3(mix(.06,1.,mod(sq.x+sq.y,2.)));
        // rio por baixo da ponte: areia nas margens, água com reflexos correndo
        float wet=rel-uRiver;
        if(wet>-1.8 && wet<${(RIVER.wide + 1.8).toFixed(1)} && ax>${HALF + 0.95}){
          if(ax<8.35 && wet>-3. && wet<${RIVER.wide + 3}.) col=vec3(.62,.58,.52);
          else if(wet<0. || wet>${RIVER.wide}.) col=mix(vec3(.85,.68,.4), r1, uNight*.7);
          else { float wave=step(.86,fract(y/3.4+sin(lx*.45+uTime*1.3)*.3))*step(.35,fract(lx/9.+sin(y*.7)*.2)); col=uWater+wave*.22*(1.-far);
            col=mix(col,vec3(1.),line(min(wet,${RIVER.wide}.-wet),.45)*.6); }
        }
        // faróis: dois fachos que se abrem à frente do carro
        float ahead=rel-2.2, dx=lx-uCar, spread=1.+ahead*.11;
        float beam=smoothstep(spread,spread*.35,min(abs(dx-.7),abs(dx+.7)))*smoothstep(0.,2.5,ahead)*smoothstep(46.,10.,ahead)*uBeam;
        col=col*(1.+beam*2.4)+vec3(.3,.25,.13)*beam;
        col+=uFlash*.35;
        col=mix(col,uFog,smoothstep(uNear,uFar,length(cameraPosition-vW)));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  }));
  road.rotation.x = -Math.PI / 2; road.position.z = -120; scene.add(road);

  // ---------- Cenário ----------
  const roadside = [];
  const add = (obj, lat, z, span) => { obj.position.z = z; Object.assign(obj.userData, { lat, span }); roadside.push(obj); scene.add(obj); return obj; };
  const bark = toon('#8a4a2a'), ballGeo = new THREE.IcosahedronGeometry(1, 2), trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 1, 8);
  const scenery = await createScenery({ scene, toon, INK, offAt, upAt, slopeAt, tiltAt });
  // placas de seta e outdoors
  const board = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return flat('#fff', { map: t }); };
  const signs = [['CARTOON RACE', '#ff2233', '#fff6d0'], ['ACELERA!', '#ffd21f', '#2a1040'], ['›››', '#1479ff', '#ffffff'], ['FÔLEGO', '#18c27a', '#ffffff']].map(([text, bg, fg]) => board(512, 192, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.lineWidth = 18; g.strokeStyle = INK; g.strokeRect(9, 9, w - 18, h - 18);
    g.fillStyle = fg; g.font = `italic 900 ${text.length < 5 ? 170 : text.length > 12 ? 68 : 82}px "Saira Condensed", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4, w - 48);
  }));
  const panelGeo = new THREE.BoxGeometry(6.4, 2.4, 0.35), edge = toon('#8a4a2a');
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group(), side = i % 2 ? 1 : -1;
    const panel = outlined(panelGeo, [edge, edge, edge, edge, signs[i % signs.length], edge]); panel.position.y = 3.6; g.add(panel);
    for (const x of [-2.4, 2.4]) { const p = outlined(trunkGeo, bark); p.scale.set(0.6, 2.6, 0.6); p.position.set(x, 1.3, -0.35); g.add(p); }
    add(g, side * 12.6, -i * 70 - 40, 560);
  }
  // pórtico da largada, com o semáforo pendurado no meio
  const gate = new THREE.Group(), lamps = {};
  {
    const banner = board(1536, 192, (g, w, h) => {
      g.fillStyle = '#fff6d0'; g.fillRect(0, 0, w, h); g.fillStyle = INK;
      for (let i = 0; i < 32; i++) for (let k = 0; k < 4; k++) if ((i + k) % 2) g.fillRect(i * 48, k * 48, 48, 48);
      g.fillStyle = '#ff2233'; g.fillRect(408, 0, 720, h); g.fillStyle = '#fff6d0'; g.font = 'italic 800 150px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LARGADA', w / 2, h / 2 + 6);
    });
    const beam = outlined(new THREE.BoxGeometry(17, 1.9, 0.5), [shared.trim, shared.trim, shared.trim, shared.trim, banner, shared.trim]); beam.position.y = 7.6; gate.add(beam);
    const pillar = new THREE.BoxGeometry(0.7, 8.6, 0.7), red = toon('#ff2233');
    for (const x of [-8.2, 8.2]) { const p = outlined(pillar, red); p.position.set(x, 4.3, -0.1); gate.add(p); }
    const box = outlined(new THREE.BoxGeometry(5.1, 1.75, 0.6), shared.trim); box.position.set(0, 5.75, 0.15); gate.add(box);
    ['red', 'yellow', 'green'].forEach((name, i) => {
      const m = flat('#000'), l = new THREE.Mesh(new THREE.CircleGeometry(0.66, 32), m); l.position.set((i - 1) * 1.6, 5.75, 0.47);
      const halo = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32), flat('#000', { transparent: true, opacity: 0.35, depthWrite: false })); halo.position.set((i - 1) * 1.6, 5.75, 0.46);
      gate.add(halo, l); lamps[name] = { m, halo, on: C(['#ff2b3d', '#ffd21f', '#2bff6a'][i]), off: C(['#4a1220', '#4a3a10', '#0f3d24'][i]) };
    });
    scene.add(gate);
  }

  // ---------- Céu ----------
  // Tudo o que está longe fica neste grupo, que desfaz a inclinação da câmera: nas curvas só a pista e os carros inclinam.
  const sky = new THREE.Group(); sky.matrixAutoUpdate = false; scene.add(sky);
  const domeU = { top: { value: C(0) }, low: { value: C(0) } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: domeU,
    vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 top,low; varying vec3 vP; void main(){ float h=smoothstep(0.,.36,normalize(vP).y); h=floor(h*7.+.5)/7.; gl_FragColor=vec4(mix(low,top,h),1.);
      #include <colorspace_fragment>
    }`,
  }));
  sky.add(dome);
  // atrás das duas serras, para nascer e se pôr por trás delas
  const orb = u => { const m = new THREE.Mesh(new THREE.CircleGeometry(34, 48), new THREE.ShaderMaterial({
    uniforms: u, transparent: true,
    vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 c; uniform float cut,seen; varying vec2 v; void main(){ if(v.y<.55 && fract(v.y*11.)<cut*(.55-v.y)*1.4) discard; gl_FragColor=vec4(c,seen);
      #include <colorspace_fragment>
    }`,
  })); sky.add(m); return m; };
  const sunU = { c: { value: C(0) }, cut: { value: 0 }, seen: { value: 1 } }, moonU = { c: { value: C('#fdf6d8') }, cut: { value: 0 }, seen: { value: 1 } };
  const sun = orb(sunU), moon = orb(moonU); moon.scale.setScalar(0.55);
  const ridge = (mat, z, base, amp, a, b) => {
    const shape = new THREE.Shape(), P = Math.PI * 2 / 600; shape.moveTo(-1000, -40);
    for (let x = -1000; x <= 1000; x += 12) shape.lineTo(x, base + amp * Math.abs(Math.sin(x * P * a)) + amp * 0.5 * Math.sin(x * P * b + 2));
    shape.lineTo(1000, -40);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat); m.position.z = z; sky.add(m); return m;
  };
  const h1 = flat('#000', { fog: false }), h2 = flat('#000', { fog: false });
  const far = ridge(h1, -398, 24, 34, 2, 5), near = ridge(h2, -385, 6, 20, 3, 7);
  const cloudMat = flat('#ffffff', { fog: false }), puff = new THREE.CircleGeometry(1, 24);
  const clouds = Array.from({ length: 7 }, (_, i) => {
    const g = new THREE.Group();
    for (const [x, y, r] of [[0, 0, 13], [-14, -3, 9], [13, -2, 10], [24, -5, 6], [-24, -6, 5]]) { const c = new THREE.Mesh(puff, cloudMat); c.scale.setScalar(r); c.position.set(x, y, hash(x + r) * 0.5); g.add(c); }
    g.position.set((i - 3) * 110 + hash(i) * 50, 95 + hash(i + 9) * 70, -380); sky.add(g); return g;
  });
  const dots = (n, fill, size) => {
    const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set(fill(i), i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff6c0', size, sizeAttenuation: false, fog: false, transparent: true })); p.frustumCulled = false; sky.add(p); return p;
  };
  const stars = dots(160, i => [(hash(i) - 0.5) * 900, 40 + hash(i + 3) * 260, -412], 3.5);

  // ---------- Chuva e neve desenhadas, fumaça e rastro de velocidade ----------
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; scene.add(m); return m; };
  const rain = inst(new THREE.BoxGeometry(0.035, 0.9, 0.035), flat('#cfe4ff', { transparent: true, opacity: 0.7 }), 420);
  const snowfall = inst(new THREE.IcosahedronGeometry(0.09, 0), flat('#ffffff'), 420);
  const puffs = inst(new THREE.IcosahedronGeometry(0.34, 1), toon('#ffffff', { transparent: true, opacity: 0.85 }), 40);
  const smoke = Array.from({ length: 40 }, (_, i) => ({ age: i / 40, side: i % 2 ? 1 : -1, x: 0, z: 0 }));
  const lines = (() => {
    const n = 46, pos = new Float32Array(n * 6), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false, fog: false })); o.frustumCulled = false; o.renderOrder = 10; camera.add(o); return o;
  })();
  const dummy = new THREE.Object3D();
  const axis = new THREE.Vector3(), shift = new THREE.Matrix4();
  const place = (mesh, i, x, y, z, s = 1, rz = 0, rx = 0) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, 0, rz); dummy.scale.setScalar(s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); };

  // ---------- Prêmios na tela ----------
  const host = canvas.parentElement, style = document.createElement('style');
  style.textContent = `.pop{position:absolute;pointer-events:none;transform:translate(-50%,-50%);font:italic 800 46px/1 "Saira Condensed",Impact,sans-serif;color:#ffe25a;-webkit-text-stroke:7px ${INK};paint-order:stroke fill;white-space:nowrap;animation:pop .8s ease-out forwards}
  .pop.big{font-size:68px;color:#fff}.pop.go{font-size:clamp(110px,20vw,190px);color:#2bff6a;-webkit-text-stroke-width:14px;animation:go 1.1s ease-out forwards}.pop.bad{color:#ff4b5c;font-size:72px}
  @keyframes pop{0%{transform:translate(-50%,-50%) scale(.3)}25%{transform:translate(-50%,-70%) scale(1.25)}100%{transform:translate(-50%,-190%) scale(1);opacity:0}}
  @keyframes go{0%{transform:translate(-50%,-50%) scale(.3)}15%{transform:translate(-50%,-50%) scale(1.15)}25%,65%{transform:translate(-50%,-50%);opacity:1}100%{transform:translate(-50%,-50%) scale(1.5);opacity:0}}
  @media(prefers-reduced-motion:reduce){.pop,.pop.go{animation-duration:.01s;animation-delay:.6s}}`;
  document.head.append(style);
  const pop = (text, cls, x, y) => { const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text; el.style.left = x + '%'; el.style.top = y + '%'; host.append(el); setTimeout(() => el.remove(), 1100); };

  let W = 2, H = 2, lastDist = 0, time = 0, last = 0, shake = 0, hit = 0, lean = 0, pan = 0, flashAt = -9, nextBolt = 0, combo = 0, comboAt = -9, bounce = 0, slip = 0, spin = 0, pitch = 0, dust = 0, flip = 0, flipSide = 1, nose = false, open = false;
  const look = new THREE.Vector3(), focus = new THREE.Vector3();
  function resize() {
    const r = canvas.getBoundingClientRect(); W = Math.max(2, r.width); H = Math.max(2, r.height);
    renderer.setPixelRatio(lite ? 1 : Math.min(devicePixelRatio || 1, 1.75)); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }

  return {
    resize,
    get lite() { return lite; },
    paint: repaint, look: looks.set, car: swapCar, wheels: rewheel, rims: hex => heroRim.color.set(hex), face: a => { turn = a; tilt = 0.12; idle = -2; }, photo, restyle,
    garage(on) { open = on; idle = 9; turn = 0.7; tilt = 0.24; if (!on && shown) { booth.remove(shown.model); shown = null; } },
    turn(dx, dy) { idle = 0; turn -= dx; tilt = clamp(tilt + dy, 0.03, 1.2); },
    toggleLite() { lite = !lite; resize(); return lite; },
    go() { pop('GO!', 'go', 50, 50); },
    // Batida forte capota, só no desenho: o tempo perdido é o mesmo de qualquer batida.
    crash(force, side) {
      const over = !calm && force > 0.6; if (!calm) { shake = force; if (over) { flip = 1; nose = !nose; // uma vez de lado, outra de frente
        flipSide = side < 0 ? 1 : -1; } else hit = 1; }
      combo = 0; pop(over ? 'CAPOTOU!' : 'BUM!', 'bad', 50, 50); return over;
    },
    event(e) {
      if (e.type === 'pass') {
        combo = time - comboAt < 3 ? combo + 1 : 1; comboAt = time; bounce = 1;
        const x = 50 + (e.side || 1) * 17; pop('+1', '', x, 64);
        if (combo >= 3) pop(`COMBO x${combo}`, 'big', 50, 38);
      }
      if (e.type === 'spin') { spin = 1; combo = 0; pop('RODOU!', 'bad', 50, 55); }
      if (e.type === 'saved') pop('BOA!', 'big', 50, 60);
      if (e.type === 'jump') pop('SALTO!', 'big', 50, 60);
      if (e.type === 'land') { bounce = 1; dust = 0.35; if (!calm) shake = Math.max(shake, e.force * 0.25); }
      if (e.type === 'lost') { combo = 0; pop('-1', 'bad', 50, 66); }
    },
    draw(s, input, nowMs) {
      if (open) { const dt = Math.min(0.05, (nowMs - last) / 1000 || 0); last = nowMs; return garageFrame(dt); }
      // O cenário anda o que o carro andou de verdade. Na pausa e no fim da corrida a cena inteira para junto.
      const gone = s.dist - lastDist, still = gone === 0 && s.v > 0; lastDist = s.dist;
      const dt = still ? 0 : Math.min(0.05, (nowMs - last) / 1000 || 0); last = nowMs; time += dt; if (still) shake = 0;
      const t = clamp(s.clock / CFG.dayLength, 0, 1), L = palette(t), snow = snowAt(t), wet = rainAt(t), pace = s.v / CFG.vmax, move = gone > 0 && gone < 20 ? gone : 0;

      for (const pass of [1, -1]) {
        let ang = 0, off = 0, rel = 0; const i0 = BACK / STEP; uOff[i0] = 0;
        for (let i = i0 + pass; i >= 0 && i < N; i += pass) { ang += curveAt(s, s.dist + rel + pass * STEP / 2) * pass * STEP; off += ang * pass * STEP; rel += pass * STEP; uOff[i] = off * BEND; }
      }
      const floor = groundAt(s, s.dist), high = Math.max(0, s.y - floor);
      for (let i = 0; i < N; i++) uUp[i] = groundAt(s, s.dist + i * STEP - BACK) - floor;
      pan += curveAt(s, s.dist + 40) * move * 90;

      const age = time - flashAt, flash = calm ? 0 : age < 0.3 ? 1 - age / 0.3 : 0;
      if (wet > 0.6 && !calm) { if (time > nextBolt) { flashAt = time; nextBolt = time + 5 + Math.random() * 6; onThunder(); } } else nextBolt = Math.max(nextBolt, time + 1.5);
      domeU.top.value.copy(L.top).lerp(C('#ffffff'), flash * 0.6); domeU.low.value.copy(L.low).lerp(C('#ffffff'), flash * 0.6);
      scene.fog.color.copy(L.low); scene.fog.near = L.near; scene.fog.far = L.far;
      hemi.intensity = 1.7 - L.night * 0.5 + flash * 2; sunLight.intensity = 2 - L.night * 1.1;
      for (const k of ['g1', 'g2', 'r1', 'r2']) RU[k].value.copy(L[k]);
      RU.uTime.value = time % 600; RU.uRiver.value = scenery.riverAt(s.dist);
      RU.uWater.value.set(snow > 0.5 ? '#cfe6ff' : '#1f8fe8').lerp(L.low, 0.2).multiplyScalar(1 - L.night * 0.55);
      RU.uFog.value.copy(L.low); RU.uDist.value = s.dist % 1260; RU.uNight.value = clamp((L.night - 0.6) * 2.5, 0, 1); RU.uNear.value = L.near; RU.uFar.value = L.far; RU.uFlash.value = flash;
      h1.color.copy(L.h1); h2.color.copy(L.h2);
      const murk = clamp((150 - L.far) / 100, 0, 1);
      far.visible = near.visible = murk < 0.99; h1.color.lerp(L.low, murk); h2.color.lerp(L.low, murk); // somem dentro da neblina
      far.position.x = -(((pan * 0.6) % 600) + 600) % 600 + 300; near.position.x = -((pan % 600) + 600) % 600 + 300;
      scenery.leaf.color.copy(L.leaf).lerp(C('#ffffff'), snow * 0.6);
      const lit = clamp((L.night - 0.3) * 2.2, 0, 1); // faróis, janelas e postes acendem ao escurecer
      sunU.c.value.copy(L.sun); sunU.cut.value = clamp(1 - Math.abs(t - 0.42) / 0.12, 0, 1); sunU.seen.value = moonU.seen.value = 1 - murk;
      // sobe ao amanhecer, desce até o entardecer e se põe antes da tempestade; a lua faz o mesmo à noite
      const rise = t < 0.5 ? 60 + 80 * ease(t, 0, 0.1) - 45 * ease(t, 0.18, 0.41) - 140 * ease(t, 0.41, 0.51) : -45 + 105 * ease(t, 0.92, 1);
      sun.position.set(60, rise, -410); sun.visible = murk < 0.99 && rise > -44;
      moon.position.set(110, -30 + 165 * ease(t, 0.66, 0.76) - 165 * ease(t, 0.9, 0.95), -410); moon.visible = murk < 0.99 && t > 0.66 && t < 0.95;
      cloudMat.color.set('#ffffff').lerp(L.low, 0.25).lerp(L.top, wet * 0.6 + L.night * 0.5);
      for (const c of clouds) { c.position.x += (dt * 4 - curveAt(s, s.dist) * move * 30); if (c.position.x > 420) c.position.x -= 840; if (c.position.x < -420) c.position.x += 840; c.visible = murk < 0.99; c.scale.setScalar(Math.max(0.01, 1 - murk)); }
      stars.material.opacity = ease(L.night, 0.84, 0.98) * (1 - murk); stars.visible = stars.material.opacity > 0.01;

      // seu carro
      const x = s.x * HALF;
      lean += (input.steer - lean) * Math.min(1, dt * 10); bounce = Math.max(0, bounce - dt * 3.5); hit = Math.max(0, hit - dt * 1.2);
      slip += (s.skid * (0.5 + 0.08 * Math.sin(time * 17)) - slip) * Math.min(1, dt * 7); spin = Math.max(0, spin - dt * 1.1); dust = Math.max(0, dust - dt);
      pitch += ((s.air ? Math.atan2(s.vy, Math.max(20, s.v)) + 0.05 : tiltAt(0)) - pitch) * Math.min(1, dt * 12);
      hero.userData.shadow.position.y = 0.03 - high; hero.userData.shadow.material.opacity = 0.3;
      hero.position.set(x, high + (calm || s.air ? 0 : Math.abs(Math.sin(time * 24)) * 0.035 * pace + (s.offroad ? Math.abs(Math.sin(time * 50)) * 0.15 * pace : 0) + Math.sin(hit * Math.PI) * 0.9) + (s.light && input.gas && !calm ? Math.abs(Math.sin(time * 40)) * 0.05 : 0), 0);
      hero.rotation.set(pitch, slip + (calm ? 0 : spin * spin * Math.PI * 4) - lean * 0.2 - Math.atan(slopeAt(4)) * 0.5 + (hit ? Math.sin(hit * hit * Math.PI * 4) * hit : 0), 0);
      const body = hero.userData.body, sq = Math.sin(bounce * Math.PI) * 0.09 - (input.brake ? 0.03 : 0);
      body.rotation.z = lean * 0.09 * pace; body.rotation.x = input.brake ? -0.035 : input.gas ? 0.02 * (1 - pace) : 0; body.scale.set(shape.x * (1 - sq * 0.5), shape.y * (1 + sq), shape.z);
      // capotagem: uma volta inteira, de lado ou de frente (o bico finca e a traseira passa por cima), apoiada nos cantos da lataria
      if (gone < 0) flip = 0;
      flip = Math.max(0, flip - dt / (nose ? 1.4 : 1.25)); under.visible = flip > 0; hero.userData.shadow.visible = !flip;
      if (flip) {
        const k = 1 - flip, turned = Math.PI * 2 * (k * k * (3 - 2 * k)), a = turned * (nose ? -1 : flipSide), sin = Math.sin(a), cos = Math.cos(a), tall = 0.75;
        hero.position.y = high + (nose ? 1.9 : 1.15) * Math.abs(sin) + tall * Math.abs(cos) - tall * cos + Math.sin(k * Math.PI) * (nose ? 0.4 : 0.6);
        if (nose) { hero.position.z = -tall * sin; hero.rotation.x = a; hero.rotation.z = Math.sin(k * Math.PI) * 0.3 * flipSide; }
        else { hero.position.x = x + tall * sin; hero.rotation.z = a; }
        under.position.set(x, 0.03, 0); if (k > 0.85) dust = 0.3;
      }
      hero.visible = flip > 0 || !(s.shield && Math.floor(time * 11) % 2);
      for (const w of hero.userData.wheels) w.rotation.x -= move / 0.45;

      mirrorSky.top.value.copy(L.top); mirrorSky.low.value.copy(L.low); mirrorSky.grass.value.copy(L.g1); mirrorSky.tar.value.copy(L.r1); mirrorSky.run.value = (s.dist / 9) % 1000;
      for (const m of mirrors) {
        const side = m.side.value; let close = -60, tint = 0;
        for (const r of s.rivals) if (r.rel < -3 && r.rel > close && (r.x - s.x) * side > 0.2) { close = r.rel; tint = r.tint; }
        m.near.value = close > -60 ? 1 / (1 - (close + 3) / 9) : 0; m.car.value.copy(paints[tint % paints.length].color);
      }

      // rivais
      const seen = new Set();
      for (const r of s.rivals) {
        if (r.rel > 300 || r.rel < -30) continue;
        const kind = ['sedan', 'hatch', 'pickup', 'sport'][(r.id * 7 + r.tint) % 4], key = `${kind}:${r.tint}`;
        let e = fleet.get(r.id);
        if (e && e.key !== key) { e.car.visible = false; (spare.get(e.key) ?? spare.set(e.key, []).get(e.key)).push(e.car); e = null; }
        if (!e) { e = { key, car: spare.get(key)?.pop() ?? makeCar(kind, paints[r.tint % paints.length]) }; fleet.set(r.id, e); }
        seen.add(r.id);
        const { car } = e, turn = clamp((CFG.lanes[r.lane] - r.x) * 3, -1, 1);
        car.visible = true; car.position.set(offAt(r.rel) + r.x * HALF, upAt(r.rel) + (calm || s.light ? 0 : Math.abs(Math.sin(time * 14 + r.id)) * 0.04), -r.rel);
        car.rotation.x = tiltAt(r.rel); car.rotation.y = -Math.atan(slopeAt(r.rel)) - turn * 0.14;
        for (const w of car.userData.wheels) if (!s.light) w.rotation.x -= r.v * dt / 0.45;
        const arrows = car.userData.blink ??= [-1, 1].map(side => { const b = new THREE.Mesh(ballGeo, shared.amber); b.scale.setScalar(0.24); b.position.set(side * 0.95, 1.1, 1.9); car.add(b); return b; });
        const on = r.signal && Math.floor(time * 7.7) % 2;
        arrows[0].visible = !!on && r.signal < 0; arrows[1].visible = !!on && r.signal > 0;
      }
      for (const [id, e] of fleet) if (!seen.has(id)) { e.car.visible = false; (spare.get(e.key) ?? spare.set(e.key, []).get(e.key)).push(e.car); fleet.delete(id); }

      for (const o of roadside) { o.position.z += move; if (o.position.z > 14) o.position.z -= o.userData.span; o.position.x = offAt(-o.position.z) + o.userData.lat; o.position.y = upAt(-o.position.z); o.visible = !blocked(s.dist - o.position.z); }
      lights.begin();
      scenery.update(s.dist, time, { far: L.far, snow, lit, lamp: lights.lamp });

      // largada: some depois que o carro passa
      const at = START - s.dist; RU.uStart.value = at; gate.visible = at > -25 && at < 300;
      if (gate.visible) {
        gate.position.set(offAt(at + 6), upAt(at + 6), -at - 6); gate.rotation.y = -Math.atan(slopeAt(at + 6));
        const sign = s.light || 'green';
        for (const n in lamps) { const l = lamps[n]; l.m.color.copy(n === sign ? l.on : l.off); l.halo.visible = n === sign; l.halo.material.color.copy(l.on); }
      }

      // chuva e neve
      rain.visible = wet > 0.02; snowfall.visible = snow > 0.02;
      for (let i = 0; i < 420; i++) {
        const a = hash(i), b = hash(i + 100), c = hash(i + 200), z = ((c * 50 + s.dist) % 50) - 42;
        if (rain.visible) place(rain, i, (a - 0.5) * 34 + x * 0.7, (((b * 14 - time * 22) % 14) + 14) % 14, z, wet, -0.12, pace * 0.7);
        if (snowfall.visible) place(snowfall, i, (a - 0.5) * 34 + x * 0.7 + Math.sin(time * 2 + b * 20) * 0.5, (((b * 12 - time * (1.5 + c * 2)) % 12) + 12) % 12, z, snow * (0.6 + c));
      }
      rain.instanceMatrix.needsUpdate = snowfall.instanceMatrix.needsUpdate = true;
      // fumaça das rodas: arrancada, freada, curva fechada, neve, chuva ou grama
      const dusty = !s.air && (dust || s.skid || s.offroad || (input.brake && s.v > 30) || (Math.abs(lean) > 0.7 && pace > 0.6) || snow > 0.5 || wet > 0.5 || (input.gas && s.v < 25 && (s.v > 1 || s.light)));
      puffs.material.color.set(s.offroad ? (snow > 0.5 ? '#ffffff' : '#c99a5a') : wet > 0.5 ? '#a9c4f0' : '#ffffff');
      smoke.forEach((p, i) => {
        p.age += dt * 3.4;
        if (p.age >= 1) { p.age %= 1; p.on = dusty; p.x = x + p.side * (1 + Math.random() * 0.3); p.z = 1.7; }
        p.z += move * 0.05; p.x += p.side * dt * 1.5;
        place(puffs, i, p.x, 0.2 + p.age * 0.6, p.z, p.on ? Math.sin(p.age * Math.PI) * 0.65 : 0);
      });
      puffs.instanceMatrix.needsUpdate = true;
      // rastro de velocidade nas bordas
      const rush = calm ? 0 : clamp((pace - 0.72) / 0.25, 0, 1), arr = lines.geometry.attributes.position;
      lines.material.opacity = rush * 0.55; lines.visible = rush > 0.02;
      if (lines.visible) {
        const hh = Math.tan(camera.fov * Math.PI / 360), hw = hh * camera.aspect, frame = Math.floor(time * 24);
        for (let i = 0; i < 46; i++) { const an = hash(i + frame * 0.37) * Math.PI * 2, r0 = 0.82 + hash(i * 3 + frame) * 0.2, r1 = r0 + 0.12 + hash(i * 5 + frame) * 0.25;
          arr.setXYZ(i * 2, Math.cos(an) * hw * r0, Math.sin(an) * hh * r0, -1); arr.setXYZ(i * 2 + 1, Math.cos(an) * hw * r1, Math.sin(an) * hh * r1, -1); }
        arr.needsUpdate = true;
      }

      // câmera baixa, que abre com a velocidade
      shake = Math.max(0, shake - dt * 1.8);
      const fov = (W < H ? 72 : 56) + (calm ? 0 : 18 * pace * pace);
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
      const j = () => shake ? (Math.random() - 0.5) * shake * 1.1 : 0;
      camera.position.set(x * 0.8 + j(), 3.5 + upAt(-8) * 0.8 + high * 0.55 + j(), 8.2);
      camera.lookAt(x * 0.88 + offAt(28) * 0.45, 0.7 + upAt(12) * 0.55 + high * 0.45, -10);
      // na largada, a câmera passeia do lado do carro até a traseira
      const tour = calm || !s.intro ? 0 : 1 - ease(1 - s.intro, 0.02, 0.64);
      if (tour > 0) {
        const a = tour * 2, reach = 8.2 - tour * 2.4; look.set(x * 0.88 + offAt(28) * 0.45, 0.7 + upAt(12) * 0.55, -10).lerp(focus.set(x, 0.8, 0), Math.min(1, tour * 2.5));
        camera.position.set(x + Math.sin(a) * reach, 3.5 - tour * 2, Math.cos(a) * reach); camera.lookAt(look);
      }
      const roll = calm ? 0 : -lean * 0.025 * pace;
      camera.getWorldDirection(axis); camera.rotateZ(roll);
      dome.position.copy(camera.position);
      // gira o céu junto com a câmera, em torno dela, para ele aparecer parado e reto
      sky.matrix.makeRotationAxis(axis, -roll).multiply(shift.makeTranslation(-camera.position.x, -camera.position.y, -camera.position.z));
      sky.matrix.premultiply(shift.makeTranslation(camera.position.x, camera.position.y, camera.position.z)); sky.matrixWorldNeedsUpdate = true;
      // luzes: o freio acende mesmo de dia; o resto, quando escurece
      const braking = input.brake && !s.light;
      heroTail.color.set(braking ? '#ff5560' : lit > 0 ? '#ff2b3d' : '#c3182a');
      lights.car(hero, braking ? 1.5 : lit * 0.8, lit * 0.8);
      for (const e of fleet.values()) lights.car(e.car, lit * 0.85, lit * 0.8);
      lights.end(lit);
      RU.uBeam.value = lit; RU.uCar.value = x;
      looks.draw(scene, camera, lite);
    },
  };
}
