// Remos, jalones, dominadas, elevaciones, aperturas, tríceps, fondos y muñeca.
import { lerp, V, v3, mezclar } from "/src/motor.js"
import { S, C, pie, inclinado, sentado, supino, prono, rodillas, colgado, conU, alterna, ejercicio, mantiene, vaiven, claves, tramo, lado, B, dos, pulgar, lim, espejo } from "/src/posturas.js"
import { empuje, apertura, codo, elevacion, tiron, estirado, abajoEn, aPecho, R } from "/src/gestos.js"
import { base, carga, banco, mezclaAg } from "/src/familias.js"

/** Reparte un gesto entre los dos brazos, uno solo o en alternancia. */
export function brazos(b, gesto, { uno, alt, reposo, material = [], cam, giroT, espT, o = {}, extraP } = {}) {
  const f = (u, t) => {
    const p = { ...b.p, ...(extraP ? extraP(u, t) : {}) }
    if (giroT) p.giro = { ...p.giro, ...giroT(u) }
    if (espT) p.esp = { ...p.esp, ...espT(u) }
    const g = gesto(u, t)
    if (alt) return { ...p, br: { i: g, d: dos(gesto(0, t)).d } }
    if (uno) return { ...p, br: lado(g, typeof reposo === "function" ? reposo(u) : reposo ?? B.cintura) }
    return { ...p, br: g }
  }
  return (alt ? alterna : conU)(f, { material: [...b.m, ...material], cam: cam ?? b.cam, ...o })
}

/* ---------- poleas y bandas ---------- */
/** Polea con el agarre dado. Con dos cables, x es la separación de cada torre. */
export const polea = (p, agarre = "barra", o = {}) => ({ tipo: "polea", p, agarre, ...o })
/** Banda desde un anclaje a cada mano. ancla puede ser un punto o "pies". */
export const banda = (ancla, o = {}) => ({
  tipo: "banda", tramos: 2, ...(Array.isArray(ancla) && !o.libre && { poste: ancla }),
  puntos: (m) => ["i", "d"].map((k) => {
    if (o.mano && o.mano !== k) return null
    const h = m.manos[k].g.clone(), a = ancla === "pies" ? m.pies[o.unPie ?? k].t.clone().add(V(0, -0.085, 0.07)) : v3(ancla)
    return [a, h]
  }),
})

/* ---------- remo ---------- */
export function remo({ en = "inclinado", f = 62, g = "barra", ag = "pro", ancho = 0.3, a, polo, uno, alt, cargaO = {}, cam, material, codos = 0, giraAg, mano, inc = 45, de, esp } = {}) {
  const b = base(en, en === "inclinado" ? { f } : { inc })
  const fp = en === "prono" ? 90 - inc : f
  const abajo = abajoEn(fp)
  const w = ancho
  const fin = a ?? (codos ? [w + 0.14, -0.04, 0.09] : ["manc", "pesa"].includes(g) ? [Math.max(0.25, w), -0.26, 0.07] : [w, -0.27, 0.15])
  const p = polo ?? (codos ? [1, 0.1, -0.7] : ag === "sup" || ag === "neu" ? [0.3, -0.7, -1] : [0.6, -0.5, -1])
  return brazos(b, (u) => tiron(u, { de: de ?? estirado(abajo, w), a: fin, ag: giraAg ? mezclaAgF(giraAg, u, abajo) : ag, polo: p, f: abajo }), { uno, alt, cam, material: material ?? carga(g, { ...(uno && { mano: "i" }), ...cargaO }), espT: esp })
}
export const mezclaAgF = ([x, y], u, f) => mezclar({ a: pulgar(x, f) }, { a: pulgar(y, f) }, u).a

