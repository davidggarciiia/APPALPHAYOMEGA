// Variantes escritas tras contrastar cada animación con las instrucciones de su ficha.
import * as X from "/src/todo.js"
import * as Y from "/src/tabla1.js"
import * as G from "/src/gimnasia.js"
const { S, C, B, pie, inclinado, sentado, supinoSuelo, plancha, hombros, conU, alterna, ejercicio, claves, lado, dos, lerp, V, mezclar, codo, base, carga, banco, polea, brazos, prensa, enSuelo, flexion, gemelos, sentadilla,
  estera, cero, est, sec, ap, ag, bocaAbajo, remo, baja, par, eleva, curl, triceps, cen, press, pajaro, CU, E } = X
const M = "manc", manc = (o) => [{ tipo: "mancuernas", ...o }]

/** Pasos corregidos cuando el texto de la ficha describe otro ejercicio distinto del que dice su nombre. */
export const TEXTOS = {
  136: { 2: "Mientras bajas, abre el otro brazo hacia el techo y gira el tronco, sin doblar las rodillas.", 3: "Regresa a la posición inicial y repite el movimiento llevando la mano izquierda hacia los dedos de los pies." },
  389: { 3: "Haz una pausa breve con el brazo estirado, luego vuelve lentamente a la posición inicial." },
  1084: { 2: "Manteniendo la parte superior de los brazos inmóvil, acerca lentamente las asas flexionando los codos.", 3: "Haz una pausa por un momento y luego empuja las asas de vuelta a la posición inicial extendiendo los brazos." },
  596: { 0: "Ponte de pie con los pies separados a la altura de los hombros, sujetando una mancuerna en la mano contraria a la pierna que adelantas." },
  661: { 0: "Túmbate boca abajo con las piernas extendidas y una mancuerna sujeta entre los pies.", 1: "Flexiona las rodillas y lleva la mancuerna hacia los glúteos, sin despegar los muslos del banco." },
  909: { 0: "Apoya las manos en el suelo muy separadas, con los brazos estirados y el cuerpo en línea recta.", 1: "Inclínate lentamente hacia adelante, manteniendo los brazos rectos, hasta que los pies se despeguen y el cuerpo quede paralelo al suelo.", 3: "Regresa a la posición inicial apoyando de nuevo los pies." },
  1030: { 0: "Ajusta el peso y colócate de pie entre las palancas de la máquina.", 1: "Flexiona las caderas y las rodillas y sujeta las asas con la espalda recta.", 2: "Activa el abdomen y mantén los brazos estirados." },
  1083: { 1: "Agarra las agarraderas con un agarre supino, a la anchura de los hombros." },
  1269: { 0: "Coloca un banco plano bajo la barra de la máquina Smith y túmbate con la barra a la altura del pecho.", 1: "Apoya los pies planos sobre el suelo, separados a la altura de los hombros.", 2: "Sujeta la barra con un agarre supino, con las manos un poco más separadas que el ancho de los hombros.", 3: "Desbloquea la barra y estira los brazos sobre el pecho." },
}

