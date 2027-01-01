// Ejercicios 1050–1382 del catálogo.
import * as X from "/src/todo.js"
import * as A from "/src/ajustes.js"
import * as Y from "/src/tabla1.js"
import * as Z from "/src/tabla2.js"
import * as W from "/src/tabla3.js"
import * as G from "/src/gimnasia.js"
const { S, C, B, pie, inclinado, sentado, supinoSuelo, rodillas, cuadrupedia, plancha, hombros, conU, alterna, ejercicio, mantiene, claves, lado, dos, lim, espejo, lerp, V, v3, mezclar,
  codo, tiron, base, carga, banco, press, curl, polea, banda, brazos, triceps, eleva, remo, remoSentado, remoInvertido, jalon, dominada, pajaro, abre, fondo, fondoBanco, muneca, encoge, menton,
  llevar, posSentadilla, posZancada, sentadilla, zancada, lateral, pistola, pesoMuerto, buenosDias, gemelos, femoral, prensa, hack, abduccion, cadPie, puente,
  abdominal, abdDeclinado, abdBalon, piernasSuelo, piernasColgado, encogeV, frontal, enSuelo, lateralPl, rodada, flexion, giroRuso, rotacion, lateralT, LARGAS, DOBLADAS,
  estera, cero, est, sec, ap, ag, pared, poste, sentadoSuelo, tumbado, bocaAbajo, deLado, anda, asas, palancas, cuerpo, cargada, impulso, esqui, lanza, manosBalon, conFoam,
  E, aprox, mas, con, cen, pred, landmine } = X
const { X1, X1b, _svend, tocaPies, estTriceps, estCruzado, estPalmas, extBalon, pataSentado, isquioTumbado, pasoBanda, bandaEspalda, saltoZancada, arquero, _gemPared, arrastre } = Y
const { goma, pies2, miniRod } = X1
const { fonAsist } = X1b
const { flexToque, codoRodilla, cuerdaPie, sentadoTalon, sube, tricepsApoyo, gemBurro } = Z
const { cobra, flexTapa, cocon, elevaPiernasProno } = W
const { pressMaq, remoMaq, plancheS, muscleUp, espaldaMaq, almohadillas, columna, enlaza } = G

const M = "manc", mil = (o) => press({ sobre: "pie", arriba: false, ancho: 0.32, ...o })
/** Recorre el ejercicio al revés: empieza donde el original termina, con la subida rápida y la vuelta lenta. */
const inv = (d) => ({ ...d, pose: (t) => d.pose(t < 0.05 ? 0.46 : t < 0.4 ? 0.52 + ((t - 0.05) / 0.35) * 0.46 : t < 0.52 ? 0 : t < 0.98 ? 0.05 + ((t - 0.52) / 0.46) * 0.35 : 0.46) })
/** Una repetición por cada lado. */
const alter = (d) => ({ ...d, ciclo: d.ciclo * 2, fin: d.fin / 2, pose: (t) => (t < 0.5 ? d.pose(t * 2) : espejo(d.pose(t * 2 - 1))) })
/** Cambia partes de la postura en cada instante. */
const mod = (d, f) => ({ ...d, pose: (t) => { const q = d.pose(t); return { ...q, ...f(q, X.vaiven(t), t) } } })
/** Sustituye la barra libre por la barra guiada de un multipower. */
const aSmith = (d, z = 0) => ({ ...d, material: d.material.map((m) => (m.tipo === "barra" ? { tipo: "smith", z, en: m.en && ((a, b, c) => m.en(a, b, c).p) } : m)) })
/** Brazos rectos que suben por delante: 0 abajo, 90 al frente y 180 arriba. */
const arco = (x, o = {}) => ({ a: [0.14, -C(x), S(x)], f: [0.05, -C(x), S(x)], en: "pecho", eje: [0, S(x), C(x)], dedos: 0.1, ...o })
const eq = (o) => [{ tipo: "mancuernas", ...o }]

/* ---------- lastres ---------- */
const cinturon = [{ tipo: "libre", crear: (k) => { const g = k.disco(0.13, 0.035); return { obj: g, mover: (m) => k.ejeX(g, m.P.Hips.clone().add(V(0, -0.42, 0.2)), V(0, 0, 1)) } } }, { tipo: "enlace", n: 2, r: 0.006, m: "acero", de: (m) => [1, -1].map((s) => [m.P.Hips.clone().add(V(s * 0.13, 0.02, 0.1)), m.P.Hips.clone().add(V(0, -0.3, 0.2))]) }]
const espalda = { tipo: "disco", r: 0.16, en: (m) => ({ p: V(0, -0.17, -0.135).applyQuaternion(m.pecho.q).add(m.pecho.o), e: V(0, 0, 1).applyQuaternion(m.pecho.q) }) }
const muslos = { tipo: "disco", r: 0.15, en: (m) => ({ p: m.pies.i.rodilla.clone().add(m.pies.d.rodilla).add(m.pies.i.cadera).add(m.pies.d.cadera).multiplyScalar(0.25).add(V(0, 0.115, 0)), e: m.pies.i.rodilla.clone().sub(m.pies.i.cadera).cross(V(1, 0, 0)).normalize() }) }
const mDisco = (y = -0.13, z = 0.27) => ({ g: [0.13, y, z], en: "pecho", eje: [0, 1, 0], polo: [1, -0.6, 0], dedos: 0.8 })
const enManos = { tipo: "disco", r: 0.13, en: (m) => ({ p: cen(m), e: V(0, 0, 1).applyQuaternion(m.pecho.q) }) }

/* ---------- multipower ---------- */
/** La barra guiada sube en vertical: manos en el mundo sobre una postura fija. */
const vertical = (b, { x = 0.28, y0, y1, z, ag: a = "pro", polo = [0.6, -0.4, -1], uno, cam }) => conU((u) => { const h = { g: [x, lerp(y0, y1, u), z], eje: a === "sup" ? [1, 0, 0] : [-1, 0, 0], polo, poloEn: "mundo", dedos: 1 }; return { ...b.p, br: uno ? lado(h, uno) : h } }, { cam: cam ?? b.cam, material: [...b.m, { tipo: "smith", z, en: (m) => m.manos.i.g }] })
const remoSmith = ({ f = 62, ag: a = "pro", ancho = 0.28, codos, uno } = {}) => { const b = base("inclinado", { f }), h = hombros(b.p); return vertical(b, { x: ancho, y0: h[1] - 0.565, y1: h[1] - (codos ? 0.16 : 0.2), z: h[2] - 0.05, ag: a, polo: codos ? [1, 0.3, -0.5] : [0.4, 0.2, -1], uno: uno && { ...ag([0.2, 0.62, 0.22], {}), g: undefined, eje: undefined, w: [0.2, 0.62, 0.12], h: [0, -0.5, 0.8], p: [0, -0.8, -0.5], dedos: 0.1 } }) }

/* ---------- máquinas ---------- */
/** Encogimiento sentado: la almohadilla del pecho baja con el tronco. */
const crunchMaq = ({ pecho, sujeta, eleva: el } = {}) => { const b = base("maq"); const H = (m) => V(0, -0.02, 0.2).applyQuaternion(m.pecho.q).add(m.pecho.o); return conU((u) => ({ ...b.p, giro: { f: lerp(-9, 6, u), l: 0, r: 0 }, esp: { f: lerp(-4, 46, u), l: 0, r: 0 }, cab: { f: 8 * u }, ...(el && { pi: { m: [0.04, lerp(-0.05, 0.72, u), 1], s: [0.02, -1, lerp(0.2, 0.55, u)], pie: 4, polo: [0, 1, 0] } }), br: pecho ? { g: [0.15, -0.04, 0.24], en: "pecho", eje: [0, 1, 0], polo: [1, -0.8, 0], dedos: 1 } : { g: [0.2, 0.12, 0.13], en: "pecho", eje: [0, 1, 0], polo: [0.8, -1, 0.5], dedos: 1 } }), { cam: [66, 8], material: [...b.m, asas(), ...(pecho ? [{ tipo: "rodillo", largo: 0.34, en: (m) => ({ p: H(m) }) }, { tipo: "enlace", n: 2, caja: 0.042, de: (m) => [1, -1].map((s) => [H(m).add(V(s * 0.19, 0, 0)), V(s * 0.3, 0.86, -0.12)]) }] : [{ tipo: "enlace", n: 2, caja: 0.042, de: (m) => ["i", "d"].map((k) => [V((k === "i" ? 1 : -1) * 0.3, 0.9, -0.12), m.manos[k].g.clone().addScaledVector(m.manos[k].eje, 0.08)]) }]), ...(sujeta ? [{ tipo: "rodillo", largo: 0.42, en: (m) => ({ p: m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5).add(V(0, 0.07, 0.09)) }) }] : [])] }) }
/** Gemelo sentado con la almohadilla sobre los muslos. */
const gemSentMaq = () => { const P = (m) => m.pies.i.rodilla.clone().add(m.pies.d.rodilla).multiplyScalar(0.5).add(V(0, 0.1, -0.08)); return gemelos({ sent: { br: ag([0.15, 0.78, 0.36], { eje: [0, 1, 0.1], polo: [0.8, 0.2, -1] }) }, escalon: 0.08, material: [{ tipo: "plataforma", t: [0.46, 0.07, 0.15], m: "tapiz", en: (m) => ({ p: P(m) }) }, asas(), { tipo: "enlace", n: 3, caja: 0.045, de: (m) => [[P(m).add(V(0, 0.03, 0.02)), V(0, 0.42, 0.95)], [P(m).add(V(0.15, 0.03, 0)), m.manos.i.g], [P(m).add(V(-0.15, 0.03, 0)), m.manos.d.g]] }, { tipo: "fijo", piezas: (k) => [k.perfil([0, 0, 0.95], [0, 0.44, 0.95], 0.08), k.en(k.caja(0.6, 0.05, 0.1), 0, 0.025, 0.95), k.en(k.disco(0.15, 0.045), 0.08, 0.42, 0.95), k.en(k.disco(0.15, 0.045), -0.08, 0.42, 0.95)] }] }) }
/** Empuje hacia abajo sentado. */
const fondoMaq = () => brazos(base("maq"), (u) => ({ g: [0.28, lerp(-0.2, -0.55, u), lerp(0.12, 0.1, u)], en: "pecho", eje: [0, 0, 1], polo: [0.35, 0.1, -1], dedos: 1 }), { material: palancas([0.44, 0.95, -0.5]), cam: [48, 8] })
/** Pájaro sentado con el pecho apoyado. */
const pajaroMaq = (neutro) => brazos(base("maqPecho"), (u) => { const x = lerp(7, 88, u); return { a: [S(x), 0, C(x)], f: [S(x - 6), 0, C(x - 6)], en: "pecho", eje: neutro ? [0, 1, 0] : [-C(x), 0, S(x)], dedos: 1 } }, { material: palancas([0.12, 1.95, 0.35]), cam: [128, 10] })
const pulloverMaq = () => brazos(base("maq"), (u) => { const x = lerp(158, 34, u); return { a: [0.2, -C(x), S(x)], f: [0.02, -C(x + 16), S(x + 16)], en: "pecho", eje: [-1, 0, 0], dedos: 1 } }, { material: palancas([0.46, 1.1, -0.05]), cam: [58, 8] })
/** Boca abajo con la cadera en el borde: suben las piernas. */
const hiperInv = ({ balon, maq } = {}) => conU((u) => { const x = balon ? lerp(34, -8, u) : lerp(72, -4, u), y = balon ? 0.66 : 1.01, k = { m: [0.04, -S(x), -C(x)], s: [0.03, -S(x), -C(x)], pie: 40, polo: [0, -1, 0.1] }; return { pel: [0, y, 0], giro: { f: balon ? 100 : 90, l: 0, r: 0 }, esp: { f: balon ? 10 : 0, l: 0, r: 0 }, cab: { f: -14 }, pi: k, br: balon ? { ...ap([0.2, 0.05, 0.56], [0, 0, 1]) } : ap([0.21, 0.83, 0.5], [-0.2, -0.5, 0.8], [-1, 0, 0], { polo: [1, -0.6, 0], dedos: 0.8 }) } }, { cam: [66, 8], material: balon ? [{ tipo: "balon", r: 0.29, p: [0, 0.285, 0.08] }, estera] : [{ tipo: "cajon", t: [0.36, 0.08, 0.86], m: "tapiz", p: [0, 0.78, 0.39] }, { tipo: "fijo", piezas: (k) => [0.12, 0.7].flatMap((z) => [k.perfil([0, 0.03, z], [0, 0.78, z], 0.07), k.en(k.caja(0.5, 0.05, 0.08), 0, 0.025, z)]) }, ...(maq ? [{ tipo: "rodillo", largo: 0.42, en: (m) => ({ p: m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5).addScaledVector(m.pies.i.pierna, -0.05).add(m.pies.i.pierna.clone().cross(V(1, 0, 0)).multiplyScalar(0.1)) }) }, { tipo: "enlace", caja: 0.05, de: (m) => [[V(0.33, 0.98, 0.0), m.pies.i.t.clone().addScaledVector(m.pies.i.pierna, -0.05).add(m.pies.i.pierna.clone().cross(V(1, 0, 0)).multiplyScalar(0.1)).setX(0.33)]] }] : [])] })