/** Remo a una mano con rodilla y mano contraria en el banco. */
export function remoBanco({ g = "manc", ag = "neu", codos = 0, a, material, triceps = false, elev = false, f = 78 } = {}) {
  const pel = [0, 0.93, -0.12]
  const p = {
    pel, giro: { f, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -20 },
    pi: { i: { planta: [0.2, -0.16], yaw: 6 }, d: { t: [-0.2, 0.53, -0.62], pie: 70, punta: 50, polo: [0, -1, 0.4] } },
  }
  const ap = { w: [-0.24, 0.5, 0.36], h: [0, -0.2, 1], p: [0, -1, 0], polo: [-0.5, -0.1, -1], poloEn: "mundo", dedos: 0 }
  const ab = abajoEn(f)
  return conU((u) => {
    const i = triceps ? codo(lerp(82, 6, u), { al: -8, ax: 0.05, fx: 0.05, ag })
      : elev ? { ...apertura(u, { de: 4, a: 82, codo: 16, y: 0 }) }
      : tiron(u, { de: estirado(ab, 0.22), a: a ?? (codos ? [0.46, -0.05, 0.08] : [0.24, -0.27, 0.05]), ag, f: ab, polo: codos ? [1, 0.1, -0.7] : [0.25, -0.6, -1] })
    return { ...p, br: { i, d: ap } }
  }, { material: [{ tipo: "banco", x: -0.22, z: 0.02, union: -0.02, largo: 0.8, yaw: 180 }, ...(material ?? carga(g, { mano: "i" }))], cam: [70, 9] })
}