/** Elevación al frente y, después, paso por detrás de la cabeza. */
export const frontalYPullover = () => ejercicio((t) => { const x = claves(t, [[0, 6], [0.04, 6], [0.17, 88], [0.23, 88], [0.36, 6], [0.42, 6], [0.63, 206], [0.72, 206], [0.96, 6], [1, 6]]), k = Math.max(0, (x - 150) / 56); return { ...pie({ sep: 0.16 }), esp: { f: -8 * k, l: 0, r: 0 }, br: { a: [0.12, -C(x), S(x)], f: [0.06, -C(x - 4 + 26 * k), S(x - 4 + 26 * k)], en: "pecho", eje: [-1, 0, 0], dedos: 1 } } }, { ciclo: 8, fin: 0.2, cam: [56, 6], material: [{ tipo: "barra" }] })
/** Curl de muñeca a horcajadas, con los antebrazos sobre el propio banco. */
export function munecaBanco({ ag: a = "sup", neutro, uno } = {}) {
  const s = a === "sup" ? 1 : -1, p = { pel: [0, 0.56, -0.44], giro: { f: 58, l: 0, r: 0 }, esp: { f: 14, l: 0, r: 0 }, cab: { f: -14 }, pi: { planta: [0.34, -0.14], yaw: 26, talon: 0, polo: [1, 0.3, 1] } }
  const m = (u) => { const x = lerp(-38, 34, u); return { w: [0.105, 0.505, 0.32], h: [0, S(x), C(x)], p: neutro ? [-1, 0, 0] : [0, s * C(x), -s * S(x)], polo: [0.5, -0.4, -1], poloEn: "mundo", dedos: 1 } }
  return conU((u) => ({ ...p, br: uno ? lado(m(u), { ...ap([0.13, 0.505, 0.2], [0, 0, 1], [0, -1, 0], { polo: [0.7, -0.3, -1] }) }) : m(u) }), { ciclo: 3.2, cam: [50, 16], material: [{ tipo: "cajon", t: [0.3, 0.08, 1.05], m: "tapiz", p: [0, 0.37, -0.225] }, { tipo: "fijo", piezas: (k) => [-0.62, 0.17].flatMap((z) => [k.perfil([0, 0.03, z], [0, 0.38, z], 0.07), k.en(k.caja(0.46, 0.05, 0.08), 0, 0.025, z)]) }, ...carga(M, uno ? { mano: "i" } : {})] })
}
/** Curl de muñeca de pie con los antebrazos en un apoyo alto. */
export const munecaAlta = (material) => conU((u) => { const x = lerp(-38, 34, u); return { ...pie({ f: 24, sep: 0.16 }), pel: [0, 0.945, -0.05], cab: { f: 6 }, br: { w: [0.14, 1.09, 0.5], h: [0, S(x), C(x)], p: [0, C(x), -S(x)], polo: [0.5, -1, -0.8], poloEn: "mundo", dedos: 1 } } }, { ciclo: 3.2, cam: [52, 10], material: [{ tipo: "cajon", t: [0.5, 0.07, 0.24], m: "tapiz", p: [0, 0.97, 0.36] }, { tipo: "fijo", piezas: (k) => [k.perfil([0, 0, 0.36], [0, 0.98, 0.36], 0.08), k.en(k.caja(0.5, 0.05, 0.4), 0, 0.025, 0.36)] }, ...material] })
/** Pájaro sentado con el tronco erguido: de brazos al frente a brazos en cruz. */
export const pajaroSentado = () => brazos(base("sentado"), (u) => { const x = lerp(8, 86, u); return { a: [S(x), 0, C(x)], f: [S(x - 6), 0, C(x - 6)], en: "pecho", eje: [-C(x), 0, S(x)], dedos: 1 } }, { material: par(0.4, 1.3, 1.25), cam: [44, 10] })
export const curlCuclillas = () => sentadilla({ c: "frente", sep: 0.22, yaw: 16, brazosU: (u) => codo(lerp(8, 122, u), { al: lerp(6, 44, u), ax: 0.04, fx: 0.02, ag: "sup", en: "mundo" }), extra: baja(1.1), cam: [58, 8] })
/** Flexión del reloj: al bajar, el cuerpo gira y un brazo se abre hacia su lado. */
export const reloj = () => flexion({ alt: 1, ciclo: 6.8, mueve: (p, u) => ({ ...p, pel: [0.04 * u, p.pel[1], p.pel[2]], giro: { ...p.giro, r: 0 }, esp: { f: 0, l: 0, r: 12 * u }, br: { i: { ...p.br, w: [lerp(0.2, 0.62, u), 0.05 + 0.05 * S(180 * u), p.br.w[2] + 0.04 * u], h: [0.9 * u, 0, 1 - 0.6 * u] }, d: dos(p.br).d } }), cam: [40, 15] })
/** Brazo recto que sube hacia atrás tumbado boca abajo en un banco. */
export const atrasProno = () => brazos(base("pronoAlto"), (u) => { const x = lerp(0, 82, u); return { a: [0.12, -C(x), -S(x)], f: [0.08, -C(x), -S(x)], en: "mundo", eje: [0, S(x), -C(x)].map((v) => -v), dedos: 1 } }, { uno: 1, reposo: { a: [0.1, -1, 0.05], f: [0.05, -1, 0.1], en: "mundo", eje: [0, 0, 1], dedos: 0.3 }, material: manc({ mano: "i" }), cam: [64, 8] })
/** Curl boca abajo con giro de la palma. */
export const curlProno = () => brazos(base("pronoAlto"), (u) => { const x = lerp(6, 112, u), y = lerp(0, 180, u); return { a: [0.06, -1, 0.02], f: [0.04, -C(x), S(x)], en: "mundo", eje: [C(y), S(y) * S(x), S(y) * C(x)], dedos: 1 } }, { material: manc(), cam: [58, 9] })
/** Brazos al frente boca abajo que despegan las mancuernas del suelo. */
export const alzaProno = () => conU((u) => { const x = lerp(-9, 17, u); return { ...bocaAbajo({ f: 86, esp: lerp(-6, -12, u) }), br: { a: [0.16, S(x), C(x)], f: [0.06, S(x + 2), C(x + 2)], en: "mundo", eje: [-1, 0, 0], dedos: 1 } } }, { ciclo: 3.6, cam: [60, 11], material: [estera, ...manc()] })
export const curlEnSuelo = () => conU((u) => { const x = lerp(3, 118, u); return { ...supinoSuelo({ rod: 0 }), pi: { m: [0.07, 0, 1], s: [0.05, -0.02, 1], pie: -10, polo: [0, 1, 0] }, br: { a: [0.3, -0.06, 1], f: [0.1, S(x), C(x)], en: "mundo", eje: [1, 0, 0], dedos: 1 } } }, { cam: [58, 13], material: [estera, ...manc()] })
export const curlEnBanco = () => brazos(base("banco"), (u) => { const x = lerp(-52, 88, u); return { a: [0.3, -0.62, 0.72], f: [0.06, S(x), C(x)], en: "mundo", eje: [1, 0, 0], dedos: 1 } }, { material: manc(), cam: [58, 12] })
/** Balón grande entre las manos, de brazos estirados al pecho. */
export const balonAlPecho = () => { const b = base("sentadoBalon"), k = (z, y, p) => ({ w: [0.2, y, z], en: "pecho", h: [-0.12, 0.2, 1], p: [-1, 0, 0], polo: p, dedos: 0.05 }); return est({ ...b.p, br: k(0.46, -0.02, [0.8, -0.8, 0]) }, { esp: { f: -8, l: 0, r: 0 }, br: k(0.25, -0.1, [1, -0.3, -0.4]) }, { cam: b.cam, material: [...b.m, { tipo: "balon", r: 0.2, en: cen }] }) }
/** Piernas rectas boca abajo que se despegan de un balón pequeño. */
export const pronoConBalon = () => conU((u) => { const x = lerp(20, 34, u); return { ...bocaAbajo(), pi: { m: [0.06, S(x), -C(x)], s: [0.05, S(x), -C(x)], pie: 74, polo: [0, -1, 0] }, br: ap([0.27, 0.05, 0.42], [0, 0, 1], [0, -1, 0], { polo: [0.8, 0.4, -0.8] }) } }, { cam: [66, 10], material: [estera, { tipo: "balon", r: 0.16, p: [0, 0.16, -0.93] }] })
/** Tensar un arco imaginario con giro del tronco. */
export const arqueroDePie = () => {
  const P = { ...pie({ sep: 0.21, yaw: 14, y: 0.94 }) }, f = { a: [0.12, 0, 1], f: [0.04, 0, 1], en: "pecho", eje: [0, 1, 0.05], dedos: 0.35 }
  return alterna((u) => { const z = Math.max(0, (u - 0.35) / 0.65), k = z * z * (3 - 2 * z); return { ...P, giro: { f: 2, l: 0, r: 14 * u }, esp: { f: 0, l: 0, r: 34 * u }, cab: { f: 0, r: 26 * u }, br: { i: { a: [lerp(0.12, 0.85, k), 0, lerp(1, 0.55, k)], f: [lerp(0.04, 0.95, k), 0, lerp(1, 0.4, k)], en: "pecho", eje: [0, 1, 0.05], dedos: 0.5 }, d: dos({ a: [lerp(0.12, 0.95, k), 0.02, lerp(1, -0.3, k)], f: [lerp(0.04, -0.75, k), 0, lerp(1, 0.75, k)], en: "pecho", eje: [0, 1, 0.05], dedos: lerp(0.35, 0.9, k) }).d } } }, { cam: [22, 7], ciclo: 7 })
}
/** Maltesa en anillas con las piernas abiertas. */
export const maltesaAnillas = () => { const y = 1.15, g = (x, z) => ({ g: [x, y, z], eje: [0.2, 0, 1], polo: [0.5, 0.2, -1], poloEn: "mundo", dedos: 1 }), P = (h, f, m, x) => ({ hombros: h, giro: { f, l: 0, r: 0 }, esp: { ...cero }, cab: { f: -14 }, pi: { m, s: m, pie: 58, polo: [0, -1, 0.2] }, br: g(x, 0) }); return est(P([0, y + 0.55, 0.02], 8, [0.45, -1, -0.12], 0.27), P([0, y + 0.27, 0.27], 90, [0.55, 0.04, -1], 0.5), { cam: [50, 4], material: [{ tipo: "anillas", ancla: [0.4, 3.3, 0] }] }) }
/** Prensa sentado con la barra guiada: el respaldo sostiene la espalda. */
export const prensaMulti = () => { const b = base("banco", { inc: 38 }); return conU((u) => ({ ...b.p, pi: { t: [0.13, lerp(1.27, 0.98, u), lerp(0.44, 0.3, u)], pie: -78, polo: [0.25, 0.2, 1] }, br: { ...ag([0.24, 0.44, 0.02], { eje: [0, 0, 1], polo: [1, 0.2, -0.8] }) } }), { cam: [60, 9], material: [...b.m, { tipo: "smith", z: 0.4, en: (m) => m.pies.i.t.clone().add(V(0, 0.12, 0)) }] }) }
/** Zancada con salto: cambia la pierna adelantada en el aire. */
export const zancadaSalto = () => {
  const br = { a: [0.18, -0.75, -0.45], f: [0.1, 0.15, 1], en: "pecho", eje: [0, 1, 0], dedos: 0.7 }, br2 = { a: [0.14, -0.9, 0.35], f: [0, 0.6, 0.8], en: "pecho", eje: [0, 1, 0], dedos: 0.7 }
  const p = (y, giro, del, tras, b) => ({ ...pie(), pel: [0, y, 0], giro: { f: giro, l: 0, r: 0 }, pi: { i: del, d: tras }, br: b })
  const A = p(0.955, 0, { planta: [0.12, 0], yaw: 5, talon: 0, y: 0 }, { planta: [-0.12, 0], yaw: 5, talon: 0, y: 0 }, B.cintura)
  const Z = p(0.56, 7, { planta: [0.12, 0.38], yaw: 3, talon: 0, y: 0 }, { planta: [-0.12, -0.5], yaw: 2, talon: 60, y: 0 }, { i: br, d: dos(br2).d })
  const Q = p(1.14, 3, { planta: [0.12, 0.05], yaw: 5, talon: 34, y: 0.2 }, { planta: [-0.12, -0.05], yaw: 5, talon: 34, y: 0.2 }, { i: br2, d: dos(br2).d })
  const E1 = X.espejo(Z)
  return ejercicio((t) => claves(t, [[0, A], [0.03, A], [0.17, E1], [0.24, E1], [0.33, Q], [0.42, Z], [0.52, Z], [0.61, Q], [0.7, E1], [0.8, E1], [0.96, A], [1, A]]), { ciclo: 7, fin: 0.46, cam: [58, 6], material: [] })
}
/** Piernas rectas y juntas que suben y caen a un lado y al otro. */
export const piernasAlLado = () => {
  const k = (x, y, z) => { const v = (s) => ({ m: [x + s, y, z], s: [x + s, y, z], pie: 22, polo: [0, 1, 0.2] }); return { ...X.piernasSuelo().pose(0.46), pi: { i: v(0.02), d: v(-0.02) } } }
  const O = k(0, 0.05, 1), U = k(0, 1, 0.08), I = k(0.85, 0.3, 0.62), D = k(-0.85, 0.3, 0.62)
  return ejercicio((t) => claves(t, [[0, O], [0.03, O], [0.17, U], [0.21, U], [0.35, I], [0.41, I], [0.52, U], [0.56, U], [0.69, D], [0.75, D], [0.86, U], [0.98, O], [1, O]]), { ciclo: 9, fin: 0.38, cam: [34, 20], material: [estera] })
}

