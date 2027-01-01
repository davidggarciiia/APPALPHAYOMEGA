// Reparte los pasos escritos de un ejercicio sobre las fases de su animación.
const llano = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

const REPITE = /^(repite|completa|si quieres|haz las repeticiones|realiza (el numero|todas)|continua .*(repeticion|tiempo|alternando|duracion|serie)|sigue .*(repeticion|alternando)|alterna .*repeticion|cambia (de|al|a la) (lado|pierna|brazo|mano|otr))/
const COLOCA = /^(ponte|colocate|coloca|ajusta|sientate|tumbate|acuestate|recuestate|sujeta|sujetate|agarra|agarrate|coge|cogete|apoya|apoyate|parate|comienza|empieza|engancha|configura|separa|sosten|fija|busca|elige|selecciona|arrodillate|toma|cuelgate|da un paso|da unos? paso|retrocede|entrelaza|envuelve|pide|pisa|adopta|para |de pie|carga|asegura|asegurate|cruza (los tobillos|las piernas|los pies)|deja (que )?(los brazos|colgar|una|un|el|la|tus|cuelg)|una vez (en posicion|colocad|sentad)|alejate|estabilizate|planta|cogela|usa|en posicion)/
const FIRMEZA = /^(manten|activa|activando|manteniendo|tensa|contrae el (abdomen|core)|inhala|exhala|respira|asegurate|evita|no )/
const GESTO = /\b(levanta|sube|baja|empuja|tira|jala|flexiona|extiende|dobla|gira|rota|eleva|lleva|inclina|inclinate|estira|salta|lanza|acerca|presiona|abre|cierra|desliza|camina|impulsa|balancea|mueve|junta|curva|rueda|desciende|alterna|levantando|subiendo|bajando|empujando|flexionando|extendiendo|girando|tirando|elevando|doblando|estirando|llevando|acercando|jalando|bajalas?|subelas?|curla|encoge|despega|aprieta|levantal[oa]s?|elevala?s?|elevalos?|bajal[oa]s?|llevala?s?|llevalos?|empujal[oa]s?|corre|patea|cruza|alcanza|toca|separa)\b/
const VUELVE = /(posicion (inicial|de inicio|de partida)|de vuelta|vuelve(?! a (?!bajar|descender|colocar)[a-z]+[aei]r\b)|volver|regresa|regresar|devuelve|punto de partida|a la inicio|en la inicio|invierte el movimiento)/
const PAUSA = /(pausa|aguanta|segundos?\b|deten(te|iendo)|manten (la|esta|esa) (posicion|contraccion|postura)|sosten (la|esta) (posicion|contraccion)|aprieta .*(arriba|final|alto)|mantente)/
const BAJA = /\b(luego|y|despues|entonces)\b[^.]*\b(baja|suelta|sube|desciende|regresa|vuelve|deshaz|libera|extiende|estira)\b/

/** Gestos que empiezan con una frase de firmeza o de agarre: «activa el abdomen y levanta…». */
const MUEVE = [
  /^(manten|manteniendo|activa|activando|contrae)\b.*\b(levantal[oa]s?|elevala?s?|elevalos?|levantate|levanta|eleva|reclinate|rueda|desplaza|traslada|presiona las|presiona con)\b/,
  /^(manten|manteniendo|activa|activando|contrae|exhala)\b.*\b(mientras|para|luego|y) (exhalas y )?(comienzas a bajar|bajas|llevas|tiras|empujas|subes|flexionas|levantas|curvas|te inclinas|levantar|llevar el cuerpo|salta|usa un movimiento|flexiona las pesas|aprieta las asas|curva)\b/,
  /^(activando|usando) [^,]*, (levanta (?!las mancuernas)|curva|eleva|empuja)/,
  /^activa .*encogiendo/,
  /^da un paso .*(bajando el cuerpo|al mismo tiempo)/,
  /^separa las (manos llevando|piernas hacia)/,
  /^deja que la (barra|mancuerna) ruede/,
  /^(sosten|toma|sujeta|coge|cogela)\b.* y (extiende suavemente|acerca suavemente|estira las piernas|flexiona las rodillas sin|abrelos|llevala atras|llevala hacia el pecho)/,
  /^coge aire.* y baja/,
]

