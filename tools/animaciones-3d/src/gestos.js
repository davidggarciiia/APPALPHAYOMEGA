// Gestos de brazos en el sistema del pecho: x hacia fuera, y hacia la cabeza, z hacia delante.
import { lerp, V, v3 } from "/src/motor.js"
import { S, C, pulgar, lado, B, dos } from "/src/posturas.js"

export const R = 0.6 // alcance útil desde el hombro hasta el centro del agarre
const alcance = (w) => Math.sqrt(R * R - (w - 0.19) ** 2) * 0.985

/** Empuje. inc = 0 desde el pecho, 90 sobre la cabeza. u=0 brazos estirados, u=1 carga abajo. */
export function empuje(u, { inc = 0, ancho = 0.36, arriba, ag = "pro", manc = false, polo, abajo, tras = 0, suelo = false, mun = 0 } = {}) {
  const k = inc / 90
  const w0 = arriba ?? (manc ? Math.min(ancho, 0.2) : ancho)
  const w1 = manc ? ancho + 0.07 : ancho
  const r = alcance(w0)
  const top = [w0, S(inc) * r, C(inc) * r - tras * 0.02]
  const yB = inc >= 0 ? lerp(-0.13, manc ? 0.1 : 0.06, k) : lerp(-0.13, -0.2, -k * 3)
  const bot = abajo ?? [w1, yB, tras ? -0.12 : lerp(manc ? 0.12 : 0.158, manc ? 0.05 : 0.15, k)]
  if (suelo) bot[2] = Math.max(bot[2], 0.17)
  const p = polo ?? (inc > 60 ? [0.9, -1, tras ? -0.2 : 0.2] : ag === "neu" || ancho < 0.24 ? [0.4, -1, -0.45] : [1, -0.75, -0.5])
  const f = [0, S(inc), C(inc)]
  return { g: [0, 1, 2].map((i) => lerp(top[i], bot[i], u)), en: "pecho", eje: pulgar(ag, f), polo: p, mun, dedos: 1 }
}

/** Apertura. a0→a1 en grados desde el frente (0) hacia el lado (90). u=0 cerrada. */
export function apertura(u, { inc = 0, de = 7, a = 84, codo = 20, ag = "neu", y = -0.08, sube = 0 } = {}) {
  const g = lerp(de, a, u), F = [0, S(inc), C(inc)]
  const d = (x) => [S(x), y + C(x) * F[1] + sube * u, C(x) * F[2]]
  return { a: d(g), f: d(g - codo), eje: pulgar(ag, F), polo: [0.3, -1, -0.4], en: "pecho", dedos: 1 }
}

/** Codo: `al` ángulo del brazo (0 abajo, 90 al frente, 180 arriba) y `fi` flexión. */
export function codo(fi, { al = 4, ax = 0.12, fx = 0.1, ag = "sup", en = "pecho", mun = 0, giroAg } = {}) {
  const f = [fx, -C(al + fi), S(al + fi)]
  return { a: [ax, -C(al), S(al)], f, eje: giroAg ?? pulgar(ag, f), polo: [0.1, 0, -1], en, mun, dedos: 1 }
}

/** Elevación con el codo casi fijo. plano 0 al frente, 90 lateral; `g` grados desde abajo. */
export function elevacion(g, { plano = 90, codo: c = 14, ag, eje, en = "pecho" } = {}) {
  const px = S(plano), pz = C(plano)
  const a = [S(g) * px + 0.05, -C(g), S(g) * pz + 0.02]
  // El codo flexiona hacia delante en el plano lateral y hacia arriba en el frontal.
  const f = plano > 45 ? [S(g) * px, -C(g), S(g) * pz + S(c)] : [S(g + c) * px + 0.02, -C(g + c * 0.6), S(g + c * 0.6) * pz]
  return { a, f, eje: eje ?? (plano > 45 ? [0, S(g) * 0.15, 1] : pulgar(ag ?? "pro", f)), polo: plano > 45 ? [0, 0, -1] : [0.6, -0.6, -0.2], en, dedos: 1 }
}

/** Tirón entre dos puntos del pecho. */
export const tiron = (u, { de, a, ag = "pro", polo = [0.55, -0.6, -1], f = [0, 0, 1], en = "pecho", eje, mun = 0 }) => ({ g: lerp(de, a, u), en, eje: eje ?? pulgar(ag, f), polo, dedos: 1, mun })

/** Punto a distancia de brazo estirado en una dirección del pecho. */
export function estirado(dir, w = 0.25, k = 1) {
  const d = v3([0, dir[1], dir[2]]).normalize().multiplyScalar(alcance(w) * k)
  return [w, d.y, d.z]
}
/** Dirección de la gravedad vista desde un pecho inclinado f grados. */
export const abajoEn = (f) => [0, -C(f), S(f)]
/** Pasa una dirección del mundo (plano sagital) al sistema de un pecho inclinado f grados. */
export const aPecho = (d, f) => [d[0], d[1] * C(f) + d[2] * S(f), -d[1] * S(f) + d[2] * C(f)]
export { lado, B, dos, V }
