// Abdomen, planchas, flexiones, colgados y rotaciones.
import { lerp, V, v3, mezclar, rad } from "/src/motor.js"
import { S, C, pie, inclinado, sentado, supinoSuelo, supinoBalon, rodillas, cuadrupedia, plancha, hombros, colgado, conU, alterna, ejercicio, mantiene, vaiven, claves, tramo, lado, B, dos, pulgar, lim, espejo } from "/src/posturas.js"
import { codo, estirado, empuje } from "/src/gestos.js"
import { base, carga, banco } from "/src/familias.js"

const estera = { tipo: "colchoneta" }
export const LARGAS = { t: [0.1, 0.09, 0.87], pie: -62, polo: [0, 1, 0] }
export const MESA = { m: [0.04, 1, 0.05], s: [0.0, 0.02, 1], pie: 10 }
export const DOBLADAS = { planta: [0.13, 0.5], yaw: 4, talon: 0 }

/* ---------- crunch e incorporaciones ---------- */
/** sube: 0–1 cuánto se despega el tronco. 0.35 crunch, 1 sentado. */
export function abdominal({ sube = 0.36, piernas = DOBLADAS, manos = "nuca", giro: g = 0, lat = 0, alt = false, extra = [], piernasU, cam, alto = 0, inc = 0, suelo = true, brazosU, ciclo, ritmo } = {}) {
  const b0 = typeof manos === "string" ? B[manos] : manos
  const f = (u, t) => {
    const x = sube * u
    const f0 = -90 + inc
    // Primero enrolla la columna y después bascula la pelvis.
    const enr = 46 * Math.min(1, x / 0.36), bas = Math.max(0, (x - 0.3) / 0.7) * 72
    const p = { pel: [0, alto + 0.115 - 0.012 * Math.min(1, bas / 40), 0], giro: { f: f0 + bas, l: 0, r: 0 }, esp: { f: enr * (1 - 0.35 * Math.min(1, bas / 60)), l: lat * u, r: g * u }, cab: { f: 8 + 12 * Math.min(1, x * 3) } }
    p.pi = piernasU ? piernasU(u, t) : piernas
    p.br = brazosU ? brazosU(u, t) : b0
    return p
  }
  return (alt ? alterna : conU)(f, { material: [...(suelo ? [estera] : []), ...extra], cam: cam ?? [66, 12], ...(ciclo && { ciclo }), ritmo })
}
/** Abdominal en banco declinado. */
export const abdDeclinado = (o = {}) => abdominal({ sube: 0.8, inc: -20, alto: 0.56, suelo: false, piernas: { m: [0.05, 0.62, 0.8], s: [0.02, -0.62, 0.8], pie: 0, polo: [0, 1, 0] }, cam: [66, 8], ...o, extra: [{ tipo: "banco", inc: -20, alto: 0.565, union: 0.02, largo: 0.9 }, ...(o.extra ?? [])] })
/** Abdominal sobre fitball. */
export function abdBalon({ sube = 0.34, manos = "nuca", giro: g = 0, lat = 0, extra = [], brazosU, alt } = {}) {
  return (alt ? alterna : conU)((u) => ({ pel: [0, 0.6, 0.12], giro: { f: lerp(-88, -72, u), l: 0, r: 0 }, esp: { f: lerp(-16, 40, u), l: lat * u, r: g * u }, cab: { f: 8 }, pi: { planta: [0.2, 0.62], yaw: 8, talon: 0 }, br: brazosU ? brazosU(u) : typeof manos === "string" ? B[manos] : manos }), { material: [{ tipo: "balon", r: 0.29, p: [0, 0.275, -0.08] }, ...extra], cam: [62, 9] })
}
/** Crunch con cable o banda de rodillas, de pie o sentado. */
export function crunchPolea({ en = "rodillas", giro: g = 0, lat = 0, agarre = "cuerda", altura = 2.1, z = 0.5, alt, detras, material, cam } = {}) {
  const b = base(en, en === "rodillas" ? { f: 18 } : {})
  const f0 = b.p.giro.f
  return (alt ? alterna : conU)((u) => ({ ...b.p, giro: { ...b.p.giro, f: lerp(f0, en === "rodillas" ? 46 : 14, u) }, esp: { f: lerp(-4, 52, u), l: lat * u, r: g * u }, cab: { f: 10 * u }, ...(en === "rodillas" && { pel: [0, lerp(0.49, 0.45, u), lerp(0, -0.1, u)] }), br: { g: [0.09, 0.14, detras ? 0.02 : 0.19], en: "pecho", eje: [0, 1, 0.1], polo: [0.7, -1, 0.5], dedos: 1 } }), { material: [...b.m, ...(material ?? [{ tipo: "polea", p: [0, altura, detras ? -z : z], agarre }])], cam: cam ?? [60, 8] })
}