/** Frases que preparan la postura si detrás viene el gesto de verdad: «extiende los brazos…», «inclínate…». */
const PREPARA = /^((manten|con) [^.]*? (e )?inclinate|extiende|estira|estirate|inclinate|inclina el torso hacia adelante|agachate|camina(ndo)? |(desliza|saca|mueve) (los gluteos|las caderas)|gira (la muneca|las palmas)|dobla .* y (coloca|cruza|sujeta|agarra|lleva el pie)|flexiona .* y (coloca|cruza|sujeta|agarra)|cruza los brazos|levanta la barra|levanta las mancuernas (por|hasta|hacia el techo|sobre)|levanta (el|los) brazos?|saca|quita|desengancha (?!.*bajala)|empuja la barra (hacia arriba )?(para|del)|gira el pie|eleva las manos|lleva (las mancuernas|la barra) (a|hasta) la altura|desbloquea|retira|deja |acerca (los brazos superiores|la parte superior de los brazos) a|junta las manos frente|levanta los codos al frente|levanta (un pie|el pie|una pierna|la pierna)[^.]* del suelo( y (extiend|manten|equilibr)|, manteniendo la rodilla)|levanta las piernas del suelo y flexiona las rodillas formando|flexiona (ligeramente|un poco) (las rodillas|los codos) y (manten|activa)|flexiona los codos y lleva las manos a la altura|manten los codos cerca del torso y gira las palmas|activa el core y lleva los omoplatos hacia abajo)/
/** Preparación segura: termina agarrando algo o en posición de plancha. */
const SEGURA = /^((estira|estirate|extiende|agachate|dobla|flexiona las caderas|flexiona caderas)\b.* y (agarra|sujeta) |enrolla la|extiende las piernas .*posicion de plancha|camina .* y baja el cuerpo rodando)/
/** Frases que son preparación solo si la animación ya arranca en esa postura. */
const SEGUN = [
  [/^flexiona ligeramente las rodillas (e|y) inclinate/, (c) => c.incl > 18],
  [/^(levanta|eleva|sube|lleva|alza) (la|las|el|los|una) (barra|mancuernas?|pesas? rusas?|kettlebells?|disco|balon)[^.]*(altura|encima|sobre el pecho)/, (c) => c.mano > -0.22],
  [/\blevanta (ambas |las )?piernas/, (c) => c.pies > 0.4],
  [/\blevanta(r)? las caderas/, (c) => c.cadera < 0.06],
]
const ACTUA = /\b(apretando|contrayendo|empujando|alejando|jalando|tirando|lentamente (los|el|la|un|una) (antebrazos?|pierna)|sin (girar|mover)|resistiendo|costillas|y (baja|lleva|levanta|tira|aleja|desliza el pie)|mientras)\b/

