// Constructores cortos que usan las tablas: poleas, predicador, pallof, landmine, etc.
import { lerp, V, v3, mezclar, rad } from "/src/motor.js"
import * as Po from "/src/posturas.js"
import * as Ge from "/src/gestos.js"
import * as Fa from "/src/familias.js"
import * as Ti from "/src/tirones.js"
import * as Pi from "/src/piernas.js"
import * as Tr from "/src/tronco.js"
import * as Es from "/src/especiales.js"
const { S, C, B, pie, inclinado, sentado, supinoSuelo, rodillas, cuadrupedia, plancha, hombros, colgado, conU, entre2, alterna, ejercicio, mantiene, claves, lado, dos, pulgar, lim, espejo } = Po
const { codo, elevacion, tiron, estirado, abajoEn, apertura } = Ge
const { base, carga, banco, press, curl } = Fa
const { polea, banda, brazos, triceps, eleva } = Ti
const { ap, ag, est, estera } = Es

export const E = "estribo", CU = "cuerda"
export const baja = (z = 0.75, a = "barra", o) => [polea([0, 0.12, z], a, o)]
export const alta = (z = 0.5, a = "barra", o) => [polea([0, 2.15, z], a, o)]
export const media = (y = 1.15, z = 1.3, a = E, o) => [polea([0, y, z], a, o)]
/** Dos poleas, una a cada lado. */
export const par = (x, y, z, o = {}) => [polea([x, y, z], E, { dos: 1, ...o })]
/** Marca un ejercicio que solo puede aproximarse y dice por qué. */
export const aprox = (d, motivo) => ({ ...d, aprox: motivo })
/** El lado activo coincide con el texto aunque la primera mención sea la otra. */
export const pone = (d, l) => ({ ...d, lado: l })
export const mas = (d, ...m) => ({ ...d, material: [...d.material, ...m] })
export const con = (d, o) => ({ ...d, ...o })
export const cen = (m) => m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5)

/* ---------- brazos con apoyo ---------- */
/** Curl en banco predicador. */
export function pred({ g = "ez", agr = "sup", uno, alt, dePie, al = 60, de = 14, a = 122, ax = 0.0, fx = 0, mat, balon, gira, tri, cam } = {}) {
  const b = dePie ? { p: pie({ f: 8, sep: 0.17 }), cam: [55, 9] } : balon ? { p: rodillas({ f: 14 }), cam: [55, 9] } : { p: sentado({ alto: 0.47, f: 8, zp: 0.34, sep: 0.26 }), cam: [55, 9] }
  const sh = [b.p.pel[1] + 0.472 * C(b.p.giro.f), b.p.pel[2] + 0.472 * S(b.p.giro.f)]
  const inc = 90 - al, d = [-C(al), S(al)], n = [S(al), C(al)]
  const bo = [sh[0] + 0.15 * d[0] - 0.052 * n[0], sh[1] + 0.15 * d[1] - 0.052 * n[1]]
  const G = (u) => codo(lerp(de, a, u), { al, ax, fx, ag: gira ? undefined : agr, en: "mundo", giroAg: gira ? mezclar({ a: [1, 0, 0] }, { a: [-1, 0, 0.01] }, claves(u, [[0, 0], [1, 0]])).a : undefined })
  const mueble = balon ? [{ tipo: "balon", r: 0.3, p: [0, 0.29, 0.42] }, estera] : [{ tipo: "predicador", borde: bo, inc, alto: 0.47, dePie }]
  const f = (u) => ({ ...b.p, br: alt ? { i: G(u), d: dos(G(0)).d } : uno ? lado(G(u), { ...G(0), dedos: 0.3 }) : G(u) })
  return (alt ? alterna : conU)(f, { cam: cam ?? b.cam, material: [...mueble, ...(mat ?? carga(g, uno ? { mano: "i" } : {}))] })
}
/** Curl concentrado con el codo en la cara interna del muslo. */
export function concentra({ g = "manc", agr = "sup", mat, dos: d2, en = "sentado", dePie } = {}) {
  const p = dePie ? { ...inclinado(52, { s: 10, sep: 0.26, yaw: 18, k: 0.34 }) } : { ...sentado({ alto: en === "balon" ? 0.5 : 0.45, f: 36, sep: 0.33, yaw: 26, zp: 0.38 }), esp: { f: 12, l: 0, r: 0 } }
  const mb = dePie ? [] : en === "balon" ? [{ tipo: "balon", r: 0.29, p: [0, 0.27, -0.02] }] : [banco(0, { z: 0.02, union: 0.12 })]
  const c = (u) => codo(lerp(8, 122, u), { al: dePie ? 2 : 6, ax: d2 ? -0.1 : 0.05, fx: d2 ? -0.28 : -0.12, ag: agr, en: "mundo" })
  return conU((u) => ({ ...p, br: d2 ? c(u) : { i: c(u), d: dePie ? { ...dos(ap([0.24, 0.62, 0.12], [-0.3, -0.4, 0.8], [0, -0.6, -0.6], { polo: [1, 0.2, -0.2] })).d } : dos(ap([0.31, 0.66, 0.36], [-0.5, -0.1, 0.6], [0, -1, 0], { polo: [1, 0.3, -0.4] })).d } }), { cam: [32, 9], material: [...mb, ...(mat ?? carga(g, d2 ? {} : { mano: "i" }))] })
}
/** Extensión sobre la cabeza con una mancuerna entre las dos manos. */
export const trasNuca = ({ en = "pie", al = 170, extra = {} } = {}) => triceps({ en, al, de: 112, a: 10, ax: -0.1, fx: -0.42, ag: [0, 0.1, 1], material: [{ tipo: "mancuernas", mano: "i", juntas: () => [0, 1, 0], baja: -0.085 }], cam: [58, 6], ...extra })
/** Pieza curva que fija los codos en el curl. */
export const blaster = { tipo: "libre", crear: (k) => { const g = new k.THREE.Group(); g.add(k.en(k.caja(0.3, 0.12, 0.012, "acero", 0.004), 0, 0, 0)); for (const s of [-1, 1]) { const a = k.caja(0.12, 0.12, 0.012, "acero", 0.004); a.position.set(s * 0.19, 0, -0.035); a.rotation.y = s * 0.7; g.add(a) } g.add(k.en(k.caja(0.1, 0.02, 0.014, "oro", 0.004), 0, 0, 0.003)); return { obj: g, mover: (m) => { g.position.copy(V(0, -0.26, 0.17).applyQuaternion(m.pecho.q).add(m.pecho.o)); g.quaternion.copy(m.pecho.q) } } } }

