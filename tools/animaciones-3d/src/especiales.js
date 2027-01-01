// Estiramientos, movilidad, cardio, halterofilia, gimnasia y ejercicios sueltos.
import { lerp, V, v3, mezclar, rad } from "/src/motor.js"
import { S, C, pie, inclinado, sentado, supino, supinoSuelo, rodillas, cuadrupedia, plancha, hombros, colgado, cadera, conU, entre2, alterna, ejercicio, mantiene, vaiven, claves, tramo, lado, B, dos, pulgar, lim, espejo } from "/src/posturas.js"
import { codo, elevacion, estirado, empuje } from "/src/gestos.js"
import { base, carga, banco } from "/src/familias.js"
import { polea, banda } from "/src/tirones.js"
import { posSentadilla, posZancada, llevar } from "/src/piernas.js"

export const estera = { tipo: "colchoneta" }
export const cero = { f: 0, l: 0, r: 0 }
/** Estiramiento: entra, mantiene y sale. */
export const est = (A, B1, o = {}) => entre2(A, { ...A, ...B1 }, { ciclo: 6.5, fin: 0.5, estira: true, ritmo: { ida: [0.04, 0.3], vuelta: [0.78, 0.98] }, cam: [40, 8], ...o })
/** Secuencia cerrada de posturas completas. */
export const sec = (l, o = {}) => ejercicio((t) => claves(t, l), { ciclo: 4.5, fin: 0.46, ...o })
/** Mano abierta apoyada: punto del mundo, dedos y normal de la palma. */
export const ap = (w, h = [0, 0, 1], p = [0, -1, 0], o = {}) => ({ w, h, p, polo: [0.55, 0.1, -1], poloEn: "mundo", dedos: 0.05, ...o })
export const ag = (g, o = {}) => ({ g, eje: [-1, 0, 0], polo: [0.6, -0.3, -1], poloEn: "mundo", dedos: 1, ...o })
export const pared = (z = 0.72, o = {}) => ({ tipo: "pared", z, ...o })
/** Poste para apoyarse. */
export const poste = (x = 0.5, z = 0.35, h = 1.9) => ({ tipo: "fijo", piezas: (k) => [k.perfil([x, 0, z], [x, h, z], 0.07), k.en(k.caja(0.4, 0.05, 0.4), x, 0.025, z)] })

/* ---------- suelo ---------- */
/** Sentado en el suelo con las piernas estiradas. */
export const sentadoSuelo = ({ f = 0, esp = 0, ab = 6, pieA = 0 } = {}) => ({ pel: [0, 0.105, 0], giro: { f, l: 0, r: 0 }, esp: { f: esp, l: 0, r: 0 }, cab: { f: 0 }, pi: { m: [S(ab), 0.0, C(ab)], s: [S(ab) * 0.7, -0.03, C(ab)], pie: pieA, polo: [0, 1, 0] } })
export const tumbado = (o = {}) => ({ ...supinoSuelo({ rod: 0 }), pi: { m: [0.05, 0, 1], s: [0.03, -0.02, 1], pie: -10, polo: [0, 1, 0] }, br: B.suelo, ...o })
/** Boca abajo en el suelo. */
export const bocaAbajo = ({ f = 88, esp = 0 } = {}) => ({ pel: [0, 0.125, 0], giro: { f, l: 0, r: 0 }, esp: { f: esp, l: 0, r: 0 }, cab: { f: -10 }, pi: { m: [0.06, -0.02, -1], s: [0.05, -0.02, -1], pie: 62, polo: [0, -1, 0] } })
/** Tumbado de lado sobre el costado derecho, con el lado izquierdo arriba. */
export const deLado = (o = {}) => ({
  giro: { f: 0, l: -90, r: 0 }, esp: { ...cero }, cab: { f: 0, l: 14 }, pel: [0, 0.155, 0],
  pi: { i: { m: [1, 0.02, 0], s: [1, -0.03, 0], pie: 10, polo: [0, 0, 1] }, d: { m: [1, -0.03, 0.02], s: [1, -0.02, -0.02], pie: 10, polo: [0, 0, 1] } },
  br: { i: { a: [-0.95, 0.12, 0.25], f: [-0.4, -0.5, 0.75], eje: [0, 0, 1], dedos: 0.2 }.a ? { w: [-0.16, 0.06, 0.3], h: [-0.6, 0, 0.7], p: [0, -1, 0], polo: [0.4, 1, 0.3], poloEn: "mundo", dedos: 0.05 } : null, d: { a: [-1, -0.03, 0.08], f: [-0.85, 0.1, -0.35], eje: [0, 1, 0], dedos: 0.2 } }, ...o,
})
/** Codera de lado: la cabeza descansa sobre la mano. */