/* ---------- elevaciones de piernas ---------- */
/** Tumbado. de/a en grados desde la horizontal; `cad` eleva la pelvis al final. */
export function piernasSuelo({ de = 5, a = 88, rod = 0, rodA, cad = 0, manos = "suelo", alto = 0, inc = 0, extra = [], uno, alt, x = 0.03, giro: g = 0, cam, brazosO, tijera, bici, ciclo, suelo = true, lat = 0 } = {}) {
  const r1 = rodA ?? rod
  const pata = (ang, fl, xx = x) => ({ m: [xx, S(ang), C(ang)], s: [xx * 0.6, S(ang - fl), C(ang - fl)], pie: 26, polo: [0, 1, 0.2] })
  const sh = [0, alto + 0.115 + 0.472 * S(-inc) * -1, -0.472 * C(inc)]
  const f = (u, t) => {
    const q = lerp(de, a, u), k = Math.max(0, (u - 0.45) / 0.55) * cad
    const p = { giro: { f: -90 + inc - k * 1.0, l: lat * u, r: 0 }, esp: { f: k * 1.0, l: 0, r: 0 }, cab: { f: 8 }, hombros: sh }
    if (g) { p.giro.r = g * u; p.esp.r = -g * u }
    p.pi = pata(q, lerp(rod, r1, u))
    if (uno || alt) p.pi = { i: pata(q, lerp(rod, r1, u)), d: dos(pata(de, rod)).d }
    if (tijera) { const w = Math.sin(t * Math.PI * 2 * 3) * tijera; p.giro.f = -90; p.esp.f = 0; p.pi = { i: pata(18 + w, 4), d: dos(pata(18 - w, 4)).d } }
    if (bici) { const w = t * Math.PI * 2; const l = (z) => { const e = 0.5 + 0.5 * Math.sin(z); return pata(lerp(18, 96, e), lerp(6, 112, e)) }; p.pi = { i: l(w), d: dos(l(w + Math.PI)).d }; p.esp = { f: 40, l: 0, r: 26 * Math.sin(w) * bici }; p.giro.f = -90; p.hombros = undefined; p.pel = [0, alto + 0.115, 0] }
    p.br = brazosO ?? (manos === "suelo" ? { w: [0.27, alto + (alto ? 0.0 : 0.05), 0.02], h: [0.05, 0, 1], p: [0, -1, 0], polo: [1, 0.3, 0], poloEn: "mundo", dedos: 0 } : manos === "agarra" ? { w: [0.16, alto + 0.04, -0.72], h: [-0.3, -0.4, -0.3], p: [-0.4, 0, 0.9], polo: [1, 0.6, 0.2], poloEn: "mundo", dedos: 0.9 } : B[manos])
    return p
  }
  return (alt ? alterna : conU)(f, { material: [...(suelo ? [estera] : []), ...extra], cam: cam ?? [68, 12], ...(ciclo && { ciclo }), ...(bici || tijera ? { fin: 0.25, ciclo: ciclo ?? 3 } : {}) })
}
/** Colgado de una barra o apoyado en paralelas. */
export function piernasColgado({ de = 4, a = 92, rod = 0, rodA, cad = 0, apoyo, giro: g = 0, alt, lat = 0, extra = [], y = 2.35, uno, cam, ancho = 0.28 } = {}) {
  const r1 = rodA ?? rod
  const pata = (ang, fl) => ({ m: [0.03, -C(ang), S(ang)], s: [0.02, -C(ang - fl), S(ang - fl)], pie: 26, polo: [0, 0, 1] })
  const Y = apoyo ? 1.22 : y
  const f = (u) => {
    const k = Math.max(0, (u - 0.3) / 0.7) * cad
    const h = apoyo === "codos" ? Y + 0.3 : apoyo ? Y + 0.575 : Y - 0.615
    const p = { giro: { f: -k - 4 * u, l: 0, r: g * u * 0.75 }, esp: { f: k * 0.7, l: lat * u, r: -g * u * 0.5 }, cab: { f: 4 }, hombros: [0, h, apoyo ? 0 : -0.02 - 0.1 * (cad / 90) * u] }
    p.pi = uno ? { i: pata(lerp(de, a, u), lerp(rod, r1, u)), d: dos(pata(de, rod)).d } : pata(lerp(de, a, u), lerp(rod, r1, u))
    p.br = apoyo === "codos" ? { a: [0.32, -1, 0.05], f: [0.05, 0, 1], eje: [0, 1, 0.1], dedos: 1 } : apoyo ? { g: [0.29, Y, 0.02], eje: [0, 0, 1], polo: [0.35, 0.1, -1], poloEn: "mundo", dedos: 1 } : { g: [ancho, Y, 0], eje: [-1, 0, 0], polo: [1, -1, 0.1], dedos: 1 }
    return p
  }
  return (alt ? alterna : conU)(f, { material: [apoyo === "codos" ? { tipo: "paralelas", y: Y, x: 0.27, codos: true, respaldo: true, z0: -0.16, z1: 0.4 } : apoyo ? { tipo: "paralelas", y: Y, x: 0.29 } : { tipo: "dominadas", y: Y }, ...extra], cam: cam ?? [58, 3] })
}
/** Sentado en V o en el borde de un banco, encogiendo rodillas. */
export function encogeV({ alto = 0, de = [8, 6], a = [62, 108], tronco = [-52, -26], manos, extra = [], brazosU, cam, uno } = {}) {
  return conU((u) => {
    const ang = lerp(de[0], a[0], u), fl = lerp(de[1], a[1], u)
    const k = { m: [0.03, S(ang), C(ang)], s: [0.02, S(ang - fl), C(ang - fl)], pie: 26, polo: [0, 1, 0.2] }
    return { pel: [0, alto + 0.105, 0], giro: { f: lerp(...tronco, u), l: 0, r: 0 }, esp: { f: 14, l: 0, r: 0 }, cab: { f: 10 }, pi: uno ? { i: k, d: dos({ ...k, m: [0.03, S(de[0]), C(de[0])], s: [0.02, S(de[0]), C(de[0])] }).d } : k, br: brazosU ? brazosU(u) : manos ?? { w: [0.24, alto + 0.05, -0.3], h: [0.1, 0, 1], p: [0, -1, 0], polo: [0.5, 0.3, -1], poloEn: "mundo", dedos: 0.1 } }
  }, { material: [alto ? { tipo: "cajon", t: [0.34, 0.08, 1.15], m: "tapiz", p: [0, alto - 0.08, -0.38] } : estera, ...(alto ? [{ tipo: "fijo", piezas: (k) => [k.perfil([0, 0, 0.05], [0, alto - 0.07, 0.05], 0.06), k.perfil([0, 0, -0.8], [0, alto - 0.07, -0.8], 0.06), k.en(k.caja(0.42, 0.05, 0.07), 0, 0.025, 0.05), k.en(k.caja(0.42, 0.05, 0.07), 0, 0.025, -0.8)] }] : []), ...extra], cam: cam ?? [66, 9] })
}

