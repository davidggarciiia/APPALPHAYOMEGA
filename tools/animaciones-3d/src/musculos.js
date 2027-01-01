// Zonas musculares pintadas sobre la malla en reposo: la que trabaja se enciende con el gesto.
import * as THREE from "three"
import { crearVista } from "/src/alavista.js"

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const paso = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const DEL = V(0, 0, 1), DET = V(0, 0, -1)

/** Cada zona son husos: segmento a→b, radio, cara del cuerpo y huesos que pueden llevarla. */
function husos(J) {
  const z = {}
  const pon = (n, o) => (z[n] ??= []).push(o)
  for (const [L, s] of [["Left", Math.sign(J.LeftArm.x)], ["Right", Math.sign(J.RightArm.x)]]) {
    const h = J[L + "Arm"], c = J[L + "ForeArm"], m = J[L + "Hand"], ca = J[L + "UpLeg"], r = J[L + "Leg"], t = J[L + "Foot"], y = h.y, hip = J.Hips.y
    const e = (a, b, k) => a.clone().lerp(b, k)
    const ej = c.clone().sub(h).normalize(), fuera = V(-ej.y * Math.sign(ej.x), Math.abs(ej.x), 0)
    const brazo = [L + "Arm", L + "ForeArm", L + "Shoulder"], tronco = ["Spine", "Spine1", "Spine2", L + "Shoulder", L + "Arm", "Neck", "Hips"], pierna = [L + "UpLeg", "Hips", L + "Leg"]
    pon("hombros", { s, a: e(h, c, -0.12), b: e(h, c, 0.36), r: 0.092, hu: brazo })
    pon("deltoidesAnterior", { s, a: e(h, c, -0.14), b: e(h, c, 0.32), r: 0.088, dir: DEL, hu: brazo })
    pon("deltoidesLateral", { s, a: e(h, c, -0.02), b: e(h, c, 0.36), r: 0.088, dir: fuera, hu: brazo })
    pon("deltoidesPosterior", { s, a: e(h, c, -0.14), b: e(h, c, 0.32), r: 0.088, dir: DET, hu: brazo })
    pon("manguito", { s, a: V(s * 0.1, y - 0.075), b: V(Math.abs(h.x) * s * 0.98, y - 0.02), r: 0.07, dir: DET, hu: [...tronco, ...brazo] })
    pon("biceps", { s, a: e(h, c, 0.36), b: e(h, c, 0.86), r: 0.072, dir: DEL, hu: brazo })
    pon("triceps", { s, a: e(h, c, 0.24), b: e(h, c, 0.84), r: 0.078, dir: DET, hu: brazo })
    pon("antebrazos", { s, a: e(c, m, 0.08), b: e(c, m, 0.66), r: 0.075, hu: [L + "ForeArm", L + "Arm"] })
    pon("pecho", { s, a: V(s * 0.05, y - 0.125), b: V(s * 0.135, y - 0.075), r: 0.088, dir: DEL, hu: tronco })
    pon("espalda", { s, a: V(s * 0.075, y - 0.1), b: V(s * 0.1, y - 0.25), r: 0.105, dir: DET, hu: tronco })
    pon("espalda", { s, a: V(s * 0.03, y + 0.03), b: V(s * 0.1, y - 0.03), r: 0.08, dir: DET, hu: tronco })
    pon("trapecio", { s, a: V(s * 0.03, y + 0.045), b: V(s * 0.115, y + 0.005), r: 0.075, dir: DET, hu: tronco })
    pon("romboides", { s, a: V(s * 0.035, y - 0.02), b: V(s * 0.05, y - 0.17), r: 0.078, dir: DET, hu: tronco })
    pon("dorsal", { s, a: V(s * 0.115, y - 0.13), b: V(s * 0.07, y - 0.29), r: 0.095, dir: DET, hu: tronco })
    pon("lumbar", { s, a: V(s * 0.035, hip + 0.05), b: V(s * 0.04, y - 0.24), r: 0.062, dir: DET, hu: tronco })
    pon("serrato", { s, a: V(s * 0.13, y - 0.13), b: V(s * 0.125, y - 0.25), r: 0.075, dir: V(s * 0.85, 0, 0.5), hu: tronco })
    pon("oblicuos", { s, a: V(s * 0.11, hip + 0.07), b: V(s * 0.12, y - 0.27), r: 0.078, dir: V(s * 0.8, 0, 0.6), hu: tronco })
    pon("psoas", { s, a: V(s * 0.085, hip - 0.07), b: V(s * 0.06, hip + 0.05), r: 0.07, dir: DEL, hu: ["Hips", "Spine", L + "UpLeg"] })
    pon("gluteoMedio", { s, a: V(s * 0.14, hip - 0.03), b: V(s * 0.115, hip + 0.045), r: 0.082, dir: V(s * 0.75, 0, -0.65), hu: [...pierna, "Spine"] })
    pon("aductores", { s, a: e(ca, r, 0.1), b: e(ca, r, 0.55), r: 0.095, dir: V(-s * 0.9, 0, 0.4), hu: pierna })
    pon("abdomen", { s, a: V(s * 0.032, hip + 0.06), b: V(s * 0.036, y - 0.25), r: 0.07, dir: DEL, hu: tronco })
    pon("gluteos", { s, a: V(s * 0.085, hip - 0.075), b: V(s * 0.1, hip + 0.01), r: 0.1, dir: DET, hu: [...pierna, "Spine"] })
    pon("cuadriceps", { s, a: e(ca, r, 0.2), b: e(ca, r, 0.76), r: 0.098, dir: DEL, hu: pierna })
    pon("isquiotibiales", { s, a: e(ca, r, 0.32), b: e(ca, r, 0.82), r: 0.092, dir: DET, hu: pierna })
    pon("soleo", { s, a: e(r, t, 0.36), b: e(r, t, 0.68), r: 0.068, dir: DET, hu: [L + "Leg", L + "Foot"] })
    pon("peroneos", { s, a: e(r, t, 0.16), b: e(r, t, 0.66), r: 0.068, dir: V(s, 0, 0), hu: [L + "Leg", L + "UpLeg", L + "Foot"] })
    pon("gemelos", { s, a: e(r, t, 0.14), b: e(r, t, 0.46), r: 0.075, dir: DET, hu: [L + "Leg", L + "UpLeg", L + "Foot"] })
  }
  return z
}

