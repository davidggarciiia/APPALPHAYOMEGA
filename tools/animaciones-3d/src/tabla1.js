// Ejercicios 0–353 del catálogo (52 iniciales, 74 ampliados y primera parte del dataset).
import * as X from "/src/todo.js"
import * as A from "/src/ajustes.js"
const { S, C, B, pie, inclinado, sentado, supino, supinoSuelo, rodillas, cuadrupedia, plancha, hombros, colgado, conU, entre2, alterna, ejercicio, mantiene, claves, lado, dos, pulgar, lim, espejo, lerp, V, v3, mezclar,
  codo, elevacion, tiron, estirado, abajoEn, apertura, base, carga, banco, press, curl, polea, banda, brazos, triceps, eleva, remo, remoBanco, remoSentado, remoPie, remoInvertido, jalon, dominada, pajaro, abre, fondo, fondoBanco, muneca, encoge, menton, rota,
  llevar, posSentadilla, sentadilla, zancada, lateral, subida, pistola, pesoMuerto, buenosDias, balanceo, gemelos, extension, femoral, prensa, hack, abduccion, cadPie, puente, hiper,
  abdominal, abdDeclinado, abdBalon, crunchPolea, piernasSuelo, piernasColgado, encogeV, frontal, enSuelo, lateralPl, rodada, flexion, giroRuso, rotacion, lateralT, LARGAS, MESA, DOBLADAS,
  estera, cero, est, sec, ap, ag, pared, poste, sentadoSuelo, tumbado, bocaAbajo, deLado, anda, cinta, marcha, bicicleta, eliptica, escaladora, remergo, esqui, asas, palancas, cuerdas, cuerpo, BR, cargada, impulso, pesaRusa, molino, lanza, manosBalon, conFoam,
  E, CU, baja, alta, media, par, aprox, pone, mas, con, cen, pred, concentra, trasNuca, blaster, pallof, giraCable, landmine, plAlta, pataPlancha } = X

/* piezas locales */
const pies2 = (o) => [banda("pies", o)]
const goma = (x, y, z, o) => [banda([x, y, z], o)]
/** Banda sujeta de mano a mano. */
const manoAmano = { tipo: "banda", puntos: (m) => [m.manos.d.g, m.manos.i.g] }
const miniRod = { tipo: "banda", cerrada: true, r: 0.012, puntos: (m) => { const a = m.pies.i.rodilla.clone().lerp(m.pies.i.cadera, 0.12), b = m.pies.d.rodilla.clone().lerp(m.pies.d.cadera, 0.12); return [a.clone().add(V(0.075, 0, 0)), a.clone().add(V(0.02, 0, 0.085)), b.clone().add(V(-0.02, 0, 0.085)), b.clone().add(V(-0.075, 0, 0)), b.clone().add(V(-0.02, 0, -0.085)), a.clone().add(V(0.02, 0, -0.085))] } }
export const X1 = { pies2, goma, manoAmano, miniRod }
const svend = (disco = true) => conU((u) => ({ ...pie({ sep: 0.17 }), br: { w: [0.032, lerp(-0.1, -0.04, u), lerp(0.16, 0.5, u)], en: "pecho", h: [-0.03, lerp(0.75, 0.25, u), lerp(0.6, 0.95, u)], p: [-1, 0, 0], polo: [1, -0.5, 0], dedos: 0.02 } }), { cam: [40, 7], material: disco ? [{ tipo: "disco", r: 0.1, en: (m) => ({ p: m.manos.i.w.clone().add(m.manos.d.w).multiplyScalar(0.5).addScaledVector(m.manos.i.h, 0.1), e: V(1, 0, 0) }) }] : [] })
export const _svend = svend
const pm = (ang, fl, x = 0.03) => ({ m: [x, S(ang), C(ang)], s: [x * 0.6, S(ang - fl), C(ang - fl)], pie: 14, polo: [0, 1, 0.2] })
export const deadbug = () => alterna((u) => ({ pel: [0, 0.115, 0], giro: { f: -90, l: 0, r: 0 }, esp: { ...cero }, cab: { f: 6 }, pi: { i: pm(lerp(90, 12, u), lerp(90, 6, u)), d: dos(pm(90, 90)).d }, br: { i: { a: [0, 1, 0.0], f: [0, 1, 0], eje: [0, 0, 1], dedos: 0.1 }, d: { a: [0, lerp(1, 0.2, u), lerp(0, -1, u)], f: [0, lerp(1, 0.2, u), lerp(0, -1, u)], eje: [0, 0.4, 1], dedos: 0.1 } } }), { material: [estera], cam: [66, 12] })
/** Gato-vaca escapular: el tronco sube y baja entre los hombros. */
const escapular = (p0, z, o) => conU((u) => { const k = lerp(0.028, -0.03, u); return { ...p0, pel: [0, p0.pel[1], p0.pel[2]], esp: { f: lerp(12, -8, u), l: 0, r: 0 }, br: { ...enSuelo(z, 0.2), prot: lerp(10, -12, u) } } }, { material: [estera], cam: [68, 9], ciclo: 3.6, ...o })
const vaivenPierna = (dir) => ejercicio((t) => { const s = Math.sin(t * Math.PI * 2); const x = dir === "f" ? 12 + 42 * s : 4 + 30 * s; const m = dir === "f" ? [0.03, -C(x), S(x)] : [S(x), -C(x), 0.22]; return { ...pie({ x: -0.04 }), giro: { f: dir === "f" ? -2 - 3 * s : 0, l: dir === "f" ? 0 : -3 * s, r: 0 }, pi: { i: { m, s: dir === "f" ? [0.02, -C(x - 12), S(x - 12)] : m, pie: 0, polo: [0, 0, 1] }, d: { planta: [-0.08, 0], yaw: 6 } }, br: dir === "f" ? { i: B.cuelga, d: ag([-0.42, 1.08, 0.12], { eje: [0, 1, 0], polo: [-0.6, -1, -0.4] }) } : ag([0.22, 1.12, 0.46], { eje: [-1, 0, 0] }) } }, { ciclo: 2.2, fin: 0.125, continuo: true, cam: dir === "f" ? [66, 6] : [14, 6], material: dir === "f" ? [poste(-0.46, 0.12, 1.3)] : [{ tipo: "fijo", piezas: (k) => [k.perfil([-0.5, 0, 0.5], [-0.5, 1.12, 0.5], 0.06), k.perfil([0.5, 0, 0.5], [0.5, 1.12, 0.5], 0.06), k.tubo([-0.5, 1.12, 0.46], [0.5, 1.12, 0.46], 0.018, "acero")] }] })
/** Tumbado, rodilla o pierna hacia el pecho con las manos. */
export const gluteoFig4 = () => est({ ...supinoSuelo(), pi: { i: { m: [0.55, 0.62, 0.55], s: [-1, 0.05, 0.12], pie: 0, polo: [1, 0.6, 0] }, d: { m: [-0.05, 0.92, 0.4], s: [-0.02, -0.55, 0.8], pie: 0, polo: [0, 1, 0] } }, esp: { f: 10, l: 0, r: 0 }, br: ap([0.13, 0.42, 0.01], [-0.4, 0.2, 0.7], [-0.6, 0, -0.6], { polo: [1, -0.2, -0.4], dedos: 0.5 }) }, { pi: { i: { m: [0.62, 0.95, 0.06], s: [-0.9, 0.18, 0.4], pie: 0, polo: [1, 0.6, 0] }, d: { m: [-0.05, 0.98, -0.22], s: [-0.02, -0.05, 1], pie: 0, polo: [0, 1, 0] } }, br: ap([0.12, 0.42, -0.12], [-0.4, 0.2, 0.7], [-0.6, 0, -0.6], { polo: [1, -0.2, -0.4], dedos: 0.5 }) }, { material: [estera], cam: [62, 14] })
const gemPared = ({ z = 0.66, inc = [6, 17], tras = -0.45, del = 0.12, rod = 0 } = {}) => est({ pel: [0, 0.925, -0.03], giro: { f: inc[0], l: 0, r: 0 }, esp: { ...cero }, pi: { i: { planta: [0.1, tras], yaw: 0, talon: 10, polo: [0, 0, 1] }, d: { planta: [-0.1, del], yaw: 0, talon: 0, polo: [0, 0, 1] } }, br: ap([0.2, 1.36, z - 0.05], [0, 1, 0.1], [0, 0, 1], { polo: [0.6, -1, -0.2] }) }, { pel: [0, 0.82 - rod, tras + 0.48], giro: { f: inc[1], l: 0, r: 0 }, pi: { i: { planta: [0.1, tras], yaw: 0, talon: 0, polo: [0, 0, 1] }, d: { planta: [-0.1, del], yaw: 0, talon: 0, polo: [0, 0, 1] } }, br: ap([0.2, 1.3, z - 0.05], [0, 1, 0.1], [0, 0, 1], { polo: [0.6, -1, -0.2] }) }, { material: [pared(z)], cam: [70, 7] })
export const _gemPared = gemPared
/** Puntas de los pies contrarias tocadas con las manos. */
export const tocaPies = ({ manos = "abiertas", ciclo = 4.8, mismo } = {}) => alterna((u) => {
  const f = lerp(2, 84, u)
  const p = inclinado(f, { s: lerp(2, 5, u), sep: 0.36, yaw: 14, k: 0.3 })
  p.pel[1] = lerp(0.915, 0.86, u); p.esp = mismo ? { f: 20 * u, l: -16 * u, r: 6 * u } : { f: 22 * u, l: 0, r: 34 * u }; p.cab = { f: 0 }
  p.br = manos === "juntas" ? { a: [-0.1, lerp(0.05, 0.35, u) - 0.05, 1], f: [-0.32, lerp(0, 0.3, u), 1], en: "pecho", eje: [0, 1, 0], dedos: 0.6 } : { i: { a: [1, 0.02, 0.05], f: [1, 0.0, 0.1], en: "pecho", eje: [0, 0.2, 1], dedos: 0.05 }, d: { a: [lerp(-1, mismo ? -0.3 : -0.12, u), 0.05, lerp(0.05, 1, u)], f: [lerp(-1, mismo ? -0.26 : 0.1, u), 0.12 * u, lerp(0.1, 1, u)], en: "pecho", eje: [0, 1, 0.1], dedos: 0.05 } }
  return p
}, { ciclo, cam: [26, 9] })
const cuadCama = () => est({ ...bocaAbajo(), pi: { i: { m: [0.06, -0.02, -1], s: [0.05, 0.25, -1], pie: 50, polo: [0, -1, 0] }, d: { m: [-0.06, -0.02, -1], s: [-0.05, -0.02, -1], pie: 62, polo: [0, -1, 0] } }, br: { i: { a: [0.35, 0.02, -1], f: [0.1, 0.1, -1], eje: [0, 1, 0], dedos: 0.6 }, d: ap([-0.12, 0.05, 0.66], [0.9, 0, 0.3], [0, -1, 0], { polo: [-1, 0.2, 0.2] }) } }, { pi: { i: { m: [0.06, 0.03, -1], s: [0.06, 0.9, 0.55], pie: 20, polo: [0, -1, 0] }, d: { m: [-0.06, -0.02, -1], s: [-0.05, -0.02, -1], pie: 62, polo: [0, -1, 0] } }, br: { i: { a: [0.35, 0.36, -0.95], f: [-0.25, 0.42, -0.55], eje: [-0.6, 0.5, 0.3], dedos: 0.9 }, d: ap([-0.12, 0.05, 0.66], [0.9, 0, 0.3], [0, -1, 0], { polo: [-1, 0.2, 0.2] }) } }, { material: [estera], cam: [64, 13] })
export const _cuadCama = cuadCama
/** Pierna recta elevada sujeta con las manos o con una cuerda. */
export const isquioTumbado = ({ cuerda, a = 84, de = 30, pieA = 6, x = 0.03 } = {}) => est({ ...supinoSuelo({ rod: 0 }), esp: { f: cuerda ? 0 : 12, l: 0, r: 0 }, pi: { i: { ...pm(cuerda ? de : 68, cuerda ? 2 : 74, x), pie: 10 }, d: dos(LARGAS).d }, br: cuerda ? { g: [0.06, 0.34, -0.02], eje: [0, 0.4, 1], polo: [1, -0.3, 0], poloEn: "mundo", dedos: 1 } : ap([0.05, 0.41, 0.03], [-0.3, 0.3, 0.7], [0, 0.2, -1], { polo: [1, -0.3, 0], dedos: 0.5 }) }, { pi: { i: { ...pm(a, 0, x), pie: pieA }, d: dos(LARGAS).d }, br: cuerda ? { g: [0.06, 0.46, -0.06], eje: [0, 1, 0.2], polo: [1, -0.3, 0], poloEn: "mundo", dedos: 1 } : ap([0.05, 0.47, -0.03], [-0.2, 0.75, 0.3], [0, 0.2, -1], { polo: [1, -0.3, 0], dedos: 0.5 }) }, { material: [estera, ...(cuerda ? [{ tipo: "banda", r: 0.007, m: "cuerda", puntos: (m) => { const p = m.pies.i, s = p.t.clone().addScaledVector(p.pierna, 0.1); return [m.manos.d.g, s.clone().add(V(-0.045, 0, 0)).addScaledVector(p.pierna, 0.008), s.clone().add(V(0.045, 0, 0)).addScaledVector(p.pierna, 0.008), m.manos.i.g] } }] : [])], cam: [66, 10] })
const kneeUp = piernasColgado
/** Fila de pies: brazos cuelgan de eslingas por los codos. */
const eslingas = (rod) => conU((u) => ({ hombros: [0, 1.86, -0.03 - 0.05 * u], giro: { f: -22 * u, l: 0, r: 0 }, esp: { f: 16 * u, l: 0, r: 0 }, cab: { f: 6 }, pi: rod ? pm2(lerp(8, 112, u), lerp(40, 112, u)) : pm2(lerp(2, 88, u), 4), br: { a: [0.18, 0.35, 1], f: [-0.12, 1, -0.1], en: "pecho", eje: [-0.6, 0, -0.8], dedos: 1 } }), { cam: [52, 3], material: [{ tipo: "dominadas" }, { tipo: "enlace", n: 4, caja: 0.03, m: "cuerdaN", de: (m) => ["i", "d"].flatMap((k) => { const c = m.manos[k].hombro.clone().lerp(m.manos[k].codo, 0.75), s = k === "i" ? 1 : -1; return [[c.clone().add(V(s * 0.05, -0.05, 0)), V(s * 0.3, 2.35, 0)], [c.clone().add(V(-s * 0.05, -0.05, 0)), V(s * 0.3, 2.35, 0)]] }) }] })
const pm2 = (ang, fl) => ({ m: [0.03, -C(ang), S(ang)], s: [0.02, -C(ang - fl), S(ang - fl)], pie: 26, polo: [0, 0, 1] })
const asistencia = { tipo: "plataforma", t: [0.42, 0.07, 0.3], m: "tapiz", en: (m) => ({ p: m.pies.i.rodilla.clone().add(m.pies.d.rodilla).multiplyScalar(0.5).add(V(0, -0.1, -0.06)) }) }
const postePl = { tipo: "enlace", caja: 0.05, de: (m) => { const a = m.pies.i.rodilla.clone().add(m.pies.d.rodilla).multiplyScalar(0.5).add(V(0, -0.14, -0.06)); return [[a, V(0, 0.12, -0.75)]] } }
const rodPl = { m: [0.08, -1, 0.06], s: [0.02, -0.05, -1], pie: 40, polo: [0, 0, 1] }
const domAsist = (o = {}) => dominada({ piernas: rodPl, extra: [asistencia, postePl], ...o })
const fonAsist = (o = {}) => fondo({ piernas: rodPl, extra: [asistencia, postePl], ...o })
export const X1b = { domAsist, fonAsist, svend, vaivenPierna, gemPared, cuadCama, pm, pm2, escapular }
const oblicuoBanda = 0
const situpBanda = [banda([0.12, 0.25, -1.35])]
const bajas = (o = {}) => zancada(o)
/** Elevación lateral de piernas tumbado con caída a un lado. */
const caeLado = ({ lateral: l = 0, manos = "suelo" } = {}) => piernasSuelo({ de: 88, a: l ? 24 : 8, x: 0.02, manos, brazosO: undefined, giro: 0, ciclo: 3.4 })

