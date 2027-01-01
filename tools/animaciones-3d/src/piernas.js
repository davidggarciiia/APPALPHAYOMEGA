// Sentadillas, zancadas, bisagras, gemelos y máquinas de pierna.
import { lerp, V, v3, mezclar, rad, L_MUSLO, L_PIERNA, TOBILLO } from "/src/motor.js"
import { S, C, pie, inclinado, sentado, supino, supinoSuelo, pronoBanco, prono, rodillas, cadera, conU, alterna, ejercicio, mantiene, vaiven, claves, tramo, lado, B, dos, pulgar, lim, espejo } from "/src/posturas.js"
import { codo, estirado, empuje } from "/src/gestos.js"
import { base, carga, banco } from "/src/familias.js"
import { polea } from "/src/tirones.js"

/* ---------- cómo se lleva la carga ---------- */
/** Brazos y material para cada forma de cargar el peso. */
export function llevar(c, o = {}) {
  const w = o.ancho
  switch (c) {
    case "espalda": return { br: { g: [w ?? 0.4, 0.045, -0.128], en: "pecho", eje: [-1, 0, 0], polo: [0.35, -1, -0.45], dedos: 1 }, m: [{ tipo: "barra", ...o.barra }], cam: [38, 7] }
    case "frontal": return { br: { g: [w ?? 0.25, 0.035, 0.172], en: "pecho", eje: [-1, 0, 0], polo: [0.12, 0.1, 1], dedos: 0.75, h: [0.12, 0.35, -1] }, m: [{ tipo: "barra", ...o.barra }], cam: [38, 7] }
    case "cruzada": return { br: { w: [-0.03, 0.045, 0.25], en: "pecho", h: [-1, 0.05, -0.2], p: [0, -1, 0], polo: [0.4, 0.2, 1], poloEn: "pecho", dedos: 0.5 }, m: [{ tipo: "barra", en: (m) => ({ p: V(0, 0.032, 0.17).applyQuaternion(m.pecho.q).add(m.pecho.o), e: V(1, 0, 0).applyQuaternion(m.pecho.q) }), ...o.barra }], cam: [38, 7] }
    case "zercher": return { br: { a: [0.12, -1, 0.42], f: [-0.32, 0.55, 0.8], eje: [-0.8, 0.3, -0.4], en: "pecho", dedos: 1 }, m: [{ tipo: "barra", en: (m) => ({ p: m.manos.i.codo.clone().add(m.manos.d.codo).multiplyScalar(0.5).add(V(0, 0.03, 0.055).applyQuaternion(m.pecho.q)), e: V(1, 0, 0) }), ...o.barra }], cam: [38, 7] }
    case "cabeza": return { br: { g: [w ?? 0.5, 0.52, -0.05], en: "pecho", eje: [-1, 0, 0], polo: [1, 0, -0.4], dedos: 1 }, m: [{ tipo: "barra", ...o.barra }], cam: [38, 7] }
    case "goblet": return { br: { g: [0.045, -0.13, 0.235], en: "pecho", eje: [-0.35, 0, -1], h: [-0.25, 0.9, 0.1], polo: [0.45, -1, 0.1], dedos: 0.35 }, m: [{ tipo: "mancuernas", mano: "i", juntas: () => [0, 1, 0], baja: -0.09 }], cam: [36, 7] }
    case "gobletPesa": return { br: { g: [0.052, -0.13, 0.22], en: "pecho", eje: [0, 1, 0], polo: [0.45, -1, 0.1], dedos: 0.9 }, m: [{ tipo: "pesa", dos: true, dir: (m) => V(0, -1, 0.0).applyQuaternion(m.pecho.q).toArray() }], cam: [36, 7] }
    case "manc": return { br: { a: [0.2, -1, 0.02], f: [0.12, -1, 0.05], eje: [0, 0, 1], dedos: 1 }, m: [{ tipo: "mancuernas" }], cam: [40, 7] }
    case "pesas": return { br: { a: [0.2, -1, 0.02], f: [0.12, -1, 0.05], eje: [0, 0, 1], dedos: 1 }, m: [{ tipo: "pesa" }], cam: [40, 7] }
    case "rack": return { br: { g: [0.17, -0.03, 0.19], en: "pecho", eje: [-1, 0.2, 0.3], polo: [0.3, -1, 0.35], dedos: 1 }, m: [{ tipo: "pesa", modo: 1 }], cam: [36, 7] }
    case "centro": return { br: { a: [0.02, -1, 0.1], f: [-0.32, -1, 0.12], eje: [-1, 0, 0], dedos: 1 }, m: [{ tipo: "mancuernas", mano: "i", juntas: () => [0, 1, 0], baja: -0.09 }], cam: [36, 7] }
    case "centroPesa": return { br: { a: [0.02, -1, 0.12], f: [-0.4, -1, 0.14], eje: [-1, 0, 0], dedos: 1 }, m: [{ tipo: "pesa", dos: true }], cam: [36, 7] }
    case "frente": return { br: B.frente, m: [], cam: [40, 7] }
    case "nuca": return { br: B.nuca, m: [], cam: [40, 7] }
    case "cintura": return { br: B.cintura, m: [], cam: [40, 7] }
    case "guardia": return { br: { a: [0.2, -0.9, 0.5], f: [-0.45, 0.35, 0.85], eje: [0, 1, 0.2], en: "pecho", dedos: 0.5 }, m: [], cam: [40, 7] }
    case "libre": return { br: B.cuelga, m: [], cam: [40, 7] }
    case "brazosCruzados": return { br: B.cruzados, m: [], cam: [40, 7] }
  }
  throw new Error("llevar " + c)
}
/** Multipower: la barra sigue en su guía y el cuerpo se coloca debajo. */
const enSmith = (l, zc) => ({ ...l, m: [{ tipo: "smith", z: zc, en: (m) => l.barraEn ? l.barraEn(m) : m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5) }] })

