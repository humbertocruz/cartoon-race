// Brilhos das luzes: lanternas, faróis e postes. Tudo em duas malhas repetidas, então não pesa.
import * as THREE from 'three';

export function createLights({ scene, camera }) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 1], [0.25, 0.75], [0.55, 0.25], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c), white = new THREE.Color('#ffffff'), color = new THREE.Color(), v = new THREE.Vector3(), dummy = new THREE.Object3D();
  const layer = (geo, max, opacity) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), max);
    m.frustumCulled = false; m.setColorAt(0, white); m.count = 0; scene.add(m); return m;
  };
  const glows = layer(new THREE.PlaneGeometry(1, 1), 160, 1), pools = layer(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 40, 0.45);
  let n = 0, p = 0; const posts = [];
  function put(mesh, i, pos, size, hex, power, facing) {
    dummy.position.copy(pos); facing ? dummy.quaternion.copy(camera.quaternion) : dummy.quaternion.identity(); dummy.scale.setScalar(size); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, color.set(hex).multiplyScalar(power));
  }
  return {
    begin() { n = p = 0; posts.length = 0; },
    lamp(x, y, z) { posts.push([x, y, z]); },
    // tail e head: força de 0 a 1,5; zero não desenha
    car(car, tail, head) {
      if (!car.visible || (!tail && !head)) return;
      const body = car.userData.body; car.updateWorldMatrix(true, false); body.updateWorldMatrix(false, false);
      for (const [name, power, size, hex] of [['tail', tail, 1.15, '#ff1f30'], ['head', head, 1.5, '#fff1c0']]) if (power > 0.02)
        for (const spot of car.userData.spots[name]) if (n < 160) put(glows, n++, v.copy(spot).applyMatrix4(body.matrixWorld), size * (0.8 + power * 0.3), hex, Math.min(1, power), true);
    },
    end(lit) {
      for (const [x, y, z] of posts) { if (n < 160) put(glows, n++, v.set(x, y + 5.8, z), 2.6, '#ffdc80', lit, true); if (p < 40) put(pools, p++, v.set(x, y + 0.07, z), 7, '#ffd070', lit, false); }
      for (const [m, count] of [[glows, n], [pools, p]]) { m.count = count; m.visible = count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    },
  };
}