/** Ejercicios cuya ficha empieza por el final del recorrido de la familia: «empuja hacia arriba» sale de abajo. */
export const AL_REVES = new Set([18, 57, 58, 167, 197, 228, 260, 262, 263, 266, 267, 275, 278, 284, 295, 303, 304, 308, 332, 342, 394, 396, 397, 405, 407, 412, 428, 436, 440, 447, 450, 451, 473, 474, 475, 506, 510, 609, 621, 624, 629, 630, 634, 635, 637, 638, 639, 640, 646, 657, 658, 659, 665, 667, 669, 675, 680, 687, 691, 692, 696, 700, 702, 703, 713, 730, 731, 761, 786, 789, 817, 824, 844, 859, 870, 871, 873, 876, 881, 882, 883, 888, 937, 938, 978, 1020, 1023, 1030, 1040, 1067, 1084, 1105, 1117, 1229, 1230, 1231, 1232, 1237, 1247, 1256, 1322])
const co = "coloca", todo = "completo", ida = (a) => ({ tipo: "ida", a }), vuelve = (a, b) => ({ tipo: "pausaVuelta", a, b })
/**
 * Papel de un paso cuando el texto solo no basta (posición en la ficha, desde 0). «coloca» describe la salida aunque
 * suene a gesto; `a` y `b` son las fases del ciclo donde el paso aguanta y donde termina, para ejercicios de varias partes.
 */
