// Movimientos con nombre propio: gimnasia, balón grande, cadenas de posturas y máquinas de palanca.
import * as X from "/src/todo.js"
const { S, C, B, pie, inclinado, sentado, supinoSuelo, rodillas, cuadrupedia, plancha, hombros, colgado, conU, alterna, ejercicio, mantiene, claves, lado, dos, pulgar, lim, espejo, lerp, V, v3, mezclar, vaiven,
  codo, elevacion, tiron, base, carga, banco, polea, banda, brazos, llevar, posSentadilla, estera, cero, est, sec, ap, ag, cuerpo, palancas, asas, enSuelo, extBalon } = X

export const cab = (d, extra = {}) => ({ ...d, ...extra })
/** Cambia la orientación del agarre durante el recorrido (u de la ida y la vuelta). */
export const giraEje = (d, e0, e1, f = vaiven) => { const p = d.pose, k = (b, u) => ({ ...b, eje: mezclar({ a: e0 }, { a: e1 }, u).a }); return { ...d, pose: (t) => { const q = p(t), u = f(t); return { ...q, br: q.br.i ? { ...q.br, i: k(q.br.i, u) } : k(q.br, u) } } } }
/** Zottman: palmas arriba al subir y abajo al bajar. */
export const zottman = (d) => giraEje(d, [1, 0, 0.03], [-1, 0, 0.03], (t) => claves(t, [[0, 0], [0.38, 0], [0.5, 1], [0.94, 1], [1, 0]]))
/** Mantiene una pierna extendida al frente en un ejercicio tumbado. */
export const unaPierna = (d, y = 0.12) => { const p = d.pose; return { ...d, pose: (t) => { const q = p(t); return { ...q, pi: { i: { m: [0.04, y, 1], s: [0.02, y, 1], pie: 8, polo: [0, 1, 0] }, d: dos(q.pi).d } } } } }
/** Una pierna recogida atrás, de pie. */
export const cigTronco = (d) => { const p = d.pose; return { ...d, pose: (t) => { const q = p(t); return { ...q, pi: { i: { m: [0.03, -1, -0.05], s: [0.02, -0.45, -1], pie: 34, polo: [0, 0, 1] }, d: { planta: [-0.06, 0], yaw: 6 } } } } } }
/** Une dos ejercicios con un cambio de postura breve entre ambos. */
export const enlaza = (a, b, o = {}) => ({ ...a, ciclo: a.ciclo + b.ciclo + 0.8, fin: a.fin * 0.44, pose: (t) => t < 0.44 ? a.pose(t / 0.44) : t < 0.5 ? mezclar(a.pose(0), b.pose(0), lim((t - 0.44) / 0.06)) : t < 0.94 ? b.pose((t - 0.5) / 0.44) : mezclar(b.pose(0), a.pose(0), lim((t - 0.94) / 0.06)), ...o })
/** Curl que continúa en press por encima de la cabeza. */
export function curlPress({ en = "pie", ag: a = "sup", alt, material = [{ tipo: "mancuernas" }] } = {}) {
  const b = base(en), E = a === "neu" ? [0, 0.1, 1] : null
  const k = (a1, f, e) => ({ a: a1, f, en: "pecho", eje: E ? (f[1] > 0.5 || f[1] < -0.5 ? [0, 0, 1] : [0, 1, 0.1]) : e, dedos: 1 })
  const A = k([0.16, -1, 0.05], [0.12, -1, 0.12], [1, 0, 0]), M = k([0.14, -1, 0.08], [0.1, 0.05, 1], [1, 0, 0]), T = k([0.14, -0.98, 0.16], [0.08, 1, 0.3], [1, 0, 0]), G = k([0.8, -0.5, 0.35], [0.1, 1, 0.05], [-1, 0, 0.1]), Z = k([0.3, 1, 0.08], [0.02, 1, 0.02], [-1, 0, 0.02])
  const uno = (t) => { const x = claves(t, [[0, A], [0.05, A], [0.15, M], [0.27, T], [0.36, G], [0.5, Z], [0.6, Z], [0.7, G], [0.79, T], [0.9, M], [0.98, A], [1, A]]); return { ...b.p, br: alt ? { i: x, d: dos(A).d } : x } }
  return ejercicio(alt ? (t) => (t < 0.5 ? uno(t * 2) : espejo(uno(t * 2 - 1))) : uno, { ciclo: alt ? 10 : 5.2, fin: alt ? 0.27 : 0.55, cam: b.cam, material: [...b.m, ...material] })
}