/** Remo sentado en polea o máquina con los pies apoyados. */
export function remoSentado({ ag = "neu", agarre = "v", ancho = 0.12, altura = 0.72, suelo = false, a, uno, alt, polo, dos: dosC, codos = 0, tronco = [14, -6], cruz, material, espT, dePecho, giraAg } = {}) {
  const alto = suelo ? 0.02 : 0.4
  const p = { pel: [0, alto + 0.1, 0], giro: { f: 0, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, pi: { t: [0.13, alto + 0.12, 0.8], pie: -72, polo: [0.1, 1, 0.1] } }
  const w = ancho
  const fin = a ?? (codos ? [Math.max(0.42, w), -0.05, 0.1] : [w, -0.24, 0.17])
  const pz = 1.5
  const dir = (u) => { const f = lerp(...tronco, u); return f }
  const m = { p, m: [suelo ? { tipo: "colchoneta" } : { tipo: "fijo", piezas: (k) => [k.en(k.colchon(0.36, 0.07, 0.5), 0, alto - 0.035, -0.02), k.perfil([0, 0.04, 0], [0, alto - 0.06, 0], 0.08), k.en(k.caja(0.1, 0.06, 1.7), 0, 0.03, 0.55), k.en(k.caja(0.5, 0.06, 0.08), 0, 0.03, -0.25)] }, { tipo: "fijo", piezas: (k) => { const q = k.caja(0.52, 0.3, 0.03, "goma"); q.position.set(0, alto + 0.14, 0.915); q.rotation.x = -0.3; return [q] } }], cam: [62, 9] }
  const gesto = (u) => {
    // Brazos estirados hacia la polea con el tronco algo adelantado.
    const f = dir(0), sh = [alto + 0.1 + 0.472 * C(f), 0.472 * S(f)]
    const d = v3([0, altura - sh[0], pz - sh[1]]).normalize()
    const de = estirado(aPecho(d.toArray(), f), w)
    return tiron(u, { de, a: fin, ag: giraAg ? mezclaAgF(giraAg, u, [0, 0, 1]) : ag, polo: polo ?? (codos ? [1, 0.1, -0.7] : [0.35, -0.7, -1]), f: [0, 0, 1] })
  }
  return brazos(m, gesto, { uno, alt, reposo: { a: [0.1, -1, 0.1], f: [-0.1, -0.5, 0.9], eje: [0, 1, 0], dedos: 0.3 }, giroT: (u) => ({ f: dir(u) }), espT, material: material ?? [polea([dosC ? 0.25 : 0, altura, pz], agarre, { dos: dosC, mano: "i", ancho: Math.max(0.5, w * 2 + 0.2), cruz })] })
}

/** Remo de pie o arrodillado frente a una polea. */
export function remoPie({ en = "pie", ag = "neu", agarre = "v", ancho = 0.12, altura = 1.1, z = 1.35, codos = 0, a, uno, alt, f = 0, polo, dos: dosC, pose, espT, material, cam } = {}) {
  const b = pose ?? base(en, en === "pie" ? { f } : {})
  const f0 = b.p.giro.f
  const w = ancho
  const gesto = (u) => {
    const y = b.p.pel[1] + 0.472 * C(f0), zz = b.p.pel[2] + 0.472 * S(f0)
    const d = v3([0, altura - y, z - zz]).normalize()
    return tiron(u, { de: estirado(aPecho(d.toArray(), f0), w), a: a ?? (codos ? [Math.max(0.4, w), 0.02, 0.12] : [Math.max(w, 0.14), -0.24, 0.16]), ag, polo: polo ?? (codos ? [1, 0.15, -0.7] : [0.35, -0.7, -1]), f: [0, 0, 1] })
  }
  return brazos(b, gesto, { uno, alt, espT, cam: cam ?? [60, 8], reposo: B.cintura, material: material ?? [polea([dosC ? 0.3 : 0, altura, z], agarre, { dos: dosC, mano: "i", ancho: Math.max(0.5, w * 2 + 0.2) })] })
}

/** Remo invertido bajo una barra. */
export function remoInvertido({ ag = "pro", ancho = 0.3, y = 1.0, rod = false, piesY = 0, correa = false, codos = 0, inc, toalla = false, extra = [] } = {}) {
  return conU((u) => {
    const h = lerp(y - 0.6, y - 0.2, u)
    const zp = rod ? 0.72 : 1.09
    const l = rod ? 0.92 : 1.36, yp = piesY + 0.1
    const s = lim((h - yp) / l, -0.95, 0.99), c = Math.sqrt(1 - s * s)
    const al = Math.asin(s) * 57.2958
    const p = { giro: { f: rod ? -90 + al * 0.8 : al - 90, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: 10 }, hombros: [0, h, zp - l * c] }
    p.pi = rod ? { planta: [0.14, zp - 0.05], yaw: 4 } : { t: [0.1, yp + 0.0, zp + 0.02], pie: -58 + al * 0.4, polo: [0, 1, 0] }
    p.br = { g: [ancho, y, zp - 1.27 * (rod ? 0.72 : 1) + (rod ? 0.05 : 0.02)], eje: pulgar(ag, [0, 0, 1])[1] ? [0, 0, -1] : pulgar(ag), polo: codos ? [1, -0.3, 0.3] : [0.5, -1, 0.6], poloEn: "mundo", dedos: 1 }
    return p
  }, { material: [...(correa ? [{ tipo: "anillas", correa: true, ancla: [0.22, 2.7, (rod ? 0.72 - 1.27 * 0.72 : 1.12 - 1.27) + 0.05] }] : [{ tipo: "fijo", piezas: (k) => { const z = (rod ? 0.72 : 1.12) - 1.27 * (rod ? 0.72 : 1) + (rod ? 0.05 : 0.02); return [k.tubo([-0.75, y, z], [0.75, y, z], 0.0165, "acero"), ...[-1, 1].flatMap((s) => [k.perfil([s * 0.75, 0, z], [s * 0.75, y + 0.3, z], 0.07), k.en(k.caja(0.09, 0.05, 0.7), s * 0.75, 0.025, z)])] } }]), ...extra], cam: [66, 9] })
}

/* ---------- jalón y dominada ---------- */
export function jalon({ ag = "pro", ancho = 0.42, agarre = "larga", tras = false, uno, alt, f = -12, a, en = "sentado", dos: dosC, material, polo, cruz, espT } = {}) {
  const z = tras ? 0.02 : 0.3
  const b = en === "rodillas" ? { p: rodillas({ f: f * 0.6 }), m: [{ tipo: "colchoneta" }], cam: [35, 7] }
    : en === "pie" ? { p: pie({ f: 14, z: -0.1 }), m: [], cam: [50, 7] }
    : { p: { ...sentado({ alto: 0.5, zp: 0.4 }), giro: { f: tras ? 8 : f, l: 0, r: 0 } }, m: [{ tipo: "fijo", piezas: (k) => [k.en(k.colchon(0.38, 0.07, 0.36), 0, 0.465, 0), k.perfil([0, 0.04, 0], [0, 0.44, 0], 0.08), k.en(k.caja(0.1, 0.06, 1.2), 0, 0.03, 0.2), k.en(k.caja(0.5, 0.06, 0.08), 0, 0.03, -0.25), k.en(k.cilX(0.055, 0.5, "tapiz"), 0, 0.735, 0.25), k.perfil([0, 0.05, 0.42], [0, 0.735, 0.27], 0.05)] }], cam: tras ? [38, 8] : [35, 7] }
  const fr = b.p.giro.f
  const up = [0, C(fr), -S(fr)]
  const gesto = (u) => tiron(u, { de: estirado(up, ancho), a: a ?? (tras ? [ancho, 0.1, -0.13] : [ancho * 0.96, 0.0, 0.19]), ag, polo: polo ?? (tras ? [1, -1, -0.1] : ag === "pro" ? [0.8, -1, -0.25] : [0.3, -1, 0.1]), f: up })
  return brazos(b, gesto, { uno, alt, espT, reposo: { a: [0.1, -1, 0.15], f: [-0.05, -0.35, 1], eje: [-1, 0, 0], dedos: 0.3 }, material: material ?? [polea([dosC ? dosC : 0, 2.25, z], agarre, { dos: !!dosC, mano: "i", cruz, ancho: ancho * 2 + 0.22, ...(!dosC && { torre: [0, 0, 1] }) })] })
}

/** Dominada: el cuerpo sube hacia una barra fija. */
export function dominada({ ag = "pro", ancho = 0.4, y = 2.35, uno, tras = false, rod = 1, f = [-2, -16], sube = 0.43, extra = [], barraO = {}, piernas, lateral = 0, cam, asiste, reposo, espT } = {}) {
  const neutro = ag === "neu"
  return conU((u, t) => {
    const p = colgado({ y, sube: Math.max(0, ancho - 0.24) * 0.32 * (1 - u) + sube * u, f: tras ? 8 * u : lerp(...f, u), z: tras ? 0.02 : -0.02 - 0.14 * u, rod })
    if (piernas) p.pi = typeof piernas === "function" ? piernas(u, p) : piernas
    if (lateral) p.pel[0] = lateral * u
    p.cab = { f: tras ? 14 * u : -12 * u }
    if (espT) p.esp = { ...p.esp, ...espT(u) }
    const h = { g: [ancho, y, neutro ? -0.02 : 0], eje: neutro ? [0, 0, -1] : pulgar(ag), polo: neutro || ag === "sup" ? [0.35, -1, 0.5] : [1, -1, -0.15], dedos: 1 }
    p.br = uno ? lado(h, reposo ?? { a: [0.3, -1, 0.1], f: [0.1, -1, 0.3], eje: [0, 0, 1], dedos: 0.3 }) : ag === "mix" ? { i: { ...h, eje: [-1, 0, 0] }, d: { ...h, g: [-ancho, y, 0], eje: [-1, 0, 0], polo: [-0.4, -1, 0.5] } } : h
    return p
  }, { ciclo: 4.2, material: [{ tipo: "dominadas", y, ...(neutro && { neutro: ancho }), ...barraO }, ...extra], cam: cam ?? [32, 2] })
}

/* ---------- elevaciones y aperturas de pie ---------- */
export function eleva({ en = "pie", plano = 90, de = 8, a = 88, g = "manc", uno, alt, eje, ag, c = 14, cargaO = {}, material, cam, f, inc, reposo, o = {}, espT } = {}) {
  const b = base(en, { ...(f !== undefined && { f }), ...(inc !== undefined && { inc }) })
  return brazos(b, (u) => elevacion(lerp(de, a, u), { plano, codo: c, eje, ag }), { uno, alt, cam: cam ?? (plano > 45 ? [22, 6] : b.cam), reposo, espT, material: material ?? carga(g, { ...(uno && { mano: "i" }), ...cargaO }), o })
}
/** Pájaro: tronco inclinado, brazos que se abren desde la vertical. */
export function pajaro({ en = "inclinado", f = 72, inc = 40, g = "manc", uno, alt, material, a = 84, cam, sube = 0, reposo, ag = "neu", cargaO = {}, extraP, giraAg } = {}) {
  const b = base(en, en === "inclinado" ? { f } : { inc })
  const fp = b.p.giro.f
  const abajo = abajoEn(fp)
  const gesto = (u) => {
    const x = lerp(4, a, u), d = (q) => [S(q), abajo[1] * C(q) + sube * u, abajo[2] * C(q) + (sube ? 0.1 : 0)]
    return { a: d(x), f: d(x - 14), eje: giraAg ? mezclaAgF(giraAg, u, abajo) : pulgar(ag, abajo), polo: [0.2, -0.4, -1], en: "pecho", dedos: 1 }
  }
  return brazos(b, gesto, { uno, alt, reposo, cam: cam ?? (en === "inclinado" ? [30, 12] : [48, 12]), material: material ?? carga(g, { ...(uno && { mano: "i" }), ...cargaO }), extraP })
}
/** Aperturas tumbado o en polea. */
export function abre({ en = "banco", inc = 0, g = "manc", uno, alt, material, codo: c = 22, de = 6, a = 82, cam, reposo, ag = "neu", y = -0.06, giraAg, o = {}, extraP } = {}) {
  const b = base(en, { inc })
  const k = en === "banco" || en === "respaldo" ? inc : en === "balon" ? inc || 6 : 0
  return brazos(b, (u) => { const r = apertura(u, { inc: k, de, a, codo: c, ag, y }); if (giraAg) r.eje = mezclaAgF(giraAg, u, [0, S(k), C(k)]); return r }, { uno, alt, extraP, cam, reposo: reposo ?? B.abdomen, material: material ?? carga(g, { ...(uno && { mano: "i" }) }), o })
}

/* ---------- tríceps ---------- */
/** Extensión: al = 0 empuje hacia abajo, 90 tumbado, 172 sobre la cabeza. */
export function triceps({ en = "pie", al = 6, de = 108, a = 6, g, ag = "pro", ax = 0.12, fx = 0.06, uno, alt, material, inc, cam, reposo, f, cargaO = {}, pose, vaAl = 0, extraP, o = {}, cruza = 0 } = {}) {
  const b = pose ?? base(en, { ...(inc !== undefined && { inc }), ...(f !== undefined && { f }) })
  return brazos(b, (u) => codo(lerp(de, a, u), { al: al + vaAl * u, ax, fx: fx - cruza * (1 - u), ag }), { uno, alt, extraP, reposo, cam, material: material ?? carga(g, { ...(uno && { mano: "i" }), ...cargaO }), o })
}

/* ---------- fondos ---------- */
export function fondo({ y = 1.22, ancho = 0.29, f = 14, baja = 0.27, piernas, extra = [], barra: recta, y0 = 0, anillas: an, cam, lastre, mat } = {}) {
  return conU((u) => {
    const h = y + 0.575 - baja * u
    const fi = lerp(f * 0.4, f, u)
    return {
      giro: { f: fi, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -6 }, hombros: [0, h, recta ? -0.04 : 0.03 * u],
      pi: piernas ?? { m: [0.08, -1, 0.02], s: [0.0, -0.45, -1], pie: 35 },
      br: recta ? { g: [ancho, y, 0.12], eje: [-1, 0, 0], polo: [0.4, 0.2, -1], poloEn: "mundo", dedos: 1 } : { g: [ancho, y, 0.02], eje: [0, 0, 1], polo: [0.35, 0.1, -1], poloEn: "mundo", dedos: 1 },
    }
  }, { material: mat ?? [an ? { tipo: "anillas", ancla: [ancho, 3.6, 0.02] } : recta ? { tipo: "dominadas", y, z: 0.12 } : { tipo: "paralelas", y, x: ancho }, ...extra], cam: cam ?? [48, 5] })
}
/** Fondos con las manos en un banco a la espalda. */
export function fondoBanco({ yb = 0.45, piesY = 0, rod = false, baja = 0.24, extra = [], suelo = false, ancho = 0.2, zp } = {}) {
  const yb2 = suelo ? 0 : yb
  return conU((u) => {
    const h = yb2 + 0.565 - baja * u
    const z = 0.13
    return {
      giro: { f: suelo ? lerp(-36, -50, u) : lerp(-4, 4, u), l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, hombros: [0, suelo ? lerp(0.57, 0.45, u) : h, suelo ? 0.0 : z - 0.06],
      pi: piesY ? { t: [0.09, piesY + 0.07, z + 0.74], pie: -55, polo: [0, 1, 0] } : rod ? { planta: [0.14, z + (suelo ? 0.6 : 0.46)], yaw: 4 } : { t: [0.1, 0.09, zp ?? z + 0.7], pie: -48, polo: [0, 1, 0] },
      br: { w: [ancho, yb2 + 0.05, -0.02], h: [0, -0.35, 1], p: [0, -1, 0], polo: [0.25, 0.1, -1], poloEn: "mundo", dedos: 0.25 },
    }
  }, { material: [...(suelo ? [{ tipo: "colchoneta" }] : [{ tipo: "cajon", t: [1.1, 0.07, 0.3], m: "tapiz", p: [0, yb - 0.07, -0.13] }, { tipo: "fijo", piezas: (k) => [-1, 1].map((s) => k.perfil([s * 0.42, 0, -0.13], [s * 0.42, yb - 0.07, -0.13], 0.06)) }]), ...(piesY ? [{ tipo: "cajon", t: [0.6, piesY, 0.35], p: [0, 0, 0.95] }] : []), ...extra], cam: [60, 9] })
}

/* ---------- muñeca y hombro ---------- */
/** Curl de muñeca con el antebrazo apoyado en los muslos o en un banco. */
export function muneca({ ag = "sup", g = "barra", uno, sobre = "muslos", ancho = 0.17, neutro = false, cargaO = {}, material, dePie, rango = 38 } = {}) {
  if (dePie) return conU((u) => ({ ...pie({ sep: 0.15 }), br: { a: [0.1, -1, dePie === "tras" ? -0.28 : 0.05], f: [0.02, -1, dePie === "tras" ? -0.22 : 0.12], eje: dePie === "tras" ? [-1, 0, 0] : pulgar(ag), mun: dePie === "tras" ? lerp(-6, 40, u) * -1 : lerp(-20, 35, u), dedos: 1 } }), { material: material ?? carga(g, cargaO), cam: dePie === "tras" ? [140, 8] : [40, 6] })
  const enBanco = sobre === "banco"
  const b = enBanco ? { p: { ...rodillas({ f: 38, z: -0.5 }), cab: { f: -8 } }, m: [{ tipo: "cajon", t: [1.05, 0.07, 0.32], m: "tapiz", p: [0, 0.38, 0.02] }, { tipo: "fijo", piezas: (k) => [-1, 1].map((s) => k.perfil([s * 0.4, 0, 0.02], [s * 0.4, 0.38, 0.02], 0.06)) }] }
    : { p: { ...sentado({ f: 34, sep: 0.17 }), esp: { f: 14, l: 0, r: 0 }, cab: { f: 4 } }, m: [banco(0, { z: 0.02, union: 0.12 })] }
  const y = enBanco ? 0.5 : 0.655, z = enBanco ? 0.2 : 0.5
  const s = ag === "sup" ? 1 : -1
  const G = (u) => ({ w: [ancho, y, z], h: [0, S(lerp(-rango, rango * 0.9, u)), C(lerp(-rango, rango * 0.9, u))], ...(neutro ? { p: [-1, 0, 0] } : { p: [0, s * C(lerp(-rango, rango * 0.9, u)), -s * S(lerp(-rango, rango * 0.9, u))] }), polo: [0.3, -1, -1], poloEn: "mundo", dedos: 1 })
  return conU((u) => ({ ...b.p, br: uno ? lado(G(u), { w: [ancho, y, z - 0.06], h: [0, 0, 1], p: [0, -1, 0], polo: [0.4, -1, -1], poloEn: "mundo", dedos: 0.2 }) : G(u) }), { material: [...b.m, ...(material ?? carga(g, { ...(uno && { mano: "i" }), ...cargaO }))], cam: [58, 14], ciclo: 3.2 })
}
/** Encogimiento de hombros. */
export function encoge({ g = "barra", ag = "pro", ancho = 0.28, tras = false, material, en = "pie", f = 0, inc, smith, cargaO = {}, cam, alto = 20 } = {}) {
  const b = en === "pie" ? base("pie") : base(en, { inc })
  const ab = abajoEn(b.p.giro.f)
  return conU((u) => ({ ...b.p, br: { a: [(ancho - 0.19) / 0.5, ab[1], ab[2] + (tras ? -0.3 : g === "barra" || smith ? 0.24 : 0.05)], f: [(ancho - 0.19) / 0.5, ab[1], ab[2] + (tras ? -0.22 : g === "barra" || smith ? 0.28 : 0.1)], en: "pecho", eje: pulgar(ag, ab), elev: alto * u, dedos: 1 } }), { material: [...b.m, ...(material ?? carga(g, cargaO))], cam: cam ?? (tras ? [140, 8] : b.cam), ciclo: 3.2 })
}
/** Remo al mentón. */
export function menton({ g = "barra", ancho = 0.17, ag = "pro", material, uno, cam, cargaO = {}, alto = 0.0 } = {}) {
  const b = base("pie")
  return brazos(b, (u) => ({ g: [lerp(ancho, ancho + 0.02, u), lerp(-0.6, -0.08 + alto, u), lerp(0.16, 0.17, u)], en: "pecho", eje: pulgar(ag), polo: [1, 0.35, 0.1], dedos: 1, mun: 0 }), { uno, material: material ?? carga(g, { ...(uno && { mano: "i" }), ...cargaO }), cam: cam ?? [28, 6] })
}
/** Rotación del hombro con el codo pegado o a la altura del hombro. */
export function rota({ alto = false, de = -40, a = 60, material, en = "pie", uno = true, g, acostado, cam, reposo } = {}) {
  const b = base(en)
  return brazos(b, (u) => { const x = lerp(de, a, u); return alto ? { a: [1, 0, 0.12], f: [0.05, S(x), C(x)], eje: [-1, 0, 0], en: "pecho", dedos: 1 } : { a: [0.16, -1, 0.05], f: [S(x), 0, C(x)], eje: [0, 1, 0], en: "pecho", dedos: 1 } }, { uno, reposo, cam, material: material ?? carga(g, { ...(uno && { mano: "i" }) }) })
}
