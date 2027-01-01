// Mapa de profundidad por programa: dice qué puntos de la piel se ven desde la cámara y cuáles tapa el cuerpo o el material.
import * as THREE from "three"

const A = 270, L = 360, TOLERA = 0.02

/** Posiciones de una malla con huesos, ya posadas, en coordenadas del mundo. */
function posada(o, sale) {
  const g = o.geometry.attributes, sk = o.skeleton, n = g.position.count, I = g.skinIndex, P = g.skinWeight, C = []
  const raiz = o.matrixWorld.clone().multiply(o.bindMatrixInverse)
  sk.bones.forEach((b, k) => C.push(raiz.clone().multiply(b.matrixWorld).multiply(sk.boneInverses[k]).multiply(o.bindMatrix).elements))
  for (let k = 0; k < n; k++) {
    const x = g.position.getX(k), y = g.position.getY(k), z = g.position.getZ(k)
    let a = 0, b = 0, c = 0
    for (let j = 0; j < 4; j++) {
      const w = P.getComponent(k, j)
      if (!w) continue
      const m = C[I.getComponent(k, j)]
      a += w * (m[0] * x + m[4] * y + m[8] * z + m[12]); b += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); c += w * (m[2] * x + m[6] * y + m[10] * z + m[14])
    }
    sale[k * 3] = a; sale[k * 3 + 1] = b; sale[k * 3 + 2] = c
  }
  return sale
}

export function crearVista(mallas) {
  const fondo = new Float32Array(A * L), M = new THREE.Matrix4(), cuerpos = mallas.map((o) => ({ o, w: new Float32Array(o.geometry.attributes.position.count * 3) }))
  let e = M.elements
  /** Pantalla (0..1) e inversa de la distancia de un punto. */
  const lleva = (x, y, z, s, k) => { const w = e[3] * x + e[7] * y + e[11] * z + e[15]; s[k] = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w) * 0.5 + 0.5; s[k + 1] = 0.5 - ((e[1] * x + e[5] * y + e[9] * z + e[13]) / w) * 0.5; s[k + 2] = w > 0.05 ? 1 / w : 0 }
  function pinta(w, idx, n) {
    const s = new Float32Array((w.length / 3) * 3), t = idx ? idx.count : n
    for (let k = 0; k < w.length; k += 3) { lleva(w[k], w[k + 1], w[k + 2], s, k); s[k] *= A; s[k + 1] *= L }
    for (let q = 0; q < t; q += 3) {
      const a = (idx ? idx.getX(q) : q) * 3, b = (idx ? idx.getX(q + 1) : q + 1) * 3, c = (idx ? idx.getX(q + 2) : q + 2) * 3
      if (!s[a + 2] || !s[b + 2] || !s[c + 2]) continue
      const x0 = s[a], y0 = s[a + 1], x1 = s[b], y1 = s[b + 1], x2 = s[c], y2 = s[c + 1], ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
      if (!ar) continue
      const u0 = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), u1 = Math.min(A - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), v0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), v1 = Math.min(L - 1, Math.floor(Math.max(y0, y1, y2) - 0.5))
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        const px = u + 0.5, py = v + 0.5, i = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / ar, j = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / ar
        if (i < 0 || j < 0 || i + j > 1) continue
        const z = s[a + 2] + i * (s[b + 2] - s[a + 2]) + j * (s[c + 2] - s[a + 2])
        if (z > fondo[v * A + u]) fondo[v * A + u] = z
      }
    }
  }
  /** Dibuja el cuerpo y el material tal como están ahora. */
  function mira(camara, grupo) {
    e = M.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse).elements
    fondo.fill(0)
    for (const { o, w } of cuerpos) pinta(posada(o, w), o.geometry.index, o.geometry.attributes.position.count)
    const p = new THREE.Vector3()
    grupo.updateMatrixWorld(true)
    grupo.traverseVisible((o) => {
      if (!o.isMesh || o.material.transparent) return
      const P = o.geometry.attributes.position, w = new Float32Array(P.count * 3)
      for (let k = 0; k < P.count; k++) p.fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld).toArray(w, k * 3)
      pinta(w, o.geometry.index, P.count)
    })
  }
  const s = [0, 0, 0]
  /** Pantalla de un vértice y si nada lo tapa. */
  function ve(malla, k) {
    const { w } = cuerpos[malla]
    lleva(w[k * 3], w[k * 3 + 1], w[k * 3 + 2], s, 0)
    const [x, y, z] = s
    if (!z || x <= 0 || x >= 1 || y <= 0 || y >= 1) return { x, y, ve: false }
    const f = fondo[Math.floor(y * L) * A + Math.floor(x * A)]
    return { x, y, ve: !f || 1 / z <= 1 / f + TOLERA }
  }
  return { mira, ve, cuerpos }
}