/* ---------- planchas ---------- */
const antebrazos = { a: [0.02, -1, 0.02], f: [-0.12, 0, 1], eje: [0, 1, 0], dedos: 0.9 }
/** Apoyo de manos bajo los hombros. */
export const enSuelo = (z, x = 0.2, y = 0, h = [0, 0, 1]) => ({ w: [x, y + 0.05, z], h, p: [0, -1, 0], polo: [0.55, 0.1, -1], poloEn: "mundo", dedos: 0 })
export function frontal({ codos = true, mueve, h, extra = [], zp = -1.02, sep, yp = 0, cam, fija = true, o = {}, ym = 0, ciclo } = {}) {
  const p0 = plancha({ h: h ?? (codos ? 0.315 : 0.56) + ym, zp, sep, yp })
  const z = hombros(p0)[2]
  const br = codos ? antebrazos : enSuelo(z, 0.2, ym)
  const mat = { material: [estera, ...extra], cam: cam ?? [68, 10], ...(ciclo && { ciclo }), ...o }
  if (!mueve) return mantiene({ ...p0, br }, mat)
  return mueve({ p0, br, z, mat, estera })
}
/** Plancha lateral sobre el antebrazo izquierdo (o la mano). */
export function lateralPl({ mano = false, baja = 0, arriba = "cintura", piernaA = 0, extra = [], rod, yp = 0, cam, brazoU, giroU, cadA = 0, ciclo } = {}) {
  const f = (u) => {
    const h = (mano ? 0.6 : 0.36), yf = 0.07 + yp
    const L = rod ? 0.92 : 1.37
    const be = Math.asin((h - yf - 0.0) / L) * 57.3
    const cae = baja * u
    const l = 90 - be - cae * 60 + cadA * u
    const p = { giro: { f: 0, l, r: giroU ? giroU(u) : 0 }, esp: { f: 0, l: cae * 60, r: 0 }, cab: { f: 0, l: -8 }, hombros: [0.45, h - cae * 0.03, 0] }
    // Los pies permanecen en el suelo: se ajusta la dirección de las piernas.
    const pelv = V(0.45, h, 0).addScaledVector(V(S(l), C(l), 0), -0.472)
    const pieX = 0.45 - L * C(be)
    const d = rod ? null : V(pieX, yf + 0.02, 0).sub(pelv).normalize()
    p.pi = rod ? { i: { m: [-1, -0.32, 0.1], s: [-0.1, -0.1, -1], pie: 40, polo: [0, 0, 1] }, d: { m: [-1, -0.2, 0.1], s: [-0.1, -0.1, -1], pie: 40, polo: [0, 0, 1] } }
      : { i: { m: d.toArray(), s: d.toArray(), pie: 0, polo: [0, 0, 1] }, d: piernaA ? { m: [d.x * C(piernaA * u) + 0, d.y + S(piernaA * u), 0], s: [d.x * C(piernaA * u), d.y + S(piernaA * u), 0], pie: 0, polo: [0, 0, 1] } : { m: [d.x, d.y + 0.06, 0], s: [d.x, d.y - 0.02, 0], pie: 0, polo: [0, 0, 1] } }
    const sup = arriba === "cintura" ? dos(B.cintura).d : arriba === "techo" ? { a: [0.12, 1, 0], f: [0.05, 1, 0], eje: [1, 0, 0], dedos: 0.1 } : arriba
    p.br = { i: mano ? { w: [0.47, 0.05, 0.02], h: [0.6, 0, 0.8], p: [0, -1, 0], polo: [0, 0, -1], poloEn: "mundo", dedos: 0 } : { a: [0.02, -1, 0.0], f: [0, 0, 1], eje: [1, 0.2, 0], dedos: 0.9 }, d: brazoU ? brazoU(u) : sup }
    return p
  }
  const mat = { material: [{ ...estera, yaw: 90 }, ...extra], cam: cam ?? [12, 9], ...(ciclo && { ciclo }) }
  return baja || piernaA || brazoU || giroU ? conU(f, mat) : mantiene((r) => f(0), mat)
}
/** Rodada desde rodillas o de pie. */
export function rodada({ g = "rueda", dePie, extra = [], cam, balon, y = 0.09, material } = {}) {
  return conU((u) => {
    let p
    if (dePie) {
      const h = lerp(0.72, 0.42, u)
      p = mezclar({ ...inclinado(106, { s: 12, k: 0.4 }), cab: { f: -10 } }, (() => { const q = plancha({ h, zp: 0.12, yp: 0 }); q.pi = { planta: [0.14, 0], yaw: 4, talon: 52, y: 0 }; const l = 1.32, s = (h - 0.17) / l, c = Math.sqrt(1 - s * s); q.pel = [0, 0.17 + 0.86 * s, 0.06 + 0.86 * c]; q.giro.f = 90 - Math.asin(s) * 57.3; q.pi.yaw = 4; return q })(), u)
      p.pi = { planta: [0.14, 0], yaw: 4, talon: lerp(0, 50, u) }
    } else {
      const mu = lerp(4, 56, u) // muslo respecto a la vertical, con la rodilla fija
      p = { ...rodillas(), pel: [0, 0.055 + 0.4356 * C(mu), -0.0 + 0.4356 * S(mu)], giro: { f: lerp(48, 80, u), l: 0, r: 0 }, esp: { f: lerp(16, 0, u), l: 0, r: 0 }, cab: { f: -14 } }
      p.pi = { t: [0.12, 0.085, -0.44], pie: 68, punta: 62, polo: [0, -0.4, 1] }
    }
    const sh = [p.pel[1] + 0.472 * C(p.giro.f + p.esp.f * 0.5), p.pel[2] + 0.472 * S(p.giro.f + p.esp.f * 0.5)]
    const yy = balon ? 0.55 : y
    const dz = Math.sqrt(Math.max(0.01, 0.585 ** 2 - (sh[0] - yy) ** 2))
    p.br = balon ? { a: [0.05, yy - 0.2 - sh[0], dz * 0.8], f: [-0.2, 0, 1], eje: [0, 1, 0], dedos: 0.8 } : { g: [0.16, yy, sh[1] + Math.min(dz, 0.58) * lerp(0.6, 1, u)], eje: [-1, 0, 0], polo: [0.8, 0.4, -0.6], poloEn: "mundo", dedos: 1 }
    return p
  }, { material: [...(dePie ? [] : [estera]), ...(material ?? (g === "rueda" ? [{ tipo: "rueda" }] : g === "barra" ? [{ tipo: "barra", discos: [0.09 > y ? 0.09 : y] }] : [])), ...extra], cam: cam ?? [70, 9] })
}