/* ---------- suelo y planchas ---------- */
const zh = hombros(plancha({ h: 0.57, zp: -1 }))[2]
const PL = (h = 0.57, o = {}) => ({ ...plancha({ h, zp: -1, sep: 0.09 }), br: enSuelo(zh, 0.23), ...o })
const PIKE = { ...PL(), pel: [0, 0.725, -0.41], giro: { f: 131, l: 0, r: 0 }, cab: { f: 12 }, pi: { planta: [0.09, -1.05], talon: 40, yaw: 0, polo: [0, -0.3, 1] }, br: enSuelo(zh, 0.22) }
const COBRA = { ...PL(), pel: [0, 0.2, 0.02 - 0.3], giro: { f: 62, l: 0, r: 0 }, esp: { f: -38, l: 0, r: 0 }, cab: { f: -8 }, pi: { planta: [0.09, -1.09], talon: 80, yaw: 0, polo: [0, -1, 0.2] }, br: enSuelo(zh, 0.23) }
/** Dirección recta de la cadera al tobillo en una plancha. */
const recta = (p, x = 0.03) => { const d = V(0, 0.2 - p.pel[1], -0.945 - p.pel[2]).normalize(); return { m: [x, d.y, d.z], s: [x * 0.8, d.y, d.z], pie: 74, polo: [0, -1, 0.2] } }
const quieta = { planta: [-0.09, -1.09], talon: 74, yaw: 0, polo: [0, -1, 0.2] }
/** Flexión y, arriba, una patada; q es la dirección final de la pierna. */
const flexPata = (q) => { const uno = (t) => { const u = claves(t, [[0, 0], [0.06, 0], [0.32, 1], [0.38, 1], [0.6, 0], [1, 0]]), k = claves(t, [[0, 0], [0.58, 0], [0.74, 1], [0.8, 1], [0.96, 0], [1, 0]]), p = plancha({ h: lerp(0.555, 0.2, u), zp: -1, sep: 0.09 }); return { ...p, br: enSuelo(zh, 0.27), pi: { i: mezclar(recta(p), { m: q, s: q, pie: 60, polo: [0, -1, 0.2] }, k), d: quieta } } }; return ejercicio((t) => (t < 0.5 ? uno(t * 2) : espejo(uno(t * 2 - 1))), { ciclo: 8, fin: 0.38, cam: [52, 13], material: [estera] }) }
/** Flexión y giro a plancha lateral con el brazo al techo. */
const flexT = () => { const uno = (t) => { const u = claves(t, [[0, 0], [0.04, 0], [0.24, 1], [0.3, 1], [0.48, 0], [1, 0]]), k = claves(t, [[0, 0], [0.5, 0], [0.68, 1], [0.8, 1], [0.97, 0], [1, 0]]), p = plancha({ h: lerp(0.555, 0.22, u), zp: -1, sep: 0.11 }), h = enSuelo(zh, 0.2); return { ...p, pel: [-0.05 * k, p.pel[1] + 0.02 * k, p.pel[2]], giro: { ...p.giro, r: 0 }, esp: { f: 0, l: 0, r: 58 * k }, cab: { f: -8, r: 18 * k }, br: { i: { ...h, w: mezclar(h.w, [0.22, 1.13, zh], k), h: mezclar({ a: h.h }, { a: [0.1, 1, 0] }, k).a, p: mezclar({ a: h.p }, { a: [1, 0, 0.2] }, k).a, polo: [1, 0.1, -0.6] }, d: dos(h).d } } }; return ejercicio((t) => (t < 0.5 ? uno(t * 2) : espejo(uno(t * 2 - 1))), { ciclo: 9.6, fin: 0.37, cam: [46, 11], material: [estera] }) }
/** De manos a antebrazos y vuelta. */
const bajaAntebrazos = (alterno) => { const A = PL(), bajo = plancha({ h: 0.31, zp: -1, sep: 0.09 }), an = { w: [0.17, 0.05, zh + 0.02], h: [-0.15, 0, 1], p: [0, -1, 0], polo: [0.15, -1, -0.5], poloEn: "mundo", dedos: 0.2 }, Mi = plancha({ h: 0.36, zp: -1, sep: 0.09 }), F = { ...bajo, pel: [0, bajo.pel[1], bajo.pel[2] - 0.2], pi: { planta: [0.09, -1.14], talon: 62, yaw: 0, polo: [0, -1, 0.2] }, br: an }; if (!alterno) return sec([[0, A], [0.05, A], [0.28, { ...Mi, br: { ...enSuelo(zh, 0.2), polo: [0.3, 0.2, -1] } }], [0.44, F], [0.56, F], [0.72, { ...Mi, br: { ...enSuelo(zh, 0.2), polo: [0.3, 0.2, -1] } }], [0.95, A], [1, A]], { ciclo: 5, fin: 0.5, cam: [62, 10], material: [estera] }); const N = { ...plancha({ h: 0.44, zp: -1, sep: 0.12 }), giro: { f: plancha({ h: 0.44 }).giro.f, l: 10, r: 0 }, br: { i: an, d: dos(enSuelo(zh, 0.23)).d } }; return sec([[0, A], [0.05, A], [0.2, N], [0.36, F], [0.5, F], [0.66, N], [0.84, A], [1, A]], { ciclo: 5.6, fin: 0.43, cam: [50, 11], material: [estera] }) }
/** Plancha invertida con elevación de una pierna. */
const planchaInv = () => alterna((u) => ({ hombros: [0, 0.58, -0.42], giro: { f: -69, l: 0, r: 0 }, esp: { ...cero }, cab: { f: 14 }, pi: { i: { m: [0.03, lerp(-0.36, 0.5, u), 0.93], s: [0.02, lerp(-0.36, 0.5, u), 0.93], pie: 14, polo: [0, 1, 0] }, d: { m: [-0.03, -0.36, 0.93], s: [-0.02, -0.36, 0.93], pie: 10, polo: [0, 1, 0] } }, br: ap([0.21, 0.05, -0.44], [0.1, 0, 1], [0, -1, 0], { polo: [0.4, 0.2, -1] }) }), { cam: [66, 9], material: [estera] })
const lumbar = () => conU((u) => ({ ...bocaAbajo(), pel: [0, 0.125, 0], giro: { f: lerp(88, 78, u), l: 0, r: 0 }, esp: { f: lerp(0, -30, u), l: 0, r: 0 }, cab: { f: -6 }, br: { a: [0.28, -1, lerp(0, -0.22, u)], f: [0.16, -1, lerp(0, -0.2, u)], en: "pecho", eje: [-0.6, 0, 0.8], dedos: 0.1 } }), { cam: [66, 9], material: [estera] })
const nadador = () => ejercicio((t) => { const s = 9 * Math.sin(t * Math.PI * 2 * 4), k = (q) => ({ m: [0.07, S(9 + q), -C(9 + q)], s: [0.06, S(9 + q), -C(9 + q)], pie: 60, polo: [0, -1, 0] }); return { ...bocaAbajo(), giro: { f: 78, l: 0, r: 0 }, esp: { f: -20, l: 0, r: 0 }, pi: { i: k(s), d: dos(k(-s)).d }, br: { a: [0.18, 1, 0.12], f: [0.08, 1, 0.08], en: "pecho", eje: [-0.8, 0, -0.6], dedos: 0.05 } } }, { ciclo: 3.2, fin: 0.25, continuo: true, cam: [62, 10], material: [estera] })
/** Puente con los talones que se deslizan hacia fuera y vuelven. */
const deslizaPuente = () => { const A = { ...tumbado(), hombros: [0, 0.115, -0.46], giro: { f: -90, l: 0, r: 0 }, pi: { t: [0.1, 0.095, 0.86], pie: -30, polo: [0, 1, 0] } }, U = { ...A, giro: { f: -114, l: 0, r: 0 }, cab: { f: 26 }, pi: { t: [0.1, 0.1, 0.4], pie: 4, polo: [0, 1, 0.2] } }, Mx = { ...A, giro: { f: -104, l: 0, r: 0 }, cab: { f: 16 }, pi: { t: [0.1, 0.095, 0.7], pie: -16, polo: [0, 1, 0] } }, D = { ...A, pi: { t: [0.1, 0.095, 0.4], pie: 2, polo: [0, 1, 0.2] } }; return sec([[0, D], [0.05, D], [0.25, U], [0.45, Mx], [0.62, U], [0.72, U], [0.95, D], [1, D]], { ciclo: 5.4, fin: 0.66, cam: [66, 10], material: [estera] }) }

/* ---------- balón medicinal ---------- */
const medPecho = (o = {}) => lanza({ cuerpo0: base("paso").p, cuerpo1: { ...base("paso").p, giro: { f: 7, l: 0, r: 0 }, pel: [0, 0.935, 0.05] }, de: [0, -0.14, 0.22], a: [0, -0.04, 0.5], vuelo: [0, 1.25, 2.3], cam: [66, 8], ...o })
const golpe = (uno) => {
  const f = { pi: { planta: [0.2, 0], yaw: 12, talon: 0 } }, h = uno ? 0 : 1
  const m = (p, hh, o = {}) => { const k = uno ? { w: [0.1, p[1], p[2]], en: "pecho", h: hh, p: o.p ?? [-0.6, -0.5, 0.2], polo: [0.8, -0.8, -0.3], dedos: 0.3 } : manosBalon(p, { h: hh }); return uno ? { i: k, d: dos({ a: [0.35, -0.9, 0.2], f: [0.1, -0.7, 0.6], eje: [0, 0.4, 1], dedos: 0.4 }).d } : k }
  const A = { ...pie({ sep: 0.2, yaw: 12, y: 0.955 }), ...f, br: m([0, -0.3, 0.32], [-0.1, 0, 1]) }, T = { ...cuerpo.puntas({ pi: { planta: [0.2, 0], yaw: 12, talon: 22 } }), pel: [0, 1.005, 0.03], esp: { f: -8, l: 0, r: 0 }, br: m([0, 0.44, 0.1], [-0.1, 1, 0.1]) }, D = { ...inclinado(62, { s: 26, sep: 0.2, yaw: 12, k: 0.42 }), esp: { f: 10, l: 0, r: 0 }, br: m([0, -0.36, 0.32], [-0.1, -0.7, 0.7]) }
  const mano = (g) => (uno ? g.manos.i.g.clone().addScaledVector(g.manos.i.palma, 0.09) : cen(g))
  return sec([[0, A], [0.05, A], [0.26, T], [0.32, T], [0.42, D], [0.7, D], [0.96, A], [1, A]], { ciclo: 3.8, fin: 0.44, cam: [58, 8], material: [{ tipo: "balon", r: 0.12, m: "goma", en: (g, u, t) => { const c = mano(g); if (t < 0.4 || t > 0.7) return c; const k = claves(t, [[0, 0], [0.4, 0], [0.48, 1], [0.57, 0.45], [0.7, 0]]); return V(c.x, Math.max(0.12, lerp(c.y, 0.12, k)), c.z + 0.05 * k) } }] })
}
const balonFijo = (r) => ({ tipo: "balon", r, m: r < 0.2 ? "goma" : "balon", en: (m) => V(0, r, m.manos.i.w.z + 0.02) })
const flexBalon = (r, x) => flexion({ ancho: x, manosY: r + Math.sqrt(r * r - x * x) - 0.004, baja: 0.31, h: [0.35, -0.25, 1], material: [balonFijo(r)] })