export const TIPOS = {
  26: { 4: "vuelta" }, 41: { 1: co }, 43: { 4: "vuelta" }, 128: { 1: co }, 144: { 2: ida(0.23), 3: ida(0.38), 4: vuelve(0.38, 0.5) }, 145: { 2: co, 3: co, 4: "ida", 5: todo }, 178: { 3: co, 4: co }, 180: { 2: co }, 202: { 3: co }, 212: { 3: co },
  239: { 1: ida(0.2), 2: vuelve(0.2, 0.38), 3: ida(0.68), 4: vuelve(0.68, 0) }, 272: { 2: co }, 342: { 2: co }, 369: { 1: co }, 386: { 4: co }, 537: { 2: co }, 542: { 2: co, 3: co }, 592: { 1: co }, 621: { 2: co },
  703: { 3: todo }, 710: { 2: co }, 801: { 2: ida(0.115), 3: ida(0.12), 4: { tipo: "vuelta", b: 0.5 }, 5: ida(0.615), 6: { tipo: "pausa", a: 0.62 }, 7: { tipo: "vuelta", b: 0.75 } }, 735: { 5: todo, 6: "ida" }, 755: { 2: "ida", 3: todo }, 833: { 4: "vuelta", 5: todo }, 835: { 1: co, 2: todo },
  924: { 1: ida(0.25), 2: ida(0.42), 3: ida(0.75), 4: ida(0.42), 5: "vuelta" }, 971: { 1: co }, 982: { 2: co }, 997: { 2: co }, 1010: { 1: co, 2: "ida" }, 1019: { 1: co }, 1096: { 1: co, 3: todo }, 1097: { 2: co },
  1107: { 1: ida(0.28), 2: ida(0.59), 3: ida(0.28), 4: "vuelta" }, 1121: { 2: ida(0.28), 3: ida(0.45), 4: "vuelta" }, 1132: { 1: ida(0.27), 2: ida(0.49), 3: ida(0.7), 4: "vuelta", 5: ida(0.27), 6: "vuelta" },
  1204: { 2: ida(0.27), 3: ida(0.67), 4: todo, 5: "vuelta" }, 1207: { 1: ida(0.15), 2: ida(0.4), 3: ida(0.9), 5: todo }, 1241: { 4: co }, 1257: { 4: co }, 1271: { 3: co }, 1287: { 1: co }, 1296: { 3: todo },
  1321: { 1: co, 2: co }, 1327: { 2: "ida", 3: "pausa", 4: "vuelta" },
}
export function alReves(d) {
  const { pose, fin } = d, per = fin < 0.3 ? 0.5 : 1
  return { ...d, pose: (t) => pose((t + fin) % 1), fin: per - fin, desfase: fin }
}

