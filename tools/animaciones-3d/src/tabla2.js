// Ejercicios 354–700 del catálogo.
import * as X from "/src/todo.js"
import * as A from "/src/ajustes.js"
import * as Y from "/src/tabla1.js"
const { S, C, B, pie, inclinado, sentado, supino, supinoSuelo, rodillas, cuadrupedia, plancha, hombros, colgado, conU, entre2, alterna, ejercicio, mantiene, claves, lado, dos, pulgar, lim, espejo, lerp, V, v3, mezclar,
  codo, elevacion, tiron, estirado, abajoEn, apertura, empuje, base, carga, banco, press, curl, polea, banda, brazos, triceps, eleva, remo, remoBanco, remoSentado, remoPie, remoInvertido, jalon, dominada, pajaro, abre, fondo, fondoBanco, muneca, encoge, menton, rota,
  llevar, posSentadilla, posZancada, sentadilla, zancada, lateral, subida, pistola, pesoMuerto, buenosDias, balanceo, gemelos, extension, femoral, prensa, hack, abduccion, cadPie, puente, hiper,
  abdominal, abdDeclinado, abdBalon, crunchPolea, piernasSuelo, piernasColgado, encogeV, frontal, enSuelo, lateralPl, rodada, flexion, giroRuso, rotacion, lateralT, LARGAS, MESA, DOBLADAS,
  estera, cero, est, sec, ap, ag, pared, poste, sentadoSuelo, tumbado, bocaAbajo, deLado, anda, cinta, marcha, bicicleta, esqui, asas, palancas, cuerdas, cuerpo, BR, cargada, impulso, pesaRusa, molino, lanza, manosBalon, conFoam,
  E, CU, baja, alta, media, par, aprox, pone, mas, con, cen, pred, concentra, trasNuca, blaster, pallof, giraCable, landmine, plAlta, pataPlancha } = X
const { X1, X1b, _svend, deadbug, tocaPies, estTriceps, estCruzado, estCuad, estPalmas, arquero, extBalon, navaja, rotacionSuelo, sentRemo, sentBanco, pullover, pulloverManc, combi, arrastre, bradford, pataSentado, isquioTumbado, gluteoFig4, _cuadCama, _gemPared } = Y
const { goma, pies2, manoAmano, miniRod } = X1
const { domAsist, fonAsist, pm } = X1b