/* ---------- estiramientos ---------- */
const sentadoCuerda = (o = {}) => { const g = (y, z) => ({ g: [0.07, y, z], eje: [0, 0.5, 1], polo: [0.8, -0.8, -0.6], poloEn: "mundo", dedos: 1 }); return est({ ...sentadoSuelo({ pieA: 26 }), br: g(0.36, 0.44) }, { ...sentadoSuelo({ f: -7, pieA: -18 }), br: g(0.38, 0.32) }, { cam: [64, 10], material: [estera, cuerdaPie()], ...o }) }
const manosArriba = (p = 0) => ({ w: [0.05, 0.505, 0.06], en: "pecho", h: [-1, 0.25, 0], p: [0, 1, p], polo: [1, 0, -0.1], dedos: 0.35 })

export const T4 = {
  1050: () => remoMaq({ uno: 1, dy: 0.32, ancho: 0.26, material: palancas([0.32, 2.05, 0.7], ["i"]) }),
  1051: () => jalon({ uno: 1, ancho: 0.46, f: -4, material: palancas([0.5, 2.02, 0.95], ["i"]) }),
  1052: () => press({ g: M, uno: 1, sobre: "maq", dir: 84, arriba: false, ancho: 0.32, mat: palancas([0.44, 1.05, -0.62], ["i"]) }),
  1053: () => fonAsist({ f: 8 }),
  1054: () => pred({ mat: palancas([0.34, 0.86, 0.32]) }),
  1055: () => pulloverMaq(),
  1056: () => jalon({ ag: "sup", ancho: 0.22, material: palancas([0.34, 2.02, 0.95]) }),
  1057: () => pred({ agr: "pro", mat: palancas([0.34, 0.86, 0.32]) }),
  1058: () => remoMaq({ ag: "sup", ancho: 0.2 }),
  1059: () => hiperInv({ maq: 1 }),
  1060: () => remoMaq({ ag: "pro", ancho: 0.3, codos: 1 }),
  1061: () => prensa({ d: 12, gemelo: 1 }),
  1062: () => prensa({ d: 4, gemelo: 1 }),
  1063: () => gemSentMaq(),
  1064: () => crunchMaq(),
  1065: () => crunchMaq({ pecho: 1 }),
  1066: () => crunchMaq({ sujeta: 1 }),
  1067: () => fondoMaq(),
  1068: () => inv(abre({ en: "respaldo", inc: 82, codo: 14, a: 84, material: palancas([0.14, 2.0, -0.1]) })),
  1069: () => conU((u) => ({ ...base("maq").p, giro: { f: lerp(-6, 46, u), l: 0, r: 0 }, cab: { f: -14 * u }, br: ap([0.27, 0.52, 0.12], [0, -0.4, 0.9], [-1, 0, 0], { polo: [0.8, 0.2, -1], dedos: 0.8 }) }), { cam: [66, 8], material: [...base("maq").m, { tipo: "rodillo", largo: 0.44, en: (m) => ({ p: V(0, 0.02, -0.18).applyQuaternion(m.pecho.q).add(m.pecho.o) }) }, { tipo: "enlace", n: 1, caja: 0.05, de: (m) => [[V(0.26, 0.02, -0.18).applyQuaternion(m.pecho.q).add(m.pecho.o), V(0.3, 0.56, -0.02)]] }] }),
  1070: () => abduccion(),
  1071: () => crunchMaq({ eleva: 1 }),
  1072: () => pajaroMaq(),
  1073: () => pajaroMaq(1),
  1074: () => remoMaq({}),
  1075: () => prensa({ d: 12, gemelo: 1 }),
  1076: () => pressMaq({ dir: 84, ancho: 0.32, pv: [0.44, 1.05, -0.62] }),
  1077: () => pressMaq({ dir: 84, ag: "neu", ancho: 0.25, pv: [0.44, 1.05, -0.62] }),
  1078: () => pressMaq({ dir: 80, ancho: 0.34, pv: [0.44, 0.95, -0.62] }),
  1079: () => encoge({ g: M, ag: "neu", material: palancas([0.3, 0.6, -0.85]) }),
  1080: () => gemelos({ escalon: 0.08, apoyo: { g: [0.18, 0.03, 0.17], en: "pecho", eje: [0, 0.2, 1], polo: [0.6, -1, 0.1], dedos: 1 }, material: [almohadillas, columna] }),
  1081: () => press({ g: M, sobre: "paso", dir: 2, arriba: false, ancho: 0.29, mat: palancas([0.44, 1.95, -0.45]), cam: [44, 7] }),
  1082: () => remoMaq({ ag: "pro", ancho: 0.28 }),
  1083: () => remoMaq({ ag: "sup", ancho: 0.21 }),
  1084: () => inv(pred({ agr: "neu", mat: palancas([0.34, 0.86, 0.32]) })),
  1085: () => remoMaq({ ag: "pro", ancho: 0.24, uno: 1 }),
  1086: () => conU((u) => ({ ...pie({ f: lerp(18, 8, u), sep: 0.17 }), pi: { i: { planta: [0.12, 0.16], yaw: 4 }, d: { planta: [-0.12, -0.2], yaw: 8, talon: 10 } }, pel: [0, 0.945, 0], br: { i: { g: [0.02, lerp(0.42, 0.02, u), lerp(0.36, 0.24, u)], en: "pecho", eje: [-0.2, 1, -0.2], polo: [0.9, -1, 0], dedos: 1 }, d: { g: [0.0, lerp(0.32, -0.09, u), lerp(0.4, 0.26, u)], en: "pecho", eje: [0.2, 1, -0.2], polo: [-0.9, -1, 0], dedos: 1 } } }), { cam: [58, 6], material: [{ tipo: "enlace", n: 2, r: 0.017, m: "cuerdaN", de: (m) => { const a = m.manos.i.g, b = m.manos.d.g, q = b.clone().sub(a).normalize(); return [[V(0, 2.55, -0.55), a.clone().addScaledVector(q, 0.02)], [a, b.clone().add(V(0, -0.45, 0.02))]] } }, { tipo: "fijo", piezas: (k) => [k.perfil([-0.5, 2.58, -0.55], [0.5, 2.58, -0.55], 0.07), ...[-1, 1].map((s) => k.perfil([s * 0.5, 0, -0.55], [s * 0.5, 2.6, -0.55], 0.07))] }] }),
  1087: () => puente(),
  1088: () => lumbar(),
  1089: () => A.zancadaSalto(),
  1090: () => zancada({ modo: "adelante", brazosU: () => B.nuca, giroT: (u) => ({ r: 38 * u, f: 8 * u }) }),
  1091: () => { const p = deLado(), d = p.br.d; return est({ ...p, br: { i: ap([0.08, 0.27, -0.06], [0.9, 0, -0.2], [0, -1, 0], { polo: [-0.2, 1, -0.4] }), d } }, { pi: { i: { m: [1, 0.05, -0.22], s: [-1, 0.06, -0.34], pie: 40, polo: [0, 0, 1] }, d: p.pi.d }, br: { i: ap([0.03, 0.27, -0.2], [0.7, -0.2, -0.6], [0, -0.6, -0.4], { polo: [-0.2, 1, -0.6], dedos: 0.8 }), d } }, { cam: [150, 14], material: [{ ...estera, yaw: 90 }] }) },
  1092: () => codoRodilla(),
  1093: () => piernasSuelo({ alto: 0.45, manos: "agarra", suelo: false, extra: [banco()], a: 86 }),
  1094: () => piernasSuelo({ a: 94, cad: 34, manos: "suelo" }),
  1095: () => pressMaq({ ag: "neu", ancho: 0.1 }),
  1096: () => { const P = { pel: [0, 0.535, 0], giro: { f: 0, l: 0, r: 0 }, esp: { ...cero }, br: B.cuelga }; return alterna((u) => ({ ...P, pi: { i: { m: [0.05, lerp(0.0, 0.62, u), 1], s: [0.02, -1, 0.02], pie: 0, polo: [0, 1, 0] }, d: { m: [-0.05, 0, 1], s: [-0.02, -1, 0.02], pie: 0, polo: [0, 1, 0] } } }), { cam: [56, 8], ciclo: 3.6, material: [pared(-0.135)] }) },
  1097: () => lanza({ cuerpo0: posSentadilla(0.8, { sep: 0.22, c: "goblet" }), cuerpo1: { ...pie({ sep: 0.22 }) }, de: [0, -0.12, 0.24], a: [0, 0.5, 0.12], hB: { h: [-0.1, 1, 0.1] }, vuelo: [0, 2.75, 0.2], cam: [44, 5], ciclo: 3.2 }),
  1098: () => medPecho(),
  1099: () => { const p = (h) => plancha({ h, zp: -1, sep: 0.2 }), bal = (z, h) => ({ w: [0.17, 0.275, z], h: h ?? [0.1, 0.1, 1], p: [0, -1, 0], polo: [1, 0.2, -0.8], poloEn: "mundo", dedos: 0.1 }), d = dos(enSuelo(zh, 0.22)).d, A = { ...p(0.57), br: { i: bal(zh), d } }, D = { ...p(0.36), br: { i: bal(zh), d } }, L = { ...p(0.56), br: { i: bal(zh + 0.36, [0, 0.35, 1]), d } }; return sec([[0, A], [0.05, A], [0.32, D], [0.54, L], [0.66, L], [0.94, A], [1, A]], { ciclo: 4, fin: 0.6, cam: [58, 11], material: [estera, { tipo: "balon", r: 0.12, m: "goma", en: (m) => V(0.17, 0.12, m.manos.i.w.z + 0.05) }] }) },
  1100: () => medPecho({ ciclo: 1.9 }),
  1101: () => medPecho(),
  1102: () => aprox(medPecho({ cuerpo1: { pel: [0, 0.9, 0.3], giro: { f: 12, l: 0, r: 0 }, esp: { ...cero }, pi: { i: { planta: [0.12, 0.56], yaw: 4, talon: 0 }, d: { planta: [-0.12, -0.28], yaw: 6, talon: 40 } } }, cuerpo0: { ...pie(), pi: { i: { planta: [0.12, 0.04], yaw: 4, talon: 0 }, d: { planta: [-0.12, -0.02], yaw: 6, talon: 0 } }, giro: { f: 2, l: 0, r: 0 } } }), "muestra el paso y el lanzamiento, no la carrera posterior"),
  1103: () => flexBalon(0.13, 0.075),
  1104: () => golpe(),
  1105: () => { const b = base("banco").p; return lanza({ cuerpo0: b, de: [0, -0.06, 0.25], a: [0, 0.0, 0.52], hA: { h: [-0.1, 0.5, 0.8] }, hB: { h: [-0.1, 0.3, 1] }, vuelo: [0, 1.75, -0.42], cam: [62, 10], material: base("banco").m }) },
  1106: () => dominada({ ag: "mix", ancho: 0.24 }),
  1107: () => sec([[0, PL()], [0.05, PL()], [0.28, PL(0.22)], [0.52, PIKE], [0.66, PIKE], [0.94, PL()], [1, PL()]], { ciclo: 5, fin: 0.59, cam: [66, 9], material: [estera] }),
  1108: () => bajaAntebrazos(),
  1109: () => pasoBanda("lat"),
  1110: () => muscleUp({ kip: 0.6 }),
  1111: () => muscleUp({ kip: 0.35 }),
  1112: () => flexBalon(0.29, 0.085),
  1113: () => abdominal({ sube: 0.6 }),
  1114: () => abdominal({ sube: 0.4, giro: 36, alt: true }),
  1115: () => abdominal({ sube: 0.4, giro: 36, alt: true, manos: "cruzados" }),
  1116: () => curl({ ag: "pro" }),
  1117: () => triceps({ al: 170, de: 118, a: 8, g: "barra", ax: 0, fx: 0, cam: [56, 6] }),
  1118: () => est({ ...pie(), br: { i: ap([0.2, 1.4, 0.55], [0, 1, 0.1], [0, 0, 1], { polo: [0.6, -1, -0.2] }), d: dos(B.cuelga).d } }, { ...pie({ f: 32, z: -0.2 }), pel: [0, 0.945, -0.2], cab: { f: -14 } }, { cam: [66, 7], material: [pared(0.6)] }),
  1119: () => dominada({ uno: 1, ag: "sup", ancho: 0.09, reposo: { g: [-0.07, 2.255, 0.03], eje: [-1, 0, 0], polo: [0.4, -1, 0.5], dedos: 1 } }),
  1120: () => mod(fondoBanco(), (q) => ({ br: lado(q.br, B.cintura) })),
  1121: () => golpe(1),
  1122: () => remo({ uno: 1, g: "nada", ag: "neu", ancho: 0.14, f: 56, material: [{ tipo: "enlace", n: 1, r: 0.019, m: "toalla", de: (m) => [[m.manos.i.g.clone().add(V(0, 0.05, 0)), m.manos.i.g.clone().add(V(0, -0.4, 0))]] }] }),
  1123: () => gemBurro({ una: 1, escalon: 0 }),
  1124: () => gemelos({ una: 1 }),
  1125: () => pistola(),
  1126: () => abdominal({ sube: 0.62 }),
  1127: () => flexPata([0.85, -0.02, -1]),
  1128: () => estTriceps(),
  1129: () => conU((u) => ({ ...supinoSuelo(), hombros: [0, 0.115, -0.472], giro: { f: lerp(-88, -99, u), l: 0, r: 0 }, esp: { f: lerp(-9, 12, u), l: 0, r: 0 }, br: B.suelo }), { ciclo: 4, cam: [72, 9], material: [estera] }),
  1130: () => puente(),
  1131: () => sentadoCuerda(),
  1132: () => sec([[0, PL()], [0.04, PL()], [0.22, PIKE], [0.32, PIKE], [0.48, PL(0.22)], [0.64, COBRA], [0.76, COBRA], [0.95, PL()], [1, PL()]], { ciclo: 6.4, fin: 0.7, cam: [66, 9], material: [estera] }),
  1133: () => flexion({ salto: 0.1 }),
  1134: () => zancada({ modo: "atras", brazosU: (u) => arco(lerp(4, 174, u)) }),
  1135: () => sentadoCuerda({ cam: [48, 10] }),
  1136: () => sentadilla({ c: "frente", sep: 0.25, yaw: 26 }),
  1137: () => sentadilla({ c: "libre", sep: 0.25, yaw: 24, tronco: 16, brazosU: () => ag([0.16, 1.0, 0.46], { polo: [0.6, -1, -0.5] }), extra: [{ tipo: "fijo", piezas: (k) => [k.tubo([-0.42, 1.0, 0.46], [0.42, 1.0, 0.46], 0.018, "acero"), ...[-1, 1].flatMap((s) => [k.perfil([s * 0.42, 0, 0.46], [s * 0.42, 1.02, 0.46], 0.05), k.en(k.caja(0.07, 0.04, 0.5), s * 0.42, 0.02, 0.46)])] }], cam: [64, 7] }),
  1138: () => cargada({}),
  1139: () => bajaAntebrazos(1),
  1140: () => abdominal({ sube: 0.55 }),
  1141: () => extBalon(B.nuca, { giro: 34, alt: 1 }),
  1142: () => dominada({ ag: "neu", ancho: 0.24 }),
  1143: () => conU((u) => { const a = lerp(-3, 52, u); return { pel: [0, 0.6, 0.02], giro: { f: lerp(-4, -24, u), l: 0, r: 0 }, esp: { f: 22 * u, l: 0, r: 0 }, cab: { f: 6 * u }, pi: { m: [0.05, S(a), C(a)], s: [0.03, S(a - lerp(86, 112, u)), C(a - lerp(86, 112, u))], pie: 6, polo: [0, 1, 0] }, br: ap([0.21, 0.545, -0.07], [0.5, -0.35, 0.7], [-0.4, -0.9, 0], { polo: [0.9, 0.2, -1] }) } }, { cam: [60, 8], material: [{ tipo: "balon", r: 0.29, p: [0, 0.27, -0.02] }] }),
  1144: () => flexion(),
  1145: () => flexion({ manosY: 0.215, ancho: 0.2, baja: 0.32, h: [0.3, -0.2, 1], material: [{ tipo: "bosu", p: [0, 0, 0.24] }] }),
  1146: () => flexion({ manosY: 0.3, ancho: 0.24, baja: 0.33, material: [{ tipo: "bosu", inv: 1, p: [0, 0, 0.22] }] }),
  1147: () => flexBalon(0.29, 0.17),
  1148: () => flexBalon(0.29, 0.17),
  1149: () => flexPared(),
  1150: () => flexPared(24, 36),
  1151: () => flexion({ manosY: 0.06, ancho: 0.1, codosPeg: 1, puño: "z", material: eq() }),
  1152: () => flexPata([-0.62, -0.42, -0.8]),
  1153: () => flexBalon(0.13, 0.095),
  1154: () => bajaAntebrazos(),
  1155: () => { const uno = (t) => { const u = claves(t, [[0, 0], [0.04, 0], [0.34, 1], [0.4, 1], [0.64, 0], [1, 0]]), k = claves(t, [[0, 0], [0.62, 0], [0.76, 1], [0.86, 1], [0.99, 0], [1, 0]]), p = plancha({ h: lerp(0.545, 0.2, u) + 0.03 * k, zp: -1, sep: 0.1 }); return { ...p, esp: { f: 14 * k, l: 0, r: 0 }, br: { ...enSuelo(zh, 0.25), prot: 14 * k } } }; return ejercicio(uno, { ciclo: 5, fin: 0.37, cam: [66, 10], material: [estera] }) },
  1156: () => flexT(),
  1157: () => sentadilla({ c: "frente" }),
  1158: () => abdominal({ sube: 0.26 }),
  1159: () => anda({ corre: 1, sitio: 1, ciclo: 0.5, alza: 0.11, f: 14 }),
  1160: () => flexion({ uno: 1, brazoLibre: { a: [1, 0.06, 0.05], f: [1, 0.04, 0.05], en: "mundo", eje: [0, 0.2, 1], dedos: 0.1 } }),
  1161: () => puente(),
  1162: () => estCruzado(),
  1163: () => dominada({ tras: 1, ancho: 0.44 }),
  1164: () => isquioTumbado({ cuerda: 1 }),
  1165: () => conU((u) => { const x = lerp(48, 0, u); return { ...rodillas(), pel: [0, 0.055 + 0.4356 * C(x), -0.4356 * S(x)], giro: { f: lerp(38, -2, u), l: 0, r: 0 }, cab: { f: -10 * (1 - u) }, br: B.cintura } }, { cam: [64, 8], material: [estera, { tipo: "banda", cerrada: true, poste: [0, 0.5, -1.2], puntos: (m) => { const h = m.P.Hips; return [V(0, 0.5, -1.2), h.clone().add(V(-0.17, -0.02, -0.02)), h.clone().add(V(-0.1, -0.03, 0.13)), h.clone().add(V(0.1, -0.03, 0.13)), h.clone().add(V(0.17, -0.02, -0.02))] } }] }),
  1166: () => cadPie({ dir: "frente", f: 0, de: -6, a: 48, apoyo: B.cintura, cam: [66, 7], material: [{ tipo: "banda", poste: [0.1, 0.18, -1.05], puntos: (m) => [V(0.1, 0.18, -1.05), m.pies.i.t.clone().add(V(0, 0, -0.05))] }] }),
  1167: () => curl({ en: "sentado", g: M, mat: pies2() }),
  1168: () => press({ g: M, sobre: "sentado", dir: 4, arriba: false, ancho: 0.24, mat: [bandaEspalda()], cam: [44, 9] }),
  1169: () => abduccion({ banda: miniRod }),
  1170: () => press({ g: M, sobre: "sentado", arriba: false, ancho: 0.3, mat: [{ tipo: "banda", tramos: 2, puntos: (m) => [[V(0.19, 0.42, 0.04), m.manos.i.g], [V(-0.19, 0.42, 0.04), m.manos.d.g]] }] }),
  1171: () => remoSentado({ suelo: 1, ag: "neu", ancho: 0.16, material: [{ tipo: "banda", puntos: (m) => { const a = m.pies.i.t.clone().add(V(0, 0.04, 0.1)), b = m.pies.d.t.clone().add(V(0, 0.04, 0.1)); return [m.manos.i.g, a.clone().add(V(0.05, 0, -0.06)), a, b, b.clone().add(V(-0.05, 0, -0.06)), m.manos.d.g] } }] }),
  1172: () => piernasSuelo({ de: 22, a: 104, rod: 92, rodA: 112, cad: 34 }),
  1173: () => fondo({ f: 6 }),
  1174: () => jalon({ ag: "sup", ancho: 0.22, agarre: "barra" }),
  1175: () => dominada({ ag: "sup", ancho: 0.24 }),
  1176: () => hiperInv({ balon: 1 }),
  1177: () => hiperInv(),
  1178: () => planchaInv(),
  1179: () => fondo({ anillas: 1 }),
  1180: () => conU((u) => ({ ...cuadrupedia(), pel: [0, lerp(0.42, 0.3, u), lerp(0.04, -0.26, u)], giro: { f: lerp(80, 74, u), l: 0, r: 0 }, cab: { f: -16 }, pi: { t: [0.36, 0.085, -0.34], pie: 72, punta: 62, yaw: 20, polo: [1.4, -0.6, 0.6] }, br: ap([0.2, 0.05, 0.52], [0, 0, 1], [0, -1, 0], { polo: [0.6, 0, -1] }) }), { ciclo: 5, cam: [46, 12], material: [estera] }),
  1181: () => { const a = dominada({ ancho: 0.42 }), b = dominada({ tras: 1, ancho: 0.42 }); return { ...a, ciclo: 8.4, fin: 0.23, pose: (t) => (t < 0.5 ? a.pose(t * 2) : b.pose(t * 2 - 1)) } },
  1182: () => conFoam((u) => ({ pel: [0, 0.235, lerp(-0.12, 0.16, u)], giro: { f: -84, l: 0, r: 0 }, esp: { f: 10, l: 0, r: 0 }, cab: { f: 14 }, pi: { planta: [0.15, 0.56], yaw: 4, talon: 0 }, br: B.cruzados }), [0, 0.075, -0.24]),
  1183: () => { const y = 0.15; return conU((u) => { const p = plancha({ h: 0.44, zp: -1.02, sep: 0.09 }), k = lerp(-0.05, 0.035, u); return { ...p, pel: [0, p.pel[1] - 0.02 * u, p.pel[2] + k], pi: { planta: [0.09, -1.11], talon: lerp(66, 84, u), yaw: 0, polo: [0, -1, 0.2] }, br: { a: [0.04, -1, lerp(0.05, 0.42, u)], f: [-0.1, 0.02, 1], eje: [0, 1, 0], dedos: 0.9 } } }, { ciclo: 4, cam: [68, 9], material: [estera, { tipo: "foam", en: (m) => ({ p: V(0, 0.075, m.manos.i.codo.clone().lerp(m.manos.i.w, 0.5).z) }) }] }) },
  1184: () => est({ ...rodillas({ f: 48 }), pel: [0, 0.4, -0.2], giro: { f: 52, l: 0, r: 0 }, esp: { f: 16, l: 0, r: 0 }, cab: { f: -10 }, br: ap([0.18, 0.2, 0.42], [0, 0, 1], [0, -1, 0]) }, { pel: [0, 0.4, -0.16], giro: { f: 80, l: 0, r: 0 }, esp: { f: -4, l: 0, r: 0 }, cab: { f: -4 }, br: ap([0.18, 0.2, 0.8], [0, 0, 1], [0, -1, 0]) }, { cam: [68, 9], material: [estera, { tipo: "foam", en: (m) => ({ p: V(0, 0.075, m.manos.i.w.z + 0.03) }) }] }),
  1185: () => conFoam((u) => ({ pel: [0, 0.27, lerp(-0.09, 0.03, u)], giro: { f: -58, l: 0, r: 0 }, esp: { f: 6, l: 0, r: 0 }, cab: { f: 14 }, pi: { planta: [0.13, 0.52], yaw: 4, talon: 0 }, br: ap([0.22, 0.05, -0.5], [0.2, 0, -1], [0, -1, 0], { polo: [0.4, 0.2, -1] }) }), [0, 0.075, 0.02]),
  1186: () => piernasSuelo({ de: 8, a: 104, rod: 4, rodA: 112, cad: 16, x: 0.13, brazosO: { a: [0.2, 1, 0.02], f: [0.08, 1, 0.0], en: "mundo", eje: [0, 1, 0], dedos: 0.05 }.a && { a: [0.22, 0.02, -1], f: [0.1, 0.0, -1], en: "mundo", eje: [0, 1, 0.1], dedos: 0.05 }, extra: [{ tipo: "foam", largo: 0.3, en: (m) => ({ p: m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5).addScaledVector(m.pies.i.pierna, 0.05), e: m.pies.i.pierna.clone().cross(V(1, 0, 0)).normalize() }) }] }),
  1187: () => conU((u) => ({ ...sentadoSuelo({ f: lerp(2, 24, u) }), esp: { f: 6 * u, l: 0, r: 0 }, cab: { f: -8 * u }, br: ap([0.2, 0.36, lerp(0.34, 0.66, u)], [0, 0, 1], [0, -1, 0], { polo: [0.8, 0.2, -0.8], dedos: 0.3 }) }), { ciclo: 4.6, cam: [60, 11], material: [estera, { tipo: "foam", en: (m) => ({ p: V(0, 0.255, m.manos.i.w.z + 0.05) }) }] }),
  1188: () => conU((u) => { const g = [0.2, lerp(-0.34, -0.02, u), lerp(0.4, 0.52, u)]; return { ...sentadoSuelo({ f: lerp(-6, -20, u) }), esp: { f: 6, l: 0, r: 0 }, pi: { i: { m: [0.05, lerp(0, 0.42, u), 1], s: [0.03, lerp(-0.03, 0.42, u), 1], pie: 8, polo: [0, 1, 0] }, d: dos(sentadoSuelo().pi).d }, br: { g, en: "pecho", eje: [-1, 0, 0], polo: [0.8, -1, 0], dedos: 0.6 } } }, { ciclo: 4.6, cam: [60, 11], material: [estera, { tipo: "foam", en: (m) => ({ p: cen(m) }) }] }),
  1189: () => est({ ...inclinado(16, { s: 8, sep: 0.15 }), br: { g: [0.2, 0.76, 0.25], eje: [-1, 0, 0], polo: [0.8, 0, -1], poloEn: "mundo", dedos: 0.6 } }, { ...inclinado(88, { s: 10, k: 0.36, sep: 0.15 }), esp: { f: 8, l: 0, r: 0 }, cab: { f: 0 }, br: { g: [0.2, 0.24, 0.27], eje: [-1, 0, 0], polo: [0.8, 0, -1], poloEn: "mundo", dedos: 0.6 } }, { cam: [70, 7], material: [{ tipo: "foam", en: (m) => ({ p: cen(m) }) }] }),
  1190: () => trepa(),
  1191: () => { const h = ap([0.12, 0.72, 0.34], [-0.3, -0.2, 0.9], [0, -1, 0.1], { polo: [0.9, 0.2, -1] }), P = (y, z, tal) => ({ pel: [0, y, z], pi: { i: { planta: [0.12, 0.46], yaw: 2, talon: 0 }, d: { planta: [-0.12, -0.46], yaw: 4, talon: tal, polo: [0, 0, 1] } } }); return est({ ...P(0.86, 0.02, 8), giro: { f: 24, l: 0, r: 0 }, esp: { ...cero }, br: { ...h, w: [0.12, 0.77, 0.28] } }, { ...P(0.7, 0.12, 14), giro: { f: 22, l: 0, r: 0 }, br: { ...h, w: [0.12, 0.66, 0.38] } }, { cam: [70, 7] }) },
  1192: () => giroRuso(),
  1193: () => remo({ f: 34, g: "nada", ag: "neu", ancho: 0.2, de: [0.2, -0.05, 0.56], a: [0.26, -0.2, 0.12] }),
  1194: () => dominada({ ancho: 0.36, sube: 0.075, f: [-1, -9] }),
  1195: () => sentadoTalon({ f: 26, pieA: -22 }),
  1196: () => { const pi = { i: { m: [0.75, 0.42, 0.55], s: [-1, -0.14, 0.26], pie: 0, polo: [0.6, 1, 0] }, d: dos(sentadoSuelo().pi).d }, br = (y, z) => ({ i: ap([0.24, 0.085, z], [0.3, -0.45, -1], [0, -1, 0.3]), d: ap([0.27, y, 0.26], [0.7, 0, 0.5], [0, -1, 0], { polo: [-0.5, -1, 0.2] }) }); return est({ ...sentadoSuelo({ f: -2 }), pi, giro: { f: -2, l: 0, r: 10 }, br: br(0.38, -0.2) }, { giro: { f: 10, l: 0, r: 14 }, esp: { f: 6, l: 0, r: 16 }, pi: { i: { ...pi.i, m: [0.86, 0.28, 0.5] }, d: pi.d }, br: br(0.31, -0.1) }, { cam: [30, 12], material: [estera] }) },
  1197: () => pataSentado({ ambas: 1 }),
  1198: () => { const m = ap([0.16, 0.66, 0.3], [0, -0.1, 1], [0, -1, 0], { polo: [0.9, 0.2, -1] }); return est({ ...sentado(), br: m }, { ...sentado({ f: 56 }), esp: { f: 14, l: 0, r: 0 }, cab: { f: 0 }, br: { ...m, w: [0.17, 0.4, 0.52], h: [0, -0.8, 0.4], p: [-0.2, -0.4, -0.8] } }, { cam: [70, 8], material: [banco(0, { z: 0.02, union: 0.12 })] }) },
  1199: () => { const pi = { i: { t: [-0.21, 0.095, 0.4], pie: 0, yaw: 0, polo: [0.25, 1, 0.1] }, d: dos(sentadoSuelo().pi).d }, br = (o) => ({ i: ap([0.2, 0.085, -0.24], [0.4, -0.45, -1], [0, -1, 0.3]), d: { a: [0.28, -0.3, 0.85], f: [0.2, 0.85, 0.35], en: "mundo", eje: [-1, 0.2, 0], dedos: 0.1, ...o } }); return est({ ...sentadoSuelo({ f: 2 }), pi, giro: { f: -8, l: 0, r: 8 }, esp: { f: 0, l: 0, r: 14 }, br: br() }, { giro: { f: -8, l: 0, r: 16 }, esp: { f: 0, l: 0, r: 40 }, cab: { f: 0, r: 16 }, br: br({ a: [0.42, -0.32, 0.8] }) }, { cam: [28, 12], material: [estera] }) },
  1200: () => alterna((u) => ({ ...sentadoSuelo({ f: 0 }), pi: { planta: [0.13, 0.5], yaw: 4, talon: 0 }, esp: { f: 6, l: 30 * u, r: 0 }, br: B.nuca }), { cam: [26, 9], ciclo: 5, material: [estera, pared(-0.14)] }),
  1201: () => { const p = (f, w) => ({ ...sentadoSuelo({ f, ab: 40, pieA: -6 }), esp: { f: f * 0.25, l: 0, r: 0 }, cab: { f: -f * 0.2 }, br: ap(w, [0, 0, 1], [0, -1, 0], { polo: [0.8, 0.1, -1] }) }); return est(p(14, [0.14, 0.085, 0.24]), p(50, [0.14, 0.05, 0.72]), { cam: [40, 14], material: [estera] }) },
  1202: () => piernasSuelo({ de: 3, a: 104, rod: 3, rodA: 116 }),
  1203: () => femoral({}),
  1204: () => deslizaPuente(),
  1205: () => dominada({ ancho: 0.22 }),
  1206: () => flexTapa(),
  1207: () => flexToque("hombro"),
  1208: () => lateralPl({ piernaA: 36 }),
  1209: () => lateralPl({}),
  1210: () => mod(piernasColgado({ apoyo: 1, alt: 1 }), (q, u, t) => { const s = t < 0.5 ? 1 : -1, x = 52 * X.vaiven((t * 2) % 1) * s, k = (o) => ({ m: [S(x) + o * 0.03, -C(x), 0.06], s: [S(x) + o * 0.02, -C(x), 0.02], pie: 24, polo: [0, 0, 1] }); return { giro: { f: 0, l: -8 * S(x), r: 0 }, esp: { f: 0, l: 12 * S(x), r: 0 }, pi: { i: k(1), d: k(-1) } } }),
  1211: () => cadPie({ dir: "lado", de: 3, a: 40, apoyo: B.cintura }),
  1212: () => { const p = deLado(), d = { a: [-1, -0.04, 0.06], f: [-1, -0.02, 0.05], en: "mundo", eje: [0, 1, 0], dedos: 0.1 }, pi = { i: { m: [0.62, 0.0, 0.8], s: [0.85, -0.36, -0.3], pie: 0, polo: [0.4, 0.6, 1] }, d: p.pi.d }; return est({ ...p, pi, br: { i: ap([-0.3, 0.1, 0.34], [-0.5, 0, 0.6], [0, -1, 0], { polo: [0.4, 1, 0.3] }), d } }, { giro: { f: 0, l: -90, r: 12 }, br: { i: ap([-0.95, 0.14, 0.22], [-1, 0, 0.1], [0, -1, 0], { polo: [0.2, 1, 0.3], dedos: 0.6 }), d } }, { cam: [24, 14], material: [{ ...estera, yaw: 90 }] }) },
  1213: () => inv(lateralPl({ mano: true, baja: 0.34 })),
  1214: () => { const i = (h, p) => ({ w: [0.17, -0.05, 0.43], en: "pecho", h, p, polo: [0.7, -1, 0], dedos: 0.05 }), d = (w, h) => ({ w, en: "pecho", h, p: [0.4, 0.2, -1], polo: [-1, -0.8, 0], dedos: 0.5 }); return est({ ...pie(), br: { i: i([0, 0, 1], [0, -1, 0]), d: d([-0.07, -0.12, 0.36], [1, 0.1, 0.4]) } }, { br: { i: i([0, 0.95, 0.3], [0, -0.3, 0.95]), d: d([0.02, 0.05, 0.47], [1, 0.15, -0.05]) } }, { cam: [58, 7] }) },
  1215: () => alter(dominada({ ancho: 0.4, lateral: 0.17 })),
  1216: () => tocaPies({ mismo: 1 }),
  1217: () => flexion({ uno: 1, sep: 0.3 }),
  1218: () => puente({ una: 1 }),
  1219: () => gemelos({ una: 1, escalon: 0.07, apoyo: { i: { a: [0.14, -1, 0.02], f: [0.1, -1, 0.06], eje: [0, 0, 1], dedos: 1 }, d: dos(B.cintura).d }, material: eq({ mano: "i" }) }),
  1220: () => conU((u) => ({ pel: [-0.02, lerp(0.955, 0.7, u), lerp(0, -0.1, u)], giro: { f: lerp(2, 20, u), l: 0, r: 0 }, esp: { ...cero }, cab: { f: -8 * u }, pi: { i: { planta: [-0.09, lerp(0, -0.78, u)].map((v, k) => (k ? v : 0.09)), y: 0.03, yaw: 2, talon: lerp(0, 38, u), polo: [0, -0.2, 1] }, d: { planta: [-0.09, 0.02], y: 0.03, yaw: 4, talon: 0 } }, br: B.cintura }), { cam: [70, 7], material: [{ tipo: "cajon", t: [0.5, 0.02, 1.5], m: "goma", p: [0, 0, -0.36] }, { tipo: "plataforma", t: [0.13, 0.012, 0.3], m: "oro", en: (m) => ({ p: V(0.09, 0.027, m.pies.i.t.z + 0.05) }) }] }),
  1221: () => pistola(),
  1222: () => sissy(),
  1223: () => abdominal({ sube: 1 }),
  1224: () => abdominal({ sube: 1, manos: "cruzados" }),
  1225: () => esqui(),
  1226: () => gatoPiel(),
  1227: () => prensa({ una: 1 }),
  1228: () => prensa({ gemelo: 1 }),
  1229: () => prensa(),
  1230: () => prensa({ cam: [118, 14] }),
  1231: () => prensa({ cam: [88, 6] }),
  1232: () => prensa({ ancho: 0.27, yaw: 22 }),
  1233: () => prensa({ gemelo: 1 }),
  1234: () => hack({ sep: 0.09 }),
  1235: () => hack({ gemelo: 1 }),
  1236: () => prensa({ d: 4, gemelo: 1 }),
  1237: () => prensa({ d: 6, recl: -78 }),
  1238: () => prensa({ gemelo: 1, una: 1 }),
  1239: () => mazo(),
  1240: () => encoge({ smith: 1, ancho: 0.28, material: [{ tipo: "smith", z: 0.165 }] }),
  1241: () => mil({ g: "smith", tras: 1, ancho: 0.4 }),
  1242: () => press({ g: "smith" }),
  1243: () => buenosDias({ smith: 1, rod: 22 }),
  1244: () => remoSmith(),
  1245: () => sentadilla({ smith: 1, prof: 0.9 }),
  1246: () => press({ g: "smith", ancho: 0.21 }),
  1247: () => pesoMuerto({ smith: 1, y0: 0.3 }),
  1248: () => press({ g: "smith", inc: -20 }),
  1249: () => press({ g: "smith", inc: -20, ag: "sup", ancho: 0.3 }),
  1250: () => sentadilla({ c: "frontal", smith: 1 }),
  1251: () => sentadilla({ smith: 1 }),
  1252: () => sentadilla({ smith: 1, sep: 0.24, yaw: 24 }),
  1253: () => { const d = puente({ alto: 0.42, c: "barra" }); return { ...d, material: d.material.map((m) => (m.tipo === "barra" ? { tipo: "smith", z: 0.03, en: (q) => q.manos.i.g } : m)) } },
  1254: () => press({ g: "smith", inc: 32 }),
  1255: () => press({ g: "smith", inc: 32, ag: "sup", ancho: 0.3 }),
  1256: () => A.prensaMulti(),
  1257: () => sentadilla({ smith: 1, tronco: 40 }),
  1258: () => arrastre({ mat: [{ tipo: "smith", z: 0.21 }] }),
  1259: () => press({ g: "smith", inc: -20, ancho: 0.21 }),
  1260: () => { const b = base("banco", { inc: 32 }), h = hombros({ ...b.p }); return inv(vertical(b, { x: 0.2, y0: h[1] + 0.565, y1: h[1] + 0.24, z: h[2] - 0.05, polo: [0.25, 0.6, 1], cam: [58, 10] })) && vertical(b, { x: 0.2, y0: h[1] + 0.565, y1: h[1] + 0.24, z: h[2] - 0.05, polo: [0.25, 0.6, 1], cam: [58, 10] }) },
  1261: () => press({ g: "smith", inc: -20, ancho: 0.21, ag: "sup" }),
  1262: () => remoSmith({ ancho: 0.14 }),
  1263: () => remoSmith({ uno: 1, ancho: 0.16 }),
  1264: () => aSmith(gemelos({ una: 1, c: "espalda" }), -0.105),
  1265: () => remoSmith({ codos: 1, ancho: 0.38 }),
  1266: () => aSmith(gemelos({ inverso: 1, c: "espalda" }), -0.105),
  1267: () => aSmith(gemelos({ inverso: 1, c: "espalda" }), -0.105),
  1268: () => remoSmith({ ag: "sup" }),
  1269: () => press({ g: "smith", ag: "sup", ancho: 0.3 }),
  1270: () => { const d = gemelos({ sent: { br: { i: ag([0.33, 0.7, 0.33], { polo: [0.8, 0.2, -1] }), d: dos(ag([0.33, 0.7, 0.33], { polo: [0.8, 0.2, -1] })).d } }, escalon: 0.08, material: [{ tipo: "smith", z: 0.33, en: (m) => m.pies.i.rodilla.clone().add(V(0, 0.1, 0)) }] }); return mod(d, (q) => ({ pi: { i: q.pi, d: { planta: [-0.3, 0.26], yaw: 12, talon: 0 } }, br: { i: { ...q.br.i, g: [0.33, 0.68 + q.pi.talon * 0.0022, 0.33] }, d: { ...q.br.d, g: [-0.33, 0.68 + q.pi.talon * 0.0022, 0.33] } } })) },
  1271: () => press({ g: "smith", sobre: "respaldo", arriba: false, ancho: 0.36 }),
  1272: () => muneca({ material: [{ tipo: "smith", z: 0.585 }] }),
  1273: () => press({ g: "smith", sobre: "sentado", arriba: false, ancho: 0.34 }),
  1274: () => encoge({ smith: 1, ancho: 0.28, material: [{ tipo: "smith", z: 0.165 }] }),
  1275: () => zancada({ c: "espalda", modo: "bulgara", smith: 1 }),
  1276: () => zancada({ c: "cintura", modo: "bulgara", bulgara: 0.5, piernaAtras: [{ tipo: "smith", z: -0.72, en: () => V(0, 0.52, 0) }] }),
  1277: () => sentadilla({ smith: 1 }),
  1278: () => muneca({ dePie: "tras", material: [{ tipo: "smith", z: -0.2 }] }),
  1279: () => mil({ g: "smith", tras: 1, ancho: 0.4 }),
  1280: () => aSmith(gemelos({ c: "espalda", escalon: 0.08 }), -0.105),
  1281: () => mil({ g: "smith" }),
  1282: () => sentadilla({ smith: 1, sep: 0.33, yaw: 34 }),
  1283: () => aSmith(gemelos({ c: "espalda", escalon: 0.08 }), -0.105),
  1284: () => menton({ material: [{ tipo: "smith", z: 0.185 }] }),
  1285: () => press({ g: "smith", ancho: 0.5 }),
  1286: () => press({ g: "smith", inc: -20, ancho: 0.5 }),
  1287: () => cargada({ final: "tiron", w: 0.42 }),
  1288: () => conU((u) => ({ ...mezclar(pie({ sep: 0.22, yaw: 12, y: 0.955, f: 4 }), inclinado(66, { s: 14, sep: 0.22, yaw: 12, k: 0.38 }), u), esp: { f: 0, l: 0, r: -34 * u }, br: { i: { g: [lerp(0.24, -0.14, u), lerp(0.84, 0.36, u), lerp(0.06, 0.3, u)], eje: [lerp(0, -0.8, u), 0, lerp(1, 0.6, u)], polo: [0.8, 0.2, -1], poloEn: "mundo", dedos: 1 }, d: { a: [-0.4, -0.9, -0.15 - 0.3 * u], f: [-0.25, -0.9, 0.1], eje: [0, 0, 1], dedos: 0.35 } } }), { cam: [32, 8], material: eq({ mano: "i" }) }),
  1289: () => cobra(1, { codos: 1 }),
  1290: () => flexion({ alt: 1, ciclo: 6.4, mueve: (p, u) => ({ ...p, giro: { ...p.giro, r: 0 }, pi: { i: mezclar(recta(p), { m: [0.85, -0.12, 0.35], s: [-0.1, -0.12, -1], pie: 40, polo: [1, 0.2, 0.4] }, u), d: quieta } }), cam: [48, 13] }),
  1291: () => { const p = (f, z) => ({ ...sentadoSuelo({ f }), br: ap([0.21, 0.05, z], [0.1, 0, 1], [0, -1, 0], { polo: [0.4, 0.2, -1] }) }); return est(p(-10, -0.24), { ...p(-34, -0.4), esp: { f: -10, l: 0, r: 0 }, cab: { f: -8 } }, { cam: [66, 10], material: [estera] }) },
  1292: () => ejercicio((t) => { const w = Math.sin(t * Math.PI * 2), s = Math.sign(w) * Math.pow(Math.abs(w), 0.8); return { ...sentadoSuelo({ f: -14 }), pi: { planta: [0.13, 0.5], yaw: 4, talon: 0 }, esp: { f: 8, l: 0, r: 42 * s }, cab: { f: 0, r: 6 * s }, br: B.nuca } }, { ciclo: 4.4, fin: 0.125, cam: [36, 11], material: [estera] }),
  1293: () => zancada({ c: "cintura" }),
  1294: () => impulso({ sent: 1 }),
  1295: () => { const d = sentadilla({ c: "frente", prof: 0.85, extra: [{ tipo: "bosu", inv: 1 }] }); return sube(d, 0.27, 0.16) },
  1296: () => sentadilla({ c: "libre", sep: 0.21, yaw: 20, brazosU: (u) => arco(lerp(174, 62, u)) }),
  1297: () => { const uno = (t) => { const q = claves(t, [[0, 0], [0.04, 0], [0.34, 1], [0.4, 1], [0.64, 0], [1, 0]]), k = claves(t, [[0, 0], [0.38, 0], [0.66, 1], [0.8, 1], [0.98, 0], [1, 0]]); return { ...posSentadilla(q, { sep: 0.21, yaw: 20 }), esp: { f: 0, l: 0, r: 38 * k }, br: arco(lerp(lerp(12, 78, q), 172, k)) } }; return ejercicio((t) => (t < 0.5 ? uno(t * 2) : espejo(uno(t * 2 - 1))), { ciclo: 8.4, fin: 0.36, cam: [36, 7] }) },
  1298: () => abdBalon({ sube: 0.5 }),
  1299: () => sentadilla({ c: "libre", sep: 0.22, yaw: 20, brazosU: (u) => arco(lerp(174, 34, u)) }),
  1300: () => A.arqueroDePie(),
  1301: () => mil({ tras: 1, ancho: 0.4 }),
  1302: () => gemelos({ escalon: 0.16 }),
  1303: () => gemelos({}),
  1304: () => _gemPared({ rod: 0.05 }),
  1305: () => { const pi = { i: { t: [0.1, 0.098, 0.31], pie: -10, yaw: 0, polo: [0, 0, 1] }, d: { planta: [-0.1, -0.1], yaw: 6, talon: 0, polo: [0, 0, 1] } }, g = (y, z) => ({ g: [0.08, y, z], eje: [0, 0.6, 1], polo: [0.8, -0.2, -1], poloEn: "mundo", dedos: 1 }); return est({ ...pie({ f: 8 }), pel: [0, 0.935, 0.04], pi, br: g(0.92, 0.42) }, { ...inclinado(68, { s: 3, k: 0.3 }), pel: [0, 0.91, -0.08], pi, br: g(0.5, 0.5) }, { cam: [70, 7], material: [cuerdaPie()] }) },
  1306: () => { const br = { a: [1, 0.04, 0.02], f: [1, 0.04, 0.05], en: "pecho", eje: [0, 0.1, 1], dedos: 0.1 }; return est({ ...pie({ sep: 0.2 }), br }, { giro: { f: 0, l: -4, r: 0 }, esp: { f: 0, l: -34, r: 0 } }, { cam: [14, 7] }) },
  1307: () => conU((u) => ({ ...pie({ y: 0.955 }), giro: { f: lerp(9, -9, u), l: 0, r: 0 }, esp: { f: lerp(-13, 13, u), l: 0, r: 0 }, cab: { f: lerp(4, -4, u) }, br: B.cintura }), { ciclo: 3.6, cam: [72, 6] }),
  1308: () => conU((u) => { const x = lerp(4, 112, u); return { ...pie({ x: -0.03 }), pi: { i: { m: [0.02, -1, 0.0], s: [0.02, -C(x), -S(x)], pie: 6, polo: [0, 0, 1] }, d: { planta: [-0.07, 0], yaw: 5 } }, br: B.cintura } }, { cam: [70, 7] }),
  1309: () => rodada({ dePie: 1 }),
  1310: () => A.maltesaAnillas(),
  1311: () => plancheS({ abre: 0.5 }),
  1312: () => { const p = deLado(); return conU((u) => { const x = lerp(1, 42, u); return { ...p, pi: { i: { m: [C(x), S(x), 0], s: [C(x), S(x), 0], pie: 0, polo: [0, 0, 1] }, d: p.pi.d } } }, { cam: [16, 11], material: [{ ...estera, yaw: 90 }] }) },
  1313: () => { const fly = (u) => lim((u - 0.45) / 0.55); return flexion({ alt: 1, ciclo: 7.4, mueve: (p, u) => { const k = fly(u), l = recta(p); return { ...p, giro: { ...p.giro, r: 0 }, br: { i: { ...p.br, w: mezclar(p.br.w, [0.26, 0.28, p.br.w[2] + 0.42], k) }, d: dos(p.br).d }, pi: { i: dos(quieta).d.planta ? { ...quieta, planta: [0.09, -1.09] } : quieta, d: { ...l, m: [-l.m[0], lerp(l.m[1], 0.2, k), l.m[2]], s: [-l.s[0], lerp(l.s[1], 0.22, k), l.s[2]] } } } } }) },
  1314: () => conU((u) => { const f = lerp(11, 41, u); return { pel: [0, 0.095 + 0.872 * C(f), 0.872 * S(f)], giro: { f, l: 0, r: 0 }, esp: { ...cero }, cab: { f: -6 }, pi: { planta: [0.1, -0.09 * u], yaw: 0, talon: lerp(6, 40, u), polo: [0, -0.4, 1] }, br: { g: [0.17, lerp(1.06, 1.36, u), lerp(0.68, 1.37, u)], eje: [-1, 0, 0], polo: [1, -0.6, 0], poloEn: "mundo", dedos: 1 } } }, { cam: [70, 5], material: [{ tipo: "anillas", correa: true, ancla: [0.2, 2.6, 0.4] }] }),
  1315: () => flexion({ manosY: 0.3, puño: "x", ancho: 0.27, material: [{ tipo: "anillas", correa: true, ancla: [0.24, 2.4, 0.22] }] }),
  1316: () => piernasColgado({ a: 108, rodA: 114, cad: 36 }),
  1317: () => remoInvertido({ correa: 1, ag: "neu", ancho: 0.2 }),
  1318: () => zancada({ c: "cintura", modo: "bulgara", bulgara: 0.42, piernaAtras: [{ tipo: "enlace", n: 2, r: 0.007, m: "cuerdaN", de: (m) => [0.05, -0.05].map((x) => [m.pies.d.t.clone().add(V(x, 0.02, -0.08)), V(-0.12, 2.5, -0.62)]) }, { tipo: "enlace", n: 1, r: 0.014, m: "goma", de: (m) => [[m.pies.d.t.clone().add(V(0.07, -0.02, -0.08)), m.pies.d.t.clone().add(V(-0.07, -0.02, -0.08))]] }] }),
  1319: () => nadador(),
  1320: () => fondoBanco({ piesY: 0.42 }),
  1321: () => rueda(),
  1322: () => { const d = pesoMuerto({ g: M, ag: "neu", ancho: 0.3, y0: 0.24 }); return { ...d, cam: [44, 9], material: [hexagonal] } },
  1323: () => fondoBanco(),
  1324: () => fondoBanco(),
  1325: () => fondoBanco({ piesY: 0.42 }),
  1326: () => tricepsApoyo({}),
  1327: () => estTriceps(),
  1328: () => cocon(B.nuca),
  1329: () => ({ ...jalon({ ag: "neu", ancho: 0.2, dos: 0.2, agarre: E }), cam: [128, 9] }),
  1330: () => { const d = puente(); return ejercicio((t) => { const u = claves(t, [[0, 0], [0.04, 0], [0.24, 1], [0.76, 1], [0.96, 0], [1, 0]]), g = claves(t, [[0, 0], [0.26, 0], [0.4, 1], [0.6, -1], [0.74, 0], [1, 0]]), q = d.pose(0.05 + 0.41 * lim(u, 0.001, 0.999)); return { ...q, giro: { ...q.giro, r: 0, l: 0 }, esp: { ...q.esp, r: -9 * g }, pel: undefined, hombros: q.hombros, ...(g && { giro: { ...q.giro, l: 0, r: 8 * g } }) } }, { ciclo: 6, fin: 0.41, cam: [52, 14], material: d.material }) },
  1331: () => alter(piernasSuelo({ a: 82, giro: 18 })),
  1332: () => alter(piernasSuelo({ a: 82, giro: 18 })),
  1333: () => conU((u) => ({ ...mezclar(pie({ sep: 0.16 }), { ...inclinado(108, { s: 4, sep: 0.16, k: 0.3 }), esp: { f: 16, l: 0, r: 0 }, cab: { f: 6 } }, u), br: { a: [lerp(1, 0.02, u), lerp(0, 0.1, u), lerp(0.02, 1, u)], f: [lerp(1, -0.05, u), lerp(0, 0.12, u), lerp(0.02, 1, u)], en: "pecho", eje: [lerp(0, -0.8, u), 0.3, lerp(1, 0.1, u)], dedos: 0.05 } }), { cam: [58, 8], ciclo: 4.4 }),
  1334: () => est({ ...pie(), br: { w: [0.05, -0.02, 0.48], en: "pecho", h: [-1, 0.2, 0.1], p: [0, 0, 1], polo: [1, -0.3, 0], dedos: 0.35 } }, { esp: { f: -5, l: 0, r: 0 }, br: manosArriba() }, { cam: [48, 6] }),
  1335: () => cobra(1),
  1336: () => est({ ...sentadoSuelo({ f: -4 }), br: arco(58) }, { ...sentadoSuelo({ f: -30 }), esp: { f: 8, l: 0, r: 0 }, pi: { m: [0.03, S(42), C(42)], s: [0.02, S(42), C(42)], pie: 34, polo: [0, 1, 0.2] }, br: arco(96) }, { cam: [66, 9], material: [estera] }),
  1337: () => piernasColgado({ apoyo: "codos" }),
  1338: () => zancada({ modo: "adelante", c: "cintura" }),
  1339: () => fondoBanco({ piesY: 0.42, extra: [muslos] }),
  1340: () => dominada({ ag: "sup", ancho: 0.17, extra: cinturon }),
  1341: () => lateral({ cosaca: 1, c: "goblet" }),
  1342: () => abdominal({ sube: 0.4, manos: mDisco(-0.1, 0.24), extra: [enManos] }),
  1343: () => abdDeclinado({ manos: mDisco(-0.1, 0.24), extra: [enManos] }),
  1344: () => gemBurro({ extra: [{ tipo: "disco", r: 0.17, en: (m) => ({ p: m.P.Hips.clone().add(V(0, 0.155, 0.06)), e: V(0, 1, 0) }) }] }),
  1345: () => flexion({ salto: 0.08, material: [espalda] }),
  1346: () => frontal({ extra: [espalda] }),
  1347: () => eleva({ plano: 0, ag: "pro", a: 90, g: M }),
  1348: () => piernasColgado({ a: 106, rodA: 96, cad: 38, extra: [{ tipo: "libre", crear: (k) => { const g = k.mancuerna(1); return { obj: g, mover: (m) => k.ejeX(g, m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5).addScaledVector(m.pies.i.pierna, 0.07), V(1, 0, 0)) } } }] }),
  1349: () => extBalon(mDisco(-0.1, 0.2), { material: [enManos] }),
  1350: () => conU((u) => ({ ...rodillas({ f: lerp(6, -3, u) }), br: arco(lerp(10, 172, u), { dedos: 1 }) }), { ciclo: 3.2, cam: [56, 7], material: [estera, ...eq()] }),
  1351: () => zancada({ c: M, modo: "adelante", brazosU: (u) => arco(lerp(2, 96, u), { dedos: 1 }) }),
  1352: () => muscleUp({ kip: 0.3, material: [{ tipo: "dominadas", y: 2.35 }, ...cinturon] }),
  1353: () => muscleUp({ kip: 0.3, material: [{ tipo: "dominadas", y: 2.35 }, ...cinturon] }),
  1354: () => dominada({ uno: 1, ancho: 0.12, extra: cinturon }),
  1355: () => abdBalon({ sube: 0.4, brazosU: () => ({ ...mDisco(0.5, 0.12), polo: [1, 0, -0.2] }), extra: [enManos] }),
  1356: () => dominada({ extra: cinturon }),
  1357: () => pajaro({ f: 58 }),
  1358: () => giroRuso({ g: "disco", brazosO: mDisco(-0.14, 0.32), material: [enManos] }),
  1359: () => giroRuso({ g: "disco", pies: true, brazosO: mDisco(-0.14, 0.32), material: [enManos] }),
  1360: () => giroRuso({ g: "disco", brazosO: mDisco(-0.14, 0.32), material: [enManos] }),
  1361: () => curl({ en: "sentadoBalon", g: M }),
  1362: () => rotacion({ en: "sentadoBalon", br: mDisco(-0.1, 0.28), material: [enManos] }),
  1363: () => lateralT({ en: "sentadoBalon", ambos: false, inversa: 0.2, br: { i: { a: [0.3, -1, 0.02], f: [0.12, -1, 0.05], eje: [0, 0, 1], dedos: 1 }, d: dos(B.cintura).d }, material: eq({ mano: "i" }) }),
  1364: () => sissy(1),
  1365: () => sentadilla({ c: M }),
  1366: () => curl({ g: M }),
  1367: () => conU((u) => ({ ...pie(), br: { a: [0.06, -0.02, 1], f: [lerp(0.03, -0.14, u), 0, 1], en: "pecho", eje: [0, 1, 0.05], dedos: lerp(0.8, 1, u) } }), { ciclo: 3.4, cam: [40, 8], material: eq() }),
  1368: () => fondo({ barra: 1, extra: cinturon }),
  1369: () => zancada({ c: M, modo: "adelante" }),
  1370: () => _svend(),
  1371: () => fondoBanco({ piesY: 0.42, extra: [muslos] }),
  1372: () => fondoBanco({ extra: [muslos] }),
  1373: () => fondo({ f: 5, extra: cinturon }),
  1374: () => rodada(),
  1375: () => dominada({ ancho: 0.5 }),
  1376: () => dominada({ tras: 1, ancho: 0.5 }),
  1377: () => flexion({ ancho: 0.42 }),
  1378: () => fondo({ ancho: 0.37, f: 28 }),
  1379: () => anda({ corre: 1, ciclo: 0.62, alza: 0.36, f: 13 }),
  1380: () => { const pi = { i: { planta: [0.15, 0.4], yaw: 4, talon: 0 }, d: { planta: [-0.12, -0.78], yaw: 0, talon: 66, polo: [0, -1, 0.3] } }, h = (w, o) => ap(w, [0, 0, 1], [0, -1, 0], { polo: [0.6, 0.2, -1], ...o }), d = { ...dos(h([0.13, 0.05, 0.42])).d }; return est({ pel: [0, 0.4, -0.14], giro: { f: 70, l: 0, r: 0 }, esp: { ...cero }, cab: { f: -14 }, pi, br: { i: h([0.33, 0.05, 0.42]), d } }, { esp: { f: 0, l: 0, r: 56 }, cab: { f: -4, r: 20 }, br: { i: { ...h([0.34, 1.12, 0.26]), h: [0.1, 1, 0], p: [1, 0, 0.1], polo: [1, 0, -0.5] }, d } }, { cam: [42, 10], material: [estera] }) },
  1381: () => ejercicio((t) => { const w = t * Math.PI * 4; return { ...pie(), br: { w: [0.18, -0.05, 0.48], en: "pecho", h: [0.5 * Math.cos(w), 0.5 * Math.sin(w), 1], p: [-0.2, -1, 0], polo: [0.8, -1, 0], dedos: 1 } } }, { ciclo: 3, fin: 0.25, continuo: true, cam: [46, 8] }),
  1382: () => conU((u, t) => ({ ...pie({ sep: 0.17 }), br: { g: [0.16, -0.06, 0.53], en: "pecho", eje: [-1, 0, 0], polo: [0.8, -1, 0], mun: 16 * Math.sin(t * Math.PI * 2 * 7) * (t > 0.05 && t < 0.98 ? 1 : 0), dedos: 1 } }), { ciclo: 6, fin: 0.46, cam: [46, 8], ritmo: { ida: [0.04, 0.44], vuelta: [0.54, 0.98] }, material: [{ tipo: "enlace", n: 2, r: 0.016, m: "madera", de: (m) => [[m.manos.i.g.clone().add(V(0.08, 0, 0)), m.manos.d.g.clone().add(V(-0.08, 0, 0))]].concat([[cen(m).add(V(0.03, 0, 0)), cen(m).add(V(-0.03, 0, 0))]]) }, { tipo: "libre", crear: (k) => { const g = k.disco(0.12, 0.04), c = k.cil(0.005, 1, "cuerdaN", 8); return { obj: k.G(g, c), mover: (m, u, t) => { const a = cen(m), x = X.vaiven(t, { ida: [0.04, 0.44], vuelta: [0.54, 0.98] }), p = a.clone().add(V(0, -lerp(1.1, 0.3, x), 0)); k.ejeX(g, p, V(0, 0, 1)); k.entre(c, a, p.clone().add(V(0, 0.1, 0))) } } } }] }),
}

