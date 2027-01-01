// Material de entrenamiento. Cada pieza se construye una vez y se coloca según la postura.
import * as THREE from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { V, v3, rad } from "/src/motor.js"

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)
const M = {}
function mat(n) {
  if (M[n]) return M[n]
  const s = (o) => new THREE.MeshStandardMaterial(o)
  return (M[n] = {
    acero: () => s({ color: lin(0.52, 0.53, 0.55), metalness: 1, roughness: 0.27 }),
    marco: () => s({ color: lin(0.035, 0.037, 0.043), metalness: 0.55, roughness: 0.42 }),
    goma: () => s({ color: lin(0.02, 0.021, 0.024), roughness: 0.7 }),
    tapiz: () => s({ color: lin(0.034, 0.035, 0.041), roughness: 0.56 }),
    oro: () => s({ color: lin(0.72, 0.4, 0.09), metalness: 0.65, roughness: 0.36 }),
    cable: () => s({ color: lin(0.3, 0.31, 0.33), metalness: 0.7, roughness: 0.4 }),
    banda: () => s({ color: lin(0.75, 0.38, 0.05), roughness: 0.55 }),
    cuerda: () => s({ color: lin(0.42, 0.33, 0.21), roughness: 0.9 }),
    cuerdaN: () => s({ color: lin(0.035, 0.036, 0.04), roughness: 0.85 }),
    balon: () => s({ color: lin(0.17, 0.185, 0.21), roughness: 0.42 }),
    bosu: () => s({ color: lin(0.05, 0.12, 0.24), roughness: 0.45 }),
    madera: () => s({ color: lin(0.3, 0.17, 0.08), roughness: 0.62 }),
    pared: () => s({ color: lin(0.0165, 0.018, 0.0225), roughness: 0.82, envMapIntensity: 0.35 }),
    estera: () => s({ color: lin(0.028, 0.03, 0.036), roughness: 0.9 }),
    toalla: () => s({ color: lin(0.62, 0.6, 0.55), roughness: 0.95, side: THREE.DoubleSide }),
    pantalla: () => s({ color: lin(0.02, 0.03, 0.04), emissive: lin(0.12, 0.3, 0.42), emissiveIntensity: 0.6, roughness: 0.3 }),
  }[n]())
}
const malla = (g, m) => { const o = new THREE.Mesh(g, typeof m === "string" ? mat(m) : m); o.castShadow = o.receiveShadow = true; return o }
const caja = (w, h, d, m = "marco", r = 0.012) => malla(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m)
const cil = (r, l, m = "acero", seg = 28, r2 = r) => malla(new THREE.CylinderGeometry(r2, r, l, seg), m)
const cilX = (r, l, m, seg) => { const c = cil(r, l, m, seg); c.rotation.z = Math.PI / 2; return c }
const en = (o, x, y, z) => { o.position.set(x, y, z); return o }
const G = (...h) => { const g = new THREE.Group(); if (h.length) g.add(...h); return g }
/** Orienta un objeto construido sobre el eje Y entre dos puntos. */
function entre(o, a, b, largo = 1) {
  const d = b.clone().sub(a), l = d.length() || 1e-6
  o.position.copy(a).add(b).multiplyScalar(0.5)
  o.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(l))
  o.scale.y = l / largo
}
const tubo = (a, b, r = 0.03, m = "marco") => { const c = cil(r, 1, m, 14); entre(c, v3(a), v3(b)); return c }
const perfil = (a, b, w = 0.06, m = "marco") => { const c = caja(w, 1, w, m, 0.006); entre(c, v3(a), v3(b)); return c }
const ejeX = (o, p, d) => { o.position.copy(p); o.quaternion.setFromUnitVectors(V(1, 0, 0), d.clone().normalize()) }

function disco(r = 0.2, g = 0.045, m = "goma") {
  // Disco torneado: borde grueso, valona rebajada y aro de latón.
  const p = [[0.026, -g / 2], [0.055, -g / 2], [0.06, -g * 0.3], [r * 0.72, -g * 0.3], [r * 0.78, -g / 2], [r * 0.97, -g / 2], [r, -g * 0.36], [r, g * 0.36], [r * 0.97, g / 2], [r * 0.78, g / 2], [r * 0.72, g * 0.3], [0.06, g * 0.3], [0.055, g / 2], [0.026, g / 2]]
  const d = malla(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 48), m)
  const aros = [-1, 1].map((s) => { const a = malla(new THREE.TorusGeometry(r * 0.62, 0.0028, 8, 48), "oro"); a.rotation.x = Math.PI / 2; a.position.y = s * g * 0.31; return a })
  const g0 = G(d, ...aros)
  g0.rotation.z = Math.PI / 2
  return G(g0)
}

