// Vocabulario anatómico: músculo concreto de cada ejercicio, zona que se enciende y textos con nombres técnicos.
const llano = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

/** [nombre que se rotula, zona de la malla] */
const M = {
  pectoral: ["Pectoral mayor", "pecho"], dorsal: ["Dorsal ancho", "dorsal"], remo: ["Dorsal ancho y romboides", "espalda"], trapSup: ["Trapecio superior", "trapecio"], trapInf: ["Trapecio inferior", "romboides"],
  romboides: ["Romboides y trapecio medio", "romboides"], erectores: ["Erectores espinales", "lumbar"], serrato: ["Serrato anterior", "serrato"],
  deltoides: ["Deltoides", "hombros"], delAnt: ["Deltoides anterior", "deltoidesAnterior"], delLat: ["Deltoides lateral", "deltoidesLateral"], delPost: ["Deltoides posterior", "deltoidesPosterior"], manguito: ["Manguito rotador", "manguito"],
  biceps: ["Bíceps braquial", "biceps"], triceps: ["Tríceps braquial", "triceps"], flexores: ["Flexores del antebrazo", "antebrazos"], extensores: ["Extensores del antebrazo", "antebrazos"], pronadores: ["Pronadores del antebrazo", "antebrazos"], supinador: ["Supinador del antebrazo", "antebrazos"],
  recto: ["Recto abdominal", "abdomen"], oblicuos: ["Oblicuos", "oblicuos"], rectoFemoral: ["Recto femoral", "cuadriceps"], psoas: ["Psoas ilíaco", "psoas"],
  gluteo: ["Glúteo mayor", "gluteos"], medio: ["Glúteo medio", "gluteoMedio"], piriforme: ["Piriforme", "gluteoMedio"], aductores: ["Aductores", "aductores"],
  cuadriceps: ["Cuádriceps", "cuadriceps"], isquios: ["Isquiosurales", "isquiotibiales"], gastro: ["Gastrocnemio", "gemelos"], soleo: ["Sóleo", "soleo"], tibialPost: ["Tibial posterior", "soleo"], peroneos: ["Peroneos", "peroneos"],
}
const BASE = { pecho: "pectoral", espalda: "dorsal", hombros: "deltoides", triceps: "triceps", biceps: "biceps", antebrazos: "flexores", abdomen: "recto", gluteos: "gluteo", cuadriceps: "cuadriceps", isquiotibiales: "isquios", gemelos: "gastro" }
/** Primera regla que encaja con el nombre original (en inglés o en español), por grupo de la ficha. */
const REGLAS = {
  espalda: [
    [/scapular?|escapular|y-raise/, "trapInf"], [/shrug|high pull/, "trapSup"],
    [/hyperextension|back extension|good morning|lower back|deadlift|back curl|sphinx|sphynx|upward facing|spine stretch|pelvic tilt|toe touch|prone leg raise|arm ups|toracic/, "erectores"],
    [/upper back stretch|roller back|back pec|pull-apart|ball hug|rear delt|rear fly/, "romboides"],
    [/\brow\b|remo|kayak|twisting pull|elbow lift|towel row|archer$/, "remo"],
  ],
  hombros: [
    [/external|internal|externa con goma|cuban/, "manguito"], [/press/, "deltoides"], [/front lateral|lateral to front|around world/, "deltoides"],
    [/rear|revers|posterior|pajaros|face pull|t-raise|y-raise/, "delPost"],
    [/front raise|front shoulder raise|forward raise|elevacion frontal|incline raise|single arm raise/, "delAnt"], [/lateral|upright row|menton|iron cross|side lying one hand/, "delLat"],
  ],
  abdomen: [
    [/rectus femoris/, "rectoFemoral"],
    [/twist|\bside|oblique|russian|cross|cruzad|windmill|air bike|bicycle|landmine|judo|lateral throw|plancha lateral|pallof|bent press|elbow|knee touch|shoulder tap|figure 8|spell|toques de talon|tijeras|standing lift/, "oblicuos"],
  ],
  gluteos: [
    [/piriformis/, "piriforme"], [/hip flexor/, "psoas"], [/frog stretch/, "aductores"],
    [/abduct|abduccion|monster|caminata lateral|balanceo lateral|internal rotation|side hip|roller hip/, "medio"],
  ],
  gemelos: [[/peroneal/, "peroneos"], [/posterior tibialis/, "tibialPost"], [/seated|sentado/, "soleo"]],
  antebrazos: [[/pronation/, "pronadores"], [/supination|one arm rotate/, "supinador"], [/revers|palms down|muneca inverso/, "extensores"]],
}
/** Fichas cuyo nombre engaña. */
const SUELTOS = { 109: "soleo", 104: "serrato", 105: "serrato", 159: "dorsal", 1193: "trapInf", 849: "erectores", 641: "deltoides", 1182: "romboides", 1300: "remo" }