/** Lado con el que empieza la animación cuando no es el primero que nombra el texto («paso atrás con el pie derecho»). */
export const LADOS = { 128: "i", 136: "i", 287: "i", 413: "i", 523: "i", 556: "i", 562: "i", 744: "i", 796: "i", 848: "i", 992: "d", 1092: "i", 1134: "i", 1156: "d", 1216: "i", 1221: "i", 1276: "i", 1308: "d" }
/** Peso muerto a una pierna con la mancuerna en la mano del lado que se levanta. */
export const pmMismoLado = () => { const a = X.pesoMuerto({ g: M, tipo: "rumano", una: 1, uno: 1 }); return { ...a, pose: (t) => { const p = a.pose(t); return { ...p, br: X.espejo({ br: p.br }).br } }, material: manc({ mano: "d" }) } }
/** Curl con un brazo y con el otro y, después, press con un brazo y con el otro. */
export const curlYPressAlterno = () => {
  const d = G.curlPress({ ag: "neu", alt: 1 })
  const pose = (t) => { const b = Math.min(3, Math.floor(t * 4)), p = d.pose((b < 2 ? 0.135 : 0.27) * X.vaiven(t * 4 - b)); return b % 2 ? X.espejo(p) : p }
  return { ...d, pose, ciclo: 14, fin: 0.115, per: 1 }
}