/** Remo de pie con el propio peso: el cuerpo se inclina hacia atrás colgado de un agarre. */
export const remoColgante = ({ uno, ag: a = "neu", ancho = 0.12, sent, toalla, baja: bj = 21 } = {}) => conU((u) => {
  const x = 1 - u
  if (sent) { const p = posSentadilla(x, { sep: 0.18, yaw: 10, prof: 0.95, tronco: 12 }); p.pel[2] -= 0.1 * x; p.br = { g: [ancho, 1.1, 0.4], eje: a === "neu" ? [0, 1, 0] : [-1, 0, 0], polo: [0.4, -0.7, -1], poloEn: "mundo", dedos: 1 }; if (uno) p.br = lado(p.br, B.cintura); return p }
  const f = lerp(-3, -bj, x), l = 0.872
  const p = { pel: [0, 0.095 + l * C(f), l * S(f)], giro: { f, l: 0, r: 0 }, esp: { ...cero }, cab: { f: 8 }, pi: { t: [0.11, 0.098, 0], pie: f * 0.4, yaw: 6, polo: [0, 0, 1] } }
  p.br = { g: [uno ? 0.12 : ancho, 1.2, 0.08], eje: a === "neu" ? [0, 1, 0] : [-1, 0, 0], polo: [0.4, -0.7, -1], poloEn: "mundo", dedos: 1 }
  if (uno) p.br = lado(p.br, B.cintura)
  return p
}, { cam: [64, 7], material: [poste(0, 0.52, 1.8), { tipo: "enlace", n: uno ? 1 : 2, r: toalla ? 0.017 : 0.014, m: toalla ? "toalla" : "goma", de: (m) => (uno ? ["i"] : ["i", "d"]).map((k) => [m.manos[k].g.clone().add(V(0, 0.05, -0.02)), V(0, 1.22, 0.55)]) }] })
/** Sentadilla con toalla anudada a un poste: brazos estirados arriba, toalla al pecho abajo. */
export const remoToalla = () => conU((u) => {
  const p = posSentadilla(u, { sep: 0.18, yaw: 10, prof: 0.95, tronco: 12 })
  p.br = { g: [0.12, lerp(1.25, 0.86, u), lerp(0.56, 0.2, u)], eje: [0, 1, 0], polo: [0.4, -0.7, -1], poloEn: "mundo", dedos: 1 }
  return p
}, { cam: [64, 7], material: [poste(0, 0.98, 1.8), { tipo: "enlace", n: 2, r: 0.017, m: "toalla", de: (m) => ["i", "d"].map((k) => [m.manos[k].g.clone().add(V(0, 0.05, -0.02)), V(0, 1.22, 1.01)]) }] })
/** Flexión inclinada de tríceps apoyado en una barra baja. */
export const tricepsApoyo = ({ rod, y = 0.95, z = y < 0.8 ? 0.97 : 1.24, material } = {}) => conU((u) => {
  if (rod) { const x = lerp(8, 38, u); return { ...rodillas(), pel: [0, 0.055 + 0.4356 * C(x), 0.4356 * S(x) - 0.0], giro: { f: lerp(20, 58, u), l: 0, r: 0 }, cab: { f: -6 }, br: { g: [0.12, 0.5, 0.64], eje: [-1, 0, 0], polo: [0.25, -1, 0.35], poloEn: "mundo", dedos: 1 } } }
  const f = lerp(32, 52, u), l = 0.872; return { pel: [0, 0.12 + l * C(f), l * S(f)], giro: { f, l: 0, r: 0 }, esp: { ...cero }, cab: { f: -8 }, pi: { planta: [0.11, -0.09], yaw: 0, talon: 34 + f * 0.3, polo: [0, -0.4, 1] }, br: { g: [0.13, y, z], eje: [-1, 0, 0], polo: [0.25, -1, 0.3], poloEn: "mundo", dedos: 1 } }
}, { cam: [72, 8], material: material ?? (rod ? [estera, { tipo: "cajon", t: [0.9, 0.46, 0.34], m: "tapiz", p: [0, 0, 0.78] }] : [{ tipo: "fijo", piezas: (k) => [k.tubo([-0.6, y, z], [0.6, y, z], 0.0165, "acero"), ...[-1, 1].flatMap((s) => [k.perfil([s * 0.6, 0, z], [s * 0.6, y + 0.25, z], 0.06), k.en(k.caja(0.08, 0.05, 0.6), s * 0.6, 0.025, z)])] }]) })
/** Muslo levantado con la rodilla hacia el codo contrario en plancha alta. */
export const escalador = (cruza = 0, o = {}) => plAlta((u) => ({ pi: { i: { m: [lerp(0.05, -0.3 * cruza, u), lerp(-0.235, -0.75, u), lerp(-1, 0.62, u)], s: [lerp(0.04, -0.1 * cruza, u), lerp(-0.235, -0.08, u), -1], pie: lerp(74, 40, u), polo: [0, -1, 0.4] }, d: { planta: [-0.09, -1.09], talon: 74, yaw: 0, polo: [0, -1, 0.2] } } }), o)
const remoAlto = (o) => remoPie({ en: "rodillas", altura: 1.45, ...o })
const incPies = (y) => [{ tipo: "cajon", t: [0.8, y, 0.4], m: "tapiz", p: [0, 0, -1.15] }]
/** Curl tumbado con polea baja a los pies. */
const curlTumbado = (o) => curl({ en: "banco", g: "nada", al: 6, sube: 4, a: 128, ...o })
/** Elevación tumbado boca arriba o de lado. */
export const T2 = {
  354: () => cuerdas(),
  355: () => est({ ...pie(), br: B.nuca }, { esp: { f: -14, l: 0, r: 0 }, br: { ...B.nuca, polo: [1, 0.2, -0.45] } }, { cam: [42, 7] }),
  356: () => fondoBanco({ rod: 1 }),
  357: () => fondoBanco({ suelo: 1, rod: 1, baja: 0.19 }),
  358: () => puente({ alto: 0.42 }),
  359: () => aprox(remoInvertido({ y: 0.92, rod: 1 }), "colgado de una barra baja"),
  360: () => caeRodillas(),
  361: () => concentra(),
  362: () => dominada({ ag: "sup", ancho: 0.12 }),
  363: () => dominada({ ag: "sup", ancho: 0.2 }),
  364: () => tricepsApoyo({ y: 0.72 }),
  365: () => sentadilla({ c: "libre", salto: 0.26, prof: 0.8 }),
  366: () => mas(lateralPl({ mano: 0 })),
  367: () => tricepsApoyo({ rod: 1 }),
  368: () => { const p = deLado(); return conU((u) => ({ ...p, br: { i: { a: [-0.05, 0.02, 0] && [0.98, 0.22, 0.05], f: [C(lerp(4, 130, u)), 0.12, S(lerp(4, 130, u))], en: "mundo", eje: [0, 1, 0], dedos: 0.6 }, d: p.br.d } }), { cam: [24, 14], material: [{ ...estera, yaw: 90 }] }) },
  369: () => remoColgante({ sent: 1 }),
  370: () => remoToalla(),
  371: () => gemelos(),
  372: () => remo({ g: "manc", uno: 1, ag: "neu", ancho: 0.18, f: 58 }),
  373: () => remoColgante({ ancho: 0.08 }),
  374: () => remo({ uno: 1, g: "manc" }),
  375: () => remoColgante({ uno: 1, toalla: 1 }),
  376: () => remoColgante({ ancho: 0.17, ag: "pro" }),
  377: () => remoColgante({ toalla: 1 }),
  378: () => piernasSuelo({ de: 70, a: 112, rod: 80, rodA: 62, cad: 58 }),
  379: () => bajaCajon(),
  380: () => escalador(1),
  381: () => piernasSuelo({ de: 85, a: 108, rod: 90, rodA: 80, cad: 48 }),
  382: () => press({ g: "manc", sobre: "pie", arriba: false, alt: 1, ancho: 0.3, mat: par(0.5, 0.12, 0.1) }),
  383: () => triceps({ alt: 1, de: 104, ag: "pro", material: [polea([0.05, 2.15, 0.5], E), polea([-0.05, 2.15, 0.5], E, { mano: "d", sinTorre: 1 })] }),
  384: () => femoral({ sinPalanca: 1, material: [polea([0, 0.3, -1.75], "tobillera"), polea([0, 0.3, -1.75], "tobillera", { pie: "d", sinTorre: 1 })] }),
  385: () => jalon(),
  386: () => press({ g: "manc", sobre: "paso", dir: 4, arriba: false, ancho: 0.28, mat: par(0.8, 1.35, -0.85) }),
  387: () => curl({ ax: 0, fx: -0.05, g: "nada", mat: baja() }),
  388: () => concentra({ mat: baja(1.0, E) }),
  389: () => extRodilla(),
  390: () => jalon({ agarre: E, dos: 1.0, ancho: 0.42, ag: "neu", a: [0.3, -0.18, 0.1] }),
  391: () => pajaro({ f: 50, material: par(1.1, 0.12, 0.42, { cruz: 1 }) }),
  392: () => abre({ en: "paso", de: 82, a: 4, y: -0.04, codo: 18, ag: "pro", cam: [30, 7], material: par(1.2, 1.35, -0.35) }),
  393: () => curl({ g: "nada", al: 13, mat: baja() }),
  394: () => { const d = pesoMuerto({ tipo: "suelo", y0: 0.32, ancho: 0.2 }); return { ...d, material: baja(0.5) } },
  395: () => abre({ en: "paso", g: "nada", y: -0.24, material: par(1.05, 1.95, -0.6), cam: [34, 7] }),
  396: () => press({ g: "manc", uno: 1, sobre: "paso", dir: -28, arriba: false, ancho: 0.26, mat: [polea([0.45, 1.95, -0.9], E)] }),
  397: () => press({ g: "manc", inc: -20, mat: par(0.9, 0.25, -0.5) }),
  398: () => remoSentado({ ag: "pro", agarre: "larga", ancho: 0.45, codos: 1, altura: 1.55 }),
  399: () => arrastre({ mat: baja() }),
  400: () => remoSentado({ suelo: 1, ag: "pro", agarre: "larga", ancho: 0.45, codos: 1, altura: 0.35 }),
  401: () => eleva({ plano: 0, ag: "pro", a: 90, material: baja(-0.6) }),
  402: () => eleva({ plano: 0, ag: "pro", a: 90, material: baja(-0.6) }),
  403: () => eleva({ plano: 0, ag: "pro", a: 90, material: baja(-0.6) }),
  404: () => curl({ g: "manc", ag: "neu", fx: -0.08, mat: baja(0.75, CU) }),
  405: () => triceps({ al: 150, de: 112, a: 8, ax: 0, fx: 0, f: 26, en: "paso", extraP: () => ({ giro: { f: 24, l: 0, r: 0 } }), material: [polea([0, 2.15, -0.8], "barra")], cam: [66, 7] }),
  406: () => remoAlto({ ag: "pro", ancho: 0.28, agarre: "barra", a: [0.28, -0.12, 0.17] }),
  407: () => press({ g: "manc", inc: 32, mat: [{ tipo: "polea", p: [0.95, 0.25, -0.5], agarre: E, dos: 1 }] }),
  408: () => remo({ en: "prono", ag: "neu", ancho: 0.2, material: [polea([0, 0.25, 1.5], E), polea([0, 0.25, 1.5], E, { mano: "d", sinTorre: 1 })], de: [0.2, -0.28, 0.5] }),
  409: () => abre({ inc: 32, g: "nada", material: [{ tipo: "polea", p: [1.05, 0.2, -0.45], agarre: E, dos: 1 }] }),
  410: () => abre({ en: "balon", inc: 26, g: "nada", material: [{ tipo: "polea", p: [1.05, 0.2, -0.45], agarre: E, dos: 1 }] }),
  411: () => triceps({ en: "respaldo", inc: 55, al: 4, de: 112, a: 8, ax: 0.05, fx: 0.02, material: [polea([0, 2.15, -0.75], "barra")], cam: [52, 8] }),
  412: () => triceps({ en: "banco", inc: 45, al: 150, de: 104, a: 8, ax: 0, fx: 0, material: [polea([0, 0.3, -1.15], "barra")], cam: [62, 9] }),
  413: () => giraCable([polea([0.5, 2.0, 1.0], E)], { de: 34, a: -46, y0: 0.24, y1: -0.3, flex: 22 }),
  414: () => triceps({ en: "inclinado", f: 58, al: -8, de: 86, a: 5, uno: 1, ag: "neu", material: baja(0.95, E), reposo: ap([0.17, 0.64, 0.16], [0, -0.7, 0.6], [0, -0.6, -0.7], { polo: [1, 0.2, -0.4] }), cam: [70, 8] }),
  415: () => crunchPolea(),
  416: () => remoPie({ en: "rodillas", codos: 1, ag: "pro", agarre: CU, altura: 0.6, ancho: 0.12, a: [0.3, 0.02, 0.14], cam: [54, 8] }),
  417: () => triceps({ en: "rodillas", al: 158, de: 112, a: 8, ax: 0, fx: 0, material: [polea([0, 2.0, -0.85], "barra")], cam: [64, 7] }),
  418: () => jalon({ a: [0.4, -0.1, 0.18] }),
  419: () => jalon({ ag: "neu", ancho: 0.1, agarre: CU, a: [0.17, -0.06, 0.17] }),
  420: () => jalon({ ag: "neu", ancho: 0.07, agarre: "v", a: [0.07, -0.06, 0.21] }),
  421: () => eleva({ material: par(1.15, 0.12, 0.18, { cruz: 1 }) }),
  422: () => abre({ en: "paso", de: 78, a: 6, y: 0, codo: 16, cam: [30, 7], material: par(1.2, 0.3, -0.35) }),
  423: () => remoSentado({ altura: 0.45 }),
  424: () => curlTumbado({ mat: baja(1.35) }),
  425: () => curlTumbado({ ax: 0, fx: -0.05, mat: baja(1.35) }),
  426: () => pullover({ codo: 8, ancho: 0.22, mat: [polea([0, 0.75, -1.55], CU)], cam: [62, 10] }),
  427: () => abre({ g: "nada", material: [{ tipo: "polea", p: [1.05, 0.25, -0.42], agarre: E, dos: 1 }] }),
  428: () => triceps({ en: "banco", al: 96, de: 100, a: 6, ax: 0, fx: 0, material: [polea([0, 0.5, -1.45], "barra")] }),
  429: () => abre({ en: "paso", de: 80, a: 6, y: -0.02, codo: 18, cam: [30, 7], material: par(1.2, 1.35, -0.35) }),
  430: () => remo({ uno: 1, ag: "neu", ancho: 0.2, f: 56, de: [0.2, -0.34, 0.47], a: [0.24, -0.25, 0.08], material: baja(0.95, E) }),
  431: () => curl({ uno: 1, g: "manc", mat: baja(0.75, E) }),
  432: () => abre({ en: "paso", uno: 1, de: 80, a: 2, y: -0.34, codo: 16, reposo: B.cintura, cam: [28, 7], material: [polea([1.2, 1.95, -0.3], E)] }),
  433: () => abre({ en: "balon", uno: 1, material: [polea([1.15, 0.2, -0.45], E)] }),
  434: () => abre({ en: "balon", inc: 26, uno: 1, material: [polea([1.15, 0.2, -0.45], E)] }),
  435: () => press({ g: "manc", uno: 1, sobre: "paso", dir: 28, arriba: false, ancho: 0.26, mat: [polea([0.4, 0.4, -0.95], E)] }),
  436: () => press({ g: "manc", uno: 1, sobre: "balon", inc: 26, mat: [polea([0.95, 0.25, -0.5], E)] }),
  437: () => pajaro({ uno: 1, material: [polea([-1.05, 0.12, 0.35], E)], reposo: ap([0.17, 0.62, 0.16], [0, -0.7, 0.6], [0, -0.6, -0.7], { polo: [1, 0.2, -0.4] }) }),
  438: () => eleva({ uno: 1, material: [polea([-1.0, 0.12, 0.16], E)] }),
  439: () => pred({ uno: 1, mat: [polea([0.1, 0.12, 1.05], E)] }),
  440: () => press({ g: "manc", uno: 1, sobre: "balon", mat: [polea([0.95, 0.25, -0.5], E)] }),
  441: () => jalon({ uno: 1, agarre: E, ag: "neu", ancho: 0.2 }),
  442: () => pred({ uno: 1, agr: "pro", mat: [polea([0.1, 0.12, 1.05], E)] }),
  443: () => remoPie({ en: "rodillas", uno: 1, agarre: E, altura: 1.25, ancho: 0.17 }),
  444: () => triceps({ uno: 1, de: 104, material: alta(0.5, E) }),
  445: () => curlAlto({}),
  446: () => curlAlto({ en: "sentadoBalon" }),
  447: () => triceps({ al: 160, de: 112, a: 8, ax: 0, fx: 0.02, ag: "neu", material: [polea([0, 0.12, -0.95], CU)], cam: [68, 6] }),
  448: () => { const d = remoPie({ uno: 1, agarre: E, ancho: 0.17, altura: 1.05 }); const p = d.pose; return { ...d, pose: (t) => { const q = p(t); const u = 1 - Math.min(1, Math.max(0, (q.br.i.g[2] - 0.16) / 0.4)); q.br.i.eje = mezclar({ a: [-1, 0, 0] }, { a: [0.95, 0.3, 0] }, lim(u)).a; return q } } },
  449: () => pred({ g: "ez", mat: baja(1.05) }),
  450: () => press({ g: "manc", sobre: "balon", mat: [{ tipo: "polea", p: [0.95, 0.25, -0.5], agarre: E, dos: 1 }] }),
  451: () => con(balanceo({ alto: 4, material: [polea([0, 0.25, -1.5], CU)], cam: [72, 7], ciclo: 3.6 }), {}),
  452: () => jalon(),
  453: () => jalon({ ancho: 0.5 }),
  454: () => triceps({ ag: "sup", de: 100, material: alta(0.5) }),
  455: () => triceps({ de: 100, material: alta(0.5) }),
  456: () => eleva({ f: 14, plano: 0, de: 112, a: 14, c: 8, ag: "pro", material: alta(0.75), cam: [66, 7] }),
  457: () => remo({ uno: 1, f: 46, ag: "pro", codos: 1, ancho: 0.26, de: [0.22, -0.32, 0.42], material: [polea([0.2, 0.15, 1.3], E)] }),
  458: () => remo({ f: 46, ag: "neu", codos: 1, ancho: 0.1, de: [0.08, -0.32, 0.44], a: [0.3, 0, 0.14], material: baja(1.3, CU) }),
  459: () => eleva({ plano: 0, de: 22, a: -34, c: 4, ag: "pro", material: [polea([0, 0.6, 1.1], "barra")], f: 8, cam: [70, 7] }),
  460: () => jalon({ tras: 1 }),
  461: () => mas(piernasSuelo({ de: 70, a: 112, rod: 80, rodA: 110, cad: 44, manos: "agarra" }), polea([0, 0.12, 1.75], "tobillera"), polea([0, 0.12, 1.75], "tobillera", { pie: "d", sinTorre: 1 })),
  462: () => curl({ ag: "pro", g: "nada", al: 13, mat: baja() }),
  463: () => triceps({ ag: "sup", de: 100, material: [...alta(0.5), blaster] }),
  464: () => curl({ uno: 1, ag: "pro", g: "manc", mat: baja(0.75, E) }),
  465: () => pred({ agr: "pro", mat: baja(1.05) }),
  466: () => muneca({ ag: "pro", material: baja(1.05) }),
  467: () => triceps({ ag: "sup", de: 100, material: alta(0.5) }),
  468: () => remoSentado({ ag: "sup", agarre: "barra", ancho: 0.22, altura: 1.5, a: [0.22, -0.16, 0.18] }),
  469: () => remoSentado({ dos: 1, agarre: E, ag: "neu", ancho: 0.17, altura: 0.95, cruz: 1, codos: 1 }),
  470: () => remoSentado({ agarre: CU, ag: "neu", ancho: 0.12, altura: 0.72, a: [0.17, -0.18, 0.15] }),
  471: () => { const d = remo({ en: "prono", ag: "neu", ancho: 0.1, de: [0.1, 0.1, 0.55], a: [0.17, -0.24, 0.1], material: [polea([0, 0.7, 1.5], CU)] }); return d },
  472: () => pred({ agr: "neu", fx: -0.05, mat: baja(1.05, CU) }),
  473: () => triceps({ al: 146, de: 112, a: 8, ax: 0, fx: 0, ag: "neu", en: "paso", extraP: () => ({ giro: { f: 26, l: 0, r: 0 } }), material: [polea([0, 2.15, -0.8], CU)], cam: [66, 7] }),
  474: () => triceps({ en: "banco", inc: 45, al: 150, de: 104, a: 8, ax: 0, fx: 0, ag: "neu", material: [polea([0, 0.3, -1.15], CU)], cam: [62, 9] }),
  475: () => triceps({ en: "suelo", al: 98, de: 92, a: 6, ax: 0, fx: 0, ag: "neu", material: [polea([0, 0.4, -1.45], CU)] }),
  476: () => pred({ uno: 1, agr: "neu", mat: [polea([0.1, 0.12, 1.05], E)] }),
  477: () => remoSentado({ agarre: CU, ag: "neu", ancho: 0.12, a: [0.18, -0.22, 0.15] }),
  478: () => giroRuso({ sobre: "balon", brazosO: { g: [0.04, -0.04, 0.54], en: "pecho", eje: [0, 1, 0], polo: [0.8, -1, 0], dedos: 1 }, material: [polea([1.6, 0.75, -0.3], E)] }),
  479: () => press({ g: "manc", sobre: "respaldo", dir: 6, arriba: false, ancho: 0.3, mat: par(0.75, 1.0, -0.95) }),
  480: () => crunchPolea({ en: "sentado", detras: 1, z: 0.75, agarre: CU }),
  481: () => curl({ en: "sentado", g: "nada", al: 10, mat: baja(0.95) }),
  482: () => remoSentado({ altura: 1.5, a: [0.1, -0.12, 0.2] }),
  483: () => remoSentado({ alt: 1, dos: 1, agarre: E, ag: "neu", ancho: 0.2 }),
  484: () => concentra({ mat: baja(1.0, E) }),
  485: () => curlAlto({ en: "sentado" }),
  486: () => A.pajaroSentado(),
  487: () => rota({ en: "sentado", de: 60, a: -48, material: [polea([1.25, 0.8, 0.1], E)], cam: [24, 10] }),
  488: () => giraCable([polea([1.5, 1.05, 0.2], E)], { en: "sentado" }),
  489: () => remoSentado({ ag: "pro", agarre: "larga", ancho: 0.45, codos: 1 }),
  490: () => press({ g: "manc", sobre: "pie", arriba: false, ancho: 0.3, mat: par(0.5, 0.12, 0.1) }),
  491: () => encoge({ material: baja(0.42), cam: [60, 7] }),
  492: () => lateralT({ ambos: false, inversa: 0.4, br: { i: { a: [0.14, -1, 0], f: [0.1, -1, 0.02], eje: [0, 0, 1], dedos: 1 }, d: dos(B.nuca).d }, material: [polea([0.75, 0.12, 0], E)] }),
  493: () => { const d = lateralT({ ambos: false, inversa: 0.4, br: { i: { a: [0.14, -1, 0], f: [0.1, -1, 0.02], eje: [0, 0, 1], dedos: 1 }, d: dos(B.cintura).d }, material: [polea([0.85, 0.12, 0], E), { tipo: "bosu", inv: 1 }] }); return sube(d, 0.27, 0.16) },
  494: () => lateralT({ ambos: false, inversa: 0.35, br: { i: { g: [0.17, 0.26, 0.05], en: "pecho", eje: [0, 1, 0], polo: [1, -0.6, 0.2], dedos: 1 }, d: dos(B.cintura).d }, material: [polea([0.55, 2.15, 0], E)] }),
  495: () => sentRemo({ material: media(1.1, 1.6, CU) }),
  496: () => A.curlCuclillas(),
  497: () => muneca({ dePie: "tras", material: baja(-0.6) }),
  498: () => gemelos({ apoyo: ag([0.24, 1.0, 0.16], { eje: [-1, 0, 0] }), escalon: 0.1, material: baja(0.55) }),
  499: () => abre({ en: "pie", de: -10, a: 88, codo: 6, y: 0.1, cam: [28, 8], material: par(1.15, 1.95, 0.7, { cruz: 1 }) }),
  500: () => crunchPolea({ en: "pie", agarre: "barra", z: 0.6 }),
  501: () => crunchPolea({ en: "pie", z: 0.6 }),
  502: () => abre({ en: "paso", de: 80, a: 6, y: -0.06, codo: 18, cam: [30, 7], material: par(1.2, 1.4, -0.35) }),
  503: () => cadPie({ material: baja(1.1, "tobillera") }),
  504: () => curl({ g: "manc", ax: 0.28, fx: 0.3, cruza: 0.5, mat: par(1.0, 0.12, 0.45) }),
  505: () => giraCable([polea([1.1, 0.15, 0.7], E)], { de: 34, a: -36, y0: -0.4, y1: 0.3, flex: 16 }),
  506: () => triceps({ uno: 1, al: 168, de: 122, a: 8, ax: 0.02, fx: -0.05, ag: "neu", material: [polea([0.2, 0.12, -0.85], E)], cam: [62, 6] }),
  507: () => gemelos({ una: 1, escalon: 0.1, apoyo: { i: ag([0.24, 1.0, 0.12], { eje: [0, 0, 1] }), d: ag([-0.42, 1.18, 0.2], { eje: [0, 1, 0], polo: [-0.6, -1, -0.4] }) }, material: [polea([1.0, 0.12, 0.2], E), poste(-0.46, 0.2, 1.45)] }),
  508: () => eleva({ f: 16, plano: 0, de: 118, a: 14, c: 10, ag: "neu", material: alta(0.75, CU), cam: [66, 7] }),
  509: () => remoPie({ codos: 1, ag: "pro", agarre: CU, altura: 1.35, ancho: 0.12, a: [0.3, 0.02, 0.14] }),
  510: () => triceps({ uno: 1, al: 168, de: 122, a: 8, ax: 0.02, fx: -0.05, ag: "sup", material: [polea([0.2, 0.12, -0.85], E)], cam: [62, 6] }),
  511: () => remoPie(),
  512: () => rota({ material: [polea([-1.2, 1.12, 0.15], E)] }),
  513: () => remoPie({ alt: 0, espT: (u) => ({ r: 30 * u }) }),
  514: () => abre({ en: "pie", de: 80, a: 4, y: -0.3, codo: 14, cam: [28, 7], material: par(1.15, 1.95, 0) }),
  515: () => eleva({ f: 18, plano: 0, de: 125, a: 14, c: 8, ag: "pro", material: alta(0.8), cam: [66, 7] }),
  516: () => eleva({ f: 18, plano: 0, de: 125, a: 14, c: 8, ag: "neu", material: alta(0.8, CU), cam: [66, 7] }),
  517: () => remoSentado({ tronco: [0, 0] }),
  518: () => pajaro({ en: "pronoAlto", ag: "pro", material: [{ tipo: "polea", p: [0.95, 0.15, 0.5], agarre: E, dos: 1, cruz: 1 }], cam: [40, 14] }),
  519: () => remoSentado({ uno: 1, ag: "neu", ancho: 0.17, altura: 0.45 }),
  520: () => triceps({ de: 100, ag: "semi", ax: 0.02, fx: -0.06, material: alta(0.5, "v") }),
  521: () => triceps({ de: 100, ag: "semi", ax: 0.02, fx: -0.06, material: [...alta(0.5, "v"), blaster] }),
  522: () => mas(piernasSuelo({ de: 60, a: 100, rod: 90, rodA: 112, cad: 26, brazosO: { g: [0.05, 0.5, -0.3], eje: [0, 0, 1], polo: [1, 0, 0], poloEn: "mundo", dedos: 1 } }), polea([0, 0.2, -1.6], E)),
  523: () => giraCable([polea([1.4, 1.35, 0.2], E)]),
  524: () => giraCable([polea([0.9, 2.0, 0.55], E)], { y0: 0.3, y1: -0.34, flex: 22 }),
  525: () => remoPie({ uno: 1, agarre: E, altura: 0.4, ancho: 0.17, espT: (u) => ({ r: lerp(-22, 26, u) }) }),
  526: () => curl({ en: "respaldo", inc: 55, g: "manc", al: -30, sube: 6, a: 128, mat: [{ tipo: "polea", p: [0.45, 0.12, -1.0], agarre: E, dos: 1 }] }),
  527: () => triceps({ en: "inclinado", f: 62, al: -8, de: 86, a: 5, ag: "neu", material: [polea([0.2, 0.3, 1.1], E, { dos: 1 })], cam: [70, 8] }),
  528: () => jalon({ ag: "sup", ancho: 0.2, agarre: "barra" }),
  529: () => abre({ en: "paso", de: 80, a: 4, y: 0.16, codo: 16, cam: [30, 7], material: par(1.2, 1.35, -0.35) }),
  530: () => remoPie({ ag: "pro", agarre: "barra", ancho: 0.27, altura: 1.35, a: [0.3, -0.04, 0.2] }),
  531: () => menton({ material: baja(0.42), cam: [58, 7] }),
  532: () => jalon({ tras: 1, ancho: 0.48 }),
  533: () => A.munecaAlta(baja(1.2)),
  534: () => _gemPared(),
  535: () => _gemPared({ inc: [8, 19], tras: -0.49 }),
  536: () => est({ ...pie(), pel: [0, 0.93, -0.02], pi: { i: { t: [0.1, 0.098, 0.26], pie: 0, yaw: 0, polo: [0, 0.2, 1] }, d: { planta: [-0.1, -0.12], yaw: 4, talon: 0 } }, br: { g: [0.11, 0.9, 0.24], eje: [0, 1, 0.3], polo: [0.7, -0.4, -1], poloEn: "mundo", dedos: 1 } }, { ...inclinado(34, { s: 4, k: 0.3 }), pel: [0, 0.915, -0.08], pi: { i: { t: [0.1, 0.1, 0.26], pie: -24, yaw: 0, polo: [0, 0.2, 1] }, d: { planta: [-0.1, -0.12], yaw: 4, talon: 0 } }, br: { g: [0.11, 0.8, 0.34], eje: [0, 1, 0.3], polo: [0.7, -0.4, -1], poloEn: "mundo", dedos: 1 } }, { cam: [72, 7], material: [cuerdaPie()] }),
  537: () => remo({ en: "pronoAlto", ag: "pro", ancho: 0.32, a: [0.34, -0.14, 0.19] }),
  538: () => piernasColgado({ apoyo: "codos" }),
  539: () => sentadoTalon({ f: 34 }),
  540: () => estPalmas({ y: 0.02, redondo: 6 }),
  541: () => fondo({ f: 26, ancho: 0.32 }),
  542: () => fondo({ f: 26, ancho: 0.32 }),
  543: () => fondo({ barra: 1, ancho: 0.3, f: 24, baja: 0.24 }),
  544: () => A.balonAlPecho(),
  545: () => flexToque("pecho"),
  546: () => dominada({ ag: "sup", ancho: 0.2 }),
  547: () => dominada({ ag: "neu", ancho: 0.12 }),
  548: () => ejercicio((t) => { const w = t * Math.PI * 4, x = 0.045 * Math.sin(w), z = 0.05 * Math.cos(w); const p = posSentadilla(0.34, { sep: 0.07, yaw: 2 }); p.pel = [x * 0.7, p.pel[1] + 0.05, p.pel[2] + z * 0.7 + 0.06]; p.pi = { planta: [0.07, 0], yaw: 2, talon: 24, polo: [x * 6, 0, 1] }; p.pi = { i: { ...p.pi }, d: { ...p.pi, planta: [-0.07, 0] } }; return { ...p, br: B.cintura } }, { ciclo: 4, fin: 0.12, continuo: true, cam: [34, 8] }),
  549: () => flexion({ salto: 0.1, extra: { palmas: 1 } }),
  550: () => A.reloj(),
  551: () => dominada({ ag: "sup", ancho: 0.1 }),
  552: () => flexion({ ancho: 0.13, codosPeg: 1 }),
  553: () => flexion({ ancho: 0.13, codosPeg: 1, rod: 1 }),
  554: () => conU((u) => ({ ...navaja({ rod: 1 }).pose(0), pel: [0, 0.112, 0], giro: { f: lerp(-90, -62, u), l: 0, r: 0 }, esp: { f: 36 * u, l: 0, r: 0 }, pi: { ...pm(lerp(4, 112, u), lerp(2, 116, u)), pie: 22 }, br: { a: [0.12, lerp(1, 0.1, u), lerp(0.05, 1, u)], f: [0.05, lerp(1, 0, u), lerp(0.05, 1, u)], en: "pecho", eje: [-0.4, 0.6, -0.6], dedos: 0.15 } }), { material: [estera], cam: [68, 10] }),
  555: () => cangrejo(),
  556: () => codoRodilla(),
  557: () => abdominal({ manos: { a: [0.02, 1, 0.12], f: [-0.08, 1, 0.12], en: "pecho", eje: [-0.2, 0, -1], dedos: 0.1 } }),
  558: () => abdBalon(),
  559: () => abdBalon({ manos: { a: [0.02, 1, 0.25], f: [-0.08, 1, 0.25], en: "pecho", eje: [-0.2, 0, -1], dedos: 0.1 } }),
  560: () => abdominal(),
  561: () => abdominal({ sube: 0.4 }),
  562: () => cruzada("libre"),
  563: () => abdDeclinado({ sube: 0.36 }),
  564: () => flexion({ piesY: 0.42, material: incPies(0.42) }),
  565: () => abdDeclinado({ sube: 0.95 }),
  566: () => flexion({ ancho: 0.29, manosY: 0.07, baja: 0.42, puño: "z", material: [{ tipo: "mancuernas" }] }),
  567: () => flexion({ ancho: 0.05, h: [-0.5, 0, 1] }),
  568: () => gemBurro(),
  569: () => caidaFlex(),
  570: () => curl({ alt: 1, g: "manc", gira: 1 }),
  571: () => curl({ alt: 1, g: "manc", extra: [blaster] }),
  572: () => pred({ alt: 1, g: "manc", agr: "neu" }),
  573: () => pred({ alt: 1, g: "manc" }),
  574: () => curl({ en: "sentado", alt: 1, g: "manc", ag: "neu" }),
  575: () => press({ g: "manc", sobre: "pie", arriba: false, alt: 1, ancho: 0.32 }),
  576: () => pataBalon(curl({ en: "sentadoBalon", alt: 1, g: "manc" })),
  577: () => curl({ en: "sentadoBalon", alt: 1, g: "manc" }),
  578: () => press({ g: "manc", sobre: "respaldo", arriba: false, ancho: 0.2, giroMano: ["pro", "sup"], abajo: [0.17, -0.02, 0.2] }),
  579: () => pulloverManc({}),
  580: () => press({ g: "manc" }),
  581: () => press({ g: "manc", sobre: "sentado", arriba: false, ancho: 0.32 }),
  582: () => sentBanco("manc"),
  583: () => remo({ g: "manc", ag: "neu", ancho: 0.22 }),
  584: () => zancada({ c: "manc", modo: "adelante", giroT: (u) => ({ r: 26 * u }), brazosU: (u) => codo(lerp(8, 118, u), { al: 4, ax: 0.14, fx: 0.12, ag: "sup" }) }),
  585: () => pataBalon(curl({ en: "sentadoBalon", g: "manc" })),
  586: () => ciguena(curl({ g: "manc" })),
  587: () => curl({ g: "manc" }),
  588: () => curl({ g: "manc", extra: [blaster] }),
  589: () => curl({ g: "manc", ag: "pro" }),
  590: () => { const l = curl({ g: "manc" }); return conU((u) => { const p = posSentadilla(1 - u, { sep: 0.2, yaw: 14, prof: 0.9, c: "manc" }); return { ...p, br: codo(lerp(8, 132, u), { al: lerp(8, 4, u), ax: 0.16, fx: 0.12, ag: "sup", en: "mundo" }) } }, { cam: [44, 7], material: [{ tipo: "mancuernas" }], ciclo: 4 }) },
  591: () => curl({ en: "bosu", g: "manc", al: 6 }),
  592: () => cargaManc("rack"),
  593: () => press({ g: "manc", ancho: 0.1, ag: "neu", abajo: [0.09, -0.1, 0.17], polo: [0.4, -1, -0.45] }),
  594: () => press({ g: "manc", ancho: 0.1, ag: "neu", abajo: [0.09, -0.1, 0.17], polo: [0.4, -1, -0.45] }),
  595: () => concentra(),
  596: () => zancada({ c: "libre", modo: "adelante", alt: false, brazosU: () => ({ i: B.cuelga, d: { a: [-0.2, -1, 0.02], f: [-0.12, -1, 0.05], eje: [0, 0, 1], dedos: 1 } }), extra: [{ tipo: "mancuernas", mano: "d" }] }),
  597: () => curl({ alt: 1, g: "manc", ag: "neu", cruza: 0.75, ax: 0.08, sube: 14 }),
  598: () => curl({ alt: 1, g: "manc", ag: "neu", cruza: 0.75, ax: 0.08, sube: 14 }),
  599: () => cubano(),
  600: () => cubano(),
  601: () => pesoMuerto({ g: "manc", tipo: "suelo", y0: 0.32, ag: "neu" }),
  602: () => press({ g: "manc", inc: -20 }),
  603: () => abre({ inc: -20 }),
  604: () => press({ g: "manc", inc: -20, ag: "neu", ancho: 0.22 }),
  605: () => abre({ inc: -20, uno: 1 }),
  606: () => press({ g: "manc", inc: -20, uno: 1, ag: "neu", ancho: 0.22 }),
  607: () => encoge({ g: "manc", ag: "neu", en: "prono", inc: 45 }),
  608: () => encoge({ g: "manc", ag: "pro", en: "prono", inc: 45 }),
  609: () => triceps({ en: "banco", inc: -20, al: 92, de: 104, a: 6, g: "manc", ag: "neu", ax: 0.02, fx: 0 }),
  610: () => abre({ inc: -20, giraAg: ["pro", "neu"] }),
  611: () => muneca({ g: "manc", uno: 1, rango: 26 }),
  612: () => abre({ en: "balon" }),
  613: () => zancada({ c: "libre", modo: "adelante", brazosU: (u) => codo(lerp(8, 108, u), { al: 172, ax: 0.02, fx: -0.06, ag: "neu" }), extra: [{ tipo: "mancuernas" }] }),
  614: () => eleva({ plano: 0, ag: "pro", a: 90 }),
  615: () => eleva({ plano: 0, ag: "neu", a: 90, alt: 1 }),
  616: () => eleva({ plano: 55, a: 90, eje: [-0.2, 0.9, 0.3] }),
  617: () => curl({ en: "sentadoBalon", g: "manc", ag: "neu" }),
  618: () => curl({ g: "manc", ag: "neu", ax: 0.06 }),
  619: () => curl({ g: "manc", ag: "neu", extra: [blaster] }),
  620: () => curl({ g: "manc", al: 62, sube: 6, a: 128, ax: 0.2 }),
  621: () => press({ g: "manc", inc: 32, alt: 1 }),
  622: () => press({ g: "manc", inc: 32 }),
  623: () => curl({ en: "respaldo", inc: 55, g: "manc", al: -30, sube: 6, a: 128, fx: 0.06 }),
  624: () => press({ g: "manc", inc: 45, arriba: false }),
  625: () => curl({ en: "respaldo", inc: 48, g: "manc", al: -36, sube: 6, a: 128, fx: 0.06 }),
  626: () => abre({ inc: 32 }),
  627: () => abre({ en: "balon", inc: 26 }),
  628: () => curl({ en: "respaldo", inc: 55, g: "manc", ag: "neu", al: -30, sube: 6, a: 128 }),
  629: () => press({ g: "manc", inc: 32, ag: "neu", ancho: 0.22 }),
  630: () => press({ g: "manc", sobre: "balon", inc: 26, ag: "neu", ancho: 0.22 }),
  631: () => curl({ en: "respaldo", inc: 55, g: "manc", al: -30, sube: 6, a: 126, ax: 0.42, fx: 0.42 }),
  632: () => abre({ inc: 32, uno: 1 }),
  633: () => abre({ en: "balon", inc: 26, uno: 1 }),
  634: () => press({ g: "manc", inc: 32, uno: 1, ag: "neu", ancho: 0.22 }),
  635: () => press({ g: "manc", sobre: "balon", inc: 26, uno: 1, ag: "neu", ancho: 0.22 }),
  636: () => eleva({ en: "respaldo", inc: 60, uno: 1, g: "manc", de: 14, a: 86, reposo: B.cintura }),
  637: () => press({ g: "manc", inc: 32, uno: 1 }),
  638: () => press({ g: "manc", sobre: "balon", inc: 26, uno: 1 }),
  639: () => press({ g: "manc", inc: 32, ag: "neu", ancho: 0.24 }),
  640: () => press({ g: "manc", sobre: "balon", inc: 26 }),
  641: () => eleva({ en: "respaldo", inc: 55, plano: 0, ag: "pro", de: 40, a: 150, c: 6, g: "manc" }),
  642: () => pajaro({ en: "prono" }),
  643: () => remo({ en: "prono", g: "manc", ag: "neu", ancho: 0.24 }),
  644: () => encoge({ en: "prono", inc: 50, g: "manc", ag: "neu" }),
  645: () => pajaro({ en: "prono", a: 88, sube: 0.12 }),
  646: () => triceps({ en: "banco", inc: 32, al: 128, de: 104, a: 6, g: "manc", ag: "neu", ax: 0.02, fx: 0 }),
  647: () => abre({ inc: 32, giraAg: ["pro", "neu"] }),
  648: () => triceps({ en: "banco", inc: 32, al: 132, de: 104, a: 6, g: "manc", ag: "neu", ax: 0.02, fx: 0 }),
  649: () => pajaro({ en: "prono", a: 38, sube: 1.15, ag: "neu" }),
  650: () => eleva({ a: 90, c: 4 }),
  651: () => triceps({ en: "inclinado", f: 66, al: -8, de: 82, a: 5, g: "manc", ag: "neu" }),
  652: () => triceps({ en: "balonProno", al: -6, de: 84, a: 5, g: "manc", ag: "neu", cam: [70, 9] }),
  653: () => pred({ balon: 1, g: "manc" }),
  654: () => ejercicio((t) => { const g = t < 0.5 ? claves(t * 2, [[0, 0], [0.06, 0], [0.42, 1], [0.54, 1], [0.96, 0], [1, 0]]) : claves(t * 2 - 1, [[0, 0], [0.06, 0], [0.42, 1], [0.54, 1], [0.96, 0], [1, 0]]); return { ...pie(), br: elevacion(lerp(8, 88, g), { plano: t < 0.5 ? 90 : 0, ag: "pro", eje: t < 0.5 ? undefined : mezclar({ a: [0, 0, 1] }, { a: [-1, 0, 0.02] }, Math.min(1, g * 2)).a }) } }, { ciclo: 6.4, fin: 0.24, cam: [30, 7], material: [{ tipo: "mancuernas" }] }),
  655: () => zancada({ c: "manc", modo: "adelante" }),
  656: () => zancada({ c: "manc", modo: "adelante", brazosU: (u) => codo(lerp(8, 128, u), { al: 4, ax: 0.14, fx: 0.12, ag: "sup" }) }),
  657: () => triceps({ en: "banco", uno: 1, al: 92, de: 100, a: 6, g: "manc", ag: "pro", ax: 0, fx: 0, cruza: 0.95 }),
  658: () => triceps({ en: "banco", alt: 1, al: 92, de: 104, a: 6, g: "manc", ag: "neu", ax: 0.02, fx: 0 }),
  659: () => triceps({ en: "banco", al: 90, de: 108, a: 6, g: "manc", ag: "neu", ax: 0.02, fx: 0 }),
  660: () => rotLado(),
  661: () => aprox(femoralManc(), "con la mancuerna entre los pies"),
  662: () => press({ g: "manc", ag: "neu", ancho: 0.22 }),
  663: () => conU((u) => ({ ...bocaAbajo({ esp: -4 }), br: { a: [lerp(0.35, 1, u), lerp(1, 0.1, u), lerp(0.0, -0.32, u)], f: [lerp(0.3, 1, u), lerp(1, 0.1, u), lerp(-0.04, -0.3, u)], en: "pecho", eje: [lerp(-0.4, 0, u), lerp(0, 1, u), -0.2], dedos: 1 } }), { cam: [30, 16], material: [estera, { tipo: "mancuernas", k: 0.8 }] }),
  664: () => A.atrasProno(),
  665: () => press({ g: "manc", uno: 1 }),
  666: () => press({ g: "manc", uno: 1, ag: "neu", ancho: 0.24 }),
  667: () => triceps({ en: "banco", uno: 1, al: 92, de: 104, a: 6, g: "manc", ag: "pro", ax: 0.02, fx: 0 }),
  668: () => pajaro({ en: "pronoAlto", uno: 1 }),
  669: () => triceps({ en: "banco", uno: 1, al: 92, de: 104, a: 6, g: "manc", ag: "sup", ax: 0.02, fx: 0 }),
  670: () => A.curlProno(),
  671: () => A.alzaProno(),
  672: () => pulloverManc({ sobre: "balon" }),
  673: () => remo({ en: "pronoAlto", g: "manc", codos: 1, ancho: 0.24 }),
  674: () => pajaro({ en: "pronoAlto", cam: [40, 14] }),
  675: () => triceps({ en: "banco", uno: 1, al: 92, de: 104, a: 6, g: "manc", ag: "neu", ax: 0.02, fx: 0 }),
  676: () => A.curlEnBanco(),
  677: () => A.curlEnSuelo(),
  678: () => curl({ en: "banco", g: "manc", al: -24, sube: 8, a: 128, ax: 0.2, fx: 0.12 }),
  679: () => curl({ en: "banco", g: "manc", al: -24, sube: 8, a: 128, ax: 0.2, fx: 0.12 }),
  680: () => triceps({ en: "banco", al: 92, de: 104, a: 6, g: "manc", ag: "neu", ax: 0.02, fx: 0 }),
  681: () => curl({ en: "banco", g: "manc", al: -20, sube: 8, a: 126, ax: 0.55, fx: 0.5 }),
  682: () => press({ g: "manc", ag: "neu", ancho: 0.24 }),
  683: () => abre({ uno: 1 }),
  684: () => remoBanco(),
  685: () => abre({ en: "balon", uno: 1 }),
  686: () => concentra({ en: "balon" }),
  687: () => press({ g: "manc", inc: -20, uno: 1 }),
  688: () => abre({ en: "balon", uno: 1 }),
  689: () => triceps({ en: "balon", uno: 1, al: 96, de: 104, a: 6, g: "manc", ag: "neu", ax: 0.02, fx: 0, reposo: B.abdomen }),
  690: () => pred({ uno: 1, g: "manc", agr: "neu" }),
  691: () => press({ g: "manc", sobre: "balon", uno: 1, ag: "neu", ancho: 0.22 }),
  692: () => press({ g: "manc", inc: 32, uno: 1 }),
  693: () => remoBanco({ triceps: 1 }),
  694: () => eleva({ uno: 1, g: "manc" }),
  695: () => { const d = eleva({ uno: 1, g: "manc", a: 86, reposo: ag([0.42, 1.25, 0.12], { eje: [0, 1, 0], polo: [0.6, -1, -0.4] }) }); const p = d.pose; return { ...d, cam: [16, 7], pose: (t) => { const q = p(t); return { ...q, pel: [0.06, 0.955, 0], giro: { f: 0, l: 9, r: 0 } } }, material: [...d.material, poste(-0.45, 0.12, 1.7)] } },
  696: () => press({ g: "manc", sobre: "balon", uno: 1 }),
  697: () => curl({ en: "prono", inc: 45, uno: 1, g: "manc", al: 45, sube: 6, a: 120, reposo: { a: [0.1, -0.7, 0.7], f: [0.02, -0.7, 0.7], en: "pecho", eje: [0, 0.7, 0.7], dedos: 0.3 } }),
  698: () => curl({ en: "prono", inc: 45, uno: 1, g: "manc", ag: "neu", al: 45, sube: 6, a: 120, reposo: { a: [0.1, -0.7, 0.7], f: [0.02, -0.7, 0.7], en: "pecho", eje: [0, 0.7, 0.7], dedos: 0.3 } }),
  699: () => pullUno(),
}