/* ---------- marcha y carrera ---------- */
/** Un paso del pie para la fase φ: apoyo hacia atrás y vuelo hacia delante. */
const paso = (q, { apoyo, z1, z0, alza, tal = 34, x = 0.09, y = 0 }) => {
  q = ((q % 1) + 1) % 1
  if (q < apoyo) { const s = q / apoyo; return { planta: [x, lerp(z1, z0, s)], y, yaw: 4, talon: tal * Math.max(0, (s - 0.62) / 0.38), polo: [0, 0, 1] } }
  const s = (q - apoyo) / (1 - apoyo), e = s * s * (3 - 2 * s)
  return { planta: [x, lerp(z0, z1, e)], y: y + alza * Math.sin(Math.PI * Math.min(1, s * 1.02)), yaw: 4, talon: lerp(tal, 0, e) + (alza > 0.15 ? 26 * Math.sin(Math.PI * s) * (1 - s) : 0), polo: [0, 0, 1] }
}
export function anda({ corre = false, brazos: br, f, material = [], ciclo, cam = [62, 7], y0 = 0, sitio = false, alza, tronco = 0 } = {}) {
  const o = corre ? { apoyo: 0.36, z1: 0.24, z0: -0.4, alza: alza ?? 0.3, tal: 46 } : { apoyo: 0.6, z1: 0.3, z0: -0.33, alza: alza ?? 0.09, tal: 38 }
  if (sitio) { o.z1 = 0.05; o.z0 = -0.02 }
  return ejercicio((t) => {
    const w = t * Math.PI * 2, s = Math.cos(w)
    const p = { pel: [0.012 * Math.sin(w), (corre ? 0.915 : 0.925) + y0 + (corre ? 0.028 : 0.014) * -Math.cos(2 * w + (corre ? 0.9 : 0.4)), 0], giro: { f: f ?? (corre ? 9 : 2), l: 0, r: -5 * s }, esp: { f: tronco, l: 0, r: 11 * s }, cab: { f: -2 }, pi: { i: paso(t, { ...o, y: y0 }), d: dos(paso(t + 0.5, { ...o, y: y0 })).d } }
    if (br) p.br = typeof br === "function" ? br(t) : br
    else {
      const b = (q) => { const x = (corre ? 40 : 24) * q; return corre ? { a: [0.16, -C(x - 12), S(x - 12)], f: [-0.12, -C(x + 82), S(x + 82)], eje: [0, 1, 0.3], en: "pecho", dedos: 0.7 } : { a: [0.14, -C(x - 3), S(x - 3)], f: [0.05, -C(x + 16), S(x + 16)], eje: [-0.3, 0, 1], dedos: 0.35 } }
      p.br = { i: b(-s), d: dos(b(s)).d }
    }
    return p
  }, { ciclo: ciclo ?? (corre ? 0.85 : 1.25), fin: 0.25, continuo: true, cam, material })
}
export const cinta = () => ({ tipo: "fijo", piezas: (k) => [k.en(k.caja(0.62, 0.1, 1.6), 0, 0.07, 0), k.en(k.caja(0.48, 0.02, 1.5, "goma"), 0, 0.13, 0), ...[-1, 1].flatMap((s) => [k.perfil([s * 0.36, 0.05, 0.72], [s * 0.36, 1.2, 0.86], 0.06), k.tubo([s * 0.36, 1.02, 0.84], [s * 0.36, 0.98, 0.42], 0.018, "goma"), k.en(k.caja(0.05, 0.03, 1.5, "oro"), s * 0.28, 0.125, 0)]), (() => { const p = k.caja(0.66, 0.28, 0.05); p.position.set(0, 1.26, 0.86); p.rotation.x = -0.45; return p })(), (() => { const p = k.caja(0.42, 0.17, 0.01, "pantalla"); p.position.set(0, 1.27, 0.83); p.rotation.x = -0.45; return p })()] })
/** Marcha en el sitio elevando la rodilla. */
export function marcha({ c = "libre", alto = 92, br, material, ciclo = 2.6, cam, y0 = 0, pel = 0.965, muroSent } = {}) {
  const l = llevar(c)
  return alterna((u) => {
    const x = lerp(2, alto, u)
    if (muroSent) return { ...muroSent, pi: { i: { m: [0.1, S(0) + 0.35 * u, 1], s: [0.02, -1, 0.06], pie: 4 }, d: muroSent.pi.d } }
    return { pel: [-0.025 * u, pel, 0], giro: { ...cero, l: 0 }, esp: { ...cero }, pi: { i: { m: [0.04, -C(x), S(x)], s: [0.02, -1, -0.02 - 0.25 * Math.sin(Math.PI * u)], pie: 6, polo: [0, 0, 1] }, d: { planta: [-0.08, 0], yaw: 6, talon: 0 } }, br: br ?? l.br }
  }, { ciclo, cam: cam ?? [50, 7], material: material ?? l.m, ritmo: { ida: [0.02, 0.42], vuelta: [0.52, 0.98] } })
}