/* ---------- flexiones ---------- */
export function flexion({ ancho = 0.27, manosY = 0, piesY = 0, rod = false, sep = 0.1, baja = 0.36, adel = 0, h = [0.12, 0, 1], extra = [], alt = false, mueve, uno, cam, codosPeg, salto = 0, balonPies, manosZ = 0, tope, ciclo, brazoLibre, material = [], puño } = {}) {
  const zp = rod ? -0.72 : -1.0
  const alta = manosY + (uno ? 0.55 : 0.555), min = (tope ?? manosY + 0.555 - baja)
  const Ym = manosY
  const zm = hombros(plancha({ h: alta, zp, yp: piesY, rodillas: rod }))[2] + adel + manosZ
  const f = (u, t) => {
    const p = plancha({ h: lerp(alta, min, u), zp, yp: piesY, sep, rodillas: rod })
    if (balonPies) p.pi = { t: [0.09, piesY + 0.06, zp + 0.1], pie: 142, polo: [0, -1, 0] }
    const m = puño ? { g: [ancho, Ym + 0.03, zm], eje: puño === "z" ? [0, 0, 1] : [-1, 0, 0], polo: codosPeg ? [0.2, 0.1, -1] : [1, 0.3, -0.9], poloEn: "mundo", dedos: 1 } : { w: [ancho, Ym + 0.05, zm], h, p: [0, -1, 0], polo: codosPeg || ancho < 0.2 ? [0.3, 0.2, -1] : [1, 0.3, -0.9], poloEn: "mundo", dedos: 0 }
    p.br = uno ? lado(m, brazoLibre ?? { a: [0.1, 0.3, -1], f: [-0.9, 0.1, -0.4], en: "mundo", eje: [0, 1, 0], dedos: 0.3 }) : m
    if (uno) { p.br.i = { ...m, w: [0.08, m.w[1], m.w[2]] }; p.pi = { ...p.pi, planta: [0.3, p.pi.planta[1]] } }
    return mueve ? mueve(p, u, t, { zm, Ym }) : p
  }
  if (salto) return ejercicio((t) => {
    const u = claves(t, [[0, 0], [0.4, 1], [0.56, 0], [0.78, 0], [0.86, 0.25], [1, 0]])
    const v = lim((t - 0.55) / 0.22), hh = t > 0.55 && t < 0.77 ? 4 * v * (1 - v) * salto : 0
    const p = f(u, t)
    const q = plancha({ h: alta + hh, zp, yp: piesY, sep })
    if (hh > 0) { Object.assign(p, { pel: q.pel, giro: q.giro }); const k = hh / salto; p.br = { ...p.br, w: [lerp(ancho, typeof salto === "number" && extra.palmas !== undefined ? 0.05 : ancho, k), Ym + 0.05 + hh * 1.0, zm] } }
    return mueve ? mueve(p, u, t, { hh, k: hh / salto }) : p
  }, { ciclo: ciclo ?? 2.6, fin: 0.38, material: [estera, ...material], cam: cam ?? [64, 10] })
  return (alt ? alterna : conU)(f, { material: [estera, ...material], cam: cam ?? [62, 11], ...(ciclo && { ciclo }) })
}