/* ---------- antirrotación y giros ---------- */
export const pallof = (mat, { en = "pie", vertical } = {}) => { const b = base(en, en === "pie" ? { sep: 0.18 } : {}); return conU((u) => ({ ...b.p, br: { g: vertical ? [0.035, lerp(-0.1, 0.55, u), lerp(0.22, 0.12, u)] : [0.035, lerp(-0.1, -0.05, u), lerp(0.2, 0.56, u)], en: "pecho", eje: vertical ? [0, 0.3, 1] : [0, 1, 0], polo: [0.8, -1, 0], dedos: 1 } }), { material: [...b.m, ...mat], cam: [30, 9] }) }
/** Giro del tronco con los brazos al frente sujetando un cable lateral; dy inclina la trayectoria. */
export const giraCable = (mat, { de = 42, a = -42, y0 = 0, y1 = 0, en = "pie", cam = [18, 9], flex = 0 } = {}) => { const b = base(en, en === "pie" ? { sep: 0.22, yaw: 16 } : {}); return conU((u) => { const s = lerp(de, a, u); const p = { ...b.p, giro: { ...b.p.giro, r: en === "pie" ? s * 0.35 : 0 }, esp: { ...b.p.esp, r: s * 0.65, f: flex * (y0 < y1 ? 1 - u : u) } }; const yy = lerp(y0, y1, u); p.br = { g: [0.035, yy, Math.sqrt(Math.max(0.04, 0.27 - yy * yy))], en: "pecho", eje: [0, 1, 0.05], polo: [0.8, -1, 0], dedos: 1 }; return p }, { material: [...b.m, ...mat], cam }) }

/* ---------- landmine ---------- */
/** Barra anclada en el suelo por un extremo; el otro sigue a las manos. */
export const landmine = (pv = [0, 0.05, 1.5], o = {}) => ({ tipo: "libre", crear: (k) => {
  const g = k.G(), b = k.cil(0.0145, 1, "acero", 16), mg = k.cil(0.025, 0.36, "acero", 20), ds = (o.discos ?? [0.2]).map((r) => { const d = k.disco(r, 0.05); return d })
  g.add(b, mg, ...ds, k.en(k.caja(0.2, 0.05, 0.2), pv[0], 0.025, pv[2]))
  if (o.v) g.add(...[0, 1].map(() => k.cil(0.014, 1, "goma", 12)))
  return { obj: g, mover: (m) => {
    const p = V(...pv), h = o.mano ? m.manos[o.mano].g.clone() : cen(m)
    if (o.alza) h.y -= o.alza
    const d = h.clone().sub(p).normalize(), fin = h.clone().addScaledVector(d, o.fuera ?? 0.05)
    k.entre(b, p, fin)
    const c = fin.clone().addScaledVector(d, (o.lejos ?? -0.3))
    k.entre(mg, fin.clone().addScaledVector(d, -0.36), fin, 0.36)
    ds.forEach((x, i) => k.ejeX(x, c.clone().addScaledVector(d, -0.055 * i), d))
    if (o.v) ["i", "d"].forEach((q, i) => { const a = m.manos[q]; const e = g.children[g.children.length - 2 + i]; k.entre(e, a.g.clone().addScaledVector(a.eje, -0.07), a.g.clone().addScaledVector(a.eje, 0.07)) })
  } }
} })

/* ---------- plancha y brazos en el suelo ---------- */
/** Plancha alta con un gesto de piernas. gesto(u) devuelve pi para el lado izquierdo activo. */
export const plAlta = (gesto, o = {}) => { const p0 = plancha({ h: 0.57, zp: -1, sep: 0.09 }), z = hombros(p0)[2]; return (o.sinAlt ? conU : alterna)((u, t) => { const g = gesto(u, t, p0, z); return { ...p0, br: Tr.enSuelo(z, 0.2), ...g } }, { material: [estera], cam: [66, 11], ciclo: 3.2, ...o }) }
export const pataPlancha = { m: [0.05, -0.235, -1], s: [0.04, -0.235, -1], pie: 74, polo: [0, -1, 0.2] }

export { lerp, V, v3, mezclar, rad }