/* ---------- máquinas de cardio ---------- */
const bastidorBici = (aire) => ({ tipo: "fijo", piezas: (k) => {
  const v = k.disco(aire ? 0.31 : 0.24, 0.06, "goma"); v.position.set(0, aire ? 0.4 : 0.33, 0.78)
  return [v, k.perfil([0, 0.06, -0.42], [0, 0.06, 0.98], 0.08), k.en(k.caja(0.5, 0.05, 0.08), 0, 0.03, -0.42), k.en(k.caja(0.5, 0.05, 0.08), 0, 0.03, 0.98), k.perfil([0, 0.06, 0.1], [0, 0.88, -0.14], 0.07), k.en(k.caja(0.2, 0.06, 0.27, "tapiz", 0.028), 0, 0.9, -0.14), k.perfil([0, 0.06, 0.5], [0, 1.02, 0.42], 0.07), k.en(k.caja(0.11, 0.18, 0.2), 0, 0.33, 0.2)]
} })
export function bicicleta({ aire = false, ciclo = 1.1, manos = false, tumbado: tb } = {}) {
  const c = [0, 0.33, 0.2], r = 0.165
  const pata = (q) => ({ t: [0.1, c[1] + 0.105 + r * Math.cos(q), c[2] - 0.12 + r * Math.sin(q)], pie: 8 + 14 * Math.max(0, -Math.cos(q)), yaw: 0, polo: [0.05, 0.3, 1] })
  const mano = (q) => aire ? ag([0.2, 1.14, 0.4 + 0.11 * Math.sin(q)], { eje: [0, 1, 0.1] }) : ag([0.2, 1.06, 0.47], { eje: [-0.3, 0.1, 1] })
  return ejercicio((t) => {
    const w = t * Math.PI * 2
    return { pel: [0, 1.02, -0.13], giro: { f: aire ? 16 : 26, l: 0, r: 0 }, esp: { f: 8, l: 0, r: aire ? 7 * Math.sin(w) : 0 }, cab: { f: -16 }, pi: { i: pata(w), d: dos(pata(w + Math.PI)).d }, br: { i: mano(w + Math.PI), d: dos(mano(w)).d } }
  }, { ciclo, fin: 0.25, continuo: true, cam: [70, 7], material: [bastidorBici(aire), { tipo: "enlace", n: 4, r: 0.014, m: "acero", de: (m) => { const cc = V(...c); return ["i", "d"].flatMap((k) => { const s = k === "i" ? 1 : -1, p = m.pies[k].t.clone().add(V(0, -0.105, 0.12)); return [[cc.clone().setX(s * 0.05), p.clone().setX(s * 0.055)], [p.clone().setX(s * 0.05), p.clone().setX(s * 0.15)]] }) } }, aire ? { tipo: "enlace", n: 2, r: 0.017, de: (m) => ["i", "d"].map((k) => [V(k === "i" ? 0.2 : -0.2, 0.42, 0.52), m.manos[k].g.clone().add(V(0, 0.07, 0))]) } : { tipo: "fijo", piezas: (k) => [k.tubo([-0.21, 1.06, 0.4], [-0.21, 1.06, 0.56], 0.017, "goma"), k.tubo([0.21, 1.06, 0.4], [0.21, 1.06, 0.56], 0.017, "goma"), k.tubo([-0.21, 1.05, 0.42], [0.21, 1.05, 0.42], 0.014, "acero")] }] })
}
export function eliptica({ ciclo = 1.5 } = {}) {
  const pata = (q) => ({ planta: [0.12, 0.02 + 0.24 * Math.sin(q)], y: 0.3 + 0.1 * Math.cos(q), yaw: 2, talon: 10 + 14 * Math.sin(q - 2.4), polo: [0, 0.1, 1] })
  const mano = (q) => ag([0.24, 1.44, 0.36 + 0.15 * Math.sin(q)], { eje: [0, 1, 0.1], polo: [0.6, -1, -0.4] })
  return ejercicio((t) => { const w = t * Math.PI * 2; return { pel: [0, 1.2 + 0.012 * Math.cos(2 * w), -0.02], giro: { f: 4, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 8 * Math.sin(w) }, pi: { i: pata(w), d: dos(pata(w + Math.PI)).d }, br: { i: mano(w + Math.PI), d: dos(mano(w)).d } } },
    { ciclo, fin: 0.25, continuo: true, cam: [64, 7], material: [{ tipo: "fijo", piezas: (k) => { const v = k.disco(0.3, 0.08, "goma"); v.position.set(0, 0.36, -0.86); return [v, k.perfil([0, 0.05, -1.1], [0, 0.05, 0.85], 0.09), k.en(k.caja(0.6, 0.05, 0.09), 0, 0.03, 0.85), k.en(k.caja(0.6, 0.05, 0.09), 0, 0.03, -1.1), k.perfil([0, 0.05, 0.7], [0, 1.5, 0.62], 0.08), k.en(k.caja(0.32, 0.2, 0.04), 0, 1.58, 0.6)] } }, { tipo: "enlace", n: 4, caja: 0.045, de: (m) => ["i", "d"].flatMap((k) => { const s = k === "i" ? 1 : -1, p = m.pies[k].t.clone().add(V(0, -0.125, 0.06)); return [[V(s * 0.12, 0.36, -0.86).lerp(p, 0.05), p.clone().add(V(0, 0, 0.16))], [p.clone().add(V(0, 0, 0.16)).setX(s * 0.2), m.manos[k].g.clone().add(V(0, 0.08, 0))]] }) }, { tipo: "plataforma", t: [0.13, 0.03, 0.34], m: "goma", en: (m) => ({ p: m.pies.i.t.clone().add(V(0, -0.115, 0.05)) }) }, { tipo: "plataforma", t: [0.13, 0.03, 0.34], m: "goma", en: (m) => ({ p: m.pies.d.t.clone().add(V(0, -0.115, 0.05)) }) }] })
}
export function escaladora({ manos = true, ciclo = 1.7, alto = 0.24 } = {}) {
  const pata = (q) => ({ planta: [0.12, 0.05], y: 0.14 + alto * (0.5 + 0.5 * Math.sin(q)), yaw: 3, talon: 0, polo: [0, 0.1, 1] })
  return ejercicio((t) => { const w = t * Math.PI * 2; const p = { pel: [0.02 * Math.sin(w), 1.075, -0.03], giro: { f: 9, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { i: pata(w), d: dos(pata(w + Math.PI)).d } }; p.br = manos ? ag([0.29, 1.2, 0.34], { eje: [0, 0.2, 1] }) : { i: { a: [0.15, -C(20 * Math.sin(w)), -S(20 * Math.sin(w))], f: [0, -0.2, 1], eje: [0, 1, 0], dedos: 0.6 }, d: { a: [-0.15, -C(20 * Math.sin(w)), S(20 * Math.sin(w))], f: [0, -0.2, 1], eje: [0, 1, 0], dedos: 0.6 } }; return p },
    { ciclo, fin: 0.25, continuo: true, cam: [58, 7], material: [{ tipo: "fijo", piezas: (k) => [k.en(k.caja(0.6, 0.06, 1.1), 0, 0.03, 0.15), k.perfil([0, 0.05, 0.62], [0, 1.5, 0.7], 0.09), k.en(k.caja(0.34, 0.2, 0.04), 0, 1.56, 0.68), ...[-1, 1].flatMap((s) => [k.tubo([s * 0.29, 1.2, 0.62], [s * 0.29, 1.2, 0.1], 0.018, "goma"), k.perfil([s * 0.29, 1.2, 0.62], [0, 1.2, 0.68], 0.04), k.perfil([s * 0.29, 0.05, 0.12], [s * 0.29, 1.19, 0.12], 0.04)])] }, ...["i", "d"].flatMap((k) => [{ tipo: "plataforma", t: [0.16, 0.035, 0.34], m: "goma", en: (m) => ({ p: m.pies[k].t.clone().add(V(0, -0.115, 0.05)) }) }, { tipo: "enlace", caja: 0.045, de: (m) => [[V(k === "i" ? 0.12 : -0.12, 0.2, 0.62), m.pies[k].t.clone().add(V(0, -0.13, 0.12))]] }])] })
}
/** Remo en ergómetro: piernas, tronco y brazos en ese orden. */
export function remergo() {
  return ejercicio((t) => {
    const pier = claves(t, [[0, 0], [0.02, 0], [0.3, 1], [0.62, 1], [0.95, 0], [1, 0]])
    const tro = claves(t, [[0, 0], [0.16, 0], [0.36, 1], [0.48, 1], [0.66, 0], [1, 0]])
    const bra = claves(t, [[0, 0], [0.24, 0], [0.42, 1], [0.48, 1], [0.62, 0], [1, 0]])
    const f = lerp(24, -16, tro), z = lerp(0.3, -0.12, pier)
    const p = { pel: [0, 0.46, z], giro: { f, l: 0, r: 0 }, esp: { f: lerp(8, 0, tro), l: 0, r: 0 }, cab: { f: -6 }, pi: { t: [0.1, 0.36, 0.7], pie: lerp(-20, -46, pier), polo: [0.15, 1, 0.1] } }
    const y = lerp(0.82, 0.86, bra), sh = z + 0.472 * S(f)
    p.br = ag([0.16, y, lerp(sh + 0.545, z + 0.13, bra)], { polo: [0.7, -0.5, -1] })
    return p
  }, { ciclo: 3, fin: 0.46, cam: [74, 7], encuadre: () => [[0, 0.7, 1.35]], material: [{ tipo: "fijo", piezas: (k) => { const v = k.disco(0.24, 0.1, "goma"); v.position.set(0, 0.42, 1.2); const pl = [-1, 1].map((s) => { const c = k.caja(0.14, 0.32, 0.03, "goma"); c.position.set(s * 0.11, 0.36, 0.83); c.rotation.x = -0.72 + 0.35; return c }); return [v, k.perfil([0, 0.29, -0.75], [0, 0.26, 1.1], 0.07), k.en(k.caja(0.5, 0.05, 0.08), 0, 0.03, -0.7), k.perfil([0, 0.03, -0.7], [0, 0.28, -0.7], 0.06), k.en(k.caja(0.5, 0.05, 0.08), 0, 0.03, 1.2), k.perfil([0, 0.05, 1.2], [0, 0.8, 1.22], 0.07), k.en(k.caja(0.26, 0.17, 0.03), 0, 0.98, 1.12), ...pl] } }, { tipo: "plataforma", t: [0.28, 0.05, 0.24], m: "tapiz", en: (m) => ({ p: V(0, 0.345, m.P.Hips.z) }) }, { tipo: "enlace", n: 2, r: 0.015, m: "goma", de: (m) => [[m.manos.i.g.clone().add(V(0.08, 0, 0)), m.manos.d.g.clone().add(V(-0.08, 0, 0))], [m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5), V(0, 0.62, 1.16)]] }] })
}
export function esqui() {
  return ejercicio((t) => {
    const u = claves(t, [[0, 0], [0.04, 0], [0.4, 1], [0.5, 1], [0.94, 0], [1, 0]])
    const p = inclinado(lerp(3, 48, u), { s: lerp(3, 14, u), sep: 0.16 })
    p.br = ag([0.2, lerp(1.93, 0.72, u), lerp(0.36, 0.02, u) + 0.24 * Math.sin(Math.PI * u)], { eje: [0, lerp(0.2, 0.9, u), 1], polo: [0.7, -0.3, -1] })
    return p
  }, { ciclo: 2.4, fin: 0.45, cam: [60, 6], material: [{ tipo: "fijo", piezas: (k) => { const v = k.disco(0.24, 0.12, "goma"); v.position.set(0, 1.9, 0.8); return [k.perfil([0, 0, 0.92], [0, 2.2, 0.92], 0.12), v, k.en(k.caja(0.7, 0.05, 0.6), 0, 0.025, 0.85), k.en(k.caja(0.24, 0.16, 0.03), 0, 1.45, 0.84)] } }, { tipo: "enlace", n: 2, r: 0.005, m: "cable", de: (m) => [[m.manos.i.g, V(0.12, 2.14, 0.8)], [m.manos.d.g, V(-0.12, 2.14, 0.8)]] }, asas()] })
}
/** Empuñaduras sueltas en ambas manos. */
export const asas = (l = 0.07, lados = ["i", "d"]) => ({ tipo: "enlace", n: lados.length, r: 0.0175, m: "goma", de: (m) => lados.map((k) => [m.manos[k].g.clone().addScaledVector(m.manos[k].eje, -l), m.manos[k].g.clone().addScaledVector(m.manos[k].eje, l)]) })
/** Palancas de máquina desde un eje fijo hasta cada mano. */
export const palancas = (pv, lados = ["i", "d"]) => [asas(0.075, lados), { tipo: "enlace", n: lados.length, caja: 0.042, de: (m) => lados.map((k) => { const h = m.manos[k], s = k === "i" ? 1 : -1, a = V(s * pv[0], pv[1], pv[2]); return [a, h.g.clone().addScaledVector(h.eje, h.eje.x * s < 0 ? -0.085 : 0.085)] }) }]
export function cuerdas({ alt = true } = {}) {
  return ejercicio((t) => {
    const w = t * Math.PI * 2, p = inclinado(24, { s: 16, sep: 0.24, yaw: 14, k: 0.5 })
    const b = (q) => ({ g: [0.2, 0.92 + 0.2 * Math.sin(q), 0.52], eje: [0, 0.2, 1], polo: [0.7, -0.6, -1], poloEn: "mundo", dedos: 1 })
    p.br = { i: b(w), d: dos(b(alt ? w + Math.PI : w)).d }
    return p
  }, { ciclo: 0.75, fin: 0.25, continuo: true, cam: [40, 9], encuadre: () => [[0.3, 0.1, 1.3], [-0.3, 0.1, 1.3]], material: [{ tipo: "banda", tramos: 2, r: 0.021, m: "cuerdaN", puntos: (m, u, t) => ["i", "d"].map((k, n) => { const h = m.manos[k].g, s = n ? -1 : 1; return Array.from({ length: 13 }, (_, j) => { const x = j / 12, a = 0.26 * (1 - x) * Math.min(1, x * 5); return V(lerp(h.x, s * 0.12, x), Math.max(0.03, lerp(h.y, 0.03, Math.min(1, x * 2.1)) + a * Math.sin(t * Math.PI * 2 + (n && alt ? Math.PI : 0) - x * 15)), h.z + x * 2.7) }) }) }] })
}

