// Beira da pista: árvores, casas, cercas, ponte, viaduto. Só desenho, nada aqui muda a corrida.
// Cada tipo de objeto é uma malha só, repetida pela placa de vídeo (InstancedMesh): cem árvores custam o mesmo número de chamadas que uma.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const LOOP = 1800; // metros até a paisagem voltar ao começo: campo, rio, vila, pomar, floresta
export const RIVER = { at: 400, wide: 24 }, VIADUCT = 985;
const zoneOf = w => { const p = ((w % LOOP) + LOOP) % LOOP; return p < 430 ? 'campo' : p < 900 ? 'vila' : p < 1330 ? 'pomar' : 'floresta'; };
const nextOf = (at, dist) => at + Math.ceil((dist - 30 - at) / LOOP) * LOOP; // a próxima vez que esse ponto aparece
const near = (w, at, r) => { const d = (((w - at) % LOOP) + LOOP * 1.5) % LOOP - LOOP / 2; return Math.abs(d) < r; };
export const blocked = w => near(w, RIVER.at, RIVER.wide / 2 + 5) || near(w, VIADUCT, 8);
const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const C = c => new THREE.Color(c);

export async function createScenery({ scene, toon, INK, offAt, upAt, slopeAt, tiltAt }) {
  // ---------- Peças ----------
  const bare = g => { for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); return g; };
  // Modelos do Blender: o nome do material traz a cor; "_fino" no nome da malha é detalhe sem linha de desenho.
  const file = (await new GLTFLoader().loadAsync('/models/scenery.glb?v=3')/* subir o número quando o arquivo mudar: o navegador não usa o antigo guardado */).scene; file.updateMatrixWorld(true);
  function model(name) {
    const groups = {};
    for (const node of file.children) {
      if (node.name !== name && node.name !== `${name}_fino`) continue;
      node.traverse(o => { if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
        g.computeVertexNormals(); (groups[`${o.material.name}:${node.name === name ? 1 : 0}`] ??= []).push(bare(g)); });
    }
    return Object.entries(groups).map(([key, list]) => { const [m, line] = key.split(':'), outline = line === '1';
      let geo = mergeGeometries(list);
      if (m.startsWith('leaf_')) { geo.deleteAttribute('normal'); geo = mergeVertices(geo); geo.computeVertexNormals(); const k = +m.slice(5) / 100; return part(geo, () => k, { leaf: true, own: 0, sway: 0.022, line: outline }); } // copa lisa, na cor da estação
      const tint = m === 'tint', wood = ['carvalho', 'pinheiro', 'alamo'].includes(name);
      return part(geo, tint ? '#ffffff' : '#' + m.slice(-6), { own: tint ? 0 : 1, glow: m.startsWith('glow_') ? 1 : 0, sway: wood ? 0.022 : 0, line: outline }); });
  }
  // color: cor fixa ou função da altura; own: não recebe a tinta do objeto; glow: acende à noite; sway: balança ao vento
  function part(geo, color, { own = 1, glow = 0, sway = 0, leaf = false, line = true } = {}) {
    const fill = mergeVertices(bare(geo.clone())), soft = geo.clone(); bare(soft).deleteAttribute('normal');
    const shell = mergeVertices(soft); shell.computeVertexNormals(); fill.computeBoundingBox();
    const { min, max } = fill.boundingBox, c = C('#fff');
    for (const g of [fill, shell]) {
      const p = g.attributes.position, col = new Float32Array(p.count * 3), mark = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { typeof color === 'function' ? c.setScalar(color((p.getY(i) - min.y) / (max.y - min.y))) : c.set(color); c.toArray(col, i * 3); mark.set([own, glow, sway * Math.max(0, p.getY(i) - 0.6)], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('mark', new THREE.BufferAttribute(mark, 3));
    }
    return { fill, shell: line ? shell : null, leaf };
  }
  const at = (g, x = 0, y = 0, z = 0, ry = 0, rz = 0) => { if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return g.translate(x, y, z); };
  const box = (w, h, d, x, y, z, ry, rz) => at(new THREE.BoxGeometry(w, h, d), x, y, z, ry, rz);
  const tube = (r0, r1, h, x, y, z, n = 7) => at(new THREE.CylinderGeometry(r0, r1, h, n), x, y, z);
  const recipes = {
    // modelados no Blender (tools/scenery.py). O número é o máximo na tela: nunca menor que a fileira, senão alguma some.
    carvalho: [100, () => model('carvalho')],
    pinheiro: [100, () => model('pinheiro')],
    alamo: [100, () => model('alamo')],
    moita: [44, () => model('moita')],
    cerca: [60, () => model('cerca')],
    ripas: [60, () => model('ripas')],
    casa: [24, () => model('casa')],
    sobrado: [24, () => model('sobrado')],
    celeiro: [6, () => model('celeiro')],
    feno: [16, () => [part(at(new THREE.CylinderGeometry(0.95, 0.95, 1.5, 14).rotateZ(Math.PI / 2), 0, 0.95, 0), '#e8b440'), ...[0.77, -0.77].map(x => part(at(new THREE.CylinderGeometry(0.55, 0.55, 0.03, 12).rotateZ(Math.PI / 2), x, 0.95, 0), '#b87f22', { line: false }))]],
    poste: [26, () => [part(tube(0.1, 0.16, 6, 0, 3, 0), '#3a3f55'), part(box(1.9, 0.14, 0.14, -0.85, 5.95, 0), '#3a3f55'), part(box(0.8, 0.2, 0.36, -1.6, 5.82, 0), '#fff0b0', { glow: 1 })]],
    baliza: [56, () => [part(box(0.34, 1.1, 0.34, 0, 0.55, 0), '#ffffff', { line: false }), part(box(0.37, 0.32, 0.37, 0, 1.2, 0), '#ff2233', { line: false })]],
    pedra: [16, () => [part(new THREE.DodecahedronGeometry(1, 0).scale(1.2, 0.8, 1).translate(0, 0.4, 0), '#8d90a8'), part(new THREE.DodecahedronGeometry(0.55, 0).translate(1.1, 0.25, 0.4), '#a5a8be')]],
    ponte: [1, () => model('ponte')], // sobre o rio
    viaduto: [1, () => model('viaduto')], // passa por cima, com um trem
    trem: [1, () => model('trem')],
  };

  // ---------- Materiais ----------
  const U = { uTime: { value: 0 }, uSnow: { value: 0 }, uLit: { value: 0 } };
  const wind = 'transformed.x += mark.z * sin(uTime * 1.7 + instanceMatrix[1][1] * 40. + position.y * .6);';
  const dress = m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec3 mark; varying float vGlow, vUp; uniform float uTime;\n' + s.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, color.rgb, mark.x); vGlow = mark.y; vUp = normalize(mat3(instanceMatrix) * normal).y;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + wind);
    s.fragmentShader = 'varying float vGlow, vUp; uniform float uSnow, uLit;\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), uSnow * smoothstep(.3, .4, vUp));')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1., .78, .32), vGlow * uLit);\n#include <opaque_fragment>'); }; return m; };
  const solid = dress(toon('#ffffff', { vertexColors: true })), leaf = dress(toon('#1f9e46', { vertexColors: true }));
  solid.customProgramCacheKey = leaf.customProgramCacheKey = () => 'cenario';
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  ink.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = 'attribute vec3 mark; uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * .07;\n' + wind); };
  ink.customProgramCacheKey = () => 'cenario-linha';

  const kinds = {}, white = C('#ffffff');
  for (const [name, [max, make]] of Object.entries(recipes)) {
    const parts = make(), mesh = (list, mat, tinted) => { if (!list.length) return null; const m = new THREE.InstancedMesh(mergeGeometries(list), mat, max); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tinted) m.setColorAt(0, white); m.count = 0; scene.add(m); return m; };
    kinds[name] = { max, n: 0, lines: 0, fills: [mesh(parts.filter(p => p.leaf).map(p => p.fill), leaf, true), mesh(parts.filter(p => !p.leaf).map(p => p.fill), solid, true)].filter(Boolean), line: mesh(parts.map(p => p.shell).filter(Boolean), ink) };
  }
  const disc = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }), 220);
  disc.frustumCulled = false; disc.count = 0; scene.add(disc);

  // ---------- Quem fica onde ----------
  const TINTS = { casa: ['#ffe2a8', '#ffb3a0', '#bfe3ff', '#d8f0c0', '#ffffff'], sobrado: ['#ffd0dc', '#fff0c8', '#c8e8e0'], moita: ['#ffd9ec', '#fff2a0', '#ffffff', '#ffb0a0'] }, any = (list, h) => C(list[Math.floor(h * list.length)]);
  const green = h => C('#fff').setRGB(0.88 + h * 0.4, 0.9 + hash(h * 99) * 0.22, 0.85); // cada árvore num verde um pouco diferente
  const slots = []; let rows = 0;
  // count objetos espalhados em span metros, que se repetem; pairs: um de cada lado, no mesmo ponto
  const row = (count, span, make, pairs) => { const salt = ++rows * 101; for (let i = 0; i < count; i++) slots.push({ base: pairs ? (i >> 1) * span * 2 / count : (i + hash(i * 3 + salt) * 0.8) * span / count, span, i, salt, make, turn: null, spec: null }); };
  const side = i => i % 2 ? 1 : -1;
  // árvores
  row(100, 300, (w, i, h) => {
    const z = zoneOf(w), a = h(1), keep = { campo: 0.3, vila: 0.45, pomar: 0.6, floresta: 1 }[z]; if (h(2) > keep) return null;
    const lat = z === 'vila' ? 29 + h(3) * 22 : z === 'campo' ? 14 + h(3) * 40 : 11.5 + h(3) ** 1.5 * 38, s = 0.85 + h(4) * 0.6;
    const kind = z === 'floresta' ? (a < 0.78 ? 'pinheiro' : 'alamo') : z === 'vila' ? (a < 0.5 ? 'alamo' : 'carvalho') : z === 'pomar' ? (a < 0.85 ? 'carvalho' : 'pinheiro') : a < 0.6 ? 'carvalho' : 'alamo';
    return { kind, lat: side(i) * lat, s: s * (kind === 'pinheiro' ? 1.15 : 1.1), tall: 0.92 + h(5) * 0.25, ry: h(6) * 6.3, tint: green(h(7)), shade: 1.7 };
  });
  row(44, 300, (w, i, h) => h(1) < 0.75 ? { kind: 'moita', lat: side(i) * (10.4 + h(2) * (zoneOf(w) === 'vila' ? 1.5 : 7)), s: 0.8 + h(3) * 0.7, ry: h(4) * 0.8 - 0.4, tint: any(TINTS.moita, h(5)), shade: 1.2 } : null);
  // casas viradas para a pista
  row(24, 300, (w, i, h) => zoneOf(w) === 'vila' && zoneOf(w + 14) === 'vila' && h(1) < 0.86 ? (k => ({ kind: k, lat: side(i) * (17.5 + h(3) * 4), s: 1, ry: -side(i) * Math.PI / 2 + (h(4) - 0.5) * 0.2, tint: any(TINTS[k], h(5)) }))(h(2) < 0.68 ? 'casa' : 'sobrado') : null);
  row(4, 340, (w, i, h) => ['campo', 'pomar'].includes(zoneOf(w)) && h(1) < 0.8 ? { kind: 'celeiro', lat: side(i) * (27 + h(2) * 8), s: 1, ry: side(i) * (-0.35 - h(3) * 0.4) } : null);
  row(14, 300, (w, i, h) => zoneOf(w) === 'campo' ? { kind: 'feno', lat: side(i) * (12.5 + h(2) * 12), s: 1 + h(3) * 0.3, ry: h(4) * 3, shade: 1.3 } : null);
  row(14, 300, (w, i, h) => zoneOf(w) === 'floresta' ? { kind: 'pedra', lat: side(i) * (10 + h(2) * 10), s: 0.7 + h(3) * 0.9, ry: h(4) * 6, shade: 1.5 } : null);
  // cercas: madeira no campo e no pomar, branca na vila
  row(60, 300, (w, i) => { const z = zoneOf(w); return z === 'floresta' ? null : { kind: z === 'vila' ? 'ripas' : 'cerca', lat: side(i) * 9.6, along: true, s: 1, tint: C(z === 'vila' ? '#ffffff' : '#b0703c') }; }, true);
  row(24, 300, (w, i) => zoneOf(w) === 'vila' ? { kind: 'poste', lat: side(i) * 8.7, along: true, s: 1, flipX: side(i), lamp: true } : null, true);
  row(50, 275, (w, i) => ({ kind: 'baliza', lat: side(i) * 7.8, along: true, s: 1 }), true);

  const dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ';
  function put(name, x, y, z, ry, rx, sx, sy, tint, outline) {
    const k = kinds[name]; if (k.n >= k.max) return;
    dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, 0); dummy.scale.set(sx, sy, sx); dummy.updateMatrix();
    for (const m of k.fills) { m.setMatrixAt(k.n, dummy.matrix); m.setColorAt(k.n, tint ?? white); } k.n++;
    if (outline && k.line) k.line.setMatrixAt(k.lines++, dummy.matrix);
  }

  return {
    leaf, riverAt: dist => nextOf(RIVER.at, dist) - RIVER.wide / 2 - dist,
    // lamp(x, y, z): chamado para cada luminária acesa, para o brilho e a poça de luz
    update(dist, time, { far, snow, lit, lamp }) {
      U.uTime.value = time % 3600; U.uSnow.value = snow; U.uLit.value = lit;
      for (const k of Object.values(kinds)) k.n = k.lines = 0; let shades = 0;
      const limit = Math.min(300, far + 8); // dentro da neblina não precisa desenhar
      for (const o of slots) {
        const n = Math.ceil((dist - 16 - o.base) / o.span), w = o.base + n * o.span, rel = w - dist;
        if (n !== o.turn) { o.turn = n; o.spec = blocked(w) ? null : o.make(w, o.i, k => hash(o.i * 3.7 + n * 17.3 + k * 53.1 + o.salt)); }
        const p = o.spec; if (!p || rel > limit) continue;
        const x = offAt(rel) + p.lat, y = upAt(rel), turn = (p.ry ?? 0) + (p.along ? -Math.atan(slopeAt(rel)) : 0) + (p.flipX === -1 ? Math.PI : 0);
        put(p.kind, x, y, -rel, turn, p.along ? tiltAt(rel) * (p.flipX === -1 ? -1 : 1) : 0, p.s, p.s * (p.tall ?? 1), p.tint, rel < 150);
        if (p.shade && rel < 130 && shades < 220) { dummy.position.set(x, y + 0.04, -rel); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(p.shade * p.s); dummy.updateMatrix(); disc.setMatrixAt(shades++, dummy.matrix); }
        if (p.lamp && lit > 0) lamp(x - p.flipX * 1.6, y, -rel);
      }
      for (const [name, spot] of [['ponte', RIVER.at], ['viaduto', VIADUCT]]) {
        const rel = nextOf(spot, dist) - dist; if (rel > limit) continue; const x = offAt(rel), y = upAt(rel), turn = -Math.atan(slopeAt(rel));
        put(name, x, y, -rel, turn, name === 'ponte' ? tiltAt(rel) : 0, 1, 1, null, true);
        if (name === 'viaduto') { const run = 130 - (time * 14) % 300; put('trem', x + Math.cos(turn) * run, y + 10.9, -rel - Math.sin(turn) * run, turn, 0, 1, 1, null, true); }
      }
      for (const k of Object.values(kinds)) {
        for (const m of k.fills) { m.count = k.n; m.visible = k.n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
        if (k.line) { k.line.count = k.lines; k.line.visible = k.lines > 0; k.line.instanceMatrix.needsUpdate = true; }
      }
      disc.count = shades; disc.instanceMatrix.needsUpdate = true;
    },
  };
}