/* ---------- sueltos ---------- */
export const cuerdaPie = () => ({ tipo: "banda", r: 0.007, m: "cuerda", puntos: (m) => { const p = m.pies.i.t, s = p.clone().add(V(0, -0.06, 0.13)); return [m.manos.d.g, s.clone().add(V(-0.05, 0, 0)), s.clone().add(V(0.05, 0, 0)), m.manos.i.g] } })
/** Tumbado, las rodillas juntas caen hacia un lado. */
export const caeRodillas = ({ recta = 0, br = { a: [1, 0.02, 0], f: [1, 0.02, 0.02], en: "pecho", eje: [0, 1, 0], dedos: 0.05 }, de = 88, mantén, o = {} } = {}) => {
  const f = (s) => { const x = 58 * s; const m = [S(x), C(x) * 0.96, 0.16], sh = recta ? m : [S(x) * 0.12, -0.12 * C(x), 1]; return { ...supinoSuelo(), giro: { f: -90, l: 0, r: 34 * s }, esp: { f: 0, l: 0, r: -34 * s }, cab: { f: 4, r: -20 * s }, pi: { i: { m: [m[0] + 0.05, m[1], m[2]], s: sh, pie: 10, polo: [0, 0.3, 1] }, d: { m: [m[0] - 0.05, m[1], m[2]], s: sh, pie: 10, polo: [0, 0.3, 1] } }, br } }
  if (mantén) return est(f(0), f(1), { material: [estera], cam: [34, 22], ...o })
  return ejercicio((t) => { const w = Math.sin(t * Math.PI * 2); return f(Math.sign(w) * Math.pow(Math.abs(w), 0.8)) }, { ciclo: 5, fin: 0.125, cam: [34, 22], material: [estera], ...o })
}
export function bajaCajon() {
  const h = 0.4, L = B.cuelga
  const A = { ...pie({ sep: 0.12 }), pel: [0, 0.968 + h, -0.42], pi: { i: { planta: [0.09, -0.42], y: h, yaw: 4, talon: 0 }, d: { planta: [-0.09, -0.42], y: h, yaw: 4, talon: 0 } }, br: L }
  const P = { ...A, pel: [0, 1.28, -0.22], giro: { f: 8, l: 0, r: 0 }, pi: { i: { planta: [0.07, -0.02], y: 0.26, yaw: 4, talon: 24 }, d: { planta: [-0.1, -0.36], y: h, yaw: 4, talon: 30 } } }
  const Z = { ...A, pel: [0.05, 0.8, -0.08], giro: { f: 26, l: 0, r: 0 }, cab: { f: -10 }, pi: { i: { planta: [0.06, 0.0], y: 0, yaw: 4, talon: 0 }, d: { planta: [-0.1, -0.22], y: 0.28, yaw: 4, talon: 50 } }, br: { a: [0.7, -0.8, 0.2], f: [0.6, -0.5, 0.6], eje: [0, 0.3, 1], dedos: 0.2 } }
  const S1 = { ...Z, pel: [0.05, 0.93, -0.02], giro: { f: 5, l: 0, r: 0 } }
  return sec([[0, A], [0.12, A], [0.3, P], [0.42, Z], [0.55, S1], [0.76, S1], [0.97, A], [1, A]], { ciclo: 5, fin: 0.42, cam: [58, 8], material: [{ tipo: "cajon", t: [0.6, h, 0.45], p: [0, 0, -0.38] }] })
}
const extRodilla = () => { const p = { ...sentado({ f: 34, sep: 0.3, yaw: 22, zp: 0.4 }), esp: { f: 10, l: 0, r: 0 } }; return conU((u) => ({ ...p, br: { i: codo(lerp(100, 12, u), { al: 34, ax: 0.05, fx: 0, ag: "pro", en: "mundo" }), d: dos(ap([0.31, 0.66, 0.36], [-0.5, -0.1, 0.6], [0, -1, 0], { polo: [1, 0.3, -0.4] })).d } }), { cam: [58, 9], material: [banco(0, { z: 0.02, union: 0.12 }), polea([0.15, 2.1, 0.95], E)] }) }
/** Curl con los brazos en cruz desde poleas altas. */
const curlAlto = ({ en = "pie" } = {}) => { const b = base(en); return conU((u) => { const x = lerp(6, 132, u); return { ...b.p, br: { a: [1, 0.05, 0.06], f: [C(x), S(x) * 0.94, S(x) * 0.12], en: "pecho", eje: [0.0, 0.2, -1], dedos: 1 } } }, { cam: [18, 7], material: [...b.m, ...par(1.35, en === "pie" ? 1.75 : 1.35, 0.05)] }) }
/** Eleva todo el cuerpo sobre una plataforma. */
export const sube = (d, y, sep) => { const p = d.pose; return { ...d, pose: (t) => { const q = p(t); const pi = (o) => ({ ...o, planta: sep ? [Math.sign(o.planta[0]) * sep, o.planta[1]] : o.planta, y: (o.y ?? 0) + y }); return { ...q, pel: [q.pel[0], q.pel[1] + y, q.pel[2]], pi: q.pi.i ? { i: pi(q.pi.i), d: pi(q.pi.d) } : pi(q.pi) } } } }
const kayak = () => { const d = remoSentado({ agarre: "barra", ancho: 0.24, ag: "pro", altura: 0.45 }); const b = d.pose(0); return { ...d, ciclo: 3.4, fin: 0.125, cam: [40, 12], pose: (t) => { const w = Math.sin(t * Math.PI * 2), s = Math.sign(w) * Math.pow(Math.abs(w), 0.8); return { ...b, giro: { f: 4, l: 0, r: 0 }, esp: { f: 10, l: 0, r: 30 * s }, br: { i: { g: [lerp(0.24, 0.32, Math.abs(s)), -0.16 - 0.16 * s, 0.34 - 0.12 * s], en: "pecho", eje: [-1, 0, 0], polo: [0.8, -0.6, -0.6], dedos: 1 }, d: { g: [-lerp(0.24, 0.32, Math.abs(s)), -0.16 + 0.16 * s, 0.34 + 0.12 * s], en: "pecho", eje: [1, 0, 0], polo: [-0.8, -0.6, -0.6], dedos: 1 } } } } } }
/** Sentado con una pierna extendida, talón en el suelo e inclinación del tronco. */
export const sentadoTalon = ({ f = 30, pieA = -6, br } = {}) => { const pi = { i: { t: [0.13, 0.09, 0.74], pie: pieA, yaw: 0, polo: [0, 1, 0] }, d: { planta: [-0.17, 0.4], yaw: 8, talon: 0 } }; const m = br ?? ap([0.15, 0.64, 0.3], [0, -0.1, 1], [0, -1, 0], { polo: [0.8, 0.2, -1] }); return est({ ...sentado(), pi, br: m }, { ...sentado({ f }), pi, cab: { f: -8 }, br: { ...m, ...(m.w && { w: [m.w[0], m.w[1] - 0.04, m.w[2] + 0.2] }) } }, { cam: [70, 8], material: [banco(0, { z: 0.02, union: 0.12 })] }) }
/** Flexión con toque de la mano al pecho o al hombro arriba. */
export const flexToque = (a = "hombro") => {
  const d = flexion(), z = hombros(plancha({ h: 0.555, zp: -1 }))[2]
  const uno = (t) => { const q = d.pose(Math.min(0.999, claves(t, [[0, 0], [0.02, 0], [0.6, 0.999], [1, 0.999]]) )); const u = claves(t, [[0, 0], [0.6, 0], [0.74, 1], [0.82, 1], [0.97, 0], [1, 0]]); const w = q.br; const p1 = a === "pecho" ? [0.02, 0.44, z + 0.02] : [-0.12, 0.47, z + 0.1]; return { ...q, pel: [-0.04 * u, q.pel[1], q.pel[2]], br: { i: { ...w, w: mezclar(w.w, p1, u), h: mezclar({ a: w.h }, { a: [-1, 0.15, 0.2] }, u).a, p: mezclar({ a: w.p }, { a: [0, 1, 0.1] }, u).a, polo: [0.7, -0.4, -0.7] }, d: dos(w).d } } }
  return ejercicio((t) => (t < 0.5 ? uno(t * 2) : espejo(uno(t * 2 - 1))), { ciclo: 9, fin: 0.39, cam: [58, 11], material: [estera] })
}
const cangrejo = () => alterna((u) => {
  const P = { hombros: [0, 0.53, -0.36], giro: { f: lerp(-58, -62, u), l: 0, r: 0 }, esp: { f: 10 * u, l: 0, r: -26 * u }, cab: { f: 26 } }
  P.pi = { i: { m: [0.04, lerp(0.35, 0.98, u), lerp(1, 0.62, u)], s: [0.02, lerp(-1, 0.75, u), lerp(0.25, 0.65, u)], pie: 10, polo: [0, 1, 0.1] }, d: { planta: [-0.15, 0.5], yaw: 4, talon: 0 } }
  P.br = { i: ap([0.2, 0.05, -0.5], [0.2, 0, -1], [0, -1, 0], { polo: [0.3, 0.2, -1] }), d: { a: [lerp(-0.22, 0.05, u), lerp(-0.9, 0.1, u), lerp(-0.25, 1, u)], f: [lerp(-0.2, 0.3, u), lerp(-0.9, 0.15, u), lerp(-0.25, 1, u)], en: "mundo", eje: [0, 1, 0.2], dedos: 0.05 } }
  P.br.i.w = [0.22, 0.05, -0.42]
  return P
}, { ciclo: 5, cam: [54, 11], material: [estera] })
/** Codo contra la rodilla contraria, tumbado. */
export const codoRodilla = ({ base: ba = "suelo" } = {}) => alterna((u) => ({ pel: [0, 0.113, 0], giro: { f: -90 + 6 * u, l: 0, r: 0 }, esp: { f: 42 * u, l: 0, r: 34 * u }, cab: { f: 8 }, pi: { i: { ...pm(lerp(48, 104, u), lerp(96, 108, u), 0.0) }, d: { planta: [-0.13, 0.5], yaw: 4 } }, br: B.nuca }), { cam: [60, 13], ciclo: 5, material: [estera] })
/** Zancada cruzada por detrás. */
export const cruzada = (c = "libre", o = {}) => { const l = llevar(c); return alterna((u) => { const d = lim((u - 0.3) / 0.7), av = lim(u / 0.55), al = Math.sin(Math.PI * av) * 0.07; return { pel: [0.03 * u, lerp(0.968, 0.6, d) - 0.05 * av * (1 - d), -0.13 * av], giro: { f: 12 * d, l: 0, r: 0 }, esp: { ...cero }, pi: { i: { planta: [0.12, 0], yaw: 10, talon: 0 }, d: { planta: [lerp(-0.12, 0.3, av), -0.5 * av], y: al, yaw: 0, talon: 58 * av, polo: [0.5, -0.4, 1] } }, br: l.br } }, { ciclo: 6.4, cam: [34, 8], material: l.m, ...o }) }
export const gemBurro = ({ una, extra = [], escalon = 0.1 } = {}) => gemelos({ una, escalon, inclinadoF: 82, apoyo: ap([0.17, 0.93, 0.62], [0, 0, 1], [0, -1, 0], { polo: [0.6, -0.6, -0.4] }), cam: [74, 7], material: [{ tipo: "fijo", piezas: (k) => [k.en(k.caja(0.7, 0.06, 0.24, "tapiz", 0.025), 0, 0.85, 0.72), ...[-1, 1].map((s) => k.perfil([s * 0.3, 0, 0.72], [s * 0.3, 0.83, 0.72], 0.06))] }, ...extra] })
const caidaFlex = () => { const h = 0.12, p = (y, x, hh) => { const q = plancha({ h: y, zp: -1, sep: 0.1 }); q.br = { w: [x, hh + 0.05, 0.27], h: [0.12, 0, 1], p: [0, -1, 0], polo: [1, 0.3, -0.9], poloEn: "mundo", dedos: 0 }; return q }
  return sec([[0, p(0.67, 0.36, h)], [0.08, p(0.67, 0.36, h)], [0.2, p(0.6, 0.24, 0)], [0.34, p(0.24, 0.24, 0)], [0.42, p(0.24, 0.24, 0)], [0.6, p(0.64, 0.24, 0.1)], [0.68, p(0.67, 0.36, h)], [1, p(0.67, 0.36, h)]], { ciclo: 4, fin: 0.38, cam: [60, 11], material: [estera, ...[-1, 1].map((s) => ({ tipo: "cajon", t: [0.16, h, 0.26], p: [s * 0.37, 0, 0.35] }))] }) }