/* ---------- halterofilia y kettlebell ---------- */
export const cuerpo = {
  suelo: (o = {}) => ({ pel: cadera(21, 76), giro: { f: 62, l: 0, r: 0 }, esp: { ...cero }, cab: { f: -26 }, pi: { planta: [0.17, 0], yaw: 10, talon: 0 }, ...o }),
  colgado: (o = {}) => ({ ...inclinado(46, { s: 14, sep: 0.17, yaw: 10, k: 0.36 }), cab: { f: -18 }, ...o }),
  pie: (o = {}) => ({ ...pie({ sep: 0.17, yaw: 10 }), cab: { f: 0 }, ...o }),
  puntas: (o = {}) => ({ pel: [0, 1.03, 0.045], giro: { f: -3, l: 0, r: 0 }, esp: { ...cero }, cab: { f: 0 }, pi: { planta: [0.17, 0], yaw: 10, talon: 26 }, ...o }),
  media: (k = 0.35, o = {}) => ({ ...posSentadilla(k, { sep: 0.19, yaw: 14, c: "frontal" }), ...o }),
}
const con = (p, br) => ({ ...p, br })
const lv = (x, y, z, o = {}) => ag([x, y, z], { polo: [1, 0.2, -0.5], ...o })
/** Agarres de barra durante un levantamiento, en metros. */
export const BR = {
  suelo: (w = 0.27) => lv(w, 0.225, 0.13), rodilla: (w = 0.27) => lv(w, 0.52, 0.16), cadera: (w = 0.27) => lv(w, 0.87, 0.19),
  alto: (w = 0.27) => lv(w, 1.24, 0.21, { polo: [1, 0.6, -0.1] }), rack: (w = 0.25) => lv(w, 1.475, 0.185, { polo: [0.2, -0.3, 1], h: [0.1, 0.5, -0.9] }),
  hombros: (w = 0.3) => lv(w, 1.47, 0.19, { polo: [0.6, -1, 0.3] }), cabeza: (w = 0.3) => lv(w, 1.995, 0.0, { polo: [1, -0.4, -0.2] }), espalda: (w = 0.4) => lv(w, 1.47, -0.11, { polo: [0.5, -1, -0.3] }),
}
/** Cargada, y opcionalmente press, empuje o arrancada. */
export function cargada({ final = "rack", desde = "suelo", w = 0.27, material = [{ tipo: "barra" }], cam = [48, 7], tipo } = {}) {
  const A = desde === "suelo" ? con(cuerpo.suelo(), BR.suelo(w)) : con(cuerpo.colgado(), BR.rodilla(w))
  const cad = con(cuerpo.colgado({}), BR.rodilla(w))
  const ext = con(cuerpo.puntas(), { ...BR.cadera(w), elev: 8 })
  const alto = con(cuerpo.puntas(), BR.alto(w))
  const hombro = BR.hombros(w), rec = con(cuerpo.media(0.32), { ...hombro, g: [w, 1.3, 0.2] }), rack = con(cuerpo.pie(), hombro)
  if (final === "tiron") return sec([[0, A], [0.05, A], [0.2, cad], [0.34, ext], [0.42, alto], [0.55, con(cuerpo.pie(), BR.cadera(w))], [0.75, con(cuerpo.pie(), BR.cadera(w))], [0.96, A], [1, A]], { ciclo: 4.4, fin: 0.42, cam, material })
  if (final === "arranque") {
    const cat = con(cuerpo.media(0.45), { ...BR.cabeza(w), g: [w, 1.76, 0.02] }), arr = con(cuerpo.pie(), BR.cabeza(w))
    return sec([[0, A], [0.04, A], [0.16, cad], [0.26, ext], [0.32, alto], [0.41, cat], [0.52, arr], [0.66, arr], [0.8, con(cuerpo.pie(), BR.cadera(w))], [0.97, A], [1, A]], { ciclo: 5.4, fin: 0.57, cam, material })
  }
  if (final === "rack") return sec([[0, A], [0.05, A], [0.18, cad], [0.3, ext], [0.36, alto], [0.46, rec], [0.56, rack], [0.7, rack], [0.82, con(cuerpo.pie(), BR.cadera(w))], [0.97, A], [1, A]], { ciclo: 5, fin: 0.6, cam, material })
  const jerk = final === "jerk", dip = con(cuerpo.media(0.2), { ...hombro, g: [w, 1.36, 0.19] }), arr = con(cuerpo.pie(), BR.cabeza(w))
  return sec([[0, A], [0.03, A], [0.11, cad], [0.18, ext], [0.23, alto], [0.3, rec], [0.38, rack], [0.44, rack], ...(jerk ? [[0.5, dip], [0.56, con(cuerpo.media(0.22), { ...BR.cabeza(w), g: [w, 1.88, 0.02] })]] : []), [0.62, arr], [0.72, arr], [0.8, rack], [0.88, con(cuerpo.pie(), BR.cadera(w))], [0.98, A], [1, A]], { ciclo: 7, fin: 0.67, cam, material })
}
/** Empuje con impulso de piernas desde los hombros. */
export function impulso({ br0 = BR.hombros(), br1 = BR.cabeza(), prof = 0.22, jerk, material = [{ tipo: "barra" }], cam = [38, 7], uno, sent = false } = {}) {
  const baj = (b, k) => ({ ...b, ...(b.i ? { i: { ...b.i, g: [b.i.g[0], b.i.g[1] - k, b.i.g[2]] }, d: b.d.g ? { ...b.d, g: [b.d.g[0], b.d.g[1] - k, b.d.g[2]] } : b.d } : { g: [b.g[0], b.g[1] - k, b.g[2]] }) })
  const a = con(cuerpo.pie(), br0), dip = con(cuerpo.media(prof), baj(br0, 0.05 + prof * 0.36)), z = con(cuerpo.pie(), br1)
  if (sent) return sec([[0, a], [0.05, a], [0.28, con(cuerpo.media(1), baj(br0, 0.5))], [0.52, z], [0.62, z], [0.92, a], [1, a]], { ciclo: 4.2, fin: 0.57, cam, material })
  return sec([[0, a], [0.06, a], [0.2, dip], [0.29, con(cuerpo.puntas(), baj(br0, -0.09))], ...(jerk ? [[0.37, con(cuerpo.media(0.25), baj(br1, 0.14))]] : []), [0.47, z], [0.62, z], [0.92, a], [1, a]], { ciclo: 3.8, fin: 0.54, cam, material })
}
/** Kettlebell a una o dos manos: cargada, arranque o jerk. */
export function pesaRusa({ final = "rack", desde = "colgado", doble = false, alt = false, cam = [46, 7], abajoArriba = false } = {}) {
  const X = doble ? 0.24 : 0.12
  const br = (g, o = {}) => { const h = ag(g, { eje: [-0.8, 0, 0.6], polo: [0.7, -0.4, -0.7], ...o }); return doble && !alt ? h : { i: h, d: doble ? dos({ a: [0.02, -1, 0.04], f: [0.02, -1, 0.08], en: "mundo", eje: [-0.8, 0, 0.6], dedos: 1 }).d : { a: [-0.35, -1, -0.1], f: [-0.15, -1, 0.15], eje: [0, 0, 1], dedos: 0.3 } } }
  const A = con(desde === "suelo" ? cuerpo.suelo({ pi: { planta: [0.24, 0], yaw: 16, talon: 0 } }) : cuerpo.colgado({ pi: { planta: [0.24, 0], yaw: 16, talon: 0 } }), br(desde === "suelo" ? [X, 0.27, 0.1] : [X, 0.6, 0.14]))
  const P = (o) => cuerpo.pie({ pi: { planta: [0.24, 0], yaw: 16, talon: 0 }, pel: [0, 0.95, 0.004], ...o })
  const ext = con(P(), br([0.22, 1.12, 0.26])), rack = con(P(), br([0.2, abajoArriba ? 1.36 : 1.33, abajoArriba ? 0.26 : 0.2], { eje: abajoArriba ? [0, 1, 0.1] : [-1, 0.2, 0.3], polo: [0.4, -1, 0.1] })), up = con(P(), br([0.23, 1.96, 0.0], { eje: [-0.9, 0, 0.45], polo: [1, -0.4, 0] }))
  const g = final === "rack" ? [[0, A], [0.06, A], [0.24, ext], [0.36, rack], [0.6, rack], [0.78, ext], [0.96, A], [1, A]]
    : final === "arranque" ? [[0, A], [0.06, A], [0.22, ext], [0.42, up], [0.6, up], [0.78, ext], [0.96, A], [1, A]]
    : [[0, A], [0.04, A], [0.15, ext], [0.23, rack], [0.34, rack], ...(final === "jerk" ? [[0.4, con(cuerpo.media(0.2, { pi: { planta: [0.24, 0], yaw: 16, talon: 0 } }), rack.br.i ? { ...rack.br, i: { ...rack.br.i, g: [0.2, 1.2, 0.2] } } : { ...rack.br, g: [0.2, 1.2, 0.2] })]] : []), [0.52, up], [0.64, up], [0.76, rack], [0.86, ext], [0.97, A], [1, A]]
  const giro = (u, t) => abajoArriba ? -claves(t, [[0, 0], [0.24, 0], [0.36, 1], [0.6, 1], [0.78, 0], [1, 0]]) : claves(t, final === "rack" ? [[0, 0], [0.24, 0], [0.36, 1], [0.6, 1], [0.78, 0], [1, 0]] : final === "arranque" ? [[0, 0], [0.24, 0], [0.42, 1], [0.6, 1], [0.78, 0], [1, 0]] : [[0, 0], [0.15, 0], [0.23, 1], [0.76, 1], [0.86, 0], [1, 0]])
  const uno = (t) => claves(t, g), fin = final === "rack" ? 0.48 : final === "arranque" ? 0.5 : 0.58
  const m = [{ tipo: "pesa", ...(doble ? {} : { mano: "i" }), modo: giro }]
  if (alt) return ejercicio((t) => (t < 0.5 ? uno(t * 2) : espejo(uno(t * 2 - 1))), { ciclo: 6.4, fin: fin / 2, cam, material: [{ tipo: "pesa", mano: "i", modo: (u, t) => (t < 0.5 ? giro(u, t * 2) : 0) }, { tipo: "pesa", mano: "d", modo: (u, t) => (t < 0.5 ? 0 : giro(u, t * 2 - 1)) }] })
  return ejercicio(uno, { ciclo: final === "rack" ? 3.4 : 4.4, fin, cam, material: m })
}
/** Molino con kettlebell. */
export function molino({ doble, avanzado } = {}) {
  return conU((u) => ({
    pel: [-0.09 * u, lerp(0.92, 0.835, u), lerp(0, -0.06, u)], giro: { f: 12 * u, l: 0, r: 0 }, esp: { ...cero }, ...(() => { const l = lerp(0, -62, u); return { giro: { f: lerp(0, 34, u), l: l, r: lerp(0, -38, u) } } })(), cab: { f: -10 * u, r: 40 * u },
    pi: { i: { planta: [0.31, 0], yaw: 4 }, d: { planta: [-0.33, 0.02], yaw: 40 } },
    br: { i: { a: [0.08 * (1 - u), 1, 0], f: [0, 1, 0], en: "mundo", eje: [-1, 0, 0.3], dedos: 1 }, d: doble ? { a: [-0.15, -1, 0.1], f: [-0.05, -1, 0.1], en: "mundo", eje: [0.3, 0, 1], dedos: 1 } : { a: [-0.2, -1, 0.12], f: [-0.08, -1, 0.1], en: "mundo", eje: [0, 0, 1], dedos: 0.1 } },
  }), { ciclo: 5, cam: [16, 7], material: [{ tipo: "pesa", mano: "i", modo: 1, dir: () => [0.25, -1, -0.5] }, ...(doble ? [{ tipo: "pesa", mano: "d" }] : [])] })
}

