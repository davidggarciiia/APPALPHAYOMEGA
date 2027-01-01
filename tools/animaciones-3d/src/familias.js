// Familias de ejercicios: postura × gesto × material.
import { lerp, V, v3, mezclar } from "/src/motor.js"
import { S, C, pie, inclinado, sentado, supino, supinoSuelo, supinoBalon, unionBanco, prono, pronoBanco, rodillas, cadera, conU, alterna, mantiene, ejercicio, vaiven, claves, tramo, lado, B, dos, pulgar, lim, espejo } from "/src/posturas.js"
import { empuje, apertura, codo, elevacion, tiron, estirado, abajoEn, R } from "/src/gestos.js"

export const cola = (f) => f // marcador para tablas
const suelo = { tipo: "colchoneta" }
export const con = (p, br, extra = {}) => ({ ...p, br, ...extra })

/* ---------- soportes ---------- */
export const banco = (inc = 0, o = {}) => ({ tipo: "banco", inc, union: unionBanco(inc), ...o })
/** Coloca el tronco para un gesto de brazos: devuelve postura, material, inclinación del pecho y cámara. */
export function base(n, o = {}) {
  switch (n) {
    case "pie": return { p: pie({ sep: 0.15, ...o }), m: [], cam: [32, 6] }
    case "paso": { const p = pie({ y: 0.945 }); p.pi = { i: { planta: [0.12, 0.2], yaw: 6 }, d: { planta: [-0.12, -0.28], yaw: 10, talon: 14 } }; return { p, m: [], cam: [40, 6] } }
    case "sentado": return { p: sentado(o), m: [banco(0, { z: 0.02, union: 0.12, ...o.banco })], cam: [38, 7] }
    case "respaldo": { const i = o.inc || 82; return { p: supino({ inc: i }), m: [banco(i)], cam: [40, 7] } }
    case "banco": return { p: supino({ inc: o.inc ?? 0 }), m: [banco(o.inc ?? 0)], cam: [(o.inc ?? 0) > 20 ? 48 : 58, 14] }
    case "suelo": return { p: supinoSuelo(o), m: [suelo], cam: [62, 16] }
    case "balon": return { p: supinoBalon({ inc: o.inc ?? 6 }), m: [{ tipo: "balon", r: 0.27, p: [0, 0.262, -0.36] }], cam: [58, 12] }
    case "sentadoBalon": return { p: sentado({ alto: 0.5, zp: 0.44, sep: 0.2 }), m: [{ tipo: "balon", r: 0.29, p: [0, 0.27, -0.02] }], cam: [38, 7] }
    case "prono": return { p: prono({ inc: o.inc ?? 45 }), m: [{ ...banco(o.inc ?? 45), yaw: 180, union: unionBanco(o.inc ?? 45) + 0.0, ...pronoBancoPos(o.inc ?? 45) }], cam: [62, 10] }
    case "inclinado": return { p: inclinado(o.f ?? 62, o), m: [], cam: [62, 8] }
    case "maq": return { p: sentado({ alto: 0.47, f: -8, zp: 0.44, ...o }), m: [{ tipo: "asiento", alto: 0.47, inc: 80 }], cam: [42, 7] }
    case "maqPecho": return { p: sentado({ alto: 0.47, f: 6, zp: 0.3, sep: 0.26, ...o }), m: [{ tipo: "asiento", alto: 0.47, respaldo: false, pecho: [0.89, 0.25], pilaZ: 0.95, z: 0.0 }], cam: [64, 8] }
    case "bosu": return { p: sentado({ alto: 0.25, zp: 0.5, f: -8 }), m: [{ tipo: "bosu" }], cam: [40, 8] }
    case "declinado": return { p: supino({ inc: o.inc ?? -20 }), m: [banco(o.inc ?? -20)], cam: [58, 12] }
    case "balonProno": return { p: { pel: [0, 0.65, 0], giro: { f: 78, l: 0, r: 0 }, esp: { f: 0, l: 0, r: 0 }, cab: { f: -14 }, pi: { planta: [0.17, -0.77], talon: 60, yaw: 4, polo: [0, -1, 0.2] } }, m: [{ tipo: "balon", r: 0.3, p: [0, 0.29, 0.12] }], cam: [66, 9] }
    case "pronoAlto": return { p: pronoBanco({ alto: 0.8 }), m: [{ tipo: "cajon", t: [0.34, 0.08, 1.35], m: "tapiz", p: [0, 0.72, 0.02] }, { tipo: "fijo", piezas: (k) => [-0.5, 0.52].flatMap((z) => [k.perfil([0, 0.03, z], [0, 0.72, z], 0.07), k.en(k.caja(0.5, 0.05, 0.08), 0, 0.025, z)]) }], cam: [66, 8] }
    case "sentadoIncl": return { p: { ...sentado({ f: 60, zp: 0.36, sep: 0.13 }), esp: { f: 10, l: 0, r: 0 }, cab: { f: -16 } }, m: [banco(0, { z: 0.02, union: 0.12 })], cam: [40, 12] }
    case "rodillas": return { p: rodillas(o), m: [suelo], cam: [45, 8] }
  }
  throw new Error("postura " + n)
}
/** Banco girado para tumbarse boca abajo: el pecho descansa sobre el respaldo. */
export function pronoBancoPos(inc) {
  const p = prono({ inc })
  // El plano del respaldo pasa a 0,155 m por delante del eje del tronco.
  const y = p.pel[1] - C(inc) * 0.155, z = p.pel[2] + S(inc) * 0.155
  const alto = 0.45, s = (y - alto) / S(inc)
  return { z: z - s * C(inc), union: 0, asiento: 0.3, incAsiento: 0 }
}