export const pataBalon = (d) => { const p = d.pose; return { ...d, pose: (t) => { const q = p(t); return { ...q, pi: { i: { m: [0.04, 0.1, 1], s: [0.02, 0.02, 1], pie: 6, polo: [0, 1, 0] }, d: { planta: [-0.18, 0.42], yaw: 10 } } } } } }
export const ciguena = (d) => { const p = d.pose; return { ...d, pose: (t) => ({ ...p(t), pel: [-0.02, 0.965, 0.0], pi: { i: { m: [0.03, -1, -0.12], s: [0.02, -0.62, -0.9], pie: 34, polo: [0, 0, 1] }, d: { planta: [-0.07, 0], yaw: 6 } } }) } }
export function cargaManc(fin) {
  const br = (g, o = {}) => ag(g, { eje: [0, 0, 1], polo: [0.8, -0.2, -0.8], ...o })
  const A = { ...cuerpo.suelo(), br: br([0.27, 0.3, 0.09]) }, e = { ...cuerpo.puntas(), br: br([0.26, 0.95, 0.08], {}) }, a = { ...cuerpo.puntas(), br: br([0.27, 1.22, 0.17], { polo: [1, 0.5, -0.2] }) }, r = { ...cuerpo.pie(), br: br([0.22, 1.47, 0.17], { polo: [0.4, -1, 0.3] }) }, m = { ...cuerpo.media(0.3), br: br([0.22, 1.32, 0.19], { polo: [0.4, -1, 0.3] }) }
  return sec([[0, A], [0.05, A], [0.26, e], [0.34, a], [0.44, m], [0.55, r], [0.68, r], [0.8, { ...cuerpo.pie(), br: br([0.27, 0.85, 0.05]) }], [0.97, A], [1, A]], { ciclo: 4.6, fin: 0.58, cam: [46, 7], material: [{ tipo: "mancuernas" }] })
}
const cubano = () => { const q = (y, z, g = [0.3, 0.05, 0.12]) => 0; const P = pie({ sep: 0.16 }); const E1 = (x) => ({ a: [1, 0, 0.1], f: [0.06, S(x), C(x)], en: "pecho", eje: [-1, 0, 0], dedos: 1 }); const Z = { a: [0.45, 1, 0.05], f: [0, 1, 0.02], en: "pecho", eje: [-1, 0, 0], dedos: 1 }, A = { a: [0.5, -1, 0.1], f: [0, -1, 0.1], en: "pecho", eje: [-1, 0, 0], dedos: 1 }; const k = (b) => ({ ...P, br: b }); return sec([[0, k(A)], [0.05, k(A)], [0.2, k(E1(-84))], [0.36, k(E1(84))], [0.5, k(Z)], [0.6, k(Z)], [0.72, k(E1(84))], [0.84, k(E1(-84))], [0.97, k(A)], [1, k(A)]], { ciclo: 6, fin: 0.55, cam: [26, 7], material: [{ tipo: "mancuernas" }] }) }
const encogeDecl = (a) => { const b = base("banco", { inc: -20 }); return conU((u) => ({ ...b.p, br: { a: [0.05, -S(20) * -1 * 0 + 0.0, 1], f: [0.03, 0, 1], en: "pecho", eje: pulgar(a, [0, 0, 1]), prot: lerp(-6, 16, u), dedos: 1 } }), { cam: [58, 12], ciclo: 3.2, material: [...b.m, { tipo: "mancuernas" }] }) }
/** Rotación externa tumbado de lado, brazo de arriba con el codo pegado. */
const rotLado = () => { const p = deLado(); return conU((u) => { const x = lerp(-58, 52, u); return { ...p, br: { i: { a: [0.96, 0.16, 0.05], f: [0.05, S(x), C(x)], en: "mundo", eje: [-1, 0, 0], dedos: 1 }, d: p.br.d } } }, { cam: [28, 16], material: [{ ...estera, yaw: 90 }, { tipo: "mancuernas", mano: "i" }] }) }
const ladoReves = () => { const p = deLado(); return conU((u) => { const x = lerp(-14, 78, u); return { ...p, br: { i: { a: [-0.12, S(x), C(x)], f: [-0.1, S(x), C(x)], en: "mundo", eje: [-1, 0, 0], dedos: 1 }, d: p.br.d } } }, { cam: [30, 14], material: [{ ...estera, yaw: 90 }, { tipo: "mancuernas", mano: "i" }] }) }
export { ladoReves as _ladoReves }
const pronacion = ({ suelo, inv } = {}) => { const p = deLado(); return conU((u) => { const x = inv ? lerp(80, -80, u) : lerp(-80, 80, u); return { ...p, br: { i: { a: [0.9, -0.1, 0.42], f: [0.05, 0.06, 1], en: "mundo", eje: [-S(x), C(x), 0], dedos: 1 }, d: p.br.d } } }, { cam: [24, 16], ciclo: 3.4, material: [...(suelo ? [{ ...estera, yaw: 90 }] : [{ ...estera, yaw: 90 }]), { tipo: "mancuernas", mano: "i" }] }) }
const femoralManc = () => { const d = femoral({ sinPalanca: 1 }); return { ...d, material: [...d.material, { tipo: "mancuernas", mano: "i", juntas: (m) => m.pies.i.pierna.toArray() }].map((x) => (x.tipo === "mancuernas" ? { tipo: "libre", crear: (k) => { const g = k.mancuerna(1); return { obj: g, mover: (m) => { const p = m.pies.i.t.clone().add(m.pies.d.t).multiplyScalar(0.5); k.ejeX(g, p.addScaledVector(m.pies.i.pierna, 0.1), m.pies.i.pierna) } } } } : x)) } }
export const _femoralManc = femoralManc
const pullUno = () => { const b = base("balon"); return brazos(b, (u) => { const x = lerp(88, 172, u); return { a: [-0.02, -C(x), S(x)], f: [-0.05, -C(x + 12), S(x + 12)], en: "pecho", eje: [0, S(x), C(x)], polo: [0.3, 0, -1], dedos: 1 } }, { uno: 1, reposo: B.abdomen, material: [{ tipo: "mancuernas", mano: "i" }], cam: [64, 11] }) }
export const _pullUno = pullUno