function barraRecta({ largo = 2.0, r = 0.014, discos = [0.2], corta = false, ez = false } = {}) {
  const g = new THREE.Group()
  const manga = corta ? 0.2 : 0.36
  const c = largo / 2 - manga
  if (ez) {
    const pts = [[-c, 0], [-0.3, 0], [-0.2, 0.034], [-0.1, -0.018], [0, 0.012], [0.1, -0.018], [0.2, 0.034], [0.3, 0], [c, 0]].map(([x, y]) => V(x, 0, y))
    g.add(malla(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.12), 90, r, 12), "acero"))
  } else g.add(cilX(r, c * 2, "acero"))
  for (const s of [-1, 1]) {
    g.add(en(cilX(0.025, manga, "acero"), s * (c + manga / 2), 0, 0), en(cilX(0.036, 0.022, "acero"), s * c, 0, 0))
    let x = c + 0.035
    for (const rd of discos) { const gr = rd > 0.16 ? 0.05 : 0.036; g.add(en(disco(rd, gr), s * (x + gr / 2 - 0.01), 0, 0)); x += gr + 0.004 }
    if (discos.length) g.add(en(cilX(0.034, 0.024, "oro"), s * (x + 0.006), 0, 0))
  }
  return g
}

function mancuerna(k = 1) {
  const g = G(cilX(0.0155, 0.15, "acero"))
  for (const s of [-1, 1]) {
    const c = malla(new THREE.CylinderGeometry(0.058 * k, 0.058 * k, 0.085, 6), "goma")
    c.rotation.z = Math.PI / 2
    const aro = malla(new THREE.CylinderGeometry(0.0445 * k, 0.0445 * k, 0.004, 24), "oro")
    aro.rotation.z = Math.PI / 2
    g.add(en(c, s * 0.108, 0, 0), en(aro, s * 0.152, 0, 0))
  }
  return g
}

function pesaRusa(k = 1) {
  // El asa pasa por el origen y la bola cuelga hacia -Y.
  const asa = malla(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.05, -0.085), V(-0.062, -0.035), V(-0.045, 0), V(0, 0.004), V(0.045, 0), V(0.062, -0.035), V(0.05, -0.085)].map((p) => p.multiplyScalar(1))), 40, 0.0155, 12), "acero")
  const bola = en(malla(new THREE.SphereGeometry(0.09 * k, 32, 24), "goma"), 0, -0.15, 0)
  bola.scale.set(1, 0.95, 1)
  const aro = malla(new THREE.TorusGeometry(0.0895 * k, 0.004, 8, 40), "oro")
  aro.rotation.x = Math.PI / 2
  return G(asa, bola, en(aro, 0, -0.15, 0), en(cil(0.055 * k, 0.012, "goma"), 0, -0.233, 0))
}

const estribo = () => {
  const g = G(cilX(0.0165, 0.12, "goma"))
  g.add(malla(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.062, 0), V(-0.05, 0.055), V(0, 0.115), V(0.05, 0.055), V(0.062, 0)]), 24, 0.0055, 8), "cuerdaN"))
  return g
}

function torre(alto = 2.25) {
  const g = new THREE.Group()
  g.add(en(caja(0.09, alto, 0.09), 0, alto / 2, 0), en(caja(0.72, 0.06, 0.09), 0, 0.03, 0), en(caja(0.09, 0.06, 0.6), 0, 0.03, -0.24))
  for (let i = 0; i < 12; i++) g.add(en(caja(0.26, 0.036, 0.13, i < 5 ? "goma" : "marco", 0.004), 0, 0.16 + i * 0.041, -0.2))
  g.add(...[-0.1, 0.1].map((x) => en(cil(0.009, alto - 0.12, "acero", 10), x, alto / 2, -0.2)), en(caja(0.3, 0.05, 0.34), 0, alto, -0.12), en(caja(0.012, 0.9, 0.005, "oro", 0.002), 0.047, alto * 0.55, 0.045))
  return g
}

const colchon = (w, h, d) => G(caja(w, h, d, "tapiz", 0.028), en(caja(w * 0.94, 0.006, d * 0.985, "oro", 0.003), 0, -h / 2 + 0.004, 0))

/**
 * Catálogo de piezas. `crear` devuelve el objeto y `mover(m, o, u)` lo sigue en cada fotograma.
 * `m` es el motor ya resuelto: m.manos.i/d.g, m.pies.i/d.t, m.P[hueso].
 */