/* ---------- suspendido y en equilibrio ---------- */
const recto = { m: [0.03, 0.02, -1], s: [0.02, 0.02, -1], pie: 52, polo: [0, -1, 0] }
const barra = [{ tipo: "dominadas", y: 2.35 }]
const gB = (x = 0.24, o = {}) => ({ g: [x, 2.35, 0], eje: [-1, 0, 0], polo: [1, -1, 0.1], poloEn: "mundo", dedos: 1, ...o })
export const frontLever = (reps) => { const f = (u) => { const x = lerp(4, 90, u); return { hombros: [0, lerp(1.76, 1.87, u), lerp(-0.01, -0.34, u)], giro: { f: -x, l: 0, r: 0 }, esp: { ...cero }, cab: { f: 8 }, pi: { m: [0.03, -C(x), S(x)], s: [0.02, -C(x), S(x)], pie: 48, polo: [0, 1, 0.3] }, br: gB() } }; return reps ? conU(f, { ciclo: 5, cam: [64, 1], material: barra }) : est(f(0), f(1), { cam: [64, 1], material: barra }) }
export const plancheS = ({ ancho = 0.22, y = 0.5, z = 0.34, zm = 0, abre: ab = 0, reps, baja = 0.24, desde = true } = {}) => {
  const br = { ...ap([ancho, 0.05, zm], [0.5, 0, 0.8], [0, -1, 0]), polo: [0.7, 0.4, -1] }
  const P = (yy, zz) => ({ hombros: [0, yy, zz], giro: { f: 90, l: 0, r: 0 }, esp: { f: -4, l: 0, r: 0 }, cab: { f: -16 }, pi: { m: [0.03 + ab, 0.05, -1], s: [0.02 + ab, 0.05, -1], pie: 56, polo: [0, -1, 0] }, br })
  if (reps) return conU((u) => P(lerp(y, y - baja, u), lerp(z, z - 0.06, u)), { ciclo: 4.4, cam: [62, 8], material: [estera] })
  const an = ancho > 0.4 ? -0.3 : -0.12, A = { ...P(ancho > 0.4 ? 0.44 : 0.5, 0.1), giro: { f: 80, l: 0, r: 0 }, pi: { m: [0.03 + ab, an, -1], s: [0.02 + ab, an, -1], pie: 74, polo: [0, -1, 0] } }
  return est(A, P(y, z), { cam: [62, 8], material: [estera] })
}
export const ranaPlanche = () => { const z = 0.05, br = { ...ap([0.24, 0.05, z], [0.2, 0, 1]), polo: [0.8, 0.4, -1] }; const A = { hombros: [0, 0.6, z + 0.02], giro: { f: 66, l: 0, r: 0 }, esp: { f: 14, l: 0, r: 0 }, cab: { f: -18 }, pi: { m: [0.42, -0.35, 0.8], s: [-0.18, -0.55, -0.9], pie: 50, polo: [0.6, 0, 1] }, br }; return est(A, { hombros: [0, 0.5, z + 0.2], giro: { f: 80, l: 0, r: 0 }, pi: { m: [0.45, -0.18, 0.85], s: [-0.25, 0.08, -1], pie: 50, polo: [0.6, -0.2, 1] } }, { cam: [58, 9], material: [estera] }) }
const pino = (h, abre2 = 0) => ({ hombros: [0, h, 0.02], giro: { f: 180, l: 0, r: 0 }, esp: { ...cero }, cab: { f: 24 }, pi: { m: [0.03 + abre2, 1, 0], s: [0.02 + abre2, 1, 0], pie: 48, polo: [0, 0, -1] }, br: { ...ap([0.23, 0.05, 0.03], [0.15, 0, 1]), polo: [0.8, 0.3, -0.7] } })
export const elPino = () => mantiene(() => pino(0.6), { cam: [146, 4], material: [estera] })
export const pinoFlex = () => conU((u) => pino(lerp(0.6, 0.35, u)), { cam: [146, 4], material: [estera, { tipo: "pared", z: 0.2 }] })
/** Bandera humana en un poste vertical. */
export const bandera = () => { const br = { i: { g: [-0.5, 1.72, 0.06], eje: [0, 1, 0], polo: [0.2, 1, 0.4], poloEn: "mundo", dedos: 1 }, d: { g: [-0.5, 0.82, 0.02], eje: [0, 1, 0], polo: [0.2, -1, 0.3], poloEn: "mundo", dedos: 1 } }; const P = (l, y, x, m) => ({ hombros: [x, y, 0], giro: { f: 0, l, r: 0 }, esp: { ...cero }, cab: { f: 0 }, pi: { i: { m, s: m, pie: 40, polo: [0, 0, 1] }, d: { m: [m[0], m[1] - 0.06, m[2]], s: [m[0], m[1] - 0.06, m[2]], pie: 40, polo: [0, 0, 1] } }, br }); return est(P(-28, 1.32, -0.14, [0.3, -1, 0.05]), P(-90, 1.27, 0, [1, 0.03, 0]), { cam: [14, 4], material: [poste2] }) }
const poste2 = { tipo: "fijo", piezas: (k) => [k.cil(0.024, 2.4, "acero")].map((c) => { c.position.set(-0.5, 1.2, 0.04); return c }).concat([k.en(k.caja(0.6, 0.05, 0.6), -0.5, 0.025, 0.04)]) }
/** Escuadra: manos al suelo o a un apoyo, piernas al frente. */
export const escuadra = ({ v = 0, y = 0, abre: ab = 0, material = [estera], ag: g } = {}) => { const h = y + (g ? 0.6 : 0.585), br = g ? { g: [0.27, y, 0.04], eje: [0, 0, 1], polo: [0.3, 0.1, -1], poloEn: "mundo", dedos: 1 } : { ...ap([0.22, 0.05, 0.03], [0.25, 0, 1]), polo: [0.3, 0.2, -1] }; const A = { hombros: [0, y ? h : 0.565, 0], giro: { f: y ? 0 : -6, l: 0, r: 0 }, esp: { ...cero }, pi: { m: [0.04 + ab, y ? -1 : -0.03, y ? 0.1 : 1], s: [0.02 + ab, y ? -1 : -0.05, y ? 0.1 : 1], pie: 30, polo: [0, 1, 0.3] }, br }; return est(A, { hombros: [0, h + 0.012, 0], giro: { f: v ? -30 : -8, l: 0, r: 0 }, pi: { m: [0.04 + ab, S(v), C(v)], s: [0.02 + ab, S(v), C(v)], pie: 48, polo: [0, 1, 0.3] }, br: { ...br, elev: -8 } }, { cam: [60, 9], material }) }
/** Muscle-up en barra o anillas. */
export function muscleUp({ anillas, kip = 1, x = 0.27, material, lastre } = {}) {
  const g = (o) => (anillas ? { g: [x, 2.35, 0], eje: [0, 0, 1], dedos: 1, poloEn: "mundo", ...o } : gB(x, o))
  const P = (h, f, m, polo, c = 0) => ({ hombros: h, giro: { f, l: 0, r: 0 }, esp: { ...cero }, cab: { f: c }, pi: { m, s: [m[0], m[1], m[2] - 0.12], pie: 24, polo: [0, 0, 1] }, br: g({ polo }) })
  const A = P([0, 1.76, 0], 0, [0.03, -1, 0], [1, -1, -0.1]), K = P([0, 1.79, -0.12 * kip], -16 * kip, [0.03, -1, 0.75 * kip], [1, -1, -0.1]), T = P([0, 2.24, -0.2], -20, [0.03, -1, 0.4], [0.7, -1, -0.4], 8), M = P([0, 2.5, 0.06], 34, [0.03, -1, 0.35], [0.6, 0.6, -1], -10), Z = P([0, 2.92, 0.04], 6, [0.03, -1, 0.02], [0.4, 0.1, -1])
  return sec([[0, A], [0.05, A], [0.15, K], [0.3, T], [0.4, M], [0.55, Z], [0.66, Z], [0.78, M], [0.86, T], [0.97, A], [1, A]], { ciclo: 5.4, fin: 0.6, cam: [56, 2], material: material ?? barra })
}
/** Gusano: manos que caminan del pie a la plancha y vuelta. */
export function gusano({ flexiona, vuelveManos = true } = {}) {
  const zp = -1, P = plancha({ h: 0.57, zp, sep: 0.09 }), zh = hombros(P)[2]
  const pi = (tal) => ({ planta: [0.09, tal > 40 ? zp - 0.09 * (tal - 40) / 34 : zp], yaw: 0, talon: tal, polo: [0, -0.3, 1] })
  const De = { pel: [0, 0.968, zp + 0.004], giro: { f: 0, l: 0, r: 0 }, esp: { ...cero }, cab: { f: 0 }, pi: pi(0) }, Do = { pel: [0, 0.9, zp - 0.12], giro: { f: 122, l: 0, r: 0 }, esp: { f: 14, l: 0, r: 0 }, cab: { f: 10 }, pi: pi(4) }, Me = { pel: [0, 0.8, zp + 0.18], giro: { f: 116, l: 0, r: 0 }, esp: { ...cero }, cab: { f: 0 }, pi: pi(34) }, Pl = { ...P, pi: pi(74) }
  const paso = (q, off) => { const k = lim(q * 4 + off, 0, 4), e = Math.floor(k), r = k - e, s = r < 0.5 ? 0 : (r - 0.5) * 2; return [Math.min(1, (e + s * s * (3 - 2 * s)) / 4), Math.sin(Math.PI * s) * 0.05] }
  return ejercicio((t) => {
    const w = claves(t, [[0, 0], [0.04, 0], [0.18, 1], [0.44, 2], [0.56, 2], [0.8, 1], [0.96, 0], [1, 0]]), q = lim(w - 1)
    const c = w <= 1 ? mezclar(De, Do, w) : q < 0.5 ? mezclar(Do, Me, q * 2) : mezclar(Me, Pl, q * 2 - 1)
    const z0 = zp + 0.36, m = (o) => { const [k, y] = paso(q, o); return { w: [0.2, 0.05 + y, lerp(z0, zh, k)], h: [0, 0, 1], p: [0, -1, 0] } }
    const baja = lim(w), sus = { w: [0.23, lerp(0.86, 0.05, baja), lerp(zp + 0.02, z0, baja)], h: [0, -(1 - baja), 0.05 + baja], p: [-(1 - baja), -baja, 0] }
    const h = (k) => ({ ...(w < 1 ? sus : m(k)), polo: [0.55, 0.1, -1], poloEn: "mundo", dedos: 0.1 })
    return { ...c, br: { i: h(0.5), d: dos(h(0)).d } }
  }, { ciclo: 8, fin: 0.5, cam: [68, 9], material: [{ ...estera, largo: 2.4 }] })
}
/** Levantamiento turco en versión sentadilla. */
export function turco() {
  const izq = { a: [0.08, 1, 0], f: [0.02, 1, 0], en: "mundo", eje: [-1, 0, 0.2], dedos: 1 }
  const d = (a, f, dd = 0.1) => ({ a, f, en: "mundo", eje: [0, 0.4, 1], dedos: dd })
  const pi = { i: { planta: [0.17, 0.5], yaw: 12, talon: 0 }, d: { planta: [-0.17, 0.5], yaw: 12, talon: 0 } }
  const K = (pel, f, esp, br, l = 0) => ({ pel, giro: { f, l, r: 0 }, esp: { f: esp, l: 0, r: 0 }, cab: { f: 4 }, pi, br: { i: izq, d: br } })
  const T = K([0, 0.115, 0], -90, 0, d([-0.8, 0.02, 0.3], [-0.8, 0, 0.35])), Co = K([0, 0.115, 0], -52, 16, d([-0.55, -0.75, -0.3], [-0.6, -0.25, 0.6])), Se = K([0, 0.12, 0.02], -12, 10, d([-0.55, -0.85, -0.1], [-0.4, -0.9, 0.1])), Cu = K([0, 0.4, 0.27], 26, -4, d([-0.75, -0.3, 0.7], [-0.6, 0, 0.9])), De = K([0, 0.95, 0.5], 0, 0, d([-0.4, -1, 0.1], [-0.3, -1, 0.15], 0.3))
  return sec([[0, T], [0.05, T], [0.16, Co], [0.25, Se], [0.36, Cu], [0.48, De], [0.58, De], [0.7, Cu], [0.8, Se], [0.89, Co], [0.98, T], [1, T]], { ciclo: 9, fin: 0.53, cam: [52, 8], material: [estera, { tipo: "pesa", mano: "i", modo: 1, dir: () => [0.3, -1, -0.4] }] })
}
/** Ocho entre las piernas con kettlebell. */
export function ocho() {
  const b = inclinado(50, { s: 20, sep: 0.3, yaw: 18, k: 0.45 })
  return ejercicio((t) => {
    const f = t * Math.PI * 2, x = 0.44 * Math.sin(f), z = 0.25 * Math.sin(2 * f) + 0.04, y = 0.47 + 0.05 * Math.cos(2 * f)
    const k = lim((Math.sin(f) + 0.12) / 0.3), w = k * k * (3 - 2 * k)
    const m = (p, s) => ({ g: p, eje: [-s * 0.5, 0, 1], polo: [s, 0.3, -0.6], poloEn: "mundo", dedos: 1 })
    const es = (s) => [s * 0.2, 0.62, 0.3], li = (a, bb, q) => a.map((v, i) => lerp(v, bb[i], q)), p = [x, y, z]
    return { ...b, pel: [0, b.pel[1] - 0.05, b.pel[2]], esp: { f: 0, l: 0, r: 14 * Math.sin(f) }, br: { i: m(li(es(1), p, Math.min(1, w * 1.6)), 1), d: m(li(es(-1), p, Math.min(1, (1 - w) * 1.6)), -1) } }
  }, { ciclo: 3.4, fin: 0.25, continuo: true, cam: [26, 10], material: [{ tipo: "pesa", mano: "i", modo: 0 }].map(() => ({ tipo: "libre", crear: (k) => { const g = k.pesaRusa(1); return { obj: g, mover: (m, u, t) => { g.position.copy(Math.sin(t * Math.PI * 2) > 0.02 ? m.manos.i.g : m.manos.d.g) } } } })) })
}
/** Crol de puño: gancho corto. */
export const gancho = () => { const G = { a: [0.18, -0.85, 0.55], f: [-0.12, 0.95, 0.45], en: "pecho", eje: [0.2, 0.3, 1], dedos: 1 }; const st = { pel: [0, 0.915, 0], giro: { f: 4, l: 0, r: 0 }, esp: { f: 6, l: 0, r: 0 }, pi: { i: { planta: [0.16, 0.2], yaw: 0, talon: 0 }, d: { planta: [-0.16, -0.22], yaw: 24, talon: 14 } } }; const A = { ...st, giro: { f: 4, l: 0, r: -18 }, br: { i: G, d: dos(G).d } }, L = { ...A, esp: { f: 8, l: 0, r: 24 } }, H = { ...st, giro: { f: 4, l: 0, r: -34 }, esp: { f: 8, l: 0, r: -26 }, pi: { i: { planta: [0.16, 0.2], yaw: -40, talon: 26 }, d: st.pi.d }, br: { i: { a: [0.85, 0.02, 0.6], f: [-0.95, 0.05, 0.45], en: "pecho", eje: [0, 1, 0.05], dedos: 1 }, d: dos(G).d } }; return sec([[0, A], [0.1, A], [0.26, L], [0.38, H], [0.46, H], [0.66, A], [1, A]], { ciclo: 2.4, fin: 0.42, cam: [34, 6], lado: "i" }) }
/** Arco de media vuelta con la barra anclada. */
export const landmine180 = () => ejercicio((t) => { const w = Math.sin(t * Math.PI * 2), s = Math.sign(w) * Math.pow(Math.abs(w), 0.85), p = pie({ sep: 0.24, yaw: 14 }); p.pel[1] = 0.93 - 0.03 * Math.abs(s); p.giro.r = 16 * s; p.esp = { f: 8, l: 0, r: 34 * s }; const x = 0.25 * s, y = 1.4 - 0.42 * s * s; const g = (q) => ({ g: [x + q * 0.02, y + (q > 0 ? 0.03 : -0.03), 0.42 - 0.08 * Math.abs(s)], eje: [q * 0.2, 0.6, -0.9 * 1], polo: [q, -0.8, -0.2], poloEn: "mundo", dedos: 1 }); return { ...p, br: { i: g(1), d: g(-1) } } }, { ciclo: 4.4, fin: 0.125, cam: [26, 9], material: [X.landmine([0, 0.05, 1.55], { fuera: 0.1, lejos: -0.24, discos: [0.17] })] })