/* ---------- sueltos ---------- */
/** Flexión de pie contra la pared; a0 y a1 son la inclinación del cuerpo. */
function flexPared(a0 = 15, a1 = 27) { const zw = 1.344 * S(a0) + 0.6, y = 0.095 + 1.344 * C(a0) - 0.08; return conU((u) => { const f = lerp(a0, a1, u); return { pel: [0, 0.095 + 0.872 * C(f), 0.872 * S(f)], giro: { f, l: 0, r: 0 }, esp: { ...cero }, cab: { f: -8 }, pi: { planta: [0.1, -0.07], yaw: 2, talon: lerp(a0 * 0.6, a1 * 0.9, u), polo: [0, 0, 1] }, br: ap([0.25, y, zw - 0.05], [0.1, 1, 0.1], [0, 0, 1], { polo: [1, -0.6, -0.4] }) } }, { cam: [66, 7], material: [pared(zw)] }) }
/** Sissy: rodillas al frente, tronco y muslos en línea. */
function sissy(disco) { return conU((u) => { const tal = lerp(0, 56, u), s = lerp(2, 72, u), m = lerp(2, 44, u), at = 0.095 + 0.148 * S(tal) + 0.02 * u, za = -0.02 + 0.05 * u; const pel = [0, at + 0.4328 * C(s) + 0.4356 * C(m), za + 0.4328 * S(s) - 0.4356 * S(m)]; return { pel, giro: { f: lerp(0, -28, u), l: 0, r: 0 }, esp: { ...cero }, cab: { f: 14 * u }, pi: { planta: [0.13, 0], yaw: 6, talon: tal, polo: [0, 0, 1] }, br: disco ? mDisco(-0.08, 0.18) : { i: ag([0.4, 1.02, 0.12], { eje: [0, 1, 0], polo: [0.4, -1, -0.8] }), d: dos(B.pecho).d } } }, { cam: [66, 7], ciclo: 4.4, material: disco ? [enManos] : [poste(0.44, 0.12, 1.6)] }) }
/** Trepa por la cuerda alternando las manos. */
function trepa() {
  const g = (y, s) => ({ g: [0, y, 0.2], eje: [0, 1, 0], polo: [s * 0.8, -1, -0.1], poloEn: "mundo", dedos: 1 })
  const P = (h, k, yi, yd) => ({ hombros: [0, h, 0.03], giro: { f: lerp(-4, -10, k), l: 0, r: 0 }, esp: { f: 10 * k, l: 0, r: 0 }, cab: { f: -8 }, pi: { i: { m: [0.1, -1, lerp(0.35, 1.5, k)], s: [-0.12, -1, lerp(0.05, -0.45, k)], pie: 20, polo: [0.2, 0, 1] }, d: { m: [-0.1, -1, lerp(0.35, 1.5, k)], s: [0.06, -1, lerp(-0.05, -0.55, k)], pie: 20, polo: [-0.2, 0, 1] } }, br: { i: g(yi, 1), d: g(yd, -1) } })
  return sec([[0, P(1.55, 0, 2.04, 1.88)], [0.04, P(1.55, 0, 2.04, 1.88)], [0.16, P(1.78, 1, 2.05, 1.88)], [0.26, P(1.8, 0.5, 2.05, 2.3)], [0.38, P(2.02, 1, 2.05, 2.3)], [0.48, P(2.04, 0.3, 2.52, 2.3)], [0.56, P(2.04, 0.3, 2.52, 2.3)], [0.66, P(2.0, 0.8, 2.05, 2.3)], [0.8, P(1.78, 0.5, 2.05, 2.3)], [0.88, P(1.74, 0.6, 2.05, 1.88)], [0.98, P(1.55, 0, 2.04, 1.88)], [1, P(1.55, 0, 2.04, 1.88)]], { ciclo: 7, fin: 0.52, cam: [52, 2], material: [{ tipo: "fijo", piezas: (k) => [k.tubo([0, 0.25, 0.2], [0, 3.0, 0.2], 0.019, "cuerdaN"), k.perfil([-0.6, 3.0, 0.2], [0.6, 3.0, 0.2], 0.08)] }] })
}
/** De colgado a invertido entre las anillas. */
function gatoPiel() {
  const br = { g: [0.27, 2.35, 0], eje: [-1, 0, 0], polo: [1, -0.4, -0.2], poloEn: "mundo", dedos: 1 }
  const P = (h, f, pi, c = 0) => ({ hombros: h, giro: { f, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: c }, pi: { ...pi, pie: 30, polo: [0, 1, 0.4] }, br })
  const A = P([0, 1.77, 0], 0, { m: [0.03, -1, 0.02], s: [0.02, -1, -0.04] }), T = P([0, 1.8, -0.12], -70, { m: [0.05, 0.75, 0.55], s: [0.03, -0.5, 0.9] }), I = P([0, 1.79, -0.06], -150, { m: [0.03, 0.55, -0.8], s: [0.02, 0.7, 0.5] }), Q = P([0, 1.84, 0.12], -235, { m: [0.03, -0.75, -0.65], s: [0.02, -0.8, -0.6] }, 10)
  return sec([[0, A], [0.05, A], [0.22, T], [0.38, I], [0.52, Q], [0.62, Q], [0.76, I], [0.86, T], [0.97, A], [1, A]], { ciclo: 7, fin: 0.57, cam: [68, 1], material: [{ tipo: "dominadas" }] })
}
/** Prensa en multipower: tumbado, la barra descansa en las plantas. */
function prensaSmith() { return conU((u) => ({ ...supinoSuelo(), pi: { t: [0.12, lerp(0.93, 0.56, u), lerp(0.06, 0.03, u)], pie: -90, polo: [0.2, -0.2, 1] }, br: B.suelo }), { cam: [58, 9], material: [estera, { tipo: "smith", z: 0.09, en: (m) => m.pies.i.t.clone().add(V(0, 0.125, 0)) }] }) }
/** Mazo contra un neumático. */
function mazo() {
  const k = (i, d) => ({ i: { g: i, eje: v3(d).sub(v3(i)).toArray(), polo: [1, -0.6, -0.2], poloEn: "mundo", dedos: 1 }, d: { g: d, eje: v3(d).sub(v3(i)).toArray(), polo: [-1, -0.6, -0.2], poloEn: "mundo", dedos: 1 } })
  const f = { planta: [0.24, 0], yaw: 12, talon: 0 }
  const A = { ...pie({ sep: 0.24, yaw: 12, y: 0.945 }), pi: f, br: k([0.12, 0.96, 0.3], [-0.03, 1.12, 0.36]) }, T = { ...pie({ sep: 0.24, y: 0.95 }), giro: { f: -4, l: 0, r: -10 }, esp: { f: -6, l: 0, r: -14 }, pi: f, br: k([0.04, 1.76, 0.2], [-0.06, 1.88, 0.06]) }, D = { ...inclinado(50, { s: 24, sep: 0.24, yaw: 12, k: 0.42 }), esp: { f: 6, l: 0, r: 8 }, pi: f, br: k([0.05, 0.74, 0.44], [0.0, 0.66, 0.6]) }
  const pun = (m) => { const a = m.manos.i.g, q = m.manos.d.g.clone().sub(a).normalize(); return [a.clone().addScaledVector(q, -0.08), a.clone().addScaledVector(q, 0.74), q] }
  return sec([[0, A], [0.06, A], [0.32, T], [0.4, T], [0.52, D], [0.64, D], [0.95, A], [1, A]], { ciclo: 3.8, fin: 0.56, cam: [54, 9], material: [{ tipo: "libre", crear: (q) => { const p = q.cil(0.0145, 1, "madera", 14), c = q.caja(0.09, 0.09, 0.2, "acero", 0.012); return { obj: q.G(p, c), mover: (m) => { const [a, b, d] = pun(m); q.entre(p, a, b); const z = d.clone().cross(V(1, 0, 0)).normalize(); c.position.copy(b); c.quaternion.setFromUnitVectors(V(0, 0, 1), z) } } } }, { tipo: "fijo", piezas: (q) => [0, 1].map((n) => { const t = q.malla(new q.THREE.TorusGeometry(0.3, 0.105, 18, 48), "goma"); t.rotation.x = Math.PI / 2; t.position.set(0, 0.1 + n * 0.13, 1.18); return t }) }] })
}
/** Barra hexagonal alrededor del cuerpo. */
const hexagonal = { tipo: "libre", crear: (k) => { const P = [[-0.34, 0, 0.33], [0.34, 0, 0.33], [0.64, 0, 0], [0.34, 0, -0.33], [-0.34, 0, -0.33], [-0.64, 0, 0]]; const g = k.G(...P.map((p, i) => k.tubo(p, P[(i + 1) % 6], 0.0155, "acero")), ...[-1, 1].flatMap((s) => [k.tubo([s * 0.3, 0, -0.33], [s * 0.3, 0, 0.33], 0.015, "acero"), k.tubo([s * 0.64, 0, 0], [s * 0.98, 0, 0], 0.022, "acero"), k.en(k.disco(0.22, 0.05), s * 0.74, 0, 0), k.en(k.disco(0.22, 0.05), s * 0.8, 0, 0)])); return { obj: g, mover: (m) => g.position.copy(cen(m)) } } }
/** Volteo de neumático: el borde gira sobre el extremo lejano mientras el cuerpo avanza. */
function rueda() {
  const L = 1.12, zp = 1.42, e = 0.2, fi = (u) => lerp(3, 78, u), borde = (u) => [0.06 + L * S(fi(u)), zp - L * C(fi(u))]
  const paso = (u, a, b) => { const s = lim((u - a) / (b - a)), k = s * s * (3 - 2 * s); return [k, Math.sin(Math.PI * s) * 0.06] }
  const d = conU((u) => {
    const [y, z] = borde(u), k = lim(u / 0.55), q = k * k * (3 - 2 * k), [ai, hi] = paso(u, 0.3, 0.58), [ad, hd] = paso(u, 0.62, 0.92)
    const zi = 0.0 + 0.5 * ai, zd = 0.0 + 0.5 * ad, zm = (zi + zd) / 2
    const f = lerp(58, 14, q), pelY = lerp(0.52, 0.93, q)
    const pel = [0, pelY, lerp(-0.3, -0.02, q) + zm]
    return { pel, giro: { f, l: 0, r: 0 }, esp: { ...cero }, cab: { f: -f * 0.4 }, pi: { i: { planta: [0.22, zi], y: hi, yaw: 12, talon: 0 }, d: { planta: [-0.22, zd], y: hd, yaw: 12, talon: lerp(0, 16, ad * (1 - ad) * 4) } }, br: { g: [0.26, y, z - 0.03], eje: [1, 0, 0.05], polo: [0.7, -0.4, -1], poloEn: "mundo", dedos: 0.8 } }
  }, { ciclo: 5.4, cam: [62, 9], encuadre: () => [[0, 0.3, 1.5], [0, 1.2, 1.4]], material: [{ tipo: "libre", crear: (q) => { const g = new q.THREE.Group(), r = L / 2; for (const n of [-1, 1]) { const t = q.malla(new q.THREE.TorusGeometry(r - 0.13, 0.13, 20, 56), "goma"); t.rotation.x = Math.PI / 2; t.position.set(0, e / 2 + n * 0.055, -r); g.add(t) } return { obj: g, mover: (m, u) => { g.position.set(0, 0.03, zp); g.rotation.x = X.rad(fi(m.uRueda ?? 0)) } } } }] })
  // El neumático se orienta con la altura real de las manos.
  d.material[0].crear = ((c) => (q) => { const o = c(q); return { obj: o.obj, mover: (m) => { const y = m.manos.i.g.y, a = Math.asin(lim((y - 0.06) / L, 0, 1)) * 57.2958; o.obj.position.set(0, 0.02, zp); o.obj.rotation.x = X.rad(a) } } })(d.material[0].crear)
  return aprox(d, "muestra el levantamiento; el neumático no llega a caer al otro lado")
}