export const PIEZAS = {
  barra(o) {
    const b = barraRecta({ largo: o.largo ?? (o.corta || o.ez ? 1.25 : 2.0), discos: o.discos ?? (o.corta || o.ez ? [0.13] : [0.21]), corta: o.corta || o.ez, ez: o.ez })
    return { obj: b, mover(m, u, t) {
      const { i, d } = m.manos
      let c, e
      if (o.en) { const r = o.en(m, u, t); c = r.p; e = r.e ?? V(1, 0, 0) }
      else if (o.mano) { c = m.manos[o.mano].g.clone(); e = m.manos[o.mano].eje.clone(); if (e.x < 0) e.negate() }
      else { c = i.g.clone().add(d.g).multiplyScalar(0.5); e = i.g.clone().sub(d.g) }
      ejeX(b, c, e)
      if (o.des) b.position.add(v3(o.des))
    } }
  },
  mancuernas(o) {
    const lados = o.mano ? [o.mano] : ["i", "d"]
    const ms = lados.map(() => mancuerna(o.k ?? 1))
    return { obj: G(...ms), mover(m) {
      if (o.juntas) { // Una mancuerna vertical sujeta con ambas manos por el disco superior.
        const c = m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5)
        const e = o.juntas === true ? m.manos.i.h.clone().add(m.manos.d.h).normalize() : v3(o.juntas(m))
        ejeX(ms[0], c.addScaledVector(e, o.baja ?? 0.06), e)
        return
      }
      lados.forEach((k, n) => ejeX(ms[n], m.manos[k].g, m.manos[k].eje))
    } }
  },
  pesa(o) {
    const lados = o.mano ? [o.mano] : o.dos ? ["i"] : ["i", "d"]
    const ms = lados.map(() => pesaRusa(o.k ?? 1))
    return { obj: G(...ms), mover(m, u, t) {
      lados.forEach((k, n) => {
        const h = m.manos[k]
        const c = o.dos ? m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5) : h.g
        const eje = o.dos ? m.manos.i.g.clone().sub(m.manos.d.g).normalize() : h.eje
        // Colgando sigue la gravedad; en rack o sobre la cabeza descansa en el antebrazo.
        let abajo = V(0, -1, 0)
        const modo = typeof o.modo === "function" ? o.modo(u, t) : o.modo ?? 0
        const rack = h.palma.clone().multiplyScalar(-1).addScaledVector(h.ante, -0.55).normalize()
        const inv = V(0, 1, 0)
        if (modo > 0) abajo = abajo.lerp(rack, modo).normalize()
        if (modo < 0) abajo = o.dos ? inv : h.ante.clone()
        if (o.dir) abajo = v3(o.dir(m, u, t)).normalize()
        const y = abajo.negate(), x = eje.clone().addScaledVector(y, -eje.dot(y))
        if (x.lengthSq() < 1e-4) x.set(1, 0, 0)
        x.normalize()
        ms[n].position.copy(c)
        ms[n].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
      })
    } }
  },
  disco(o) {
    const d = disco(o.r ?? 0.16, 0.04)
    return { obj: d, mover(m, u, t) {
      const c = o.en ? o.en(m, u, t) : null
      if (c) return ejeX(d, c.p, c.e)
      const { i, d: r } = m.manos
      const centro = i.g.clone().add(r.g).multiplyScalar(0.5)
      const lado = i.g.clone().sub(r.g).normalize()
      ejeX(d, centro, o.plano ? v3(o.plano) : lado.clone().cross(i.h.clone().add(r.h)).normalize())
    } }
  },
  /** Polea con cable hasta las manos, un tobillo o un punto calculado. */
  polea(o) {
    const g = new THREE.Group()
    const lista = o.dos ? [1, -1] : [0]
    const p0 = v3(o.p)
    const partes = lista.map((s) => {
      const p = s ? V(s * Math.abs(p0.x), p0.y, p0.z) : p0
      const rueda = malla(new THREE.TorusGeometry(0.042, 0.012, 10, 28), "acero")
      const cab = cil(0.0045, 1, "cable", 8)
      const base = new THREE.Group()
      if (!o.sinTorre) {
        const T = torre(Math.max(2.2, p.y + 0.08))
        const dir = o.torre ? v3(o.torre) : V(p.x, 0, p.z).normalize()
        const alta = p.y > 1.95 ? 0.62 : 0.1
        T.position.set(p.x + dir.x * alta, 0, p.z + dir.z * alta)
        if (alta > 0.3) base.add(perfil([T.position.x, p.y + 0.09, T.position.z], [p.x - dir.x * 0.06, p.y + 0.09, p.z - dir.z * 0.06], 0.06), perfil([p.x, p.y + 0.09, p.z], [p.x, p.y + 0.02, p.z], 0.03))
        T.lookAt(T.position.x - dir.x, 0, T.position.z - dir.z)
        base.add(T)
        if (p.y < 2.1) base.add(en(caja(0.13, 0.1, 0.13), T.position.x, p.y, T.position.z))
      }
      rueda.position.copy(p)
      rueda.lookAt(p.clone().add(V(p.z || 1, 0, -p.x)))
      g.add(base, rueda, cab)
      return { p, cab, s }
    })
    let ag = null
    const tipo = o.agarre ?? "barra"
    if (tipo === "barra" || tipo === "larga") { ag = G(cilX(0.0145, tipo === "larga" ? 1.15 : o.ancho ?? 0.62, "acero")); for (const s of [-1, 1]) ag.add(en(cilX(0.0185, 0.14, "goma"), s * ((tipo === "larga" ? 1.15 : o.ancho ?? 0.62) / 2 - 0.09), 0, 0)); g.add(ag) }
    const estr = tipo === "estribo" ? (o.dos ? ["i", "d"] : [o.mano ?? "i"]).map(() => { const e = estribo(); g.add(e); return e }) : null
    const sogas = tipo === "cuerda" ? [0, 1].map(() => { const c = cil(0.0135, 1, "cuerdaN", 12); const b = malla(new THREE.SphereGeometry(0.021, 16, 12), "goma"); g.add(c, b); return [c, b] }) : null
    const vb = tipo === "v" ? [0, 1, 2].map((k) => { const c = cil(k === 2 ? 0.009 : 0.015, 1, k === 2 ? "acero" : "goma", 14); g.add(c); return c }) : null
    const tob = tipo === "tobillera" ? malla(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 24, 1, true), "cuerdaN") : null
    if (tob) { tob.material = mat("cuerdaN"); g.add(tob) }
    return { obj: g, mover(m, u, t) {
      const { i, d } = m.manos
      partes.forEach(({ p, cab, s }, n) => {
        let fin
        if (o.a) fin = o.a(m, u, t, s)
        else if (tob) {
          const pie = m.pies[o.pie ?? "i"]
          const q = pie.t.clone().addScaledVector(pie.pierna, -0.055)
          tob.position.copy(q)
          tob.quaternion.setFromUnitVectors(V(0, 1, 0), pie.pierna)
          fin = q.clone().addScaledVector(p.clone().sub(q).normalize(), 0.065)
        } else if (estr) {
          const h = m.manos[o.dos ? (o.cruz ? (s > 0 ? "d" : "i") : s > 0 ? "i" : "d") : o.mano ?? "i"]
          const hacia = p.clone().sub(h.g).normalize()
          const x = h.eje.clone().addScaledVector(hacia, -h.eje.dot(hacia)).normalize()
          estr[n].position.copy(h.g)
          estr[n].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, hacia, x.clone().cross(hacia)))
          fin = h.g.clone().addScaledVector(hacia, 0.115)
        } else {
          const c = i.g.clone().add(d.g).multiplyScalar(0.5)
          const hacia = p.clone().sub(c).normalize()
          if (ag) { ejeX(ag, c, i.g.clone().sub(d.g)); fin = c }
          if (sogas) {
            fin = c.clone().addScaledVector(hacia, 0.2)
            ;[i, d].forEach((h, k) => {
              const punta = h.g.clone().addScaledVector(h.g.clone().sub(fin).normalize(), 0.055)
              entre(sogas[k][0], fin, punta)
              sogas[k][1].position.copy(punta)
            })
          }
          if (vb) {
            fin = c.clone().addScaledVector(hacia, 0.12)
            ;[i, d].forEach((h, k) => entre(vb[k], h.g.clone().addScaledVector(h.eje, -0.06), h.g.clone().addScaledVector(h.eje, 0.06)))
            entre(vb[2], i.g, d.g)
          }
        }
        entre(cab, p, fin)
      })
    } }
  },
  /** Banda elástica entre puntos calculados en cada fotograma. */
  banda(o) {
    const g = new THREE.Group()
    const n = o.tramos ?? 1
    const ts = Array.from({ length: n }, () => { const c = malla(new THREE.BufferGeometry(), o.m ?? "banda"); g.add(c); return c })
    if (o.poste) {
      // Los anclajes altos cuelgan de un brazo para que el poste no tape al entrenador.
      const p = v3(o.poste), alto = p.y > 1.95, q = alto ? V(p.x, 0, p.z + 0.75 * (p.z < 0 ? -1 : 1)) : p
      g.add(perfil([q.x, 0, q.z], [q.x, Math.max(2.1, p.y + 0.1), q.z], 0.07), en(caja(0.5, 0.05, 0.5), q.x, 0.025, q.z))
      if (alto) g.add(perfil([q.x, p.y + 0.08, q.z], [p.x, p.y + 0.08, p.z], 0.055), perfil([p.x, p.y + 0.08, p.z], [p.x, p.y, p.z], 0.025))
    }
    return { obj: g, mover(m, u, t) {
      const l = o.puntos(m, u, t)
      const ramas = Array.isArray(l[0]) ? l : [l]
      ts.forEach((c, k) => {
        const r = ramas[k]
        c.visible = !!r
        if (!r) return
        c.geometry.dispose()
        c.geometry = new THREE.TubeGeometry(r.length > 2 ? new THREE.CatmullRomCurve3(r, !!o.cerrada, "catmullrom", 0.25) : new THREE.LineCurve3(r[0], r[1]), r.length > 2 ? 64 : 2, o.r ?? 0.0085, 8, !!o.cerrada)
      })
    } }
  },
  /** Barra o cuerda que une dos puntos móviles: palancas, correas, toallas. */
  enlace(o) {
    const n = o.n ?? 1
    const g = new THREE.Group()
    const cs = Array.from({ length: n }, () => { const c = o.caja ? caja(o.caja, 1, o.caja, o.m ?? "marco", 0.006) : cil(o.r ?? 0.02, 1, o.m ?? "marco", 14); g.add(c); return c })
    return { obj: g, mover(m, u, t) {
      o.de(m, u, t).forEach(([a, b], k) => cs[k] && entre(cs[k], v3(a), v3(b)))
    } }
  },
  /** Rodillo acolchado que sigue a un punto (máquinas de pierna, abdomen). */
  rodillo(o) {
    const c = G(cilX(o.r ?? 0.055, o.largo ?? 0.42, "tapiz"), cilX(0.014, (o.largo ?? 0.42) + 0.06, "acero"))
    return { obj: c, mover(m, u, t) { const r = o.en(m, u, t); ejeX(c, r.p, r.e ?? V(1, 0, 0)) } }
  },
  banco(o) {
    // z0: posición de la cadera. El respaldo sale hacia -z con la inclinación pedida.
    const inc = o.inc ?? 0, alto = o.alto ?? 0.45, z = o.z ?? 0, x = o.x ?? 0, w = o.ancho ?? 0.3
    const g = new THREE.Group()
    const lr = o.largo ?? 0.82, ls = o.asiento ?? 0.36
    const rs = new THREE.Group(), re = new THREE.Group()
    const asiento = colchon(w, 0.07, ls)
    asiento.position.set(0, -0.035, ls / 2)
    rs.add(asiento)
    const resp = colchon(w, 0.07, lr)
    resp.position.set(0, -0.035, -lr / 2)
    re.add(resp)
    const union = V(0, alto, o.union ?? 0.02)
    rs.position.copy(union)
    re.position.copy(union)
    rs.rotation.x = rad(o.incAsiento ?? (inc > 15 ? -8 : inc < 0 ? inc : 0))
    re.rotation.x = rad(inc)
    g.add(rs, re)
    if (inc < 0) g.add(...[-0.13, 0.13].map((s) => en(cilX(0.045, 0.16, "tapiz"), s, alto + 0.02 - Math.sin(rad(inc)) * 0.42, 0.5)), perfil([0, 0.05, 0.5], [0, alto + 0.05 - Math.sin(rad(inc)) * 0.4, 0.5], 0.05))
    const fin = V(0, 0, -lr * 0.78).applyEuler(re.rotation).add(union)
    g.add(perfil([0, 0.05, union.z + ls * 0.6], [0, alto - 0.08, union.z + ls * 0.4], 0.06), perfil([0, 0.05, union.z + ls * 0.6], [0, 0.05, -0.62], 0.06), perfil([0, 0.05, -0.55], [0, Math.max(0.1, fin.y - 0.07), fin.z], 0.05), en(caja(0.44, 0.05, 0.07), 0, 0.025, union.z + ls * 0.6), en(caja(0.5, 0.05, 0.07), 0, 0.025, -0.62))
    g.position.set(x, 0, z)
    g.rotation.y = rad(o.yaw ?? 0)
    return { obj: g }
  },
  /** Asiento de máquina con respaldo vertical, apoyo de pecho opcional y bastidor. */
  asiento(o) {
    const g = new THREE.Group(), alto = o.alto ?? 0.45, inc = o.inc ?? 80
    if (!o.sinAsiento) g.add(en(colchon(0.36, 0.07, 0.4), 0, alto - 0.035, o.z ?? 0.08), perfil([0, 0.03, 0.05], [0, alto - 0.07, 0.05], 0.08))
    if (o.respaldo !== false) {
      const r = colchon(0.32, 0.07, o.largo ?? 0.72)
      r.position.set(0, -0.035, -(o.largo ?? 0.72) / 2 - 0.05)
      const p = G(r)
      p.position.set(0, alto + 0.02, o.zr ?? -0.02)
      p.rotation.x = rad(inc)
      g.add(p, perfil([0, 0.03, -0.32], [0, alto + 0.55, -0.32 + Math.cos(rad(inc)) * -0.4], 0.07))
    }
    if (o.pecho) g.add(en(caja(0.26, 0.34, 0.07, "tapiz", 0.028), 0, o.pecho[0], o.pecho[1]), perfil([0, 0.05, o.pecho[1] + 0.12], [0, o.pecho[0], o.pecho[1] + 0.06], 0.06))
    g.add(en(caja(0.09, 0.06, 1.15), 0, 0.03, -0.05), en(caja(0.62, 0.06, 0.09), 0, 0.03, -0.6), en(caja(0.5, 0.06, 0.09), 0, 0.03, 0.5))
    if (o.pila !== false) { const T = torre(o.torre ?? 1.75); T.scale.set(1, 1, 1); T.position.set(o.pilaX ?? 0, 0, o.pilaZ ?? -0.72); g.add(T) }
    return { obj: g }
  },
  predicador(o) {
    const g = new THREE.Group(), alto = o.alto ?? 0.46
    // Cara superior del apoyo de brazos: pasa por (y0, z0) con la pendiente dada.
    const [y0, z0] = o.borde, inc = o.inc ?? 50
    const p = colchon(0.56, 0.06, 0.34)
    p.position.set(0, -0.03, 0.17)
    const q = G(p)
    q.position.set(0, y0, z0)
    q.rotation.x = rad(inc)
    g.add(q, perfil([0, 0.04, z0 + 0.16], [0, y0 - 0.16, z0 + 0.13], 0.07), en(caja(0.09, 0.06, 1), 0, 0.03, 0.05), en(caja(0.6, 0.06, 0.08), 0, 0.03, 0.52), en(caja(0.5, 0.06, 0.08), 0, 0.03, -0.42))
    if (!o.dePie) g.add(en(colchon(0.36, 0.07, 0.32), 0, alto - 0.035, -0.03), perfil([0, 0.04, -0.03], [0, alto - 0.07, -0.03], 0.07))
    return { obj: g }
  },
  dominadas(o) {
    const g = new THREE.Group(), y = o.y ?? 2.35, z = o.z ?? 0, w = 0.72
    for (const s of [-1, 1]) g.add(perfil([s * w, 0, z - 0.42], [s * w, y + 0.06, z - 0.42], 0.08), perfil([s * w, y, z - 0.42], [s * w, y, z], 0.06), en(caja(0.09, 0.05, 0.9), s * w, 0.025, z - 0.3))
    g.add(perfil([-w, y + 0.04, z - 0.42], [w, y + 0.04, z - 0.42], 0.08))
    if (o.neutro) { for (const s of [-1, 1]) g.add(tubo([s * o.neutro, y, z - 0.3], [s * o.neutro, y, z + 0.16], 0.0165, "acero")); g.add(tubo([-w, y, z - 0.3], [w, y, z - 0.3], 0.0165, "acero")) }
    if (!o.neutro || o.ambas) g.add(tubo([-w, y, z], [w, y, z], 0.0165, "acero"))
    if (o.vertical) g.add(tubo([0, 0, z], [0, y + 0.3, z], 0.022, "acero"))
    return { obj: g }
  },
  paralelas(o) {
    const g = new THREE.Group(), x = o.x ?? 0.27, y = o.y ?? 1.25, z0 = o.z0 ?? -0.35, z1 = o.z1 ?? 0.35
    for (const s of [-1, 1]) g.add(tubo([s * x, y, z0], [s * x, y, z1], 0.0185, "acero"), perfil([s * (x + 0.12), 0, z0 - 0.06], [s * (x + 0.12), y, z0 - 0.06], 0.07), perfil([s * (x + 0.12), y, z0 - 0.06], [s * x, y, z0], 0.05), en(caja(0.08, 0.05, 0.8), s * (x + 0.12), 0.025, (z0 + z1) / 2))
    if (o.torre) g.add(perfil([-(x + 0.12), y + 0.5, z0 - 0.06], [x + 0.12, y + 0.5, z0 - 0.06], 0.06), ...[-1, 1].map((s) => perfil([s * (x + 0.12), y, z0 - 0.06], [s * (x + 0.12), y + 0.52, z0 - 0.06], 0.07)))
    if (o.respaldo) g.add(en(caja(0.3, 0.75, 0.07, "tapiz", 0.028), 0, y + 0.2, z0 + 0.02), perfil([-(x + 0.12), y + 0.2, z0 - 0.06], [x + 0.12, y + 0.2, z0 - 0.06], 0.06))
    if (o.codos) for (const s of [-1, 1]) g.add(en(caja(0.11, 0.05, 0.36, "tapiz", 0.02), s * x, y - 0.0, z0 + 0.24))
    return { obj: g }
  },
  anillas(o) {
    const g = new THREE.Group()
    const ps = ["i", "d"].map(() => { const a = malla(new THREE.TorusGeometry(0.09, 0.0145, 12, 40), o.correa ? "goma" : "madera"); const c = caja(0.028, 1, 0.004, "cuerdaN", 0.001); g.add(a, c); return [a, c] })
    if (o.correa) ps.forEach(([a]) => (a.visible = false))
    const asas = o.correa ? ["i", "d"].map(() => { const e = estribo(); g.add(e); return e }) : null
    return { obj: g, mover(m) {
      ["i", "d"].forEach((k, n) => {
        const s = k === "i" ? 1 : -1
        const e = o.ancla ? v3(o.ancla) : V(0.3, 3.4, 0)
        if (s < 0) e.x = -e.x
        const h = o.pies ? { g: m.pies[k].t.clone().add(V(0, -0.07, 0)), eje: V(1, 0, 0) } : m.manos[k]
        const hacia = e.clone().sub(h.g).normalize()
        const x = h.eje.clone().addScaledVector(hacia, -h.eje.dot(hacia)).normalize()
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, hacia, x.clone().cross(hacia)))
        const [a, c] = ps[n]
        a.position.copy(h.g).addScaledVector(hacia, 0.09)
        a.quaternion.copy(q)
        if (asas) { asas[n].position.copy(h.g); asas[n].quaternion.copy(q) }
        entre(c, h.g.clone().addScaledVector(hacia, asas ? 0.11 : 0.18), e)
      })
    } }
  },
  cajon(o) {
    const [w, h, d] = o.t ?? [0.55, 0.45, 0.45]
    const c = G(caja(w, h, d, o.m ?? "marco", 0.02), en(caja(w * 0.97, 0.012, d * 0.97, "goma", 0.004), 0, h / 2 + 0.002, 0), en(caja(w * 1.002, 0.012, d * 1.002, "oro", 0.003), 0, h / 2 - 0.05, 0))
    c.position.set(o.p?.[0] ?? 0, (o.p?.[1] ?? 0) + h / 2, o.p?.[2] ?? 0)
    c.rotation.y = rad(o.yaw ?? 0)
    return { obj: c }
  },
  pared(o) {
    const z = o.z ?? -0.2
    const c = caja(o.ancho ?? 1.7, o.alto ?? 2.3, 0.06, "pared", 0.008)
    if (o.x !== undefined) { c.position.set(o.x + Math.sign(o.x) * 0.03, (o.alto ?? 2.3) / 2, z); c.rotation.y = Math.PI / 2 }
    else c.position.set(0, (o.alto ?? 2.3) / 2, z + Math.sign(z) * 0.03)
    return { obj: c }
  },
  balon(o) {
    const r = o.r ?? 0.3
    const g = G(malla(new THREE.SphereGeometry(r, 48, 32), o.m ?? "balon"))
    if (r > 0.2) for (const y of [-0.55, -0.28, 0, 0.28, 0.55]) { const a = malla(new THREE.TorusGeometry(r * Math.cos(Math.asin(y)) * 1.0005, 0.0028, 6, 64), "marco"); a.rotation.x = Math.PI / 2; a.position.y = y * r; g.add(a) }
    else { const a = malla(new THREE.TorusGeometry(r, 0.004, 8, 48), "oro"); a.rotation.x = Math.PI / 2; g.add(a) }
    if (o.p) g.position.set(...o.p)
    let ant = null
    return { obj: g, mover(m, u, t) {
      if (!o.en) return
      const p = o.en(m, u, t)
      g.position.copy(p)
      // Gira sobre el suelo en proporción a lo que avanza.
      if (o.rueda) { if (ant === null) ant = p.z; g.rotation.x = (p.z - (o.z0 ?? 0)) / r }
    } }
  },
  bosu(o) {
    const s = malla(new THREE.SphereGeometry(0.31, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), "bosu")
    s.scale.y = 0.72
    const base = en(cil(0.325, 0.05, "goma", 48), 0, 0.025, 0)
    const g = G(en(s, 0, 0.045, 0), base)
    if (o.inv) { g.rotation.x = Math.PI; g.position.y = 0.27 }
    const c = G(g)
    c.position.set(...(o.p ?? [0, 0, 0]))
    return { obj: c }
  },
  colchoneta(o) { const c = caja(o.ancho ?? 0.72, 0.012, o.largo ?? 1.95, "estera", 0.005); c.position.set(o.x ?? 0, 0.002, o.z ?? 0); c.rotation.y = rad(o.yaw ?? 0); return { obj: c } },
  foam(o) {
    const c = G(cilX(0.075, o.largo ?? 0.6, "goma"), ...[-0.2, 0, 0.2].map((x) => en(cilX(0.0765, 0.02, "oro"), x, 0, 0)))
    return { obj: c, mover(m, u, t) { const p = o.en ? o.en(m, u, t) : null; if (p) { c.position.copy(p.p ?? p); if (p.e) c.quaternion.setFromUnitVectors(V(1, 0, 0), p.e) } else c.position.set(...o.p) } }
  },
  rueda(o) {
    const r = cilX(0.09, 0.05, "goma", 40)
    const g = G(r, cilX(0.093, 0.012, "oro"), cilX(0.012, 0.34, "acero"), ...[-1, 1].map((s) => en(cilX(0.017, 0.12, "goma"), s * 0.11, 0, 0)))
    return { obj: g, mover(m) { g.position.copy(m.manos.i.g).add(m.manos.d.g).multiplyScalar(0.5) } }
  },
  /** Guías de multipower alrededor de la barra. */
  smith(o) {
    const g = new THREE.Group(), z = o.z ?? 0
    for (const s of [-1, 1]) g.add(tubo([s * 0.6, 0.05, z], [s * 0.6, 2.25, z], 0.016, "acero"), perfil([s * 0.68, 0, z - 0.14], [s * 0.68, 2.28, z - 0.14], 0.08), en(caja(0.1, 0.05, 1.1), s * 0.68, 0.025, z - 0.05))
    g.add(perfil([-0.68, 2.28, z - 0.14], [0.68, 2.28, z - 0.14], 0.08))
    const b = barraRecta({ largo: 1.95, discos: o.discos ?? [0.2] })
    const topes = [-1, 1].map(() => caja(0.07, 0.11, 0.07, "oro", 0.01))
    g.add(b, ...topes)
    return { obj: g, mover(m, u, t) {
      const p = o.en ? o.en(m, u, t) : m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5)
      b.position.set(0, p.y, z)
      topes.forEach((k, n) => k.position.set((n ? -1 : 1) * 0.6, p.y, z))
    } }
  },
  /** Postes y soportes para barra. */
  rack(o) {
    const g = new THREE.Group(), z = o.z ?? -0.35, y = o.y ?? 1.35
    for (const s of [-1, 1]) g.add(perfil([s * 0.58, 0, z], [s * 0.58, o.alto ?? 1.7, z], 0.07), en(caja(0.08, 0.05, 0.6), s * 0.58, 0.025, z), en(caja(0.05, 0.03, 0.12, "acero"), s * 0.58, y, z + 0.07))
    g.add(perfil([-0.58, 0.12, z], [0.58, 0.12, z], 0.05))
    return { obj: g }
  },
  /** Plataforma inclinada de prensa, con raíles. */
  prensa(o) {
    const g = new THREE.Group()
    const plat = G(caja(0.62, 0.05, 0.5, "marco", 0.015), en(caja(0.58, 0.008, 0.46, "goma", 0.003), 0, -0.028, 0))
    for (const s of [-1, 1]) { const d = disco(0.19, 0.045); d.position.set(s * 0.4, 0.06, 0); plat.add(d, en(cilX(0.02, 0.22, "acero"), s * 0.4, 0.06, 0)) }
    g.add(plat)
    const [a, b] = o.rail
    for (const s of [-1, 1]) g.add(tubo([s * 0.27, a[0], a[1]], [s * 0.27, b[0], b[1]], 0.025, "acero"), perfil([s * 0.33, 0, b[1]], [s * 0.33, b[0], b[1]], 0.07))
    return { obj: g, mover(m, u, t) {
      const r = o.en(m, u, t)
      plat.position.copy(r.p)
      plat.quaternion.setFromUnitVectors(V(0, -1, 0), r.n.clone().normalize())
    } }
  },
  plataforma(o) {
    // Pletina que acompaña a los pies u hombros en máquinas guiadas.
    const c = caja(...(o.t ?? [0.5, 0.05, 0.3]), o.m ?? "marco", 0.015)
    return { obj: c, mover(m, u, t) { const r = o.en(m, u, t); c.position.copy(r.p); if (r.n) c.quaternion.setFromUnitVectors(V(0, 1, 0), r.n.clone().normalize()) } }
  },
  fijo(o) { return { obj: G(...o.piezas({ caja, cil, cilX, en, tubo, perfil, colchon, torre, disco, malla, mat, THREE, V })) } },
  libre(o) { const r = o.crear({ caja, cil, cilX, en, tubo, perfil, colchon, torre, disco, malla, mat, entre, G, barraRecta, mancuerna, pesaRusa, balon: (r, m = "balon") => { const g = G(malla(new THREE.SphereGeometry(r, 40, 28), m)); for (const y of [-0.55, 0, 0.55]) { const a = malla(new THREE.TorusGeometry(r * Math.cos(Math.asin(y)) * 1.0005, 0.0028, 6, 64), "marco"); a.rotation.x = Math.PI / 2; a.position.y = y * r; g.add(a) } return g }, THREE, V, ejeX }); return r },
}

export function crearMaterial(lista = []) {
  const g = new THREE.Group()
  const moviles = []
  for (const o of lista) {
    const p = PIEZAS[o.tipo](o)
    g.add(p.obj)
    if (p.mover) moviles.push(p.mover)
  }
  return { grupo: g, mover: (m, u, t) => moviles.forEach((f) => f(m, u, t)) }
}
