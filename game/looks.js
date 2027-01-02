// Visuais do jogo: desenho (o original), massinha, papel amassado e bolhas de sabão.
// Os materiais são trocados só na hora de desenhar e devolvidos em seguida, então o resto do jogo
// continua mexendo nos originais (cores, rodas, estilo). Depois vem um filtro na tela inteira.
import * as THREE from 'three';

const NOISE = `
float ch(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(ch(i), ch(i + vec3(1,0,0)), f.x), mix(ch(i + vec3(0,1,0)), ch(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(ch(i + vec3(0,0,1)), ch(i + vec3(1,0,1)), f.x), mix(ch(i + vec3(0,1,1)), ch(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// empurra os vértices por um ruído da posição: formas irregulares, feitas à mão, sem abrir frestas
const wobble = (amp, freq) => `#include <begin_vertex>
  vec3 q = position * ${freq.toFixed(2)} + uStep;
  transformed += (vec3(cn(q), cn(q + 31.), cn(q + 67.)) - .5) * ${amp.toFixed(3)};
  vGrain = position;
  #ifdef USE_INSTANCING
    vGrain += instanceMatrix[3].xyz * .37;
  #endif`;

export function createLooks(renderer, { calm = false } = {}) {
  let look = 'desenho', rt = null, rtLite = null;
  const uStep = { value: 0 }, uTime = { value: 0 };
  const made = { massinha: new Map(), papel: new Map(), bolhas: new Map() };

  function variant(m) {
    const cache = made[look]; let out = cache.get(m); if (out) return out;
    const base = { map: m.map, vertexColors: m.vertexColors, side: m.side };
    if (look === 'massinha') out = new THREE.MeshStandardMaterial({ ...base, roughness: .62, metalness: 0 });
    else if (look === 'papel') out = new THREE.MeshLambertMaterial({ ...base, flatShading: true });
    else out = new THREE.MeshBasicMaterial({ ...base, transparent: true });
    out.color = m.color; if (m.emissive && out.emissive) out.emissive = m.emissive; // mesma cor: pintar o carro vale aqui também
    const kind = look;
    out.onBeforeCompile = s => {
      s.uniforms.uStep = uStep; s.uniforms.uTime = uTime;
      const head = 'varying vec3 vGrain;\nuniform float uStep, uTime;\n' + NOISE;
      if (kind === 'bolhas') {
        s.vertexShader = 'varying vec3 vN, vV;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          vec3 on = normal;
          #ifdef USE_INSTANCING
            on = mat3(instanceMatrix) * on;
          #endif
          vN = normalize(normalMatrix * on); vV = -mvPosition.xyz;`);
        s.fragmentShader = 'varying vec3 vN, vV;\nuniform float uTime;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
          vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), e = normalize(vV);
          float rim = pow(1. - abs(dot(n, e)), 1.6);
          // película fina: a cor muda com o ângulo e escorre devagar
          vec3 film = .5 + .5 * cos(6.2831 * (vec3(0., .33, .67) + rim * 1.7 + n.y * .45 + n.x * .3 + uTime * .06));
          outgoingLight = mix(outgoingLight * (.88 + .12 * n.y), film, .08 + .62 * rim);
          outgoingLight += smoothstep(.93, .985, dot(n, normalize(e + vec3(-.5, .75, .35)))) * .9;
          diffuseColor.a = clamp(.68 + .42 * rim, 0., 1.); }
          #include <opaque_fragment>`);
        return;
      }
      const clay = kind === 'massinha';
      s.vertexShader = head + s.vertexShader.replace('#include <begin_vertex>', wobble(clay ? .11 : .15, clay ? 1.7 : 1.1));
      s.fragmentShader = head + (clay ? `
        // relevo: amassadinhos e, em manchas, as linhas de uma digital
        float clayH(vec3 p){
          float big = cn(p * 2.3), mid = cn(p * 6.1), spot = smoothstep(.5, .72, cn(p * 1.4 + 9.));
          float ridge = sin((length(fract(p * .9) - .5) + cn(p * 3.) * .16) * 120.);
          return big * .06 + mid * .018 + ridge * .0032 * spot; }
        vec3 clayBump(vec3 n, vec3 view, float h){
          vec3 sx = dFdx(view), sy = dFdy(view), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
          return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }
      ` : '') + s.fragmentShader.replace('#include <color_fragment>', clay
        ? '#include <color_fragment>\n diffuseColor.rgb *= .9 + .2 * cn(vGrain * 3.7);'
        : '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .84, .72), .12) * (.93 + .14 * cn(vGrain * 14.));');
      if (clay) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = clayBump(normal, -vViewPosition, clayH(vGrain));');
    };
    out.customProgramCacheKey = () => 'look-' + kind;
    cache.set(m, out); return out;
  }

  // ---------- filtro da tela ----------
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), screen = new THREE.Scene(), size = new THREE.Vector2();
  const uniforms = { t: { value: null }, px: { value: new THREE.Vector2() }, ratio: { value: 1 }, uTime };
  const pass = body => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 px; uniform float ratio, uTime; varying vec2 v;\n${NOISE}
      float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
      ${body}
      #include <colorspace_fragment>
      }` });
  const filters = {
    // foco de maquete (nítido no meio, borrado em cima e embaixo) e grão de massa
    massinha: pass(`void main(){
        float r = smoothstep(.19, .52, abs(v.y - .4)) * 6.;
        vec3 c = vec3(0.); for (int i = 0; i < SAMPLES; i++) { float a = float(i) * 2.399963, d = sqrt((float(i) + .5) / float(SAMPLES)); c += texture2D(t, v + vec2(cos(a), sin(a)) * d * r * px).rgb; }
        c /= float(SAMPLES); c = mix(vec3(lum(c)), c, 1.08);
        c *= .94 + .12 * cn(vec3(gl_FragCoord.xy / ratio * .09, 1.));
        vec2 q = v - .5; c *= 1. - .35 * dot(q, q);
        gl_FragColor = vec4(c, 1.);`),
    // folha amassada: vincos em placas que torcem um pouco a imagem, fibras e traço a lápis
    papel: pass(`vec3 crease(vec2 p){ // célula mais próxima: inclinação da placa e distância até o vinco
        vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.; vec2 tip = vec2(0.);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(ch(vec3(i + g, 1.)), ch(vec3(i + g, 5.))); float d = length(g + o - f);
          if (d < d1) { d2 = d1; d1 = d; tip = vec2(ch(vec3(i + g, 9.)), ch(vec3(i + g, 13.))) - .5; } else if (d < d2) d2 = d; }
        return vec3(tip, d2 - d1); }
      void main(){
        vec2 p = v * vec2(px.y / px.x, 1.);
        vec3 a = crease(p * 4.2), b = crease(p * 11. + 7.);
        vec2 u = v + (a.xy * 4. + b.xy * 1.5) * px * ratio;
        vec3 c = texture2D(t, u).rgb;
        float e = abs(lum(c) - lum(texture2D(t, u + vec2(1.6, 0.) * px * ratio).rgb)) + abs(lum(c) - lum(texture2D(t, u + vec2(0., 1.6) * px * ratio).rgb));
        c = mix(c, floor(c * 7. + .5) / 7., .45);
        c = mix(vec3(lum(c)), c, .94) * vec3(1.03, .99, .9) + vec3(.045, .04, .025);
        c = mix(c, vec3(.05, .035, .06), smoothstep(.06, .2, e) * .75);
        float light = 1.03 + dot(a.xy, vec2(-.13, .16)) + dot(b.xy, vec2(-.05, .065));
        light += (1. - smoothstep(0., .06, a.z)) * .09 - (1. - smoothstep(.06, .16, a.z)) * .05;
        vec2 f = gl_FragCoord.xy / ratio;
        c *= light * (.93 + .1 * cn(vec3(f * .45, 2.)) + .05 * cn(vec3(f * vec2(.08, .6), 4.)));
        gl_FragColor = vec4(c, 1.);`),
    // brilho de sonho e algumas bolhas subindo pelos cantos, longe da pista
    bolhas: pass(`void main(){
        vec3 c = texture2D(t, v).rgb, glow = vec3(0.);
        for (int i = 0; i < 8; i++) { float a = float(i) * .785398; glow += texture2D(t, v + vec2(cos(a), sin(a)) * px * ratio * 6.).rgb; }
        c = mix(c, max(c, glow / 8.), .35); c = clamp((c - .18) * 1.14 + .17, 0., 1.);
        float wide = px.y / px.x;
        for (int i = 0; i < 9; i++) {
          float k = float(i), side = mod(k, 2.), h = ch(vec3(k, 3., 1.)), r = .025 + .055 * ch(vec3(k, 7., 2.));
          float x = mix(.02 + .2 * h, .98 - .2 * h, side) + sin(uTime * (.4 + h) + k) * .018;
          float y = fract(ch(vec3(k, 11., 4.)) + uTime * (.025 + .03 * h)) * 1.4 - .2;
          vec2 d = (v - vec2(x, y)) * vec2(wide, 1.); float q = length(d) / r;
          if (q < 1.) {
            vec3 film = .5 + .5 * cos(6.2831 * (vec3(0., .33, .67) + q * 1.3 + atan(d.y, d.x) * .32 + uTime * .1 + k * .2));
            c = mix(c, film, smoothstep(.45, 1., q) * .55);
            c += smoothstep(.22, .06, length(d / r - vec2(-.42, .45))) * .8;
          }
        }
        gl_FragColor = vec4(c, 1.);`),
  };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); screen.add(quad);
  const target = samples => new THREE.WebGLRenderTarget(2, 2, { samples, type: THREE.HalfFloatType });

  const swapped = [], hidden = [];
  return {
    set(name) { look = made[name] ? name : 'desenho'; },
    draw(scene, camera, lite = false) {
      if (look === 'desenho') return renderer.render(scene, camera);
      const now = calm ? 0 : performance.now() / 1000;
      uTime.value = now % 1000; uStep.value = look === 'massinha' ? (Math.floor(now * 8) % 3) * .045 : 0; // tremido de stop-motion
      scene.traverse(o => {
        const m = o.material; if (!m || Array.isArray(m) || !o.visible) return;
        if (m.isMeshToonMaterial) { swapped.push(o, m); o.material = variant(m); }
        else if (m.isMeshBasicMaterial && m.side === THREE.BackSide) { hidden.push(o); o.visible = false; } // linha de desenho
      });
      const buffer = lite ? (rtLite ??= target(0)) : (rt ??= target(4));
      renderer.getDrawingBufferSize(size); if (buffer.width !== size.x || buffer.height !== size.y) buffer.setSize(size.x, size.y);
      uniforms.t.value = buffer.texture; uniforms.px.value.set(1 / size.x, 1 / size.y); uniforms.ratio.value = renderer.getPixelRatio();
      const filter = filters[look], samples = lite ? 8 : 20;
      if (filter.defines?.SAMPLES !== samples) { filter.defines = { SAMPLES: samples }; filter.needsUpdate = true; }
      quad.material = filter;
      renderer.setRenderTarget(buffer); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(screen, cam);
      for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
      for (const o of hidden) o.visible = true;
      swapped.length = hidden.length = 0;
    },
  };
}