/** Clasifica cada paso: coloca, ida, vuelta, pausa, pausaVuelta, completo o repite. */
export function clasificar(pasos, ctx = {}) {
  // Una frase de colocación clara tras doblar las piernas indica que aún no ha empezado el gesto.
  const ll = pasos.map(llano)
  let hastaColoca = 0
  for (let k = 1; k < Math.min(4, ll.length); k++) if (/^(coloca|sujeta|agarra|apoya|sosten|entrelaza|engancha|cruza)\b/.test(ll[k]) && !PAUSA.test(ll[k]) && /(rodillas|piernas|pies)/.test(ll[k - 1]) && !VUELVE.test(ll[k - 1])) hastaColoca = k
  const seco = ll.map((s) => !REPITE.test(s) && GESTO.test(s) && !VUELVE.test(s) && !PAUSA.test(s) && !COLOCA.test(s) && !(FIRMEZA.test(s) && !MUEVE.some((x) => x.test(s)) && !(/^(manteniendo|activando)[^,]*,/.test(s) && GESTO.test(s.slice(s.indexOf(",") + 1)))))
  // Preparación: el siguiente paso útil es otro gesto o una colocación, no la pausa ni la vuelta.
  const prepara = (k) => {
    if (SEGURA.test(ll[k])) return k + 1 < ll.length && !REPITE.test(ll[k + 1])
    const segun = SEGUN.find(([x]) => x.test(ll[k]))
    if (segun ? !segun[1](ctx) : !PREPARA.test(ll[k]) || ACTUA.test(ll[k])) return false
    if (COLOCA.test(ll[k + 1] ?? "") && !REPITE.test(ll[k + 1])) return true
    for (let j = k + 1; j < ll.length; j++) {
      if (seco[j]) return true
      if (PAUSA.test(ll[j]) || VUELVE.test(ll[j]) || REPITE.test(ll[j])) return false
    }
    return false
  }
  let empezado = false
  const r = pasos.map((p, k) => {
    const s = llano(p)
    const fijo = ctx.tipos?.[k]
    if (fijo) { const x = typeof fijo === "string" ? { tipo: fijo } : fijo; empezado ||= x.tipo !== "coloca"; return { p, ...x, fijo: true } }
    if (k > 0 && REPITE.test(s)) return { p, tipo: "repite" }
    const gesto = GESTO.test(s), vuelve = VUELVE.test(s), pausa = PAUSA.test(s)
    if (!empezado) {
      if (!(k > 0 && MUEVE.some((x) => x.test(s))) && (k <= hastaColoca || COLOCA.test(s) || (/^(activa|contrae|manten|tensa)/.test(s) && !/\b(y|e|luego) (levanta|sube|baja|empuja|tira|flexiona|extiende|gira|eleva|lleva|inclina|inclinate|balancea|dobla|mueve|jala|curva|rota)\b/.test(s) && !(gesto && s.length > 60 && /^manten/.test(s))) || (FIRMEZA.test(s) && !/^(activa|contrae|manten|tensa)/.test(s.replace(/^(manteniendo)/, "x")) && !(gesto && /^(manteniendo|activando|inhala|exhala)/.test(s) && s.length > 60)))) return { p, tipo: "coloca" }
      if (prepara(k)) return { p, tipo: "coloca" }
      empezado = true
      if (vuelve || /\by (vuelve|baja y sube|sube y baja)\b/.test(s)) return { p, tipo: "completo" }
      return { p, tipo: "ida" }
    }
    if (pausa && (vuelve || BAJA.test(s))) return { p, tipo: "pausaVuelta" }
    if (pausa) return { p, tipo: "pausa" }
    if (vuelve) return { p, tipo: "vuelta" }
    if (FIRMEZA.test(s) && (!gesto || /(todo el|durante|mientras|al (bajar|subir|empujar|tirar|levantar))/.test(s))) return { p, tipo: "nota" }
    if (COLOCA.test(s) && !gesto) return { p, tipo: "nota" }
    return { p, tipo: "gesto" }
  })
  if (!r.some((x) => ["ida", "completo", "gesto"].includes(x.tipo))) {
    // Todo el texto describe la colocación: el último paso útil enseña el movimiento.
    const u = [...r].reverse().find((x) => x.tipo !== "repite")
    if (u) u.tipo = r.length > 1 && u !== r[0] ? "completo" : u.tipo
  }
  // Tras la ida, un gesto sin nada después que devuelva a la posición inicial es la vuelta.
  let fuera = false
  r.forEach((x, k) => {
    if (x.tipo === "ida") fuera = true
    else if (x.tipo === "gesto") {
      const despues = r.slice(k + 1).some((y) => y.tipo === "vuelta" || y.tipo === "pausaVuelta" || y.tipo === "gesto")
      if (!fuera) { x.tipo = "ida"; fuera = true } else if (!despues) { x.tipo = "vuelta"; fuera = false } else x.tipo = "completo"
    } else if (x.tipo === "vuelta" || x.tipo === "pausaVuelta") { if (!fuera && x.tipo === "vuelta") x.tipo = "completo"; fuera = false }
    else if (x.tipo === "pausa") fuera = true
    else if (x.tipo === "nota") x.tipo = "completo"
  })
  // Frases con dos órdenes: «baja hasta…, luego empuja», «pausa y luego levanta», «aterriza y baja de inmediato».
  for (const x of r) {
    const s = llano(x.p)
    if (x.fijo) continue
    if (x.tipo === "vuelta" && /^(aprieta|contrae|bloquea|manten|baja|continua|sigue)\b.*\bluego\b/.test(s)) x.tipo = "pausaVuelta"
    else if (x.tipo === "pausa" && /\bluego\b.*\b(levanta|eleva|empuja|junta|haz rodar|gira|cambia)\b/.test(s)) x.tipo = "pausaVuelta"
    else if (x.tipo === "vuelta" && /^(aterriza|recibete)\b.*inmediat|^baja inmediat/.test(s)) x.tipo = "completo"
  }
  return r
}