/* ---------- balón grande ---------- */
const BAL = { tipo: "balon", r: 0.29 }
/** Prono sobre el balón, manos en el suelo y piernas libres. */
export const pronoBalon = (pi, o = {}) => { const p = (u) => ({ pel: [0, 0.66, -0.08], giro: { f: 98, l: 0, r: 0 }, esp: { f: 10, l: 0, r: 0 }, cab: { f: -16 }, pi: pi(u), br: { ...ap([0.2, 0.05, 0.5], [0, 0, 1]) } }); return (o.alt ? alterna : conU)(p, { cam: [66, 10], material: [estera, { ...BAL, p: [0, 0.29, 0.0] }], ...o }) }
/** Cuerpo en puente con los talones sobre el balón. */
export function curlBalon({ uno, sube = 0, diag } = {}) {
  return conU((u) => {
    const zb = lerp(0.8, 0.5, u), up = lerp(0, 1, u)
    const pierna = { t: [0.08, 0.65, zb], pie: lerp(-50, -20, u), polo: [0, 1, 0.1] }
    return { hombros: [0, 0.13, -0.44], giro: { f: lerp(-120, -138, u), l: 0, r: 0 }, esp: { ...cero }, cab: { f: lerp(26, 38, u) }, pi: uno ? { i: pierna, d: { m: [diag ? -0.3 : -0.04, lerp(0.5, 0.75, u), 1], s: [diag ? -0.3 : -0.03, lerp(0.5, 0.75, u), 1], pie: 14, polo: [0, 1, 0] } } : pierna, br: { w: [0.34, 0.05, 0.02], h: [0.2, 0, 1], p: [0, -1, 0], polo: [1, 0.3, 0], poloEn: "mundo", dedos: 0 } }
  }, { cam: [66, 10], ciclo: 4.2, material: [estera, { tipo: "libre", crear: (k) => { const g = k.balon(0.28); return { obj: g, mover: (m) => { const a = m.pies.i.t; g.position.set(0, 0.28, a.z + 0.02); g.rotation.x = -(a.z - 0.8) / 0.28 } } } }] })
}
/** Manos en el suelo y espinillas en el balón; q(u) describe la cadera. */
export function picaBalon({ rod, flex, ym = 0 } = {}) {
  return conU((u) => {
    const P = plancha({ h: 0.57, zp: -1, yp: 0.5, sep: 0.09 }), z = hombros(P)[2]
    if (rod) return { ...P, pel: [0, lerp(P.pel[1], P.pel[1] + 0.03, u), lerp(P.pel[2], P.pel[2] + 0.02, u)], pi: { t: [0.09, 0.66, lerp(-0.98, -0.56, u)], pie: 110, polo: [0, -1, 0.6] }, br: enSuelo(z, 0.2) }
    const f = lerp(P.giro.f, 146, u), c = 0.472
    return { hombros: [0, lerp(0.57, 0.6, u), z - 0.06 * u], giro: { f, l: 0, r: 0 }, esp: { ...cero }, cab: { f: lerp(-14, 18, u) }, pi: { t: [0.09, 0.66, lerp(-0.98, -0.56, u)], pie: lerp(118, 96, u), polo: [0, -0.4, 1] }, br: enSuelo(z, 0.2) }
  }, { ciclo: 4.2, cam: [68, 9], material: [estera, { tipo: "libre", crear: (k) => { const g = k.balon(0.29); return { obj: g, mover: (m) => { g.position.set(0, 0.29, m.pies.i.t.z + 0.12); g.rotation.x = m.pies.i.t.z / 0.29 } } } }] })
}