export const T1 = {
  0: () => abre({ en: "maq", de: 82, a: 6, codo: 26, y: -0.02, material: palancas([0.2, 1.72, -0.2]) }),
  1: () => svend(),
  2: () => abre(),
  3: () => dominada(),
  4: () => remergo(),
  5: () => cuerdas(),
  6: () => press({ g: "manc", sobre: "maq", dir: 84, arriba: false, ancho: 0.32, mat: palancas([0.44, 1.05, -0.62]) }),
  7: () => press({ g: "manc", sobre: "respaldo", arriba: false, ancho: 0.2, giroMano: ["pro", "sup"], abajo: [0.17, -0.02, 0.2] }),
  8: () => press({ sobre: "pie", arriba: false, ancho: 0.31 }),
  9: () => menton(),
  10: () => press({ g: "manc", sobre: "respaldo", arriba: false, ancho: 0.32 }),
  11: () => menton({ g: "manc", ancho: 0.2 }),
  12: () => eleva({ plano: 0, ag: "pro", a: 90 }),
  13: () => eleva({ plano: 0, ag: "neu", a: 100, g: "disco", cargaO: { r: 0.18 } }),
  14: () => press({ g: "pesa", sobre: "pie", uno: 1, arriba: false, ancho: 0.24 }),
  15: () => eleva({ material: par(1.15, 0.12, 0.18, { cruz: 1 }) }),
  16: () => eleva(),
  17: () => eleva({ en: "maq", c: 74, de: 12, a: 86, material: palancas([0.2, 1.1, -0.45]) }),
  18: () => press({ g: "smith", sobre: "respaldo", arriba: false, ancho: 0.36 }),
  19: () => brazos(base("maqPecho"), (u) => apertura(u, { de: 6, a: 88, codo: 10, y: 0 }), { material: palancas([0.2, 1.75, 0.15]), cam: [142, 14] }),
  20: () => abre({ en: "pie", de: -6, a: 88, codo: 8, y: 0, cam: [28, 8], material: par(1.15, 1.45, 0.75, { cruz: 1 }) }),
  21: () => triceps({ ag: "neu", de: 100, material: alta(0.5, CU) }),
  22: () => puente({ alto: 0.42, c: "barra" }),
  23: () => cadPie({ material: baja(1.1, "tobillera") }),
  24: () => abduccion(),
  25: () => balanceo(),
  26: () => pesoMuerto({ tipo: "rumano" }),
  27: () => pesoMuerto({ tipo: "rumano", g: "manc", ag: "pro", ancho: 0.2 }),
  28: () => femoral(),
  29: () => femoral({ modo: "sentado" }),
  30: () => pesoMuerto({ tipo: "rigido", smith: 1 }),
  31: () => sentadilla(),
  32: () => zancada({ c: "espalda", modo: "bulgara" }),
  33: () => sentadilla({ c: "frontal" }),
  34: () => marcha({ c: "espalda" }),
  35: () => zancada({ c: "espalda", modo: "atras" }),
  36: () => zancada({ c: "manc", modo: "bulgara" }),
  37: () => sentadilla({ c: "goblet" }),
  38: () => sentadilla({ c: "manc", salto: 0.2, prof: 0.7 }),
  39: () => hack(),
  40: () => marcha({ c: "gobletPesa" }),
  41: () => { const h = (o) => ({ pi: { planta: [0.27, 0], yaw: 20, talon: 0 }, ...o }); const A = { ...cuerpo.suelo(h()), br: ag([0.05, 0.27, 0.06]) }, P = { ...cuerpo.pie(h({ pel: [0, 0.94, 0] })), br: ag([0.05, 0.82, 0.2]) }, F = { ...P, br: ag([0.05, 1.4, 0.62], { polo: [0.6, -1, 0] }) }; return sec([[0, A], [0.06, A], [0.3, P], [0.48, F], [0.6, F], [0.76, P], [0.97, A], [1, A]], { ciclo: 5, fin: 0.54, cam: [46, 7], material: [{ tipo: "pesa", dos: true }] }) },
  42: () => extension(),
  43: () => prensa(),
  44: () => subida({ c: "manc" }),
  45: () => bicicleta({ aire: 1, ciclo: 0.7 }),
  46: () => bicicleta(),
  47: () => eliptica(),
  48: () => anda({ corre: 1, material: [cinta()], y0: 0.14 }),
  49: () => escaladora({ ciclo: 2 }),
  50: () => escaladora(),
  51: () => anda({ material: [cinta()], y0: 0.14 }),
  52: () => eleva({ uno: 1, material: baja(0.16, E, { p: [-0.95, 0.12, 0.16] }) }),
  53: () => triceps({ uno: 1, al: 168, de: 122, a: 8, ax: 0.02, fx: -0.05, ag: "neu", material: [polea([0.2, 0.12, -0.85], E)], cam: [62, 6] }),
  54: () => press({ g: "manc", inc: 32 }),
  55: () => abre({ en: "paso", de: 80, a: 6, y: -0.12, codo: 20, cam: [30, 7], material: par(1.2, 1.5, -0.4) }),
  56: () => triceps({ al: 160, de: 112, a: 8, ax: 0.0, fx: 0.02, ag: "neu", material: [polea([0, 0.12, -0.95], CU)], cam: [68, 6] }),
  57: () => trasNuca(),
  58: () => triceps({ g: "manc", uno: 1, al: 172, de: 122, a: 8, ax: 0.02, fx: -0.1, ag: "neu", cam: [58, 6] }),
  59: () => abdominal({ sube: 1, manos: { g: [0.13, -0.13, 0.25], en: "pecho", eje: [0, 1, 0], polo: [1, -0.6, 0], dedos: 0.8 }, extra: [{ tipo: "disco", r: 0.13, en: (m) => ({ p: cen(m), e: V(0, 0, 1).applyQuaternion(m.pecho.q) }) }] }),
  60: () => piernasSuelo({ tijera: 14 }),
  61: () => alterna((u) => ({ ...abdominal({ sube: 0.24, manos: "suelo" }).pose(0.46), esp: { f: 34, l: 20 * u, r: 0 }, pi: { planta: [0.17, 0.42], yaw: 4, talon: 0 }, br: { i: ap([lerp(0.36, 0.27, u), 0.1, lerp(0.1, 0.27, u)], [0, -0.1, 1], [-1, 0, 0], { polo: [1, 0.3, -0.3] }), d: ap([-0.36, 0.1, 0.1], [0, -0.1, 1], [1, 0, 0], { polo: [-1, 0.3, -0.3] }) } }), { material: [estera], cam: [50, 20], ciclo: 3.2 }),
  62: () => frontal(),
  63: () => remo({ f: 56, ag: "neu", ancho: 0.05, a: [0.06, -0.22, 0.2], material: [landmine([0, 0.05, -1.35], { v: 1, fuera: 0.45, lejos: -0.12 })], cam: [58, 9] }),
  64: () => jalon({ ag: "neu", ancho: 0.24, agarre: "barra" }),
  65: () => remoSentado({ uno: 1, agarre: E, ancho: 0.19 }),
  66: () => remoPie({ ag: "pro", agarre: CU, altura: 1.62, ancho: 0.1, a: [0.3, 0.27, 0.06], polo: [1, 0.15, -0.3], cam: [48, 7] }),
  67: () => curl({ en: "respaldo", inc: 55, g: "manc", al: -30, sube: 6, a: 128, fx: 0.06 }),
  68: () => curl({ g: "manc", ag: "neu" }),
  69: () => encogeV({ alto: 0.45 }),
  70: () => piernasSuelo({ bici: 1, manos: "nuca" }),
  71: () => lateralPl({ baja: 0.3 }),
  72: () => pallof([polea([1.35, 1.24, 0.1], E)]),
  73: () => gemelos({ escalon: 0.12 }),
  74: () => prensa({ gemelo: 1 }),
  75: () => press({ g: "manc", sobre: "maq", dir: 34, arriba: false, mat: palancas([0.44, 1.65, -0.35]) }),
  76: () => domAsist(),
  77: () => remoSentado(),
  78: () => eleva({ f: 18, plano: 0, de: 128, a: 14, c: 8, ag: "pro", material: alta(0.8), cam: [66, 7] }),
  79: () => { const b = base("maq"); return conU((u) => ({ ...b.p, giro: { f: lerp(-8, 6, u), l: 0, r: 0 }, esp: { f: lerp(-4, 46, u), l: 0, r: 0 }, cab: { f: 8 * u }, br: { g: [0.2, 0.12, 0.13], en: "pecho", eje: [0, 1, 0], polo: [0.8, -1, 0.5], dedos: 1 } }), { cam: [66, 8], material: [...b.m, asas(), { tipo: "enlace", n: 2, caja: 0.042, de: (m) => ["i", "d"].map((k) => { const s = k === "i" ? 1 : -1; return [V(s * 0.3, 0.9, -0.12), m.manos[k].g.clone().addScaledVector(m.manos[k].eje, 0.08)] }) }] }) },
  80: () => piernasSuelo(),
  81: () => plAlta((u) => ({ pi: { i: { m: [lerp(0.05, -0.32, u), lerp(-0.235, -0.75, u), lerp(-1, 0.62, u)], s: [lerp(0.04, -0.12, u), lerp(-0.235, -0.12 + 0.05, u), -1], pie: lerp(74, 40, u), polo: [0, -1, 0.4] }, d: { planta: [-0.09, -1.09], talon: 74, yaw: 0, polo: [0, -1, 0.2] } } })),
  82: () => deadbug(),
  83: () => pred({ mat: palancas([0.34, 0.86, 0.32]) }),
  84: () => curl({ g: "manc", ag: "neu", fx: -0.08, mat: baja(0.75, CU) }),
  85: () => fondoBanco(),
  86: () => triceps({ uno: 1, ag: "neu", de: 104, material: alta(0.5, E) }),
  87: () => anda({ br: { a: [0.2, -1, 0.0], f: [0.12, -1, 0.02], eje: [0, 0, 1], dedos: 1 }, material: [{ tipo: "mancuernas" }], cam: [40, 7] }),
  88: () => fonAsist(),
  89: () => press({ g: "smith", ancho: 0.21 }),
  90: () => flexion(),
  91: () => flexion({ manosY: 0.45, material: [{ tipo: "cajon", t: [1, 0.45, 0.4], p: [0, 0, 0.3] }] }),
  92: () => press({ g: "manc" }),
  93: () => remoPie({ material: goma(0.18, 1.12, 1.35), ancho: 0.17 }),
  94: () => curl({ g: "manc", gira: true }),
  95: () => gemelos({ sent: { br: ap([0.2, 0.66, 0.3], [-0.2, -0.1, 1], [0, -1, 0], { polo: [1, 0.2, -0.4] }) }, escalon: 0.08, material: [{ tipo: "rodillo", largo: 0.46, en: (m) => ({ p: m.pies.i.rodilla.clone().add(m.pies.d.rodilla).multiplyScalar(0.5).add(V(0, 0.115, -0.06)) }) }, { tipo: "enlace", n: 2, caja: 0.045, de: (m) => [-1, 1].map((s) => { const r = m.pies.i.rodilla; return [V(s * 0.27, r.y + 0.115, r.z - 0.06), V(s * 0.27, 0.1, 0.98)] }) }] }),
  96: () => lateralPl(),
  97: () => pallof(goma(1.35, 1.24, 0.1)),
  98: () => { const q = cuadrupedia(); return alterna((u) => ({ ...q, esp: { f: 0, l: 0, r: lerp(-14, 46, u) }, cab: { f: -8, r: 14 * u }, br: { i: B.nuca, d: dos(q.br).d } }), { material: [estera], cam: [30, 12], ciclo: 6.4 }) },
  99: () => ejercicio((t) => { const w = t * Math.PI * 4, r = 0.1 + 0.16 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2)); return { ...pie({ sep: 0.17 }), br: { a: [1, r * Math.sin(w), r * Math.cos(w)], f: [1, r * Math.sin(w), r * Math.cos(w)], en: "pecho", eje: [0, 0.1, 1], dedos: 0.1 } } }, { ciclo: 4, fin: 0.25, continuo: true, cam: [24, 7] }),
  100: () => conU((u) => { const x = lerp(12, 232, u); return { ...pie({ sep: 0.16 }), br: { a: [0.62, -C(x), S(x)], f: [0.62, -C(x), S(x)], en: "pecho", eje: [-1, 0, 0], dedos: 1 } } }, { ciclo: 5, cam: [48, 7], material: [{ tipo: "banda", puntos: (m) => [m.manos.d.g, m.manos.i.g] }] }),
  101: () => conU((u) => { const x = lerp(12, 232, u); return { ...pie({ sep: 0.16 }), br: { a: [0.62, -C(x), S(x)], f: [0.62, -C(x), S(x)], en: "pecho", eje: [-1, 0, 0], dedos: 1 } } }, { ciclo: 5, cam: [48, 7], material: [{ tipo: "enlace", r: 0.014, m: "madera", de: (m) => { const d = m.manos.i.g.clone().sub(m.manos.d.g).normalize(); return [[m.manos.d.g.clone().addScaledVector(d, -0.14), m.manos.i.g.clone().addScaledVector(d, 0.14)]] } }] }),
  102: () => abre({ en: "pie", de: 6, a: 84, codo: 6, y: 0, ag: "neu", cam: [28, 8], material: [manoAmano] }),
  103: () => rota({ material: goma(-1.2, 1.12, 0.15, { mano: "i" }) }),
  104: () => { const p = plancha({ h: 0.57, sep: 0.09 }); return escapular(p, hombros(p)[2]) },
  105: () => escapular(cuadrupedia(), 0.47),
  106: () => conU((u) => ({ pel: [0, 0.5, -0.03 - 0.1 * u], giro: { f: lerp(70, 88, u), l: 0, r: 0 }, esp: { f: lerp(22, -20, u), l: 0, r: 0 }, cab: { f: lerp(10, -6, u) }, pi: { t: [0.12, 0.085, -0.44], pie: 68, punta: 62, polo: [0, -1, 0.3] }, br: ap([0.12, 0.5, 0.86], [0, 0.1, 1], [-1, 0, 0], { polo: [0.3, -1, 0.2] }) }), { cam: [72, 9], ciclo: 5, material: [estera, { tipo: "cajon", t: [0.9, 0.44, 0.34], m: "tapiz", p: [0, 0, 0.78] }] }),
  107: () => remoPie({ ag: "pro", agarre: CU, altura: 1.62, ancho: 0.1, a: [0.24, 0.17, 0.17], polo: [1, 0.3, -0.4], cam: [48, 7] }),
  108: () => curl({ g: "manc", mat: pies2() }),
  109: () => conU((u) => ({ pel: [0, 0.83, lerp(-0.02, 0.13, u)], giro: { f: lerp(4, 9, u), l: 0, r: 0 }, esp: { ...cero }, pi: { i: { planta: [0.1, 0.26], yaw: 0, talon: 0 }, d: { planta: [-0.1, -0.36], yaw: 4, talon: lerp(18, 40, u) } }, br: ap([0.2, 1.26, 0.55], [0, 1, 0.1], [0, 0, 1], { polo: [0.6, -1, -0.2] }) }), { cam: [70, 7], material: [pared(0.6)] }),
  110: () => { const b = { pel: [0, 0.11, 0], giro: { f: -22, l: 0, r: 0 }, esp: { f: 8, l: 0, r: 0 }, br: ap([0.24, 0.05, -0.3], [0.2, 0, -1], [0, -1, 0], { polo: [0.4, 0.3, -1] }) }; const A = { ...b, esp: { f: 8, l: 0, r: 12 }, pi: { i: { m: [0.95, -0.05, 0.5], s: [-0.6, -0.02, 0.85], pie: 30, polo: [0, 1, 0] }, d: { m: [0.32, -0.02, 0.95], s: [-1, -0.03, 0.12], pie: 30, polo: [0, 1, 0] } } }, M = { ...b, pi: { m: [0.35, 0.72, 0.62], s: [0.06, -0.86, 0.5], pie: 0, polo: [0, 1, 0] } }; M.pi = dos(M.pi); const Z = espejo(A); Z.br = A.br; return sec([[0, A], [0.1, A], [0.27, M], [0.44, Z], [0.58, Z], [0.76, M], [0.94, A], [1, A]], { ciclo: 6, fin: 0.51, cam: [24, 16], material: [estera] }) },
  111: () => vaivenPierna("f"),
  112: () => vaivenPierna("l"),
  113: () => ejercicio((t) => { const u = claves(t, [[0, 0], [0.04, 0], [0.24, 1], [0.8, 1], [0.97, 0], [1, 0]]), x = claves(t, [[0, 0], [0.26, 0], [0.4, 1], [0.6, -1], [0.76, 0], [1, 0]]); const p = posSentadilla(u, { sep: 0.27, yaw: 24, prof: 1.18, tronco: 22 }); p.pel[0] = 0.11 * x; p.br = ag([0.07, lerp(1.14, 0.92, u), 0.49], { eje: [0, 1, 0], polo: [0.8, -1, -0.2] }); return p }, { ciclo: 7, fin: 0.25, cam: [42, 8], material: [poste(0, 0.53, 1.7)] }),
  114: () => pasoBanda("diag"),
  115: () => pasoBanda("lat"),
  116: () => conU((u) => ({ hombros: [0, lerp(0.34, 0.27, u), -0.42], giro: { f: lerp(-74, -82, u), l: 0, r: 0 }, esp: { f: lerp(8, -26, u), l: 0, r: 0 }, cab: { f: 4 }, pi: { planta: [0.14, 0.46], yaw: 4, talon: 0 }, br: B.nuca }), { cam: [66, 10], ciclo: 5, material: [estera, { tipo: "foam", p: [0, 0.075, -0.33] }] }),
  117: () => triceps({ ag: "neu", de: 104, material: goma(0.1, 2.05, 0.45) }),
  118: () => est({ ...pie({ sep: 0.13 }), pi: { i: { planta: [0.13, -0.1], yaw: 4 }, d: { planta: [-0.13, 0.12], yaw: 4 } }, pel: [0, 0.955, 0], giro: { f: 0, l: 0, r: 6 }, br: { i: { a: [1, 0.05, 0.12], f: [0.02, 1, 0.02], en: "mundo", eje: [-1, 0, 0], dedos: 0.05 }, d: B.cuelga && { a: [-0.17, -1, 0], f: [-0.09, -1, 0.16], eje: [0.35, 0, 1], dedos: 0.35 } } }, { giro: { f: 3, l: 0, r: -26 }, pel: [0, 0.95, 0.07] }, { cam: [30, 7], material: [poste(0.49, 0.1, 2)] }),
  119: () => est({ ...pie(), br: ag([0.13, 1.16, 0.5], { eje: [0, 1, 0], polo: [0.8, -1, 0] }) }, { ...inclinado(82, { s: 4, k: 0.42, sep: 0.15 }), esp: { f: -8, l: 0, r: 0 }, cab: { f: 0 }, br: ag([0.13, 1.04, 0.5], { eje: [0, 1, 0], polo: [0.8, -1, 0] }) }, { cam: [70, 7], material: [poste(0, 0.56, 1.6)] }),
  120: () => estTriceps(),
  121: () => estCruzado(),
  122: () => estCuad(),
  123: () => est({ ...pie(), pel: [0, 0.955, 0], pi: { i: { t: [0.1, 0.4, 0.66], pie: -26, yaw: 0, polo: [0, 1, 0] }, d: { planta: [-0.1, 0], yaw: 6 } }, br: B.cintura }, { ...inclinado(44, { s: 0, k: 0.28 }), pel: [0, 0.93, -0.06], cab: { f: -14 }, pi: { i: { t: [0.1, 0.4, 0.66], pie: -26, yaw: 0, polo: [0, 1, 0] }, d: { planta: [-0.1, 0], yaw: 6 } }, br: B.cintura }, { cam: [72, 7], material: [{ tipo: "cajon", t: [0.5, 0.3, 0.4], p: [0.05, 0, 0.74] }] }),
  124: () => gluteoFig4(),
  125: () => gemPared(),
  126: () => abdominal({ sube: 0.78 }),
  127: () => conU((u) => ({ hombros: undefined, pel: [0.05, 0.9, 0], giro: { f: 0, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, ...(() => { const l = lerp(66, 26, u); return { giro: { f: 0, l: 40, r: 0 }, esp: { f: 0, l: l - 40, r: 0 } } })(), pi: { i: { m: [-0.62, -0.78, 0.05], s: [-0.62, -0.78, 0], pie: 0, polo: [0, 0, 1] }, d: { m: [-0.62, -0.78, -0.1], s: [-0.62, -0.78, -0.05], pie: 0, polo: [0, 0, 1] } }, br: B.nuca }), { cam: [12, 7], material: [{ tipo: "fijo", piezas: (k) => { const p = k.colchon(0.32, 0.09, 0.32); p.position.set(0.12, 0.71, 0); p.rotation.z = 0.9; return [p, k.perfil([0.14, 0, 0], [0.12, 0.66, 0], 0.08), k.perfil([-0.72, 0.05, 0], [0.3, 0.05, 0], 0.08), k.en(k.caja(0.08, 0.05, 0.6), 0.3, 0.03, 0), k.en(k.caja(0.08, 0.05, 0.6), -0.72, 0.03, 0), k.en(k.caja(0.34, 0.04, 0.44, "goma"), -0.62, 0.1, 0)] } }] }),
  128: () => piernasSuelo({ bici: 1, manos: "nuca" }),
  129: () => { const q = cuadrupedia(); return est({ ...q, br: { i: { a: [0.2, -0.6, -0.6], f: [0.1, -0.7, -0.7], eje: [0, 0.2, 1], en: "mundo", dedos: 0.5 }, d: dos(q.br).d }, pi: { i: { m: [0.05, -1, 0.05], s: [0.02, 0.1, -1], pie: 30, polo: [0, -1, 0.3] }, d: dos(q.pi).d } }, { br: { i: { a: [0.2, 0.0, -1], f: [-0.05, 0.12, -1], eje: [-0.6, 0.4, 0], en: "mundo", dedos: 0.8 }, d: dos(q.br).d }, pi: { i: { m: [0.05, -0.55, -0.85], s: [0.02, 0.97, 0.0], pie: 20, polo: [0, -1, 0.3] }, d: dos(q.pi).d } }, { material: [estera], cam: [66, 10] }) },
  130: () => jalon({ alt: 1, agarre: E, dos: 0.3, ancho: 0.3 }),
  131: () => ejercicio((t) => { const w = t * Math.PI * 4; return { ...sentado(), pi: { i: { m: [0.05, 0.12, 1], s: [0.02, -0.35, 1], pie: 14 * Math.sin(w), punta: 0, yaw: 16 * Math.cos(w), polo: [0, 1, 0] }, d: { planta: [-0.17, 0.42], yaw: 6 } }, br: ap([0.21, 0.5, 0.02], [0.1, -0.2, 1], [0, -1, 0], { polo: [0.7, 0.2, -1] }) } }, { ciclo: 4, fin: 0.12, continuo: true, cam: [58, 9], material: [banco(0, { z: 0.02, union: 0.12 })] }),
  132: () => arquero(),
  133: () => flexion({ ancho: 0.5, baja: 0.4, alt: 1, h: [0.6, 0, 0.8], mueve: (p, u, t, k) => { p.pel[0] = 0.24 * u; p.pel = [...p.pel]; return p } }),
  134: () => eslingas(1),
  135: () => eslingas(0),
  136: () => tocaPies(),
  137: () => abdominal({ sube: 1, piernas: LARGAS, brazosU: (u) => ({ a: [0.12, 1, lerp(0.15, 0.25, u)], f: [0.05, 1, 0.2], en: "pecho", eje: [-0.2, 0, -1], dedos: 0.1 }), extra: [] }),
  138: () => fonAsist(),
  139: () => piernasColgado({ a: 105, rodA: 112, cad: 20, apoyo: "codos" }),
  140: () => piernasColgado({ a: 105, rodA: 112, cad: 26 }),
  141: () => est({ ...supinoSuelo({ rod: 0 }), pi: { i: { ...pm(60, 4), pie: 30 }, d: dos(LARGAS).d }, br: B.suelo }, { pi: { i: { ...pm(78, 0), pie: -18 }, d: dos(LARGAS).d } }, { material: [estera], cam: [68, 10] }),
  142: () => gluteoFig4(),
  143: () => gluteoFig4(),
  144: () => A.piernasAlLado(),
  145: () => piernasSuelo({ de: 88, a: 10, ciclo: 3.2 }),
  146: () => giroRuso({ brazosO: manosBalon([0, -0.14, 0.33]), material: [{ tipo: "balon", r: 0.115, m: "goma", en: cen }] }),
  147: () => domAsist({ ag: "neu", ancho: 0.14 }),
  148: () => aprox(conU((u) => { const x = lerp(4, 100, u); return { ...bocaAbajo(), pi: { m: [0.06, -0.02, -1], s: [0.04, S(x), -C(x)], pie: 16, polo: [0, -1, 0] }, br: ap([0.12, 0.05, 0.66], [-0.9, 0, 0.3], [0, -1, 0], { polo: [1, 0.2, 0.2] }) } }, { material: [estera, { tipo: "banda", puntos: (m) => { const p = m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5); return [V(0, 0.12, -1.75), p] } }], cam: [68, 10] }), "con banda en lugar de compañero"),
  149: () => cuadCama(),
  150: () => cuadCama(),
  151: () => { const b = base("sentadoBalon"); return est({ ...b.p, br: { w: [0.24, -0.02, 0.44], en: "pecho", h: [-0.2, 0.2, 1], p: [-1, 0, 0], polo: [0.8, -0.8, 0], dedos: 0.05 } }, { br: { w: [0.25, -0.1, 0.24], en: "pecho", h: [-0.1, 0.2, 1], p: [-1, 0, 0], polo: [1, -0.4, -0.3], dedos: 0.05 }, esp: { f: -8, l: 0, r: 0 } }, { cam: b.cam, material: [...b.m, { tipo: "balon", r: 0.2, en: cen }] }) },
  152: () => abdominal({ sube: 1, manos: B.frente, extra: [{ tipo: "fijo", piezas: (k) => [k.tubo([-0.3, 0.13, 0.49], [0.3, 0.13, 0.49], 0.045, "goma"), k.en(k.caja(0.06, 0.1, 0.1), -0.3, 0.06, 0.49), k.en(k.caja(0.06, 0.1, 0.1), 0.3, 0.06, 0.49)] }] }),
  153: () => domAsist({ ag: "sup", ancho: 0.2 }),
  154: () => domAsist(),
  155: () => triceps({ al: 170, de: 122, a: 8, ax: -0.02, fx: -0.2, ag: "neu", cam: [60, 6], material: [{ tipo: "enlace", n: 1, r: 0.017, m: "toalla", de: (m) => [[cen(m).add(V(0, 0.05, 0)), cen(m).add(V(0, -0.34, -0.03))]] }] }),
  156: () => fonAsist({ ancho: 0.25, f: 4 }),
  157: () => fonAsist({ ancho: 0.36, f: 24 }),
  158: () => extBalon(B.nuca),
  159: () => mantiene({ hombros: [0, 1.93, 0.33], giro: { f: 88, l: 0, r: 0 }, esp: { f: -4, l: 0, r: 0 }, cab: { f: -10 }, pi: { m: [0.03, 0.02, -1], s: [0.02, 0.02, -1], pie: 52, polo: [0, -1, 0] }, br: { g: [0.24, 2.35, 0], eje: [-1, 0, 0], polo: [0.3, 0.2, -1], poloEn: "mundo", dedos: 1 } }, { cam: [58, 0], material: [{ tipo: "dominadas" }] }),
  160: () => estPalmas(),
  161: () => salto(-1),
  162: () => ejercicio((t) => { const s = Math.sin(t * Math.PI * 2); return { ...pie({ sep: 0.2, y: 1.03 }), pel: [0.02 * s, 1.03, 0], giro: { f: 4, l: 0, r: 0 }, esp: { f: 0, l: -5 * s, r: 0 }, pi: { i: { planta: [0.2, 0], y: 0.13 - 0.035 * s, yaw: 6 }, d: { planta: [-0.2, 0], y: 0.13 + 0.035 * s, yaw: 6 } }, br: { i: { a: [1, -0.25 + 0.2 * s, 0.25], f: [1, -0.1 + 0.2 * s, 0.35], eje: [0, 0.2, 1], dedos: 0.1 }, d: { a: [-1, -0.25 - 0.2 * s, 0.25], f: [-1, -0.1 - 0.2 * s, 0.35], eje: [0, 0.2, 1], dedos: 0.1 } } } }, { ciclo: 3.2, fin: 0.12, continuo: true, cam: [22, 7], material: [{ tipo: "foam", p: [0, 0.055, 0], largo: 0.3, en: undefined }, { tipo: "plataforma", t: [0.72, 0.025, 0.34], m: "madera", en: (m) => { const a = m.pies.i.t, b = m.pies.d.t; return { p: a.clone().add(b).multiplyScalar(0.5).add(V(0, -0.112, 0.05)), n: V(-(a.y - b.y), a.x - b.x, 0) } } }].map((x) => (x.tipo === "foam" ? { tipo: "fijo", piezas: (k) => { const c = k.cil(0.055, 0.34, "goma"); c.rotation.x = Math.PI / 2; c.position.set(0, 0.055, 0.05); return [c] } } : x)) }),
  163: () => curl({ g: "manc", alt: 1, mat: pies2() }),
  164: () => alterna((u) => ({ pel: [0, 0.115, 0], giro: { f: lerp(-90, -62, u), l: 0, r: 0 }, esp: { f: 34 * u, l: 0, r: 10 * u }, cab: { f: 8 }, pi: { i: { ...pm(lerp(2, 72, u), 0), pie: 24 }, d: dos({ ...pm(4, 0), pie: 24 }).d }, br: { a: [0.05, 1, lerp(0.05, 1.5, u)], f: [0.02, 1, lerp(0.05, 1.6, u)], en: "pecho", eje: [-1, 0, 0], dedos: 1 } }), { material: [estera, manoAmano], cam: [68, 10] }),
  165: () => dominada({ rod: 0, piernas: { m: [0.06, -1, 0.1], s: [0.02, -1, -0.05], pie: 20, polo: [0, 0, 1] }, extra: [{ tipo: "banda", tramos: 2, puntos: (m) => { const p = m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5).add(V(0, -0.1, 0.07)); return [[p, V(0.03, 2.35, 0)], [p, V(-0.03, 2.35, 0)]] } }] }),
  166: () => mas(rodada(), banda([0.16, 1.7, -1.1])),
  167: () => press({ g: "manc", mat: [{ tipo: "banda", tramos: 2, puntos: (m) => ["i", "d"].map((k) => [V(k === "i" ? 0.16 : -0.16, 0.36, -0.42), m.manos[k].g]) }] }),
  168: () => con(balanceo({ alto: 8, material: [{ tipo: "banda", tramos: 2, poste: [0, 0.3, -1.5], puntos: (m) => ["i", "d"].map((k) => [V(0, 0.3, -1.5), m.manos[k].g]) }], cam: [72, 7], ciclo: 3.4 }), {}),
  169: () => mas(piernasSuelo({ bici: 1, manos: "nuca" }), { tipo: "banda", puntos: (m) => { const f = (k) => m.pies[k].t.clone().addScaledVector(m.pies[k].pierna, 0.1); return [f("d"), f("i")] } }),
  170: () => jalon({ ag: "neu", ancho: 0.12, material: goma(0.06, 2.15, 0.3) }),
  171: () => mas(flexion({ ancho: 0.17, codosPeg: 1 }), bandaEspalda()),
  172: () => concentra({ mat: [banda("pies", { mano: "i" })] }),
  173: () => jalon({ ag: "neu", ancho: 0.12, f: -4, material: goma(0.06, 2.15, 0.3) }),
  174: () => jalon({ ag: "sup", ancho: 0.2, f: -4, material: goma(0.14, 2.15, 0.3) }),
  175: () => eleva({ plano: 45, a: 92, eje: [-0.7, 0.2, 0.7], material: pies2() }),
  176: () => eleva({ plano: 0, ag: "pro", a: 92, material: pies2() }),
  177: () => mas(puente(), miniRod),
  178: () => pallof(goma(1.35, 1.24, 0.1)),
  179: () => navaja({ banda: 1 }),
  180: () => jalon({ en: "rodillas", uno: 1, ag: "neu", ancho: 0.2, material: goma(0.2, 2.15, 0.45, { mano: "i" }) }),
  181: () => crunchPolea({ alt: 1, giro: 32, material: goma(0.06, 2.05, 0.4) }),
  182: () => mas(conU((u) => { const x = lerp(4, 40, u); return { ...supinoSuelo(), pi: { m: [S(x), 0.92 * C(x), 0.35], s: [-S(x) * 0.3, -0.25, 1], pie: 0, polo: [0, 1, 0] }, br: B.suelo } }, { material: [estera], cam: [28, 24], ciclo: 3.6 }), { tipo: "banda", puntos: (m) => [m.pies.d.t.clone().add(V(0, 0, 0.07)), m.pies.i.t.clone().add(V(0, 0, 0.07))] }),
  183: () => mas(piernasSuelo({ de: 6, a: 78 }), { tipo: "banda", tramos: 2, puntos: (m) => ["i", "d"].map((k) => [m.pies[k].t, V(0, 0.1, 1.75)]) }),
  184: () => curl({ g: "manc", uno: 1, al: 176, sube: 0, de: 4, a: 118, ax: 0.05, fx: -0.02, ag: [0, 0.2, -1], mat: [banda("pies", { mano: "i" })] }),
  185: () => mas(zancada({ brazosU: () => lado({ a: [0.15, -1, 0.05], f: [0.1, -0.1, 1], eje: [0, 1, 0], dedos: 1 }, B.cintura) }), banda("pies", { mano: "i" })),
  186: () => remo({ uno: 1, f: 34, ancho: 0.18, de: [0.2, -0.2, 0.52], a: [0.2, -0.24, 0.14], material: goma(0.18, 0.75, 1.35, { mano: "i" }) }),
  187: () => press({ g: "manc", uno: 1, sobre: "paso", dir: 0, arriba: false, ancho: 0.24, esp: (x) => ({ r: lerp(-24, 16, x) }), mat: goma(0.3, 1.35, -1.2, { mano: "i" }), cam: [40, 7] }),
  188: () => remoSentado({ uno: 1, ancho: 0.19, espT: (u) => ({ r: lerp(-16, 22, u) }), material: goma(0.1, 0.72, 1.6, { mano: "i" }) }),
  189: () => mas(con(balanceo({ alto: 6, material: [], cam: [72, 7], ciclo: 3.6 }), {}), { tipo: "banda", tramos: 2, poste: [0, 0.35, -1.5], puntos: (m) => ["i", "d"].map((k) => [V(0, 0.35, -1.5), m.manos[k].g]) }),
  190: () => abdominal({ sube: 1, manos: { a: [0.02, 0.35, 1], f: [0, 0.35, 1], en: "pecho", eje: [-1, 0, 0], dedos: 1 }, extra: situpBanda }),
  191: () => abre({ en: "pie", de: 4, a: 86, codo: 6, y: 0, cam: [28, 8], material: goma(0.06, 1.42, 1.3) }),
  192: () => muneca({ ag: "pro", material: pies2() }),
  193: () => abduccion({ banda: miniRod, cierra: 0 }),
  194: () => rotacionSuelo([{ tipo: "banda", tramos: 2, puntos: (m) => ["i", "d"].map((k) => [V(k === "i" ? 0.12 : -0.12, 0.12, -0.16), m.manos[k].g]) }]),
  195: () => press({ g: "manc", sobre: "pie", arriba: false, ancho: 0.3, mat: pies2() }),
  196: () => encoge({ g: "manc", ag: "neu", material: pies2() }),
  197: () => conU((u) => { const x = lerp(140, 6, u); return { ...pie(), br: { a: [1, 0, 0.05], f: [C(x), 0, S(x)], en: "pecho", eje: [0, 1, 0], dedos: 1 } } }, { cam: [24, 9], material: [manoAmano] }),
  198: () => gemelos({ una: 1, apoyo: ag([0.24, 1.0, 0.16], { eje: [0, 0, 1] }), material: pies2({ unPie: "i" }) }),
  199: () => gemelos({ una: 1, apoyo: { i: ag([0.24, 1.0, 0.16], { eje: [0, 0, 1] }), d: ag([-0.42, 1.08, 0.2], { eje: [0, 1, 0], polo: [-0.6, -1, -0.4] }) }, material: [poste(-0.46, 0.2, 1.3), banda("pies", { mano: "i", unPie: "i" })] }),
  200: () => zancada({ brazosU: () => ({ a: [0.15, -1, 0.05], f: [0.05, 0.75, 0.6], eje: [-1, 0, 0], dedos: 1, en: "mundo" }), extra: [{ tipo: "banda", tramos: 2, puntos: (m) => ["i", "d"].map((k) => [m.pies.i.t.clone().add(V(0, -0.085, 0.07)), m.manos[k].g]) }] }),
  201: () => sentadilla({ c: "libre", brazosU: () => ({ g: [0.24, 0.03, 0.17], en: "pecho", eje: [-1, 0, 0], polo: [0.5, -1, 0.3], dedos: 1 }), extra: pies2() }),
  202: () => sentRemo({ material: goma(0.12, 1.1, 1.6) }),
  203: () => crunchPolea({ en: "pie", material: goma(0.06, 2.15, -0.5), detras: 1 }),
  204: () => remo({ f: 50, ag: "neu", codos: 1, ancho: 0.24, material: pies2() }),
  205: () => crunchPolea({ en: "pie", alt: 1, giro: 30, material: goma(0.06, 2.15, -0.5), detras: 1 }),
  206: () => subida({ c: "libre", brazosU: () => ({ g: [0.24, 0.03, 0.17], en: "pecho", eje: [-1, 0, 0], polo: [0.5, -1, 0.3], dedos: 1 }), extra: pies2({ unPie: "i" }) }),
  207: () => bandaPM("rumano"),
  208: () => bandaPM("rumano"),
  209: () => bandaPM("rigido"),
  210: () => press({ g: "manc", sobre: "pie", arriba: false, alt: 1, ancho: 0.28, esp: (x) => ({ r: lerp(-24, 0, x) }), mat: pies2() }),
  211: () => gemelos({ apoyo: ag([0.24, 1.0, 0.16], { eje: [0, 0, 1] }), material: pies2() }),
  212: () => jalon({ ag: "sup", ancho: 0.2, material: goma(0.14, 2.15, 0.3) }),
  213: () => navaja({ banda: 1, ambas: 1 }),
  214: () => pallof(goma(1.35, 1.24, 0.1), { vertical: 1 }),
  215: () => muneca({ material: pies2() }),
  216: () => eleva({ plano: 36, a: 152, c: 4, eje: [-0.3, 0.2, -1], material: [manoAmano] }),
  217: () => aprox(curl({ alt: 1, g: "manc", mat: [{ tipo: "barra", corta: 1, mano: "i" }, { tipo: "barra", corta: 1, mano: "d" }] }), "con una barra corta por mano"),
  218: () => sentBanco("frontal"),
  219: () => press(),
  220: () => sentBanco("espalda"),
  221: () => pullover({ codo: 72 }),
  222: () => remo(),
  223: () => curl({ extra: [blaster] }),
  224: () => cargada({ final: "press" }),
  225: () => sentadilla({ c: "frontal" }),
  226: () => press({ ancho: 0.2 }),
  227: () => curl(),
  228: () => pesoMuerto(),
  229: () => press({ inc: -20 }),
  230: () => pullover({ codo: 72, inc: -20 }),
  231: () => { const b = base("banco", { inc: -20 }); const E1 = (u) => press({ inc: -20, ancho: 0.2 }).pose; return combi(press({ inc: -20, ancho: 0.2 }), triceps({ en: "banco", inc: -20, al: 92, de: 6, a: 112, g: "barra", ax: 0, fx: 0 })) },
  232: () => pullover({ inc: -20 }),
  233: () => press({ inc: -20, ancho: 0.48 }),
  234: () => pullover({ inc: -20, ancho: 0.4 }),
  235: () => arrastre({ g: "barra" }),
  236: () => gemelos({ c: "espalda" }),
  237: () => sentadilla({ c: "cruzada" }),
  238: () => eleva({ plano: 0, ag: "pro", a: 92, g: "barra" }),
  239: () => A.frontalYPullover(),
  240: () => sentadilla({ prof: 1.12 }),
  241: () => con(sentadilla({ prof: 1.12 }), { cam: [146, 8] }),
  242: () => con(sentadilla({ prof: 1.12 }), { cam: [84, 6] }),
  243: () => sentadilla({ c: "zercher", prof: 1.1 }),
  244: () => puente({ c: "barra" }),
  245: () => puente({ c: "barra", pies: 0.42 }),
  246: () => buenosDias(),
  247: () => press({ ancho: 0.42, abajo: [0.42, 0.05, 0.165], polo: [1, 0.05, -0.6] }),
  248: () => pesoMuerto({ tras: 1, ancho: 0.27, y0: 0.24 }),
  249: () => sentadilla(),
  250: () => press({ inc: 32 }),
  251: () => press({ inc: 32, ancho: 0.2 }),
  252: () => press({ inc: 32, ag: "sup", ancho: 0.27 }),
  253: () => remo({ en: "prono" }),
  254: () => jefferson(),
  255: () => press({ ancho: 0.2, abajo: [0.2, 0.0, 0.2], polo: [0.4, -0.7, 0.6] }),
  256: () => sentadilla({ salto: 0.2, prof: 0.6 }),
  257: () => lateral({ c: "espalda" }),
  258: () => sentadilla({ tronco: 46 }),
  259: () => zancada({ c: "espalda", modo: "adelante" }),
  260: () => triceps({ en: "banco", al: 112, de: 108, a: 8, g: "barra", ax: 0, fx: 0 }),
  261: () => press({ ancho: 0.2 }),
  262: () => triceps({ en: "banco", al: 94, de: 104, a: 6, g: "barra", ax: -0.04, fx: -0.04 }),
  263: () => triceps({ en: "banco", al: 94, de: 104, a: 6, g: "barra", ax: 0, fx: 0 }),
  264: () => puente({ alto: 0.42, c: "barra" }),
  265: () => pred({ g: "barra" }),
  266: () => triceps({ en: "banco", al: 94, de: 104, a: 6, g: "barra", ax: 0, fx: 0 }),
  267: () => triceps({ en: "banco", al: 90, de: 112, a: 6, g: "barra", ax: 0, fx: 0 }),
  268: () => sentadilla({ sep: 0.09, yaw: 6 }),
  269: () => remo({ uno: 1, g: "barra", ag: "neu", ancho: 0.2, a: [0.24, -0.26, 0.08], cargaO: { mano: "i", largo: 1.7, discos: [0.17] } }),
  270: () => press({ uno: 1, sobre: "suelo", ag: "neu", ancho: 0.32, cargaO: { mano: "i", largo: 1.7, discos: [0.17] } }),
  271: () => pesoMuerto({ uno: 1, lado: 1, ag: "neu", cargaO: { mano: "i", largo: 1.9 }, y0: 0.29 }),
  272: () => unaMano(),
  273: () => pistola({ c: "espalda", atras: 1, prof: 0.7 }),
  274: () => sentadilla({ c: "cabeza" }),
  275: () => muneca({ ag: "pro" }),
  276: () => muneca({}),
  277: () => remo({ f: 84, ancho: 0.32, a: [0.32, -0.2, 0.16] }),
  278: () => press({ arriba: false, prof: 0.75, extra: [{ tipo: "rack", z: -0.42, y: 0.72, alto: 1.35 }] }),
  279: () => pred({ g: "barra" }),
  280: () => abdominal({ sube: 0.9, manos: { g: [0.3, -0.06, 0.2], en: "pecho", eje: [-1, 0, 0], polo: [0.8, -1, 0], dedos: 1 }, extra: [{ tipo: "barra", discos: [0.12] }] }),
  281: () => curl({ en: "prono", inc: 45, g: "barra", al: 45, sube: 6, a: 120 }),
  282: () => pullover({}),
  283: () => pullover({ ancho: 0.3 }),
  284: () => pesoMuerto({ tipo: "alto", extra: [{ tipo: "rack", z: 0.02, y: 0.44, alto: 1.2 }] }),
  285: () => remo({ codos: 1, ancho: 0.34, f: 68 }),
  286: () => remo({ codos: 1, ancho: 0.34 }),
  287: () => zancada({ c: "espalda", modo: "atras" }),
  288: () => muneca({ ag: "pro" }),
  289: () => press({ ag: "sup", ancho: 0.2 }),
  290: () => curl({ ag: "pro" }),
  291: () => remo({ ag: "sup", ancho: 0.24 }),
  292: () => press({ inc: -20, ag: "sup", ancho: 0.28 }),
  293: () => press({ inc: 32, ag: "sup", ancho: 0.28 }),
  294: () => remo({ en: "prono", ag: "sup", ancho: 0.24 }),
  295: () => triceps({ en: "banco", al: 92, de: 108, a: 6, g: "barra", ag: "sup", ax: 0, fx: 0 }),
  296: () => pred({ g: "barra", agr: "pro" }),
  297: () => muneca({ ag: "pro" }),
  298: () => rodada({ g: "barra", y: 0.21 }),
  299: () => rodada({ g: "barra", y: 0.21 }),
  300: () => press({ sobre: "respaldo", tras: 1, arriba: false, ancho: 0.42 }),
  301: () => bradford("respaldo"),
  302: () => gemBarra(),
  303: () => gemBarra(),
  304: () => triceps({ en: "sentado", al: 170, de: 118, a: 8, g: "barra", ax: -0.02, fx: -0.05, cam: [56, 6] }),
  305: () => concentra({ dos: 1, mat: [{ tipo: "barra", corta: 1 }] }),
  306: () => buenosDias({ sent: 1 }),
  307: () => press({ sobre: "respaldo", arriba: false, ancho: 0.33 }),
  308: () => triceps({ en: "sentado", al: 170, de: 118, a: 8, g: "barra", ax: 0, fx: 0, cam: [56, 6] }),
  309: () => rotacion({ en: "sentado", br: llevar("espalda").br, material: [{ tipo: "barra", discos: [] }] }),
  310: () => encoge(),
  311: () => lateralT({ br: llevar("espalda").br, material: [{ tipo: "barra", discos: [0.13] }], amp: 24 }),
  312: () => lateral({ c: "espalda", prof: 0.8, yaw: 24 }),
  313: () => lateral({ c: "espalda", prof: 1, yaw: 24 }),
  314: () => pesoMuerto({ tipo: "rumano", una: 1 }),
  315: () => zancada({ c: "espalda", modo: "bulgara" }),
  316: () => pataSentado({ extra: [{ tipo: "barra", discos: [0.13] }], br: ag([0.3, 0.68, 0.3], { polo: [0.8, 0.2, -1] }) }),
  317: () => pataSentado({ extra: [{ tipo: "barra", discos: [0.13] }], br: ag([0.3, 0.68, 0.3], { polo: [0.8, 0.2, -1] }) }),
  318: () => esquiador(),
  319: () => con(sentadilla(), { ciclo: 2.1 }),
  320: () => zancada({ c: "espalda" }),
  321: () => conU((u) => ({ ...rodillas(), pel: [0, lerp(0.49, 0.26, u), lerp(0, -0.3, u)], giro: { f: lerp(2, 30, u), l: 0, r: 0 }, cab: { f: -10 * u }, br: llevar("espalda").br }), { cam: [56, 8], material: [estera, { tipo: "barra" }] }),
  322: () => saltoZancada(),
  323: () => rodada({ g: "barra", dePie: 1, y: 0.21 }),
  324: () => muneca({ dePie: "tras" }),
  325: () => bradford("pie"),
  326: () => gemelos({ c: "espalda", escalon: 0.1 }),
  327: () => curl({ ax: 0.0, fx: -0.04 }),
  328: () => press({ sobre: "pie", arriba: false, ancho: 0.23 }),
  329: () => concentra({ dePie: 1, mat: [{ tipo: "barra", mano: "i", corta: 1 }] }),
  330: () => eleva({ plano: 0, ag: "pro", a: 172, g: "barra", c: 6 }),
  331: () => gemelos({ c: "espalda" }),
  332: () => triceps({ al: 170, de: 118, a: 8, g: "barra", ax: 0, fx: 0, cam: [56, 6] }),
  333: () => curl({ ag: "pro" }),
  334: () => balanceaPies(),
  335: () => rotacion({ br: llevar("espalda").br, material: [{ tipo: "barra", discos: [] }] }),
  336: () => curl({ ax: 0.26, fx: 0.3 }),
  337: () => press({ sobre: "pie", arriba: false, ancho: 0.44 }),
  338: () => curl({ ax: 0.26, fx: 0.3 }),
  339: () => subida({ c: "espalda" }),
  340: () => buenosDias({ rod: 2, f: 72 }),
  341: () => pesoMuerto({ tipo: "rigido" }),
  342: () => pesoMuerto({ tipo: "sumo" }),
  343: () => impulso({ sent: 1 }),
  344: () => menton({ ancho: 0.2 }),
  345: () => menton({ ancho: 0.22 }),
  346: () => press({ ancho: 0.48 }),
  347: () => press({ ancho: 0.44, ag: "sup" }),
  348: () => sentadilla({ sep: 0.34, yaw: 30 }),
  349: () => menton({ ancho: 0.33 }),
  350: () => muneca({}),
  351: () => muneca({}),
  352: () => sentadilla({ c: "zercher" }),
  353: () => est({ ...pie({ sep: 0.09 }), br: B.cuelga }, { ...inclinado(118, { s: 0, sep: 0.09, k: 0.2 }), esp: { f: 26, l: 0, r: 0 }, cab: { f: 8 }, br: ap([0.1, 0.2, 0.17], [0, -1, 0.3], [0, -0.3, -1], { polo: [0.5, 0.2, 1] }) }, { cam: [76, 7] }),
}