/* ---------- sentadilla ---------- */
/** Postura para una profundidad 0–1. El tronco se inclina lo justo para equilibrar la carga. */
export function posSentadilla(u, { c = "libre", sep = 0.19, yaw = 18, prof = 1, talon = 0, y = 0, tronco, atras = 0 } = {}) {
  const x = u * prof
  const s = lerp(3, 33, Math.min(1, x * 1.02)), m = lerp(4, 96, x)
  const ab = lerp(1, 0.94, x) * Math.cos(rad(yaw * 0.6))
  const p = cadera(s, m, { ab })
  p[1] += y - Math.max(0, sep - 0.24) * 0.35 * (1 - x)
  p[2] -= atras * u
  // Avance del centro de la carga respecto a los hombros.
  const d = { espalda: -0.075, frontal: 0.13, cruzada: 0.13, zercher: 0.16, goblet: 0.16, gobletPesa: 0.16, rack: 0.14, cabeza: 0.0, frente: 0.14 }[c] ?? 0
  const f = tronco !== undefined ? tronco * x : Math.asin(lim((0.05 - p[2] - d) / 0.47, -0.05, 0.82)) * 57.2958
  return { pel: p, giro: { f: lerp(1, Math.max(3, f), Math.min(1, x * 1.6)), l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -Math.max(0, f) * 0.45 * x }, pi: { planta: [lerp(sep, sep, u), 0], yaw, talon, y } }
}
export function sentadilla({ c = "espalda", sep, yaw, prof = 1, smith, salto = 0, extra = [], tronco, ancho, cam, y = 0, atras = 0, brazosU, barra, espT, ritmo } = {}) {
  const l = llevar(c, { ancho, barra })
  const o = { c, sep, yaw, prof, tronco, y, atras }
  const mats = smith ? [{ tipo: "smith", z: smith > 0 && smith < 1 ? smith : 0.03, en: (m) => (c === "espalda" || c === "frontal" || c === "cabeza" ? m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5) : m.manos.i.g) }] : l.m
  const f = (u, t) => {
    const p = posSentadilla(u, o)
    if (smith) { // El hombro se mantiene en la vertical de la guía.
      const zb = (smith > 0 && smith < 1 ? smith : 0.03) - (c === "espalda" ? -0.128 : 0.172) * C(p.giro.f) - (c === "espalda" ? 0.045 : 0.035) * S(p.giro.f)
      p.pel[2] = zb - 0.472 * S(p.giro.f)
    }
    if (espT) p.esp = { ...p.esp, ...espT(u, t) }
    return { ...p, br: brazosU ? brazosU(u, t) : l.br }
  }
  if (salto) return ejercicio((t) => {
    const u = claves(t, [[0, 0], [0.34, 1], [0.5, 0], [0.74, 0], [0.86, 0.45], [1, 0]])
    const v = lim((t - 0.47) / 0.3), h = t > 0.47 && t < 0.77 ? 4 * v * (1 - v) * salto : 0
    const p = f(u, t)
    const k = h / salto
    p.pel[1] += h + 0.02 * k
    p.pi = { ...p.pi, y: h + y, talon: 40 * Math.min(1, k * 2.2) }
    p.pel[1] += 0.07 * Math.min(1, k * 2.2)
    if (c === "libre" || c === "frente") p.br = mezclar({ a: [0.3, -1, 0.15 + u * 0.5], f: [0.05, -0.75, 0.5 + u * 0.5], eje: [0, 0.5, 1], dedos: 0.3 }, { a: [0.3, -1, -0.5], f: [0.2, -1, -0.25], eje: [0, 0.2, 1], dedos: 0.3 }, k)
    return p
  }, { ciclo: 2.6, fin: 0.32, material: [...mats, ...extra], cam: cam ?? l.cam })
  return conU(f, { material: [...mats, ...extra], cam: cam ?? l.cam, ritmo })
}

