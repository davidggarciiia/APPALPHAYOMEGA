// Posturas base y ritmo. Cada postura define tronco y piernas; los brazos los pone el gesto.
import { rad, mezclar, V, v3, L_MUSLO, L_PIERNA, TOBILLO } from "/src/motor.js"

const sin = (g) => Math.sin(rad(g)), cos = (g) => Math.cos(rad(g))
export const S = sin, C = cos
const suave = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x) }
export const tramo = (t, a, b) => suave((t - a) / (b - a))
export const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))

/* ---------- ritmo ---------- */
/** Ida, pausa y vuelta más lenta: devuelve u∈[0,1] para la fase t∈[0,1). */
export const vaiven = (t, { ida = [0.05, 0.4], vuelta = [0.52, 0.98] } = {}) => (t < (ida[1] + vuelta[0]) / 2 ? tramo(t, ...ida) : 1 - tramo(t, ...vuelta))
/** Secuencia cerrada de claves [[t, valor], ...]; suaviza cada tramo. */
export const claves = (t, l) => {
  for (let i = l.length - 1; i >= 0; i--)
    if (t >= l[i][0]) {
      const [a, va] = l[i], [b, vb] = l[i + 1] ?? [1, l[0][1]]
      return mezclar(va, vb, tramo(t, a, b))
    }
  return l[0][1]
}

/* ---------- reflejo ---------- */
const ESPEJO_X = new Set(["g", "w", "t", "a", "f", "m", "s", "eje", "h", "p", "polo", "planta"])
const reflejar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ESPEJO_X.has(k) && Array.isArray(v) ? [-v[0], ...v.slice(1)] : v]))
/** Separa una extremidad simétrica en sus dos lados. */
export const dos = (o) => (o.i || o.d ? o : { i: o, d: reflejar(o) })
export function espejo(p) {
  const q = { ...p }
  for (const k of ["br", "pi"]) if (p[k]?.i || p[k]?.d) q[k] = { i: reflejar(p[k].d), d: reflejar(p[k].i) }
  for (const k of ["giro", "esp", "cab"]) if (p[k]) q[k] = { ...p[k], ...(p[k].r !== undefined && { r: -p[k].r }), ...(p[k].l !== undefined && { l: -p[k].l }) }
  for (const k of ["pel", "hombros"]) if (p[k]) q[k] = [-p[k][0], p[k][1], p[k][2]]
  return q
}
/** Solo trabaja un brazo; el otro queda como se indique. */
export const lado = (activo, reposo, k = "i") => (k === "i" ? { i: activo, d: reflejar(reposo) } : { i: reposo, d: reflejar(activo) })

/* ---------- agarres ---------- */
/** Dirección del pulgar para el lado izquierdo según el agarre y el antebrazo. */
export function pulgar(ag, f = [0, -1, 0]) {
  if (ag === "pro") return [-1, 0, 0]
  if (ag === "sup") return [1, 0, 0]
  if (Array.isArray(ag)) return ag
  const n = [0, f[2], -f[1]]
  if (ag === "neu") return n
  if (ag === "semi") return [-0.7, n[1] * 0.7, n[2] * 0.7]
  return [-1, 0, 0]
}