/* ---------- cargas para dos manos o una ---------- */
/** g: barra, ez, corta, manc, pesa, smith, polea, estribos, disco, banda, nada. */
export function carga(g, o = {}) {
  switch (g) {
    case "barra": return [{ tipo: "barra", ...o }]
    case "ez": return [{ tipo: "barra", ez: true, ...o }]
    case "corta": return [{ tipo: "barra", corta: true, ...o }]
    case "manc": return [{ tipo: "mancuernas", ...o }]
    case "pesa": return [{ tipo: "pesa", ...o }]
    case "smith": return [{ tipo: "smith", ...o }]
    case "disco": return [{ tipo: "disco", ...o }]
    case "nada": return []
  }
  throw new Error("carga " + g)
}

/* ================= EMPUJES ================= */
/** Press en cualquier inclinación. sobre: banco, suelo, balon, pie, sentado, respaldo. */
export function press({ g = "barra", inc = 0, ancho = 0.38, ag = "pro", sobre = "banco", uno = false, alt = false, arriba = true, tras = 0, giroMano, prof = 1, reposo, extra = [], abajo, polo, cam, cargaO = {}, torso, esp, mat: propio, dir, o = {} } = {}) {
  const b = typeof sobre === "object" ? sobre : sobre === "banco" ? base("banco", { inc }) : base(sobre, { inc })
  const incP = dir ?? (sobre === "banco" ? inc : sobre === "suelo" ? 0 : sobre === "balon" ? inc || 6 : 90)
  const manc = ["manc", "pesa"].includes(g)
  const E = (u, w = {}) => empuje(u, { inc: incP, ancho, ag: giroMano ? mezclaAg(giroMano, u) : ag, manc, tras, suelo: sobre === "suelo", abajo, polo, ...w })
  const f = (u, t) => {
    const x = arriba ? u : 1 - u
    const act = E(x * prof)
    const p = { ...b.p, ...(torso ? torso(x) : {}) }
    if (esp) p.esp = { ...p.esp, ...esp(x) }
    if (alt) return { ...p, br: { i: act, d: dos(E(arriba ? 0 : 1)).d } }
    if (uno) return { ...p, br: lado(act, reposo ?? (sobre === "pie" ? B.cintura : sobre === "banco" || sobre === "balon" || sobre === "suelo" ? B.abdomen : B.cintura)) }
    return { ...p, br: act }
  }
  const mat = propio ?? (g === "smith" ? [{ tipo: "smith", z: smithZ(b.p, incP, tras) }] : carga(g, { ...(uno && { mano: "i" }), ...(g === "pesa" && { modo: 1 }), ...cargaO }))
  return (alt ? alterna : conU)(f, { ...o, material: [...b.m, ...mat, ...extra], cam: cam ?? (g === "barra" || g === "smith" || g === "ez" ? [b.cam[0] - 6, b.cam[1] + 2] : b.cam) })
}
/** El multipower solo se mueve en vertical: la barra cae en un plano fijo. */
function smithZ(p, inc, tras) {
  const f = p.giro.f
  const o = [p.pel[1] + 0.472 * C(f), p.pel[2] + 0.472 * S(f)]
  const y = inc > 60 ? 0.03 : -0.05, z = tras ? -0.08 : inc > 60 ? 0.17 : 0.3
  return o[1] + y * S(f) + z * C(f)
}
export const mezclaAg = ([a, b], u) => { const n = { pro: [-1, 0, 0], sup: [1, 0, 0], neu: [0, 1, 0.01] }; return mezclar({ a: n[a] }, { a: n[b] }, u).a }

/* ================= CURLS Y TRÍCEPS ================= */
/** Curl: postura, material y flexión. */
export function curl({ en = "pie", g = "barra", ag = "sup", ax = 0.12, fx = 0.12, al = ["barra", "ez", "corta", "smith"].includes(g) && en === "pie" ? 13 : 3, sube = 8, de = 8, a = 138, uno = false, alt = false, gira = false, inc, reposo, extra = [], extraP, cam, cargaO = {}, mundo = false, cruza = 0, mat, o = {} } = {}) {
  const b = typeof en === "object" ? en : base(en, { ...(inc !== undefined && { inc }) })
  const Cc = (u) => {
    const r = codo(lerp(de, a, u), { al: al + sube * u, ax, fx: fx - cruza * u, ag, en: mundo ? "mundo" : "pecho" })
    if (gira) { const f = r.f; r.eje = mezclar({ a: pulgar("neu", f) }, { a: [1, 0, 0] }, lim(u * 2)).a }
    return r
  }
  const f = (u, t) => {
    const p = { ...b.p, ...(extraP ? extraP(u) : {}) }
    if (alt) return { ...p, br: { i: Cc(u), d: dos(Cc(0)).d } }
    if (uno) return { ...p, br: lado(Cc(u), reposo ?? (en === "pie" ? B.cintura : B.cuelga)) }
    return { ...p, br: Cc(u) }
  }
  return (alt ? alterna : conU)(f, { ...o, material: [...b.m, ...(mat ?? carga(g, { ...(uno && { mano: "i" }), ...cargaO })), ...extra], cam: cam ?? b.cam })
}