/* ---------- balón medicinal ---------- */
const dosManos = (p, o = {}) => ({ w: [0.155, p[1], p[2]], en: "pecho", h: [-0.12, 0.35, 0.9], p: [-1, 0, 0], polo: [0.8, -0.8, -0.3], dedos: 0.2, ...o })
/** Lanzamiento: el balón sale de las manos y vuelve a aparecer en ellas. */
export function lanza({ cuerpo0, cuerpo1, de, a, vuelo, material = [], cam = [62, 8], ciclo = 2.8, r = 0.125, fin = 0.4, hA, hB, sale = 0.4, entra = 0.72 } = {}) {
  const b0 = dosManos(de, hA), b1 = dosManos(a, hB)
  return ejercicio((t) => {
    const u = claves(t, [[0, 0], [0.12, 0], [0.4, 1], [0.52, 1], [0.8, 0], [1, 0]])
    return { ...mezclar(cuerpo0, cuerpo1 ?? cuerpo0, u), br: mezclar(b0, b1, u) }
  }, { ciclo, fin, cam, encuadre: () => [vuelo], material: [{ tipo: "balon", r, m: "goma", en: (m, u, t) => {
    const c = m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5)
    if (t < sale || t > entra) return c
    const s = (t - sale) / (entra - sale), k = s < 0.5 ? s * 2 : 2 - s * 2, f = 1 - (1 - k) * (1 - k)
    return c.lerp(v3(vuelo), f)
  } }, ...material] })
}
export const manosBalon = dosManos

/* ---------- foam roller ---------- */
export const conFoam = (mueve, donde, o = {}) => ejercicio((t) => mueve(0.5 - 0.5 * Math.cos(t * Math.PI * 2), t), { ciclo: 5, fin: 0.5, cam: [62, 10], material: [estera, { tipo: "foam", p: donde }], ...o })