/** Segundos cómodos para leer una frase. */
export const lectura = (s) => Math.max(2.4, 0.6 + s.length / 23)

/**
 * Monta el vídeo como tramos. En cada tramo, `T(n)` da la fase del fotograma n (sin envolver, en cuadros
 * del ciclo) y `quieto` indica en qué fotogramas se muestra la respiración.
 * F: cuadros del ciclo. P: cuadros hasta volver a la posición inicial. fin: cuadro del final del recorrido.
 */
export function montar({ pasos, evita }, { F, P, fin, bucle, paso, ctx, dice = (s) => s }, fps = 24) {
  const cl = clasificar(pasos, ctx), total = cl.filter((x) => x.tipo !== "repite").length
  // Si el pie se desplaza durante el gesto, «da un paso…» ya es movimiento y no colocación.
  if (paso) for (const x of cl) if (x.tipo === "coloca" && /^da un paso/.test(llano(x.p))) { x.tipo = "completo"; break }
  const tramos = []
  let T = 0, n = 0
  // Cada orden es una lista de [cuadros, avanza].
  const pon = (o, ordenes, minimo) => {
    let c = ordenes.reduce((a, [q]) => a + q, 0)
    if (c < minimo) { if (bucle) { ordenes = [[minimo, 1]] } else ordenes = [...ordenes, [minimo - c, 0]]; c = minimo }
    const fases = [], quieto = []
    for (const [q, av] of ordenes) { for (let k = 0; k < q; k++) { fases.push(T); quieto.push(av ? -1 : k / q); T += av } }
    tramos.push({ ...o, cuadros: fases.length, fases, quieto, ordenes })
  }
  const mod = (x) => ((x % P) + P) % P
  const ciclos = (d) => Math.max(1, Math.round(d / P))
  const hasta = (f) => { const d = f - mod(T); return d < 0 ? d + P : d }
  pon({ tipo: "intro" }, [[Math.max(P, bucle ? Math.round(3 * fps) : 0), 1], [bucle ? 0 : 8, 0]], Math.round(3.3 * fps))
  for (const { p, tipo, a: en, b: sale } of cl) {
    if (tipo === "repite") continue
    n++
    const d = Math.round(lectura(dice(p)) * fps), o = { tipo: tipo === "coloca" ? "coloca" : "mueve", clase: tipo, texto: p, paso: n, total }
    if (bucle) { pon(o, [[d, 1]], d); continue }
    // Punto de llegada propio del paso y, si el texto cambia de lado, la repetición del otro lado.
    const punta = en === undefined ? fin : Math.round(en * F), casa = Math.round((sale ?? 0) * F), otro = P < F && /\b(luego|repite)\b.*(lado|otr[oa]|opuest|izquierd|derech)/.test(llano(p)) ? P : 0
    if (tipo === "coloca") pon(o, [[hasta(0), 1], [Math.max(12, d - hasta(0)), 0]], d)
    else if (tipo === "ida") pon(o, [[10, 0], [hasta(punta), 1]], d)
    else if (tipo === "pausa") pon(o, [[hasta(punta), 1]], d)
    else if (tipo === "vuelta") pon(o, [[8, 0], [hasta(casa) + otro, 1]], d)
    else if (tipo === "pausaVuelta") { const v = otro || (casa - punta + P) % P || P, a = hasta(punta); pon(o, [[a, 1], [Math.max(14, Math.round((d - v - a) * 0.55)), 0], [v, 1]], d) }
    else { const c = ciclos(d - 10); pon(o, [[8, 0], [c * P, 1]], d) }
  }
  if (!bucle && mod(T)) { const u = tramos.at(-1); const r = hasta(0); for (let k = 0; k < r; k++) { u.fases.push(T++); u.quieto.push(-1) } u.cuadros += r }
  const rep = cl.find((x) => x.tipo === "repite")
  const cierre = evita ? { rotulo: "EVITA", texto: evita } : { rotulo: "REPITE", texto: rep?.p ?? "Repite con el mismo control." }
  const dc = Math.max(Math.round(4 * fps), Math.round(lectura(dice(cierre.texto)) * fps))
  pon({ tipo: "cierre", ...cierre }, [[bucle ? dc : Math.ceil(dc / P) * P, 1]], dc)
  return { tramos, clases: cl, cuadros: tramos.reduce((a, t) => a + t.cuadros, 0) }
}