/* ---------- giros y flexión lateral ---------- */
export function giroRuso({ g = "nada", pies = false, sobre = "suelo", amp = 48, extra = [], cam, brazosO, material } = {}) {
  const manosJ = brazosO ?? { g: [0.05, -0.12, 0.42], en: "pecho", eje: [0, 1, 0], polo: [0.8, -1, 0], dedos: g === "nada" ? 0.3 : 0.8 }
  return ejercicio((t) => {
    const w = Math.sin(t * Math.PI * 2)
    const s = Math.sign(w) * Math.pow(Math.abs(w), 0.75)
    const p = sobre === "balon" ? { ...supinoBalon({ inc: 6 }), esp: { f: 6, l: 0, r: amp * 0.85 * s } } : { pel: [0, 0.105, 0], giro: { f: -36, l: 0, r: amp * 0.18 * s }, esp: { f: 16, l: 0, r: amp * 0.85 * s }, cab: { f: 4, r: -amp * 0.25 * s }, pi: pies ? { m: [0.05, 0.62, 0.78], s: [0.02, -0.12, 1], pie: 14, polo: [0, 1, 0] } : { planta: [0.12, 0.55], yaw: 4, talon: 0 } }
    p.br = dos(manosJ)
    return p
  }, { ciclo: 3.4, fin: 0.125, material: [...(sobre === "balon" ? [{ tipo: "balon", r: 0.27, p: [0, 0.262, -0.36] }] : [estera]), ...(material ?? []), ...extra], cam: cam ?? [38, 11] })
}
/** Rotación del tronco de pie o sentado. */
export function rotacion({ en = "pie", br, material = [], amp = 45, cam, uno = false, extraP, f = 0, ciclo = 4, rodilla = 0 } = {}) {
  const b = base(en, en === "pie" ? { f, sep: 0.2 } : {})
  const pose = (s) => {
    const p = { ...b.p, giro: { ...b.p.giro, r: amp * (en === "pie" ? 0.32 : 0) * s }, esp: { ...b.p.esp, r: amp * 0.72 * s }, cab: { ...(b.p.cab ?? {}), r: -amp * 0.15 * s } }
    if (rodilla) { p.pel = [p.pel[0] , p.pel[1] - 0.04, p.pel[2]] }
    p.br = dos(typeof br === "function" ? br(s) : br)
    return extraP ? extraP(p, s) : p
  }
  if (uno) return conU((u) => pose(lerp(...uno, u)), { material: [...b.m, ...material], cam: cam ?? [24, 9] })
  return ejercicio((t) => { const w = Math.sin(t * Math.PI * 2); return pose(Math.sign(w) * Math.pow(Math.abs(w), 0.8)) }, { ciclo, fin: 0.125, material: [...b.m, ...material], cam: cam ?? [24, 9] })
}
/** Inclinación lateral. */
export function lateralT({ en = "pie", br = B.cintura, material = [], amp = 32, ambos = true, cam, inversa = 0 } = {}) {
  const b = base(en)
  const pose = (s) => ({ ...b.p, giro: { ...b.p.giro, l: en === "pie" ? 3 * s : 0 }, esp: { ...b.p.esp, l: amp * s }, br: typeof br === "function" ? br(s) : br })
  if (!ambos) return conU((u) => pose(lerp(-inversa, 1, u)), { material: [...b.m, ...material], cam: cam ?? [10, 6] })
  return alterna((u) => pose(u), { material: [...b.m, ...material], cam: cam ?? [10, 6], ciclo: 5 })
}