/** Prepara las mallas y devuelve `activar(principal, secundarios)`. */
export function crearMusculos(raiz) {
  const mallas = []
  let J
  raiz.traverse((o) => {
    if (!o.isSkinnedMesh) return
    if (!J) { J = {}; o.skeleton.bones.forEach((b, k) => { J[b.name.replace(/^mixamorig:?/, "")] = V().setFromMatrixPosition(o.skeleton.boneInverses[k].clone().invert()) }) }
    if (/^(Piel|Dry|Ribete)/.test(o.material.name)) mallas.push(o)
  })
  const Z = husos(J)
  const uni = { uMus: { value: new THREE.Vector4() }, uPulso: { value: 0 } }
  const datos = mallas.map((o) => {
    const g = o.geometry, n = g.attributes.position.count
    g.setAttribute("aMus", new THREE.BufferAttribute(new Float32Array(n * 4), 4))
    g.setAttribute("aFib", new THREE.BufferAttribute(new Float32Array(n), 1))
    return { o, g, n, nom: o.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, "")) }
  })
  const memo = new Map()
  /** Peso de una zona en cada vértice, calculado una vez. */
  function pesos(zona) {
    if (memo.has(zona)) return memo.get(zona)
    const r = datos.map(({ g, n, nom }) => {
      const P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, w = new Float32Array(n), lado = new Int8Array(n), fib = new Float32Array(n), p = V(), q = V(), nn = V(), ab = V()
      for (const h of Z[zona]) {
        const ok = nom.map((x) => h.hu.includes(x))
        ab.copy(h.b).sub(h.a)
        const ll = ab.lengthSq(), trans = h.dir ? h.dir.clone().cross(ab).normalize() : V(0, 0, 1)
        for (let k = 0; k < n; k++) {
          p.fromBufferAttribute(P, k)
          if (Math.sign(p.x) !== h.s && Math.abs(p.x) > 0.012) continue
          let s = 0
          for (let j = 0; j < 4; j++) if (ok[I.getComponent(k, j)]) s += W.getComponent(k, j)
          if (s < 0.3) continue
          q.copy(p).sub(h.a)
          if (h.dir) { q.z = 0; ab.z = 0 }
          const t = Math.max(0, Math.min(1, q.dot(ab) / ll))
          const d = q.addScaledVector(ab, -t).length() / h.r
          if (d > 1) continue
          let v = paso(1, 0.22, d) * paso(0.25, 0.7, s)
          if (h.dir) { nn.fromBufferAttribute(N, k); v *= paso(-0.12, 0.5, nn.dot(h.dir)) }
          if (v > w[k]) { w[k] = v; lado[k] = h.s; fib[k] = q.copy(p).sub(h.a).dot(trans) }
        }
      }
      return { w, lado, fib }
    })
    memo.set(zona, r)
    return r
  }
  function activar(principal, secundarios = []) {
    const pr = pesos(principal), se = secundarios.filter((z) => Z[z] && z !== principal).map(pesos)
    datos.forEach(({ g, n }, m) => {
      const a = g.attributes.aMus.array, f = g.attributes.aFib.array
      a.fill(0)
      for (const s of se) for (let k = 0; k < n; k++) { const c = k * 4 + (s[m].lado[k] > 0 ? 2 : 3); if (s[m].w[k] > a[c]) { a[c] = s[m].w[k]; f[k] = s[m].fib[k] } }
      for (let k = 0; k < n; k++) if (pr[m].w[k]) { a[k * 4 + (pr[m].lado[k] > 0 ? 0 : 1)] = pr[m].w[k]; f[k] = pr[m].fib[k] }
      g.attributes.aMus.needsUpdate = g.attributes.aFib.needsUpdate = true
    })
  }
  const listas = new Map()
  /** Vértices bien iluminados de un lado de la zona, del más centrado por fuera al más alejado. */
  function lista(zona, h) {
    const id = zona + h.s
    if (listas.has(id)) return listas.get(id)
    const r = pesos(zona), p = V(), c = V(), f = (h.dir ?? V(h.s * 0.8, 0.15, 0.6)).clone().normalize(), l = []
    let suma = 0, max = 0
    const cada = (fn) => datos.forEach(({ g, n }, j) => { for (let k = 0; k < n; k++) if (r[j].w[k] && r[j].lado[k] === h.s) fn(r[j].w[k], p.fromBufferAttribute(g.attributes.position, k), j, k) })
    cada((w, q) => { c.addScaledVector(q, w); suma += w; max = Math.max(max, w) })
    c.multiplyScalar(1 / suma).addScaledVector(f, 0.08)
    cada((w, q, j, k) => { if (w > max * 0.55) l.push({ d: q.distanceTo(c), j, k, q: q.clone() }) })
    l.sort((a, b) => a.d - b.d)
    // Fuera la cara interior de la ropa del lado contrario, que mira hacia aquí pero está al otro lado del cuerpo.
    const u = l.filter((x) => p.copy(x.q).sub(l[0].q).dot(f) > -0.09)
    listas.set(id, u)
    return u
  }
  const huso = (zona, lado) => Z[zona].find((x) => x.s === lado) ?? Z[zona][0]
  const punto = ({ j, k }) => datos[j].o.getVertexPosition(k, V()).applyMatrix4(datos[j].o.matrixWorld)
  const vista = crearVista(mallas)
  /**
   * Elige dónde se clava el puntero: el vértice más centrado que se ve en todas las tomas, sin quedar al borde de lo que lo tapa.
   * `visto` es la parte del músculo que se ve y `fuera`, lo lejos que quedaría de él el punto centrado (en anchos de imagen); `choca` cuenta las tomas en que ese punto cae bajo un texto.
   */
  function clavo(zona, lado, tomas, camara, grupo, cabe) {
    const l = lista(zona, huso(zona, lado)), n = new Uint8Array(l.length)
    let m = null, fuera = 0, choca = 0
    for (const t of tomas) {
      t(); vista.mira(camara, grupo())
      const r = l.map((c) => vista.ve(c.j, c.k)), o = r[0]
      r.forEach((x, i) => { if (x.ve && cabe(x)) n[i]++ })
      choca += !cabe(o)
      fuera = Math.max(fuera, r.reduce((a, x) => (x.ve ? Math.min(a, Math.hypot(x.x - o.x, (x.y - o.y) / camara.aspect)) : a), 9))
    }
    // Si nada se ve en todas las tomas, vale lo que solo se tapa en una.
    const pide = tomas.length > 3 && !n.some((x) => x === tomas.length) ? tomas.length - 1 : tomas.length
    for (let i = 0; i < l.length; i++) {
      if (n[i] < pide) continue
      let t = 0, s = 0
      for (let x = 0; x < l.length; x++) if (l[x].q.distanceToSquared(l[i].q) < 0.0009) { t++; s += n[x] >= pide }
      const libre = s / t
      if (!m || libre > m.libre + 0.1) m = { j: l[i].j, k: l[i].k, movido: +l[i].q.distanceTo(l[0].q).toFixed(3), libre: +libre.toFixed(2) }
      if (libre >= (i ? 0.85 : 0.5)) break
    }
    return { ...m, choca, fuera: +fuera.toFixed(3), visto: +(n.filter((x) => x >= pide).length / l.length).toFixed(3) }
  }
  /** Punto de la zona sobre la piel ya posada, para rótulos y primeros planos. */
  function centro(zona, lado) {
    const h = huso(zona, lado), sk = mallas[0].skeleton
    const hueso = h.hu[0] === "Spine" ? (/abdomen|lumbar|oblicuos/.test(zona) ? "Spine" : "Spine2") : h.hu[0], k = sk.bones.findIndex((b) => b.name.replace(/^mixamorig:?/, "") === hueso)
    const M = sk.bones[k].matrixWorld.clone().multiply(sk.boneInverses[k])
    const mira = (h.dir ?? V(h.s * 0.8, 0.15, 0.6)).clone().transformDirection(M)
    return { p: punto(lista(zona, h)[0]), mira }
  }
  return { activar, centro, clavo, punto, uni, J, lados: { i: Math.sign(J.LeftArm.x), d: Math.sign(J.RightArm.x) } }
}
