// Geometrias utilitárias: caixa arredondada, junção de geometrias e torneados.
import * as THREE from 'three';

const rbCache = new Map();
// caixa com cantos arredondados (normais analíticas, UV de caixa)
export function roundedBox(w, h, d, r = 0.02, c = 3) {
  const key = [w, h, d, r, c].map(v => v.toFixed(4)).join('|');
  if (rbCache.has(key)) return rbCache.get(key);
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const n = 2 * c + 1;
  const geo = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  // índice da grade -> coordenada (c segmentos em cada canto, 1 no meio)
  const map = (t, hh) => {
    const i = Math.round((t + 0.5) * n);
    if (i <= c) return -hh + r * (i / c);
    if (i >= n - c) return hh - r * ((n - i) / c);
    return 0; // não acontece com n = 2c+1 (o meio só tem as duas bordas)
  };
  const p = new THREE.Vector3(), inner = new THREE.Vector3(), dlt = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    p.set(map(pos.getX(k), half[0]), map(pos.getY(k), half[1]), map(pos.getZ(k), half[2]));
    inner.set(
      Math.max(-half[0] + r, Math.min(half[0] - r, p.x)),
      Math.max(-half[1] + r, Math.min(half[1] - r, p.y)),
      Math.max(-half[2] + r, Math.min(half[2] - r, p.z))
    );
    dlt.subVectors(p, inner);
    if (dlt.lengthSq() < 1e-12) dlt.set(nor.getX(k), nor.getY(k), nor.getZ(k));
    dlt.normalize();
    p.copy(inner).addScaledVector(dlt, r);
    pos.setXYZ(k, p.x, p.y, p.z);
    nor.setXYZ(k, dlt.x, dlt.y, dlt.z);
  }
  // UV em metros-ish pra textura não esticar
  const uv = geo.attributes.uv;
  for (let k = 0; k < pos.count; k++) {
    const ax = Math.abs(nor.getX(k)), ay = Math.abs(nor.getY(k));
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
    if (ay > 0.7) uv.setXY(k, x + 0.5, z + 0.5);
    else if (ax > 0.7) uv.setXY(k, z + 0.5, y + 0.5);
    else uv.setXY(k, x + 0.5, y + 0.5);
  }
  pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true;
  geo.computeBoundingSphere();
  geo.userData.shared = true; // cacheada: quem usa não deve dar dispose
  rbCache.set(key, geo);
  return geo;
}

// junta várias geometrias (já transformadas) numa só
export function merge(list) {
  const geos = list.map(g => (g.index ? g.toNonIndexed() : g));
  let count = 0;
  for (const g of geos) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  let o = 0;
  for (const g of geos) {
    const p = g.attributes.position, nn = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, o * 3);
    if (nn) nor.set(nn.array, o * 3);
    if (u) uv.set(u.array, o * 2);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

// coletor: add(geo, material, {pos, rot, scale}) e build() -> Group com 1 mesh por material
export function collector() {
  const byMat = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return {
    add(geo, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, matrix = null } = {}) {
      const g = geo.clone();
      if (matrix) g.applyMatrix4(matrix);
      else {
        q.setFromEuler(e.set(rx, ry, rz));
        m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
        g.applyMatrix4(m4);
      }
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat).push(g);
      return this;
    },
    build({ cast = true, recv = true } = {}) {
      const grp = new THREE.Group();
      for (const [mat, list] of byMat) {
        const m = new THREE.Mesh(merge(list), mat);
        m.castShadow = cast; m.receiveShadow = recv;
        grp.add(m);
      }
      return grp;
    }
  };
}

// torneado a partir de pares [raio, altura]
export function lathe(profile, seg = 24) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), seg);
}

// perfil suave (catmull-rom) com n pontos
export function smoothProfile(points, n = 24) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  return curve.getPoints(n).map(v => [v.x, v.y]);
}