/* ---------- piernas y tronco ---------- */
/** Cadera a partir de la tibia (s) y el muslo (m) en grados respecto a la vertical. */
export const cadera = (s, m, { z = 0, ab = 1 } = {}) => [0, TOBILLO + L_PIERNA * C(s) + L_MUSLO * C(m) * 0.995, z + (L_PIERNA * S(s) - L_MUSLO * S(m)) * ab]
export const pie = (o = {}) => ({ pel: [o.x ?? 0, (o.y ?? 0.968) , o.z ?? 0.004], giro: { f: o.f ?? 0, l: o.l ?? 0, r: o.r ?? 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { planta: [o.sep ?? 0.145, 0], yaw: o.yaw ?? 10, talon: 0 } })
/** Tronco inclinado con la cadera atrás y el peso sobre el medio pie. */
export function inclinado(f, { s = 9, sep = 0.15, yaw = 8, esp = 0, k = 0.27, y = 0 } = {}) {
  const z = 0.045 - k * S(f)
  const m = Math.asin(lim((L_PIERNA * S(s) - z) / L_MUSLO, -0.99, 0.99)) * 57.2958
  return { pel: [0, y + TOBILLO + L_PIERNA * C(s) + L_MUSLO * C(m) * 0.993, z], giro: { f, l: 0, r: 0 }, esp: { f: esp, l: 0, r: 0 }, cab: { f: -f * 0.38 }, pi: { planta: [sep, 0], yaw, y, talon: 0 } }
}
export const sentado = ({ alto = 0.45, z = 0, f = 0, sep = 0.17, zp = 0.42, yaw = 8, esp = 0 } = {}) => ({ pel: [0, alto + 0.1, z], giro: { f, l: 0, r: 0 }, esp: { f: esp, l: 0, r: 0 }, pi: { planta: [sep, z + zp], yaw, talon: 0 } })
/** Boca arriba en banco: inc 0 plano, positivo inclinado, negativo declinado. */
export function supino({ inc = 0, alto = 0.45, sep = 0.27, z = 0 } = {}) {
  const b = { pel: [0, alto + (inc > 15 ? 0.105 : 0.112), z], giro: { f: inc - 90, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: inc > 40 ? 0 : 6 } }
  if (inc < 0) b.pi = { t: [0.13, alto + 0.02 - S(inc) * 0.4 - 0.1 + 0.02, z + 0.6], pie: 8, polo: [0.1, 1, 0.3] }
  else b.pi = { planta: [sep, z + 0.46 + inc * 0.0004], yaw: 14, talon: 0 }
  return b
}
/** Unión asiento-respaldo para que la espalda toque el tapizado. */
export const unionBanco = (inc) => { if (inc < 12) return 0.02; const s = (0.105 - 0.109 * C(inc)) / S(inc); return -0.109 * S(inc) + s * C(inc) }
export const supinoSuelo = ({ rod = 1, z = 0, sep = 0.13 } = {}) => ({ pel: [0, 0.115, z], giro: { f: -90, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: 8 }, pi: rod ? { planta: [sep, z + 0.53], yaw: 4, talon: 0 } : { t: [0.1, 0.09, z + 0.87], pie: -62, polo: [0, 1, 0] } })
/** Espalda alta sobre fitball con la cadera en puente. */
export const supinoBalon = ({ inc = 6 } = {}) => ({ pel: [0, 0.585 - inc * 0.004, 0.02], giro: { f: inc - 90, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: 4 }, pi: { planta: [0.2, 0.47], yaw: 8, talon: 0 } })
/** Pecho apoyado en banco inclinado, mirando al suelo. */
export function prono({ inc = 45, alto = 0.45 } = {}) {
  const y = alto + 0.36 * S(inc) + 0.1 * C(inc) + 0.03
  const h = Math.sqrt(Math.max(0.05, 0.86 ** 2 - (y - 0.13) ** 2))
  return { pel: [0, y, 0], giro: { f: 90 - inc, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -18 }, pi: { planta: [0.17, -h * 0.97 - 0.04], talon: 48, yaw: 4 } }
}
export const pronoBanco = ({ alto = 0.6 } = {}) => ({ pel: [0, alto + 0.15, 0], giro: { f: 90, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -14 }, pi: { t: [0.11, alto + 0.09, -0.86], pie: 118, polo: [0, -1, 0] } })
export const rodillas = ({ f = 0, z = 0, sep = 0.13, esp = 0 } = {}) => ({ pel: [0, 0.49, z], giro: { f, l: 0, r: 0 }, esp: { f: esp, l: 0, r: 0 }, pi: { t: [sep, 0.085, z - 0.44], pie: 68, punta: 62, polo: [0, -0.4, 1] } })
/** Talones cerca del glúteo, sentado sobre las piernas. */
export const cuadrupedia = ({ z = 0 } = {}) => ({ pel: [0, 0.5, z], giro: { f: 84, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -16 }, pi: { t: [0.12, 0.085, z - 0.44], pie: 72, punta: 62, polo: [0, -1, 0.3] }, br: { w: [0.2, 0.05, z + 0.5], h: [0, 0, 1], p: [0, -1, 0], polo: [0.6, 0, -1], poloEn: "mundo", dedos: 0 } })

/** Cuerpo recto entre la puntera y los hombros. `h` es la altura de hombros. */
export function plancha({ h = 0.57, zp = -1.0, sep = 0.11, alza = 0, yp = 0, rodillas: r = false, quiebro = 0 } = {}) {
  if (r) {
    const yk = 0.075, u = 0.4356 + 0.472
    const s = lim((h - yk) / u, -0.99, 0.99), c = Math.sqrt(1 - s * s)
    const zk = zp
    return { pel: [0, yk + 0.4356 * s + alza, zk + 0.4356 * c], giro: { f: 90 - Math.asin(s) * 57.2958, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -14 }, pi: { t: [sep, 0.33, zk - 0.36], pie: 150, polo: [0, -1, 0.6] } }
  }
  const ya = yp + 0.2, za = zp + 0.055, l = 0.868 + 0.472
  const s = lim((h - ya) / l, -0.99, 0.99), c = Math.sqrt(1 - s * s)
  return { pel: [0, ya + 0.866 * s + alza, za + 0.866 * c - alza * 0.2], giro: { f: 90 - Math.asin(s) * 57.2958 + quiebro, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -14 }, pi: { planta: [sep, zp - 0.09], y: yp, talon: 74, yaw: 0, polo: [0, -1, 0.2] } }
}
/** Dónde quedan los hombros de una plancha, para colocar las manos debajo. */
export const hombros = (p) => { const a = p.giro.f; return [0, p.pel[1] + 0.472 * C(a), p.pel[2] + 0.472 * S(a)] }
/** Colgado: `y` es la altura de la barra y `c` cuánto han subido los hombros. */
export const colgado = ({ y = 2.35, sube = 0, f = 0, z = 0, rod = 0 } = {}) => {
  const hy = y - 0.625 + sube
  return { pel: [0, hy - 0.472 * C(f), z - 0.472 * S(f)], giro: { f, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: rod ? { m: [0.1, -1, 0.14], s: [0, -0.35, -1], pie: 40, polo: [0, 0, 1] } : { m: [0.05, -1, 0.05], s: [0.02, -1, -0.06], pie: 38, polo: [0, 0, 1] } }
}

/* ---------- brazos auxiliares (lado izquierdo) ---------- */
export const B = {
  abdomen: { w: [0.12, -0.33, 0.165], en: "pecho", h: [-0.95, -0.2, 0.12], p: [0, 0, -1], polo: [1, -0.4, -0.5], dedos: 0.1 },
  cuelga: { a: [0.17, -1, 0.0], f: [0.09, -1, 0.16], eje: [-0.35, 0, 1], dedos: 0.35 },
  nuca: { w: [0.095, 0.075, -0.065], en: "cabeza", h: [-0.85, 0.45, -0.1], p: [0, 0, 1], polo: [1, 0.15, 0.05], poloEn: "pecho", dedos: 0.1 },
  sienes: { w: [0.13, 0.05, 0.03], en: "cabeza", h: [-0.35, 0.75, -0.4], p: [-1, 0, 0], polo: [1, -0.1, 0.45], poloEn: "pecho", dedos: 0.12 },
  cintura: { w: [0.215, 0.13, 0.03], en: "pelvis", h: [-0.35, -0.5, 0.75], p: [-1, 0, 0], polo: [1, 0.1, -0.5], poloEn: "pecho", dedos: 0.15 },
  pecho: { w: [-0.045, -0.13, 0.215], en: "pecho", h: [-1, 0.45, -0.12], p: [0, 0, -1], polo: [0.7, -0.8, 0.5], poloEn: "pecho", dedos: 0.08 },
  frente: { a: [0.02, 0.02, 1], f: [-0.02, 0.02, 1], eje: [-0.4, 1, 0], en: "pecho", dedos: 0.05 },
  guardia: { a: [0.25, -1, 0.25], f: [-0.25, 0.85, 0.7], eje: [-0.7, 0.3, -0.4], en: "pecho", dedos: 1 },
  suelo: { w: [0.33, 0.045, -0.1], h: [0.25, 0, 1], p: [0, -1, 0], polo: [1, 0.1, -0.4], poloEn: "mundo", dedos: 0 },
  cruzados: { w: [-0.06, 0.03, 0.2], en: "pecho", h: [-0.9, 0.5, -0.35], p: [0, 0, -1], polo: [0.5, -0.4, 1], poloEn: "pecho", dedos: 0.08 },
}

/* ---------- definición ---------- */
/** Une postura inicial y final. `A` y `B` pueden ser funciones de u. */
export const ejercicio = (pose, o = {}) => ({ ciclo: 3.8, fin: 0.46, cam: [35, 7], material: [], ...o, pose })
export const entre2 = (A, Bf, o = {}) => ejercicio((t) => mezclar(A, Bf, vaiven(t, o.ritmo)), o)
export const conU = (f, o = {}) => ejercicio((t) => f(vaiven(t, o.ritmo), t), o)
/** Alterna: una repetición con cada lado dentro del mismo ciclo. */
export const alterna = (f, o = {}) => ejercicio((t) => (t < 0.5 ? f(vaiven(t * 2, o.ritmo), t) : espejo(f(vaiven(t * 2 - 1, o.ritmo), t))), { ciclo: 6, fin: 0.23, ...o })
/** Posición mantenida con respiración visible. */
export const mantiene = (p, o = {}) => ejercicio((t) => { const r = Math.sin(t * Math.PI * 2) * 0.5 + 0.5; const q = typeof p === "function" ? p(r, t) : p; return { ...q, esp: { ...(q.esp ?? {}), f: (q.esp?.f ?? 0) - r * 1.6 } } }, { ciclo: 4, fin: 0.25, estatico: true, ...o })
export { V, v3, mezclar }