export function musculo(e) {
  const s = llano((e.en ?? "") + " " + e.nombre), k = SUELTOS[e.i] ?? REGLAS[e.grupo]?.find(([x]) => x.test(s))?.[1] ?? BASE[e.grupo]
  const [nombre, zona] = M[k]
  return { nombre, zona }
}
/** Secundarios con nombre anatómico; la espalda de un ejercicio de cadera o de abdomen son los erectores. */
export function secundarios(e) {
  const p = musculo(e), v = new Map()
  for (const g of e.sec) {
    if (!BASE[g] || g === e.grupo) continue
    const k = g === "espalda" ? (/gluteos|isquiotibiales|cuadriceps|abdomen|gemelos/.test(e.grupo) ? "erectores" : e.grupo === "hombros" ? "trapSup" : "dorsal") : BASE[g]
    if (M[k][1] !== p.zona) v.set(M[k][0], M[k][1])
  }
  return [...v].map(([nombre, zona]) => ({ nombre, zona }))
}

const APRIETA = "(contrae|contraes|contraer|contrayendo|aprieta|aprietas|apretando|activa|activas|activar|activando|tensa|tensar|tensando|usa|usas|usar|usando|relaja|estira|estirar|estirando|trabaja|trabajar|empujando con|empuja con|tira con|tirando con)"
const SIENTE = "((?:estiramiento|tensión|contracción|trabajo|esfuerzo|quemazón)(?: \\S+){0,2} en|siente(?:s)?|sintiendo|nota(?:s)?|notando)"
/** Cambios del texto en pantalla: solo donde la palabra nombra al músculo, no al lugar («lleva la barra al pecho»). */
const CAMBIOS = [
  [/\blos músculos de la parte (superior|alta) de la espalda\b/gi, "los romboides y el trapecio"], [/\blos músculos de la (parte baja de la espalda|zona lumbar|espalda baja)\b/gi, "los erectores espinales"],
  [/\blos músculos de la espalda\b/gi, (e) => (musculo(e).zona === "lumbar" ? "los erectores espinales" : musculo(e).zona === "dorsal" ? "los dorsales" : "los dorsales y los romboides")],
  [/\blos músculos del pecho\b/gi, "los pectorales"], [/\blos músculos (de los|del) hombros?\b/gi, "los deltoides"], [/\blos músculos (de las|de la) pantorrillas?\b/gi, "los gemelos"], [/\blos músculos (de los|del) antebrazos?\b/gi, (e) => ant(e)],
  [/\blos músculos (de los|del) (bíceps|tríceps|cuádriceps|glúteos?|isquiotibiales)\b/gi, "los $2"], [/\blos músculos (abdominales|del abdomen)\b/gi, "el recto abdominal"], [/\blos músculos del core\b/gi, "la musculatura del core"],
  [/\b(el|los) pecho y los hombros\b(?! (contra|elevad|erguid|hacia))/gi, (e, m, x, z, i, t) => (/\b(con|usando|usa) $/i.test(t.slice(0, i)) ? "los pectorales y los deltoides" : m)],
  [new RegExp(`\\b${APRIETA} (el pecho)\\b(?! (elevad|erguid|contra))`, "gi"), "$1 los pectorales"], [new RegExp(`\\b${SIENTE} (el|tu) pecho\\b`, "gi"), "$1 el pectoral"],
  [new RegExp(`\\b${APRIETA} (la espalda)\\b(?! (recta|contra|para))`, "gi"), "$1 los dorsales"], [new RegExp(`\\b${SIENTE} (la|tu) espalda\\b(?! (baja|alta|media))`, "gi"), (e, m, a) => `${a} ${musculo(e).zona === "lumbar" ? "los erectores espinales" : "los dorsales"}`],
  [new RegExp(`\\b${SIENTE} (la|tu) (zona lumbar|espalda baja|parte baja de la espalda)\\b`, "gi"), "$1 los erectores espinales"], [new RegExp(`\\b${APRIETA} (la|tu) zona lumbar\\b`, "gi"), "$1 los erectores espinales"],
  [new RegExp(`\\b${SIENTE} (la|tu) (parte (alta|superior) de la espalda|espalda alta)\\b`, "gi"), "$1 los romboides y el trapecio"],
  [new RegExp(`(?<!con )\\b${APRIETA} (los hombros|el hombro)\\b(?! (contra|hacia))`, "gi"), "$1 los deltoides"], [new RegExp(`\\b${SIENTE} (el|tu) hombro\\b`, "gi"), "$1 el deltoides"], [new RegExp(`\\b${SIENTE} (los|tus) hombros\\b`, "gi"), "$1 los deltoides"],
  [new RegExp(`\\b${APRIETA} (el |tu )?abdomen\\b`, "gi"), (e, m, a) => `${a} ${musculo(e).zona === "abdomen" ? "el recto abdominal" : "la faja abdominal"}`], [new RegExp(`\\b${SIENTE} (el|tu) abdomen\\b`, "gi"), "$1 el recto abdominal"],
  [new RegExp(`\\b${APRIETA} las pantorrillas\\b`, "gi"), "$1 los gemelos"], [new RegExp(`\\b${APRIETA} la pantorrilla\\b`, "gi"), "$1 el gemelo"], [new RegExp(`\\b${SIENTE} las pantorrillas\\b`, "gi"), "$1 los gemelos"], [new RegExp(`\\b${SIENTE} (la|tu) pantorrilla\\b`, "gi"), "$1 el gemelo"],
  [new RegExp(`\\b(?!empuja|tira)${APRIETA} (los antebrazos|el antebrazo)\\b`, "gi"), (e, m, a) => `${a} ${ant(e)}`], [new RegExp(`\\b${SIENTE} (los antebrazos|el antebrazo|tu antebrazo)\\b`, "gi"), (e, m, a) => `${a} ${ant(e)}`],
  [new RegExp(`\\b${SIENTE} (la|tu) (parte|cara) (interna|interior) (del muslo|de los muslos|de tus muslos)\\b`, "gi"), "$1 los aductores"],
  [new RegExp(`\\b${SIENTE} (la|tu) (parte|cara) (posterior|trasera|de atrás) (del muslo|de los muslos|de la pierna)\\b`, "gi"), "$1 los isquiosurales"], [new RegExp(`\\b${SIENTE} (la|tu) (parte|cara) (frontal|anterior|delantera) (del muslo|de los muslos|de la pierna)\\b`, "gi"), "$1 el cuádriceps"],
  [/\b(en|usando|usa) (el pectoral|los dorsales|el core|los deltoides) y (el pecho|los hombros|el hombro)\b/gi, (e, m, a, b, c) => `${a} ${b} y ${/pecho/.test(c) ? "el pectoral" : "el deltoides"}`],
  [/\blos glúteos y el abdomen\b/gi, "los glúteos y la faja abdominal"], [/\bel músculo de la pantorrilla\b/gi, "el gemelo"],
  [/\bisquiotibiales\b/g, "isquiosurales"], [/\bisquiotibial\b/g, "isquiosural"], [/\bIsquiotibiales\b/g, "Isquiosurales"],
  [/\blos omóplatos (juntos|retraídos)\b/gi, "las escápulas $1"], [/\blos omóplatos\b/g, "las escápulas"], [/\btus omóplatos\b/g, "tus escápulas"], [/\bel omóplato\b/g, "la escápula"], [/\bal omóplato\b/g, "a la escápula"], [/\bdel omóplato\b/g, "de la escápula"], [/\bomóplatos\b/g, "escápulas"], [/\bomóplato\b/g, "escápula"],
  [/\bescápulas juntos\b/g, "escápulas juntas"], [/\bescápulas retraídos\b/g, "escápulas retraídas"],
]
const ant = (e) => (/Extensores/.test(musculo(e).nombre) ? "los extensores del antebrazo" : "los flexores del antebrazo")
export function tecnico(texto, e) {
  if (!texto) return texto
  for (const [x, y] of CAMBIOS) texto = typeof y === "string" ? texto.replace(x, y) : texto.replace(x, (...a) => y(e, ...a))
  return texto
}