/* ---------- movimientos sueltos de este tramo ---------- */
export function pasoBanda(dir) {
  return ejercicio((t) => {
    // Un ciclo: abre, junta, abre hacia el otro lado y junta.
    const L = dir === "lat"
    const xi = claves(t, [[0, 0], [0.04, 0], [0.18, 1], [0.5, 1], [0.54, 1], [0.8, 1], [0.94, 0], [1, 0]]), xd = claves(t, [[0, 0], [0.22, 0], [0.38, 1], [0.56, 1], [0.72, 0], [1, 0]])
    const hi = Math.max(0, Math.sin(Math.PI * lim((t - 0.04) / 0.14))) + Math.max(0, Math.sin(Math.PI * lim((t - 0.8) / 0.14))), hd = Math.max(0, Math.sin(Math.PI * lim((t - 0.22) / 0.16))) + Math.max(0, Math.sin(Math.PI * lim((t - 0.56) / 0.16)))
    const a = 0.17, k = 0.24, pi = L ? { i: { planta: [a - 0.12 + k * xi, 0], y: 0.05 * hi, yaw: 4, talon: 0 }, d: { planta: [-a - 0.12 + k * xd, 0], y: 0.05 * hd, yaw: 4, talon: 0 } } : { i: { planta: [a + 0.05 * xi, -0.12 + 0.3 * xi], y: 0.05 * hi, yaw: 6, talon: 0 }, d: { planta: [-a - 0.05 * xd, -0.12 + 0.3 * xd], y: 0.05 * hd, yaw: 6, talon: 0 } }
    const cx = L ? -0.12 + (k * (xi + xd)) / 2 : 0, cz = L ? 0 : -0.12 + 0.15 * (xi + xd)
    const b = inclinado(24, { s: 18, k: 0.5 })
    return { ...b, pel: [cx, 0.84, b.pel[2] + cz], pi, br: { a: [0.2, -0.8, 0.5], f: [-0.5, 0.5, 0.7], en: "pecho", eje: [-0.3, 0.8, -0.3], dedos: 0.5 } }
  }, { ciclo: 3.6, fin: 0.23, continuo: true, cam: dir === "lat" ? [18, 7] : [40, 8], material: [miniRod] })
}
export const estTriceps = (sent) => est({ ...pie(), br: { i: { a: [0.12, 1, 0.12], f: [-0.1, 1, 0.05], en: "pecho", eje: [-1, 0, 0], dedos: 0.1 }, d: { a: [-0.3, 1, 0.25], f: [0.9, 0.62, -0.2], en: "pecho", eje: [0, 1, 0.2], dedos: 0.4 } } }, { esp: { f: 0, l: -5, r: 0 }, br: { i: { a: [-0.02, 1, -0.06], f: [-0.32, -1, -0.38], en: "pecho", eje: [-1, 0.2, 0.2], dedos: 0.1 }, d: { a: [-0.42, 1, 0.05], f: [0.98, 0.18, -0.12], en: "pecho", eje: [0, 1, 0.2], dedos: 0.6 } } }, { cam: [150, 7] })
export const estCruzado = () => est({ ...pie(), br: { i: { a: [0.5, 0, 0.9], f: [0.3, 0.02, 1], en: "pecho", eje: [0, 1, 0], dedos: 0.1 }, d: { a: [-0.35, -0.7, 0.7], f: [0.55, 0.75, 0.6], en: "pecho", eje: [-0.4, 0.6, 0.4], dedos: 0.3 } } }, { esp: { f: 0, l: 0, r: -4 }, br: { i: { a: [-0.62, -0.02, 0.8], f: [-1, 0.02, 0.22], en: "pecho", eje: [0, 1, 0], dedos: 0.1 }, d: { a: [-0.2, -0.72, 0.75], f: [0.42, 0.95, 0.05], en: "pecho", eje: [-0.2, 0.2, 1], dedos: 0.4 } } }, { cam: [24, 7] })
export const estCuad = ({ apoyo = true, cuerda } = {}) => est({ ...pie({ x: -0.02 }), pi: { i: { m: [0.03, -1, 0.02], s: [0.02, -1, -0.35], pie: 20 }, d: { planta: [-0.08, 0], yaw: 4 } }, br: { i: { a: [0.2, -1, -0.12], f: [0.1, -1, -0.1], eje: [0, 0, 1], dedos: 0.4 }, d: apoyo ? ag([-0.36, 1.12, 0.28], { eje: [0, 1, 0], polo: [-0.6, -1, -0.3] }) : { a: [-1, -0.2, 0.2], f: [-1, 0, 0.3], eje: [0, 0, 1], dedos: 0.1 } } }, { pi: { i: { m: [0.03, -1, -0.12], s: [0.03, 0.86, -0.42], pie: 30 }, d: { planta: [-0.08, 0], yaw: 4 } }, br: { i: { a: [0.22, -0.9, -0.55], f: [-0.12, -0.95, -0.1], eje: [-0.7, 0, 0.6], dedos: 0.9 }, d: apoyo ? ag([-0.36, 1.12, 0.28], { eje: [0, 1, 0], polo: [-0.6, -1, -0.3] }) : { a: [-1, -0.2, 0.2], f: [-1, 0, 0.3], eje: [0, 0, 1], dedos: 0.1 } } }, { cam: [64, 7], material: apoyo ? [poste(-0.4, 0.28, 1.4)] : [] })
/** Brazos al frente con los dedos entrelazados y las palmas hacia fuera. */
export const estPalmas = ({ y = 0, redondo = 16 } = {}) => est({ ...pie(), br: { w: [0.05, -0.08, 0.3], en: "pecho", h: [-1, 0.1, 0.25], p: [0, 0, 1], polo: [1, -0.6, 0], dedos: 0.35 } }, { esp: { f: redondo, l: 0, r: 0 }, cab: { f: redondo * 0.7 }, br: { w: [0.055, y, 0.5], en: "pecho", h: [-1, 0.1, 0.2], p: [0, 0, 1], polo: [1, -0.3, 0], dedos: 0.35, prot: 8 } }, { cam: [48, 7] })
export function salto(dir = 1, { alto = 0.16, largo = 0.42 } = {}) {
  return ejercicio((t) => {
    const u = claves(t, [[0, 0], [0.26, 1], [0.38, 0], [0.56, 0.1], [0.64, 0.75], [0.84, 0], [1, 0]]), v = lim((t - 0.36) / 0.22), h = 4 * v * (1 - v) * alto, z = dir * largo * (lim((t - 0.36) / 0.22) - 0.5) * (t > 0.9 ? 1 - (t - 0.9) * 20 : 1)
    const p = posSentadilla(u, { sep: 0.16, yaw: 8, prof: 0.62, c: "frente" }), k = h / alto
    p.pel = [0, p.pel[1] + h + 0.05 * k, p.pel[2] + z]
    p.pi = { ...p.pi, planta: [0.16, z], y: h, talon: 34 * Math.min(1, k * 2) }
    p.br = mezclar({ a: [0.25, -1, -0.65 * u + 0.05], f: [0.1, -1, -0.5 * u + 0.25], eje: [-0.2, 0, 1], dedos: 0.35 }, { a: [0.2, 0.1, 1], f: [0.05, 0.3, 1], eje: [-0.2, 1, 0], dedos: 0.35 }, claves(t, [[0, 0], [0.26, 0], [0.42, 1], [0.6, 0.5], [0.85, 0], [1, 0]]))
    return p
  }, { ciclo: 2.8, fin: 0.24, cam: [64, 7] })
}
export function arquero() {
  return alterna((u) => {
    const y = 2.35, p = colgado({ y, sube: lerp(0.06, 0.4, u), f: lerp(0, -6, u), z: -0.02 - 0.08 * u, rod: 1 })
    p.pel[0] = 0.24 * u
    p.br = { i: { g: [0.48, y, 0], eje: [-1, 0, 0], polo: [1, -1, -0.15], dedos: 1 }, d: { g: [-0.48, y, 0], eje: [1, 0, 0], polo: [-1, -0.6, -0.15], dedos: 1 } }
    return p
  }, { ciclo: 7, cam: [22, 2], material: [{ tipo: "dominadas", y: 2.35 }] })
}
/** Extensión de espalda sobre fitball. */
export const extBalon = (br, { giro = 0, alt, sinRod, material = [] } = {}) => (alt ? alterna : conU)((u) => ({ pel: [0, 0.64, -0.02], giro: { f: lerp(98, 82, u), l: 0, r: 0 }, esp: { f: lerp(34, -10, u), l: 0, r: giro * u }, cab: { f: -8 }, pi: { planta: [0.18, -0.8], talon: 60, yaw: 4, polo: [0, -1, 0.2] }, br }), { material: [{ tipo: "balon", r: 0.3, p: [0, 0.29, 0.06] }, ...material], cam: [68, 9] })
/** Navaja: brazos y piernas se encuentran arriba. */
export function navaja({ banda: bd, ambas = 1, alt, rod = 0, material = [] } = {}) {
  return (alt ? alterna : conU)((u) => ({ pel: [0, 0.112, 0], giro: { f: lerp(-90, -44, u), l: 0, r: 0 }, esp: { f: 26 * u, l: 0, r: 0 }, cab: { f: 6 }, pi: alt ? { i: { ...pm(lerp(3, 64, u), 0), pie: 24 }, d: dos({ ...pm(3, 0), pie: 24 }).d } : { ...pm(lerp(3, rod ? 84 : 60, u), lerp(0, rod, u)), pie: 24 }, br: { a: [0.05, lerp(1, 0.5, u), lerp(0.08, 1, u)], f: [0.02, lerp(1, 0.5, u), lerp(0.08, 1, u)], en: "pecho", eje: [-1, 0, 0], dedos: bd ? 1 : 0.1 } }), { material: [estera, ...(bd ? [manoAmano] : []), ...material], cam: [68, 10] })
}
export const bandaEspalda = () => ({ tipo: "banda", puntos: (m) => { const at = (s) => V(s * 0.17, 0.02, -0.13).applyQuaternion(m.pecho.q).add(m.pecho.o); return [m.manos.d.w.clone().add(V(0, -0.03, 0.04)), at(-1), at(1), m.manos.i.w.clone().add(V(0, -0.03, 0.04))] } })
export const rotacionSuelo = (material = [], br = { g: [0.12, -0.12, 0.34], en: "pecho", eje: [0, 1, 0], polo: [0.8, -1, 0], dedos: 1 }, o = {}) => ejercicio((t) => { const w = Math.sin(t * Math.PI * 2), s = Math.sign(w) * Math.pow(Math.abs(w), 0.8); return { ...sentadoSuelo({ f: -4, esp: 4 }), esp: { f: 4, l: 0, r: 44 * s }, cab: { f: 0, r: 8 * s }, br: dos(br) } }, { ciclo: 4.2, fin: 0.125, cam: [34, 12], material: [estera, ...material], ...o })
/** Sentadilla con tirón al subir. */
export const sentRemo = ({ material, ag: a = "neu", uno, ancho = 0.14 } = {}) => conU((u) => { const p = posSentadilla(1 - u, { sep: 0.2, yaw: 14, prof: 0.9, tronco: 18 }); p.br = tiron(u, { de: [ancho, 0.0, 0.54], a: [Math.max(0.17, ancho), -0.22, 0.17], ag: a, polo: [0.4, -0.7, -1] }); if (uno) p.br = lado(p.br, B.cintura); return p }, { cam: [58, 8], material, ciclo: 4 })
const bandaPM = (tipo) => pesoMuerto({ tipo, g: "manc", ancho: 0.18, ag: "pro", y0: 0.5, ...{} , extra: [], cargaO: {} }) && { ...pesoMuerto({ tipo, g: "barra", ancho: 0.2, y0: 0.5 }), material: pies2() }
export const _bandaPM = bandaPM
/** Sentadilla hasta sentarse en un banco. */
export const sentBanco = (c, extra = []) => sentadilla({ c, prof: 0.9, tronco: c === "espalda" ? 32 : 20, extra: [{ tipo: "cajon", t: [0.36, 0.42, 0.36], m: "tapiz", p: [0, 0, -0.36] }, ...extra] })
export function pullover({ codo: c = 14, inc = 0, ancho = 0.26, g = "barra", sobre = "banco", al = [84, 172], mat, cam } = {}) {
  const b = sobre === "banco" ? base("banco", { inc }) : base(sobre, {})
  const w = (ancho - 0.19) / 0.52
  return brazos(b, (u) => { const x = lerp(...al, u); return { a: [w, -C(x), S(x)], f: [w, -C(x + c), S(x + c)], en: "pecho", eje: [-1, 0, 0], polo: [0.3, 0, -1], dedos: 1 } }, { material: mat ?? carga(g), cam: cam ?? [64, 11] })
}
export const pulloverManc = (o = {}) => { const d = pullover({ ...o, mat: [{ tipo: "mancuernas", mano: "i", juntas: (m) => m.manos.i.ante.clone().add(m.manos.d.ante).multiplyScalar(1).normalize().toArray(), baja: 0.05 }] }); const p = d.pose; return { ...d, pose: (t) => { const q = p(t); q.br = { ...q.br, a: [-0.12, ...q.br.a.slice(1)], f: [-0.4, ...q.br.f.slice(1)], eje: [-0.2, 0, -1] }; return q } } }
/** Encadena dos definiciones del mismo montaje, una repetición de cada. */
export const combi = (a, b, o = {}) => ({ ...a, ciclo: a.ciclo + b.ciclo, fin: a.fin / 2, pose: (t) => (t < 0.5 ? a.pose(t * 2) : b.pose(t * 2 - 1)), ...o })
export const arrastre = ({ g = "barra", mat } = {}) => brazos(base("pie"), (u) => ({ g: [0.24, lerp(-0.55, -0.16, u), lerp(0.2, 0.185, u)], en: "pecho", eje: [1, 0, 0], polo: [0.3, -0.6, -1], dedos: 1 }), { material: mat ?? carga(g), cam: [44, 7] })
export function jefferson() {
  const d = pesoMuerto({ tipo: "suelo" })
  return conU((u) => { const p = posSentadilla(u, { sep: 0.24, yaw: 30, prof: 0.86, tronco: 20 }); p.pi = { i: { planta: [0.2, 0.12], yaw: 34 }, d: { planta: [-0.2, -0.12], yaw: 30 } }; p.br = { i: { g: [0.02, lerp(0.93, 0.43, u), 0.24], eje: [0, 0, -1], polo: [1, 0.2, -0.6], poloEn: "mundo", dedos: 1 }, d: { g: [-0.02, lerp(0.93, 0.43, u), -0.17], eje: [0, 0, 1], polo: [-1, 0.2, -0.6], poloEn: "mundo", dedos: 1 } }; return p }, { cam: [38, 9], material: [{ tipo: "barra", largo: 1.9 }] })
}
export const unaMano = () => { const d = pesaRusa({ final: "arranque", desde: "suelo" }); return { ...d, material: [{ tipo: "barra", largo: 1.7, discos: [0.17], en: (m) => ({ p: m.manos.i.g, e: V(m.manos.i.eje.x, 0, m.manos.i.eje.z).normalize() }) }], cam: [30, 7] } }
export function bradford(sobre, { g = "barra" } = {}) {
  const b = base(sobre)
  const F = { g: [0.36, 0.05, 0.17], en: "pecho", eje: [-1, 0, 0], polo: [0.9, -1, 0.1], dedos: 1 }, A = { ...F, g: [0.36, 0.42, 0.02], polo: [1, -0.8, 0] }, T = { ...F, g: [0.36, 0.1, -0.12], polo: [0.9, -1, -0.2] }
  return ejercicio((t) => ({ ...b.p, br: claves(t, [[0, F], [0.05, F], [0.24, A], [0.45, T], [0.55, T], [0.75, A], [0.96, F], [1, F]]) }), { ciclo: 4.6, fin: 0.5, cam: [46, 7], material: [...b.m, ...carga(g)] })
}
export const gemBarra = () => gemelos({ sent: { br: ag([0.24, 0.69, 0.33], { polo: [0.8, 0.2, -1] }) }, escalon: 0.08, material: [{ tipo: "barra", discos: [0.17] }].map((x) => ({ ...x, en: (m) => ({ p: m.pies.i.rodilla.clone().add(m.pies.d.rodilla).multiplyScalar(0.5).add(V(0, 0.105, -0.07)), e: V(1, 0, 0) }) })) })
export const pataSentado = ({ extra = [], br, alt = true, ambas } = {}) => (ambas ? conU : alterna)((u) => { const x = lerp(-70, 16, u); const k = { m: [0.04, lerp(0.02, 0.26, u), 1], s: [0.02, S(x), C(x)], pie: 6, polo: [0, 1, 0] }; return { ...sentado(), giro: { f: -3 * u, l: 0, r: 0 }, pi: ambas ? k : { i: k, d: { planta: [-0.17, 0.42], yaw: 8 } }, br: br ?? ap([0.21, 0.5, 0.02], [0.1, -0.2, 1], [0, -1, 0], { polo: [0.7, 0.2, -1] }) } }, { cam: [62, 8], material: [banco(0, { z: 0.02, union: 0.12 }), ...extra] })
export const esquiador = () => conU((u) => { const p = inclinado(lerp(40, 4, u), { s: 12, k: 0.4 }); p.br = { g: [0.24, lerp(-0.52, -0.02, u), lerp(0.22, 0.18, u)], en: "pecho", eje: [-1, 0, 0], polo: [1, -0.1, -0.2], dedos: 1 }; return p }, { cam: [50, 8], material: [{ tipo: "barra" }], ciclo: 3 })
export function saltoZancada({ c = "espalda" } = {}) {
  const L = llevar(c), n = { sep: 0.16, yaw: 10 }
  const P = (o) => ({ ...cuerpo.pie(), br: L.br, ...o })
  const S1 = { ...posSentadilla(0.8, { c, ...n }), br: L.br }, A = P({ pi: { i: { planta: [0.16, 0], yaw: 10, talon: 0, y: 0 }, d: { planta: [-0.16, 0], yaw: 10, talon: 0, y: 0 } } })
  const sq = { ...S1, pi: { i: { planta: [0.16, 0], yaw: 10, talon: 0, y: 0 }, d: { planta: [-0.16, 0], yaw: 10, talon: 0, y: 0 } } }
  const air = { ...A, pel: [0, 1.12, 0], pi: { i: { planta: [0.16, 0], yaw: 10, talon: 30, y: 0.12 }, d: { planta: [-0.16, 0], yaw: 10, talon: 30, y: 0.12 } } }
  const z = { ...A, pel: [0, 0.57, -0.36], giro: { f: 5, l: 0, r: 0 }, pi: { i: { planta: [0.14, 0], yaw: 4, talon: 0, y: 0 }, d: { planta: [-0.14, -0.86], yaw: 2, talon: 58, y: 0, polo: [0, -0.4, 1] } } }
  const uno = (t) => claves(t, [[0, A], [0.03, A], [0.22, sq], [0.33, air], [0.42, A], [0.5, A], [0.68, z], [0.76, z], [0.95, A], [1, A]])
  return ejercicio((t) => (t < 0.5 ? uno(t * 2) : espejo(uno(t * 2 - 1))), { ciclo: 8.4, fin: 0.36, cam: [52, 7], material: c === "espalda" ? [{ tipo: "barra" }] : L.m })
}
export const balanceaPies = () => ejercicio((t) => { const s = Math.sin(t * Math.PI * 2), tal = s > 0 ? 34 * s : 22 * s, d = gemelos({ c: "espalda" }); const dy = tal > 0 ? 0.042 * (C(tal) - 1) + 0.148 * S(tal) : 0, p = pie({ sep: 0.13, yaw: 6 }); p.pel = [0, p.pel[1] + dy - (tal < 0 ? 0.004 : 0), p.pel[2] + (tal > 0 ? 0.148 * (1 - C(tal)) : 0) + 0.012 * s]; p.pi = { planta: [0.13, 0], yaw: 6, talon: Math.max(0, tal), ...(tal < 0 && { talon: 0, punta: tal }) }; return { ...p, br: llevar("espalda").br } }, { ciclo: 3, fin: 0.125, cam: [64, 6], material: [{ tipo: "barra" }] })