/* ---------- máquinas ---------- */
/** Remo o jalón en máquina con apoyo de pecho. pv es el eje de las palancas. */
export const remoMaq = ({ ag: a = "neu", ancho = 0.2, alt, uno, dy = 0, pv = [0.24, 1.72, 0.62], codos, material, espT } = {}) => brazos(base("maqPecho"), (u) => tiron(u, { de: [ancho, -0.03 + dy, 0.56 - Math.abs(dy) * 0.45], a: codos ? [ancho * 1.05, 0.02, 0.12] : [Math.max(0.18, ancho), -0.2 + dy * 0.25, 0.14], ag: a, polo: codos ? [1, 0.15, -0.7] : [0.4, -0.7, -1] }), { uno, alt, espT, reposo: { g: [0.2, -0.12, 0.34], en: "pecho", eje: [0, 1, 0], polo: [0.6, -1, -0.4], dedos: 1 }, material: material ?? palancas(pv), cam: [118, 9] })
/** Press en máquina: dir es la inclinación del empuje. */
export const pressMaq = ({ dir = 4, ag: a = "pro", ancho = 0.3, uno, alt, pv = [0.44, 1.7, -0.3], en = "maq", ...o } = {}) => X.press({ g: "manc", sobre: en, dir, ag: a, ancho, uno, alt, arriba: false, mat: palancas(pv, uno ? ["i"] : undefined), ...o })
export const almohadillas = { tipo: "enlace", n: 4, caja: 0.06, m: "tapiz", de: (m) => ["i", "d"].flatMap((k) => { const s = k === "i" ? 1 : -1, h = m.manos[k].hombro.clone().add(V(-s * 0.06, 0.115, 0)); return [[h.clone().add(V(0, 0, 0.12)), h.clone().add(V(0, 0, -0.12))], [h.clone().add(V(0, 0, -0.12)), V(s * 0.16, 1.5, -0.8)]] }) }
export const columna = { tipo: "fijo", piezas: (k) => [k.perfil([-0.16, 0, -0.8], [-0.16, 1.9, -0.8], 0.08), k.perfil([0.16, 0, -0.8], [0.16, 1.9, -0.8], 0.08), k.en(k.caja(0.7, 0.06, 0.4), 0, 0.03, -0.8)] }
/** Curl femoral de rodillas, una pierna. */
export const femoralRodillas = () => conU((u) => { const x = lerp(-4, 96, u); return { pel: [0, 0.82, -0.02], giro: { f: 52, l: 0, r: 0 }, esp: { ...cero }, cab: { f: -18 }, pi: { i: { m: [0.03, -1, 0.02], s: [0.02, S(x), -C(x)], pie: 18, polo: [0, -0.2, 1] }, d: { m: [0.03, -1, 0.02], s: [0.02, -0.05, -1], pie: 40, polo: [0, -0.2, 1] } }, br: ap([0.2, 0.86, 0.62], [0, 0, 1], [0, -1, 0], { polo: [0.7, -0.6, -0.5] }) } }, { cam: [66, 8], material: [{ tipo: "cajon", t: [0.5, 0.31, 0.55], m: "tapiz", p: [0, 0, -0.16] }, { tipo: "fijo", piezas: (k) => [k.en(k.colchon(0.5, 0.08, 0.3), 0, 0.76, 0.56), k.perfil([0, 0, 0.6], [0, 0.72, 0.58], 0.08), k.en(k.caja(0.6, 0.05, 0.1), 0, 0.03, 0.6)] }, { tipo: "rodillo", largo: 0.26, en: (m) => ({ p: m.pies.i.t.clone().addScaledVector(m.pies.i.pierna, -0.06).add(V(0, 0.075, 0)) }) }] })
/** Hiperextensión sentado empujando hacia atrás. */
export const espaldaMaq = () => conU((u) => { const f = lerp(38, -20, u); return { ...sentado({ alto: 0.47, zp: 0.46 }), giro: { f, l: 0, r: 0 }, esp: { f: lerp(12, -6, u), l: 0, r: 0 }, br: B.cruzados } }, { cam: [66, 8], material: [{ tipo: "asiento", alto: 0.47, respaldo: false }, { tipo: "rodillo", largo: 0.44, en: (m) => ({ p: V(0, 0.02, -0.18).applyQuaternion(m.pecho.q).add(m.pecho.o) }) }, { tipo: "enlace", n: 1, caja: 0.05, de: (m) => [[V(0, 0.02, -0.22).applyQuaternion(m.pecho.q).add(m.pecho.o), V(0, 0.5, -0.36)]] }] })
/** Pedaleo con las manos. */
export const biciManos = () => ejercicio((t) => { const w = t * Math.PI * 2, m = (f, s) => ({ g: [s * 0.2, 1.12 + 0.13 * Math.sin(f), 0.5 + 0.13 * Math.cos(f)], eje: [-s, 0, 0], polo: [s * 0.6, -1, -0.3], poloEn: "mundo", dedos: 1 }); return { ...sentado({ alto: 0.47, f: 2, zp: 0.46 }), esp: { f: 6, l: 0, r: 8 * Math.sin(w) }, br: { i: m(-w, 1), d: m(-w + Math.PI, -1) } } }, { ciclo: 1.6, fin: 0.25, continuo: true, cam: [56, 8], material: [{ tipo: "asiento", alto: 0.47, inc: 84 }, { tipo: "fijo", piezas: (k) => [k.perfil([0, 0, 0.62], [0, 1.1, 0.54], 0.09), k.en(k.caja(0.5, 0.05, 0.5), 0, 0.03, 0.62), k.en(k.cilX(0.16, 0.05, "goma"), 0, 1.12, 0.5)] }, { tipo: "enlace", n: 4, r: 0.014, de: (m) => ["i", "d"].flatMap((k) => { const s = k === "i" ? 1 : -1, g = m.manos[k].g; return [[g.clone().add(V(s * 0.07, 0, 0)), g.clone().add(V(-s * 0.1, 0, 0))], [g.clone().add(V(-s * 0.1, 0, 0)), V(s * 0.1, 1.12, 0.5)]] }) }] })
/** Arrodillado, giro del tronco agarrado a la máquina. */
export const giroRodillas = () => X.rotacion({ en: "rodillas", br: { g: [0.26, -0.02, 0.36], en: "pecho", eje: [0, 1, 0], polo: [0.8, -1, 0], dedos: 1 }, amp: 40, material: [asas(0.075), { tipo: "enlace", n: 3, caja: 0.045, de: (m) => [[m.manos.d.g, m.manos.i.g], [m.manos.i.g.clone().add(m.manos.d.g).multiplyScalar(0.5), V(0, 1.22, 0.75)], [V(0, 1.22, 0.75), V(0, 0, 0.8)]] }] })