/* ---------- zancadas ---------- */
/** Piernas en tijera. d: 0 arriba, 1 abajo. */
export function posZancada(d, { paso = 0.42, atras = 0.5, sep = 0.12, alto = 0, tronco = 4, bulgara = 0, y1 = 0.555 } = {}) {
  const pel = [0, lerp(bulgara ? 0.885 : 0.875, y1, d) + alto, lerp(-0.01, bulgara ? -0.07 : -0.04, d)]
  const i = { planta: [sep, paso - 0.02], yaw: 4, y: alto }
  const r = bulgara ? { t: [-sep, bulgara + 0.1, -atras - 0.24], pie: 118, polo: [0, -1, 0.7] } : { planta: [-sep, -atras], yaw: 2, talon: lerp(46, 62, d), polo: [0, -0.6, 1] }
  return { pel, giro: { f: lerp(2, tronco, d), l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { i, d: r } }
}
export function zancada({ c = "libre", modo = "fija", smith, extra = [], brazosU, giroT, cam, alt = true, tronco, alto = 0, salto = 0, ancho, bulgara = 0.45, piernaAtras } = {}) {
  const l = llevar(c, { ancho })
  const mats = smith ? [{ tipo: "smith", z: 0.0, en: (m) => m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5) }] : l.m
  const br = (u, t) => (brazosU ? brazosU(u, t) : l.br)
  const ex = (p, u, t) => { if (giroT) p.esp = { ...p.esp, ...giroT(u) }; return p }
  const o = { material: [...mats, ...extra], cam: cam ?? [52, 7] }
  const dePie = { pel: [0, 0.968, 0], giro: { f: 0, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { i: { planta: [0.12, 0], yaw: 5, talon: 0 }, d: { planta: [-0.12, 0], yaw: 5, talon: 0 } } }
  if (modo === "fija") return conU((u, t) => ex({ ...posZancada(u, { tronco, alto }), br: br(u, t) }, u, t), o)
  if (modo === "bulgara") return conU((u, t) => ex({ ...posZancada(u, { bulgara, tronco: tronco ?? 14, paso: 0.4, atras: 0.42 }), br: br(u, t) }, u, t), { ...o, material: [...o.material, ...(piernaAtras ?? [{ tipo: "cajon", t: [0.5, bulgara, 0.34], m: "tapiz", p: [-0.05, 0, -0.78] }])] })
  // Paso adelante o atrás: elevar el pie, apoyar, bajar y volver.
  const dir = modo === "atras" ? -1 : 1
  const paso = (t) => {
    const av = claves(t, [[0, 0], [0.04, 0], [0.3, 1], [0.62, 1], [0.92, 0], [1, 0]])
    const d = claves(t, [[0, 0], [0.24, 0.08], [0.46, 1], [0.54, 1], [0.7, 0.12], [1, 0]])
    const alza = Math.sin(Math.PI * av) * 0.1
    const adel = dir > 0
    const zi = adel ? 0.78 * av : 0, zd = adel ? 0 : -0.8 * av
    const zc = adel ? 0.36 * av : -0.36 * av
    const y = lerp(0.968, 0.545, Math.max(d, 0) * 0.985) - 0.055 * av * (1 - d)
    return { p: { pel: [0, y, zc], giro: { f: (tronco ?? 5) * d, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { i: { planta: [0.12, zi], y: adel ? alza : 0, yaw: 4, talon: 0 }, d: { planta: [-0.12, zd], y: adel ? 0 : alza, yaw: 2, talon: adel ? 58 * Math.max(d, av * 0.6) : 58 * lim(av * 1.4), polo: [0, -0.4, 1] } } }, d }
  }
  const uno = (t) => { const { p, d } = paso(t); return ex({ ...p, br: br(d, t) }, d, t) }
  return ejercicio(alt ? (t) => (t < 0.5 ? uno(t * 2) : espejo(uno(t * 2 - 1))) : uno, { ...o, ciclo: alt ? 6.4 : 3.6, fin: alt ? 0.25 : 0.5 })
}
/** Zancada lateral o sentadilla cosaca. */
export function lateral({ c = "libre", prof = 1, cosaca, cam, extra = [], yaw = 6 } = {}) {
  const l = llevar(c)
  return alterna((u) => {
    const x = lerp(0, 0.24, u), y = lerp(0.9, cosaca ? 0.42 : 0.6, u * prof)
    return { pel: [x, y, lerp(0, cosaca ? -0.12 : -0.2, u)], giro: { f: lerp(2, cosaca ? 26 : 34, u), l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -12 * u }, pi: { i: { planta: [0.42, 0], yaw: cosaca ? 26 : yaw, talon: 0 }, d: { planta: [-0.42, 0], yaw: cosaca ? 12 : yaw, talon: 0, polo: [-0.1, 0.1, 1] } }, br: l.br }
  }, { material: [...l.m, ...extra], cam: cam ?? [14, 7] })
}
/** Subida al cajón. */
export function subida({ c = "libre", alto = 0.42, extra = [], rodilla = 0, brazosU, cam, alt = false, y1 = 0 } = {}) {
  const l = llevar(c)
  const f = (u) => {
    const zc = lerp(-0.12, 0.3, Math.min(1, u * 1.25))
    const y = lerp(0.95, 0.968 + alto, u)
    const sube = lim((u - 0.18) / 0.82)
    const k = rodilla * lim((u - 0.6) / 0.4)
    const d = rodilla ? mezclar({ m: [-0.03, -0.96, -0.1], s: [-0.02, -1, -0.3], pie: 20 }, { m: [-0.03, 0.05, 1], s: [-0.02, -1, 0.05], pie: 8 }, k) : null
    const pd = u < 0.18 || !rodilla ? { planta: [-0.13, lerp(-0.2, 0.3, sube)], y: rodilla ? 0 : (sube < 1 ? Math.min(alto, alto * sube * 1.35 + 0.02) : alto), yaw: 5, talon: 40 * (1 - sube) * Math.min(1, u * 5) } : { planta: [-0.13, lerp(-0.2, 0.3, sube)], y: alto * sube, yaw: 5, talon: 30 * (1 - sube) }
    const base = { pel: [0, y, zc], giro: { f: lerp(12, 3, u) + 14 * Math.sin(Math.PI * u), l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { i: { planta: [0.13, 0.3], y: alto, yaw: 5, talon: 0 }, d: pd }, br: brazosU ? brazosU(u) : l.br }
    if (rodilla && k > 0) base.pi.d = { t: [-0.13, lerp(alto + 0.1, alto + 0.56, k), lerp(0.28, 0.62, k)], pie: lerp(0, 10, k), yaw: 0, polo: [0, 0.4, 1] }
    return base
  }
  return (alt ? alterna : conU)(f, { material: [...l.m, { tipo: "cajon", t: [0.62, alto, 0.42], p: [0, 0, 0.34] }, ...extra], cam: cam ?? [58, 8] })
}
/** Sentadilla a una pierna. */
export function pistola({ c = "frente", prof = 0.96, atras = false, extra = [], cam, apoyo } = {}) {
  const l = llevar(c)
  return conU((u) => {
    const p = posSentadilla(u * prof, { c, sep: 0.05, yaw: 4 })
    p.pel[0] = -0.04
    const d = atras ? { m: [-0.05, -1, lerp(0.05, -0.35, u)], s: [0, lerp(-0.6, -0.2, u), -1], pie: 40 } : { m: [-0.12, lerp(-1, 0.05, Math.min(1, u * 1.3)), lerp(0.35, 1, u)], s: [-0.06, lerp(-1, 0.02, Math.min(1, u * 1.3)), lerp(0.35, 1, u)], pie: 8 }
    return { ...p, pi: { i: { planta: [0.05, 0], yaw: 4, talon: 0 }, d }, br: apoyo ?? l.br }
  }, { material: [...l.m, ...extra], cam: cam ?? [58, 7] })
}

/* ---------- bisagra de cadera ---------- */
/** Peso muerto y derivados. tipo: suelo, rumano, rigido, sumo, alto. */
export function pesoMuerto({ g = "barra", tipo = "suelo", ancho = 0.27, ag = "pro", una = 0, smith, extra = [], cam, cargaO = {}, uno, y0, lado: deLado, sinCarga, tras } = {}) {
  const P = { suelo: { s: 22, m: 79, f: 67, y: 0.225 }, rumano: { s: 6, m: 32, f: 72, y: 0.48 }, rigido: { s: 1, m: 19, f: 84, y: 0.4 }, sumo: { s: 14, m: 70, f: 50, y: 0.225 }, alto: { s: 11, m: 48, f: 50, y: 0.5 } }[tipo]
  const sep = tipo === "sumo" ? 0.42 : 0.14, yaw = tipo === "sumo" ? 32 : 8
  const w = tipo === "sumo" ? 0.16 : ancho
  const manc = ["manc", "pesa"].includes(g)
  const Y = y0 ?? P.y
  const f = (u0) => {
    const u = una || tipo !== "suelo" ? u0 : u0
    const c = cadera(lerp(2, P.s, u), lerp(3, P.m, u))
    if (tipo === "sumo") c[1] = lerp(0.88, 0.57, u)
    const pel = [0, c[1], tipo === "sumo" ? lerp(0, -0.17, u) : lerp(0, c[2], u)]
    const p = { pel, giro: { f: lerp(0, P.f, u), l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -P.f * 0.42 * u }, pi: { planta: [sep, 0], yaw, talon: 0 } }
    const y1 = 1.44 - 0.575, zb = manc ? 0.06 : tras ? -0.2 : lerp(0.19, tipo === "sumo" ? 0.08 : 0.115, Math.min(1, u * 1.4))
    const cx = manc && !tras ? (tipo === "sumo" ? 0.1 : Math.max(0.24, w)) : w
    p.br = sinCarga ?? { g: [cx, lerp(y1, Y, u), manc ? lerp(0.05, 0.13, u) : zb], eje: ag === "mix" ? pulgar("pro") : pulgar(ag), polo: [0.6, 0.1, -1], poloEn: "mundo", dedos: 1 }
    if (una) {
      p.pel[0] = -0.03
      p.pi = { i: { planta: [0.08, 0], yaw: 4, talon: 0 }, d: una === 2 ? { planta: [-0.13, -0.42], y: 0.3, talon: 50 } : { m: [0.02, -1 + u * 0.95, -0.12 - u * 0.95], s: [0.02, -1 + u * 0.88, -0.3 - u * 0.85], pie: 18, polo: [0, -1, 0.3] } }
    }
    if (uno) p.br = lado({ ...p.br, g: [deLado ? 0.36 : 0.2, p.br.g[1], deLado ? lerp(0.02, 0.05, u) : p.br.g[2]], eje: deLado ? [0, 0, 1] : p.br.eje }, B.cintura)
    return p
  }
  const mat = smith ? [{ tipo: "smith", z: 0.13, en: (m) => m.manos.i.g }] : carga(g, { ...(uno && { mano: "i" }), ...cargaO })
  return conU(f, { material: [...mat, ...extra], cam: cam ?? [56, 8] })
}
/** Buenos días. */
export function buenosDias({ c = "espalda", rod = 9, f = 74, smith, sent, extra = [], cam } = {}) {
  const l = llevar(c)
  return conU((u) => (sent ? { ...sentado({ f: lerp(2, 58, u), sep: 0.24 }), cab: { f: -18 * u }, br: l.br } : { ...inclinado(lerp(2, f, u), { s: rod, k: 0.33 }), br: l.br }), { material: [...(sent ? [banco(0, { z: 0.02, union: 0.12 })] : []), ...(smith ? [{ tipo: "smith", z: 0.0, en: (m) => m.manos.i.g }] : l.m), ...extra], cam: cam ?? [60, 8] })
}
/** Balanceo con pesa rusa o tirón entre las piernas. */
export function balanceo({ g = "pesa", alto = 88, uno, material, cam, ciclo = 2.4 } = {}) {
  return ejercicio((t) => {
    const u = claves(t, [[0, 0], [0.44, 1], [0.54, 1], [1, 0]]) // 0 bisagra, 1 de pie
    const p = { ...inclinado(lerp(66, 0, u), { s: lerp(12, 3, u), sep: 0.22, yaw: 14, k: 0.36 }) }
    const al = lerp(-22 + 0, alto, u)
    const abajo = [0, -C(al), S(al)]
    const x = uno ? -0.32 : -0.5
    p.br = { a: [x, abajo[1], abajo[2]], f: [x, abajo[1], abajo[2]], eje: [-1, 0, 0], polo: [0.3, 0.2, -1], dedos: 1 }
    if (uno) p.br = lado(p.br, { a: [0.4, -1, lerp(-0.4, 0.2, u)], f: [0.2, -1, 0.1], eje: [0, 0, 1], dedos: 0.3 })
    return p
  }, { ciclo, fin: 0.49, material: material ?? [{ tipo: "pesa", ...(uno ? { mano: "i" } : { dos: true }), dir: (m) => m.manos.i.ante.toArray() }], cam: cam ?? [68, 8] })
}

/* ---------- gemelos ---------- */
const alzaTalon = (t) => 0.042 * (C(t) - 1) + 0.148 * S(t)
export function gemelos({ c = "cintura", una = 0, escalon = 0, sent = false, material = [], inverso = false, inclinadoF = 0, cam, apoyo, sep = 0.12, yaw = 6, giroPie } = {}) {
  const l = llevar(c)
  const y0 = escalon
  return conU((u) => {
    const tal = inverso ? lerp(0, -24, u) : lerp(escalon ? -16 : 0, 36, u)
    const dy = inverso ? 0 : alzaTalon(tal), dz = inverso ? 0 : 0.148 * (1 - C(tal)) + 0.042 * S(tal)
    const pata = { planta: [sep, 0], yaw, talon: tal, y: y0, ...(escalon && { borde: true }) }
    if (sent) return { ...sentado(), pi: { planta: [0.14, 0.43], yaw: 4, talon: tal, y: y0, ...(escalon && { borde: true }) }, br: sent.br ?? { g: [0.15, 0.665, 0.36], eje: [-1, 0, 0], polo: [0.8, 0.2, -1], poloEn: "mundo", dedos: 1 } }
    const p = inclinadoF ? { ...inclinado(inclinadoF, { s: 0, k: 0.3 }) } : pie({ sep, yaw })
    p.pel = [una ? -0.02 : 0, p.pel[1] + y0 + dy, p.pel[2] + dz]
    p.pi = una ? { i: { ...pata, planta: [0.07, 0] }, d: { m: [-0.02, -1, 0.12], s: [0.02, -0.55, -1], pie: 30 } } : pata
    return { ...p, br: apoyo ?? l.br }
  }, { ciclo: 3.2, material: [...(sent ? [banco(0, { z: 0.02, union: 0.12 })] : []), ...(apoyo ? [] : sent ? [] : l.m), ...(escalon ? [{ tipo: "cajon", t: [0.6, escalon, 0.3], p: [0, 0, sent ? 0.7 : 0.27] }] : []), ...material], cam: cam ?? [62, 6] })
}

/* ---------- máquinas de pierna ---------- */
const asa = { w: [0.24, 0.02, 0.06], en: "pelvis", h: [0, -0.6, 0.8], p: [-1, 0, 0], polo: [0.5, 0.2, -1], poloEn: "mundo", dedos: 0.9 }
/** Extensión de cuádriceps sentado. */
export function extension({ banda: bd, uno } = {}) {
  return conU((u) => {
    const x = lerp(-8, 82, u), k = { m: [0.04, -0.03, 1], s: [0.02, -C(x), S(x)], pie: 0, polo: [0, 1, 0] }
    return { pel: [0, 0.66, 0], giro: { f: -10, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: uno ? { i: k, d: { ...k, s: [0, -1, -0.1] } } : k, br: asa }
  }, { material: [{ tipo: "asiento", alto: 0.56, inc: 78, pila: !bd, z: 0.1 }, ...(bd ? [bd] : [{ tipo: "rodillo", en: (m) => ({ p: m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5).add(V(0, 0, 0)).addScaledVector(m.pies.i.pierna, -0.045).add(m.pies.i.pierna.clone().cross(V(-1, 0, 0)).multiplyScalar(0.105)) }) }, { tipo: "enlace", n: 1, caja: 0.05, de: (m) => [[V(0.32, 0.61, 0.43), m.pies.i.t.clone().addScaledVector(m.pies.i.pierna, -0.045).add(m.pies.i.pierna.clone().cross(V(-1, 0, 0)).multiplyScalar(0.105)).setX(0.32)]] }])], cam: [62, 8] })
}
/** Curl femoral: sentado, tumbado, de rodillas o de pie. */
export function femoral({ modo = "tumbado", uno, material, sinPalanca, cam, brazosO, extra = [] } = {}) {
  const trasPierna = (m, d = 0.1) => m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5).addScaledVector(m.pies.i.pierna, -0.05).add(m.pies.i.pierna.clone().cross(V(1, 0, 0)).multiplyScalar(d))
  if (modo === "sentado") return conU((u) => { const x = lerp(82, -22, u); return { pel: [0, 0.66, 0], giro: { f: -12, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { m: [0.04, -0.03, 1], s: [0.02, -C(x), S(x)], pie: 0, polo: [0, 1, 0] }, br: asa } }, { material: [{ tipo: "asiento", alto: 0.56, inc: 78, z: 0.1 }, { tipo: "rodillo", en: (m) => ({ p: trasPierna(m) }) }, { tipo: "rodillo", en: () => ({ p: V(0, 0.785, 0.32) }) }, { tipo: "enlace", caja: 0.05, de: (m) => [[V(0.32, 0.61, 0.43), trasPierna(m).setX(0.32)]] }], cam: [62, 8] })
  if (modo === "pie") return conU((u) => { const x = lerp(4, 100, u); return { ...pie({ f: 12 }), pi: { i: { m: [0.02, -1, 0.02], s: [0, -C(x), -S(x)], pie: 6 }, d: { planta: [-0.1, 0], yaw: 4 } }, br: { g: [0.24, 1.18, 0.42], eje: [0, 1, 0], polo: [0.6, -1, -0.3], poloEn: "mundo", dedos: 1 } } }, { material: material ?? [{ tipo: "fijo", piezas: (k) => [k.perfil([-0.24, 0, 0.45], [-0.24, 1.35, 0.45], 0.06), k.perfil([0.24, 0, 0.45], [0.24, 1.35, 0.45], 0.06), k.perfil([-0.24, 1.35, 0.45], [0.24, 1.35, 0.45], 0.06)] }], cam: cam ?? [72, 7] })
  const b = pronoBanco({ alto: 0.6 })
  const f = (u) => {
    const x = lerp(4, 108, u), k = { m: [0.02, -0.03, -1], s: [0, S(x), -C(x)], pie: 14, polo: [0, -1, 0] }
    return { ...b, pi: uno ? { i: k, d: { ...k, m: [-0.02, -0.03, -1], s: [0, 0.05, -1] } } : k, br: brazosO ?? { w: [0.25, 0.5, 0.62], h: [0, -1, 0.15], p: [-1, 0, 0], polo: [1, -0.4, 0.1], poloEn: "mundo", dedos: 0.9 } }
  }
  return conU(f, { material: [{ tipo: "cajon", t: [0.36, 0.07, 1.28], m: "tapiz", p: [0, 0.53, 0.3] }, { tipo: "fijo", piezas: (k) => [k.perfil([0, 0.03, -0.2], [0, 0.53, -0.2], 0.08), k.perfil([0, 0.03, 0.75], [0, 0.53, 0.75], 0.08), k.en(k.caja(0.09, 0.05, 1.3), 0, 0.025, 0.28), k.en(k.caja(0.5, 0.05, 0.08), 0, 0.025, 0.85), k.en(k.caja(0.5, 0.05, 0.08), 0, 0.025, -0.3)] }, ...(sinPalanca ? [] : [{ tipo: "rodillo", en: (m) => ({ p: uno ? m.pies.i.t.clone().addScaledVector(m.pies.i.pierna, -0.05).add(m.pies.i.pierna.clone().cross(V(1, 0, 0)).multiplyScalar(0.1)) : trasPierna(m) }) }, { tipo: "enlace", caja: 0.05, de: (m) => [[V(0.32, 0.58, -0.44), trasPierna(m).setX(0.32)]] }]), ...(material ?? []), ...extra], cam: cam ?? [68, 10] })
}
/** Prensa: `d` grados del raíl sobre la horizontal. */
export function prensa({ d = 45, ancho = 0.17, una, alt, yaw = 6, gemelo, recl, cam, alto = 0.3, min = 0.46, max = 0.84 } = {}) {
  const f = recl ?? (d > 20 ? -58 : d > 5 ? -30 : -14)
  const n = V(0, S(d), C(d))
  const pel = [0, alto + 0.1, 0]
  const eje = -(90 + d)
  const pata = (k, tal = 0) => { const a = v3([ancho, pel[1], 0]).addScaledVector(n, k); a.y += d < 20 ? 0.05 : 0.02; return { t: a.toArray(), pie: eje + tal, yaw, polo: [0.25, 1, -0.1] } }
  const g = (u) => {
    if (gemelo) { const tal = lerp(-14, 34, u), k = 0.838; const p = pata(k, tal); p.t = v3(p.t).addScaledVector(n, 0).toArray(); return una ? { i: p, d: dos(pata(0.6)).d } : p }
    const p = pata(lerp(max, min, u))
    return una ? { i: p, d: { m: [-0.12, 0.35, 1], s: [-0.02, -1, 0.25], pie: 10 } } : alt ? { i: p, d: dos(pata(max)).d } : p
  }
  const pies = (m) => (una ? m.pies.i.t.clone().setX(0) : m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5))
  const lejos = (m) => { const a = m.pies.i.t.clone().sub(V(...pel)).dot(n), b = m.pies.d.t.clone().sub(V(...pel)).dot(n); return una ? a : alt ? Math.max(a, b) : (a + b) / 2 }
  return (alt ? alterna : conU)((u) => ({ pel, giro: { f, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: d > 20 ? 14 : 4 }, pi: g(u), br: { w: [0.29, -0.02, 0.1], en: "pelvis", h: [0, -0.4, 0.9], p: [-1, 0, 0], polo: [0.8, 0, -1], poloEn: "pecho", dedos: 0.9 } }), {
    material: [{ tipo: "prensa", rail: [[pel[1] + S(d) * 0.4 - 0.16 * C(d), C(d) * 0.4 + 0.16 * S(d)], [pel[1] + S(d) * 1.25 - 0.16 * C(d), C(d) * 1.25 + 0.16 * S(d)]], en: (m) => ({ p: V(0, pel[1] + 0.06 * C(d), -0.06 * S(d)).addScaledVector(n, (gemelo ? 0.838 + 0.0 : lejos(m)) + 0.127 + (gemelo ? Math.max(0, lejos(m) - 0.838) : 0)), n: n.clone().negate() }) },
      { tipo: "fijo", piezas: (k) => { const r = k.colchon(0.42, 0.08, 0.8); r.position.set(0, -0.04, -0.4); const g0 = new k.THREE.Group(); g0.add(r); g0.position.set(0, pel[1] - 0.108 * C(90 + f), -0.108 * S(90 + f)); g0.rotation.x = rad(90 + f); const a = k.colchon(0.42, 0.08, 0.3); a.position.set(0, alto - 0.04, 0.1); a.rotation.x = -0.12; return [g0, a, k.perfil([0, 0.03, -0.45], [0, 0.03, 1.3], 0.1), k.perfil([0, 0.03, -0.1], [0, alto - 0.05, -0.05], 0.09), k.en(k.caja(0.75, 0.05, 0.09), 0, 0.025, -0.45), k.en(k.caja(0.75, 0.05, 0.09), 0, 0.025, 1.3), ...[-1, 1].map((s) => k.tubo([s * 0.29, alto - 0.05, 0.12], [s * 0.29, pel[1] + 0.04, 0.12], 0.016, "goma"))] } }],
    cam: cam ?? [66, 9],
  })
}
/** Sentadilla hack: espalda sobre el carro inclinado. */
export function hack({ gemelo, una, sep = 0.17, inc = 28, frente = false, cam, min = 0.42 } = {}) {
  const r = V(0, C(inc), -S(inc)) // dirección del raíl hacia arriba
  const pie0 = V(0, 0.24, 0.42)
  return conU((u) => {
    const k = gemelo ? 0.872 + alzaTalon(lerp(-12, 34, u)) * 0.98 : lerp(0.862, min, u)
    const pel = pie0.clone().addScaledVector(r, k).add(V(0, -S(inc) * 0.12 * (gemelo ? 0.0 : u) , -C(inc) * 0.12 * (gemelo ? 0 : u)))
    const tal = gemelo ? lerp(-12, 34, u) : 0
    const des = gemelo ? V(0, C(inc), -S(inc)).multiplyScalar(alzaTalon(tal)) : V()
    const p = { t: [sep, pie0.y + des.y, pie0.z + des.z], pie: -inc + tal, yaw: 8, polo: [0.2, 0.4, 1] }
    return { pel: pel.toArray(), giro: { f: -inc, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: 12 }, pi: una ? { i: { ...p, t: [0.08, p.t[1], p.t[2]] }, d: { m: [-0.03, -0.8, 0.45], s: [0, -0.6, -0.9], pie: 20 } } : p, br: { g: [0.3, 0.06, 0.12], en: "pecho", eje: [0, 1, 0.1], polo: [0.7, -1, 0.1], dedos: 1 } }
  }, { material: [{ tipo: "libre", crear: (k) => { const g = new k.THREE.Group(); const e = k.colchon(0.42, 0.08, 0.86); e.rotation.x = Math.PI / 2; e.position.set(0, 0.33, -0.155); const h = [-1, 1].map((s) => k.en(k.caja(0.12, 0.09, 0.26, "tapiz", 0.03), s * 0.165, 0.565, 0.0)); const d = [-1, 1].map((s) => k.en(k.disco(0.2, 0.05), s * 0.46, 0.1, -0.2)); g.add(e, ...h, ...d, k.en(k.cilX(0.022, 1.0, "acero"), 0, 0.1, -0.2)); return { obj: g, mover: (m) => { g.position.copy(m.P.Hips); g.quaternion.copy(m.D.Hips) } } } }, { tipo: "fijo", piezas: (k) => { const a = pie0.clone().add(V(0, -0.1 * C(inc), 0.1 * S(inc))); const pl = k.caja(0.62, 0.05, 0.42, "goma"); pl.position.copy(a).add(V(0, S(inc) * 0.05, C(inc) * 0.05)); pl.rotation.x = -rad(inc); return [pl, ...[-1, 1].map((s) => k.tubo([s * 0.3, 0.12, pie0.z - 0.08], [s * 0.3, 0.12 + C(inc) * 1.75, pie0.z - 0.08 - S(inc) * 1.75], 0.026, "acero")), k.perfil([-0.3, 0.1, pie0.z], [0.3, 0.1, pie0.z], 0.08), ...[-1, 1].map((s) => k.perfil([s * 0.36, 0, pie0.z - S(inc) * 1.75], [s * 0.36, 0.1 + C(inc) * 1.7, pie0.z - 0.06 - S(inc) * 1.75], 0.08))] } }], cam: cam ?? [60, 8] })
}
/** Abducción o aducción sentado. */
export function abduccion({ cierra, banda: bd, cam } = {}) {
  return conU((u) => { const x = lerp(4, 34, cierra ? 1 - u : u); return { pel: [0, 0.6, 0], giro: { f: -10, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { m: [S(x), -0.02, C(x)], s: [S(x) * 0.12, -1, 0.06], pie: 0, polo: [0, 1, 0] }, br: asa } }, { material: [{ tipo: "asiento", alto: 0.5, inc: 78, z: 0.1, pila: !bd }, ...(bd ? [bd] : [{ tipo: "libre", crear: (k) => { const ps = [-1, 1].map(() => k.caja(0.06, 0.16, 0.24, "tapiz", 0.028)); const g = k.G(...ps); return { obj: g, mover: (m) => ["d", "i"].forEach((l, n) => { const s = n ? 1 : -1; const a = m.pies[l]; ps[n].position.copy(a.rodilla).lerp(a.cadera, 0.16).add(V(s * (cierra ? -0.1 : 0.115), 0, 0)); ps[n].rotation.y = s * 0.3 * 0.5 }) } } }])], cam: cam ?? [20, 14], ciclo: 3.4 })
}
/** Patada o apertura de cadera de pie con polea, banda o sin carga. */
export function cadPie({ dir = "atras", de = -14, a = 34, material = [], f = 14, apoyo, cam, flex = 0 } = {}) {
  return conU((u) => {
    const x = lerp(de, a, u)
    const m = dir === "atras" ? [0.02, -C(x), -S(x)] : dir === "frente" ? [0.02, -C(x), S(x)] : [S(x), -C(x), 0.02]
    const s = flex ? [m[0], -C(x + flex), -S(x + flex)] : m
    const p = pie({ f: dir === "lado" ? 0 : f, x: dir === "lado" ? -0.05 : 0, l: dir === "lado" ? -4 * u : 0 })
    p.pi = { i: { m, s, pie: 0, polo: [0, 0.05, 1] }, d: { planta: [-0.08, 0], yaw: 4 } }
    return { ...p, br: apoyo ?? { g: [0.2, 1.12, 0.44], eje: [-1, 0, 0], polo: [0.6, -1, -0.3], poloEn: "mundo", dedos: 1 } }
  }, { material: [...material, ...(apoyo ? [] : [{ tipo: "fijo", piezas: (k) => [k.tubo([-0.42, 1.12, 0.44], [0.42, 1.12, 0.44], 0.018, "acero"), ...[-1, 1].flatMap((s) => [k.perfil([s * 0.42, 0, 0.44], [s * 0.42, 1.14, 0.44], 0.05), k.en(k.caja(0.07, 0.04, 0.5), s * 0.42, 0.02, 0.44)])] }])], cam: cam ?? (dir === "lado" ? [10, 6] : [74, 7]) })
}
/** Empuje de cadera: puente o hip thrust. */
export function puente({ alto = 0, c, una, pies = 0, extra = [], cam, brazosO, rodillas: rk = 0.47, marcha, mantieneU } = {}) {
  const barra = c === "barra"
  const f = (u) => {
    const zs = -0.45, ys = alto ? alto + 0.07 : 0.135
    // Gira alrededor de los hombros apoyados.
    const inc = alto ? lerp(38, -1, u) : lerp(0, -31, u)
    const g = -90 + inc
    const p = { giro: { f: g, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: alto ? lerp(6, 24, u) : lerp(8, 30, u) }, hombros: [0, ys, zs] }
    const pl = { planta: [0.15, pies ? 0.62 : zs + 0.472 + rk], yaw: 6, y: pies, talon: 0 }
    p.pi = una || marcha ? { i: pl, d: marcha ? { m: [-0.02, lerp(0.2, 1, u), lerp(1, 0.5, u)], s: [0, -0.6, 1], pie: 8 } : { m: [-0.03, S(-inc) * 0.9 + (alto ? 0.05 : 0.1), 1], s: [-0.02, S(-inc) * 0.9 + 0.05, 1], pie: 14, polo: [0, 1, 0] } } : pl
    p.br = brazosO ?? (barra ? { g: [0.33, 0.03, 0.185], en: "pelvis", eje: [-1, 0, 0], polo: [1, -0.3, -0.6], dedos: 1 } : alto ? { a: [1, -0.05, -0.15], f: [0.8, 0.1, 0.4], eje: [0, 0, 1], en: "pecho", dedos: 0.15 } : B.suelo.w ? { w: [0.32, 0.05, zs + 0.5], h: [0.1, 0, 1], p: [0, -1, 0], polo: [1, 0.2, 0], poloEn: "mundo", dedos: 0 } : null)
    return p
  }
  return conU(f, { material: [...(alto ? [{ tipo: "cajon", t: [1.1, 0.08, 0.36], m: "tapiz", p: [0, alto - 0.115, -0.5] }, { tipo: "fijo", piezas: (k) => [-1, 1].map((s) => k.perfil([s * 0.42, 0, -0.5], [s * 0.42, alto - 0.11, -0.5], 0.06)) }] : [{ tipo: "colchoneta" }]), ...(barra ? [{ tipo: "barra" }] : []), ...(pies ? [{ tipo: "cajon", t: [0.9, pies, 0.34], m: "tapiz", p: [0, 0, 0.7] }] : []), ...extra], cam: cam ?? [66, 10] })
}
/** Hiperextensión en banco romano. */
export function hiper({ de = 88, a = 0, inc = 40, manos = "cruzados", extra = [], giroT, cam, plano } = {}) {
  const k = plano ? 88 : inc // inclinación de las piernas respecto a la vertical
  const cad = plano ? [0, 0.86, 0.05] : [0, 0.88, 0.02]
  return conU((u) => {
    const f = lerp(k + (plano ? 75 : 78), k + a, u)
    const b = manos === "cruzados" ? B.cruzados : manos === "nuca" ? B.nuca : manos
    return { pel: cad, giro: { f, l: 0, r: 0 }, esp: { f: lerp(16, -3, u), l: 0, r: 0, ...(giroT ? giroT(u) : {}) }, cab: { f: -8 }, pi: { m: [0.02, -C(k), -S(k)], s: [0.01, -C(k), -S(k)], pie: plano ? 20 : 0, polo: [0, -1, 1] }, br: b }
  }, { material: [{ tipo: "fijo", piezas: (q) => {
    const d = V(0, -C(k), -S(k)), n = V(0, -S(k), C(k)), c = V(...cad)
    const pad = q.colchon(0.36, 0.09, 0.3); const pp = c.clone().addScaledVector(d, 0.16).addScaledVector(n, 0.165)
    pad.position.copy(pp); pad.rotation.x = rad(90 - k) * -1 + Math.PI / 2 * 0
    pad.quaternion.setFromRotationMatrix(new q.THREE.Matrix4().makeBasis(V(1, 0, 0), n.clone().negate(), V(1, 0, 0).cross(n.clone().negate())))
    const to = c.clone().addScaledVector(d, 0.83)
    const ro = q.cilX(0.05, 0.4, "tapiz"); ro.position.copy(to).addScaledVector(n, -0.105)
    const pl = q.caja(0.42, 0.04, 0.26, "goma"); pl.position.copy(c).addScaledVector(d, 0.99).addScaledVector(n, 0.05); pl.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().negate())
    return [pad, ro, ...(plano ? [] : [pl]), q.perfil([0, 0.05, pp.z + 0.04], [0, pp.y - 0.06, pp.z + 0.02], 0.08), q.perfil([0, 0.05, to.z - 0.02], [0, Math.max(0.12, to.y - (plano ? 0.0 : 0.14)), to.z - (plano ? 0 : 0.02)], 0.07), q.perfil([0, 0.04, to.z - 0.2], [0, 0.04, pp.z + 0.3], 0.08), q.en(q.caja(0.6, 0.05, 0.08), 0, 0.025, pp.z + 0.3), q.en(q.caja(0.6, 0.05, 0.08), 0, 0.025, to.z - 0.2)]
  } }, ...extra], cam: cam ?? [72, 8] })
}
