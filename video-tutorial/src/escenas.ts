import type { Aire } from "./tiempo"

/** Instante dentro de la escena: una marca del guion («peso», «peso+10»), «ini», «fin» o cuadros sueltos. */
export type En = string | number
export type Caja = [x: number, y: number, w: number, h: number]
export type Toma = {
  /** Carpeta de public/capturas, o una pantalla dibujada. */
  id: string
  /** Parejas instante → cuadro de la toma. Entre dos parejas se reproduce a su velocidad y espera quieta. */
  anclas: [En, number][]
  /** Cuándo empieza a verse; si no, al entrar la escena o justo a tiempo para su primera ancla. */
  de?: En
  /** Cómo llega: «cambio» trae otro móvil; las demás cambian de pantalla en el mismo, como lo haría la app: entra por la derecha, vuelve atrás o se desplaza. */
  llega?: "cambio" | "funde" | "empuja" | "vuelve" | "sube" | "baja"
  /** Dirección que enseña la barra del navegador. */
  web?: string
  /** De quién es el móvil. */
  quien?: string
  /** Toque añadido a mano (los demás vienen de la captura). */
  toque?: [cuadro: number, x: number, y: number]
}
export type Titulo = { en?: En; lineas: string[]; px?: number; oro?: number }
export type Plano = {
  titulos: Titulo[]
  tomas?: Toma[]
  /** Cámara: [instante, aumento, y de la pantalla que queda en el centro, cuadros que tarda]. */
  camara?: [En, number, number, number?][]
  /** Recuadro que aparta lo demás. */
  focos?: { en: En; a: En; caja: Caja; r?: number }[]
  /** Lista de pasos que se va encendiendo. */
  pasos?: { en: En; t: string }[]
  /** Trozo de otra pantalla que sale al frente. */
  recortes?: { en: En; a: En; toma: string; cuadro: number; caja: Caja; aumento: number }[]
  /** Pieza propia en lugar del móvil. */
  pieza?: "apertura" | "qr" | "pega" | "charla" | "cierre"
}

const LEJOS = 1.1, CENTRO = 400

export const LADO: Record<string, "d" | "i"> = { instalar: "d", cliente: "d", entrenador: "i", nutricion: "d", leads: "d", ia: "i" }

export const AIRE: Aire = {
  abre: { antes: 46, despues: 12 },
  qr: { pausas: { web: 8 }, despues: 14 },
  android: { pausas: { uno: 5, dos: 11, tres: 11 }, despues: 15 },
  iphone: { pausas: { uno: 5, dos: 11, tres: 11 }, despues: 15 },
  hoy: { pausas: { baja: 8 }, despues: 10 },
  empieza: { despues: 7 },
  tecnica: { pausas: { video: 8 }, despues: 31 },
  serie: { pausas: { reps: 6, registra: 8, descanso: 11, marca: 12 }, despues: 24 },
  envia: { pausas: { llega: 17 }, despues: 28 },
  plan: { pausas: { rutina: 11 }, despues: 15 },
  comidas: { pausas: { marca: 11 }, despues: 20 },
  compra: { pausas: { lista: 21 }, despues: 22 },
  progreso: { pausas: { fotos: 12, peso: 28, medidas: 54 }, despues: 24 },
  avisos: { antes: 8, despues: 43 },
  panel: { pausas: { marcos: 23, marta: 11, nerea: 11 }, despues: 18 },
  ficha: { pausas: { semana: 9, series: 9 }, despues: 14 },
  plantilla: { pausas: { plantilla: 12, elige: 15 }, despues: 28 },
  publica: { pausas: { publicar: 48, listo: 34 }, despues: 36 },
  revisa: { pausas: { abre: 18, compara: 11 }, despues: 24 },
  comenta: { despues: 42 },
  biblioteca: { pausas: { busca: 4, tecnica: 36 }, despues: 44 },
  nutri: { pausas: { sin: 8 }, despues: 18 },
  dieta: { pausas: { comidas: 18, pub: 20, ve: 20 }, despues: 28 },
  formulario: { pausas: { toca: 9, nombre: 11, tel: 12, envia: 18 }, despues: 34 },
  lead: { pausas: { llega: 11, wa: 20, chat: 11 }, despues: 39 },
  conecta: { pausas: { perfil: 5, abre: 11, copia: 18 }, despues: 18 },
  acceso: { antes: 16, pausas: { entra: 26, listo: 36, gratis: 8 }, despues: 18 },
  pide: { pausas: { resumen: 12, pregunta: 18, tu: 12 }, despues: 86 },
  cierra: { antes: 22, pausas: { web: 6, lema: 6 }, despues: 90 },
}

const WEB = "alphayomega.expo.app"
const LUCIA = "El móvil de Lucía", TUYO = "Tu móvil"

export const PLANOS: Record<string, Plano> = {
  abre: { titulos: [], pieza: "apertura" },

  // --- 1 · Instálala
  qr: { titulos: [{ lineas: ["Apunta", "al código"], px: 150, oro: 1 }], pieza: "qr" },
  android: {
    titulos: [{ lineas: ["En Android"], px: 140, oro: 0 }],
    pasos: [{ en: "uno", t: "Descarga el archivo" }, { en: "dos", t: "Da permiso, una sola vez" }, { en: "tres", t: "Toca «Instalar»" }],
    tomas: [{ id: "i-android", llega: "cambio", web: WEB + "/descargar", quien: "Desde el móvil", anclas: [["ini", 0], ["uno-14", 15]] }],
    camara: [["ini", LEJOS, CENTRO], ["uno-12", 1.85, 452, 30], ["dos-6", 1.85, 560], ["tres-6", 1.85, 640]],
    focos: [{ en: "uno", a: "dos-4", caja: [8, 298, 374, 138] }, { en: "dos", a: "tres-4", caja: [8, 446, 374, 116] }, { en: "tres", a: "fin-6", caja: [8, 570, 374, 100] }],
  },
  iphone: {
    titulos: [{ lineas: ["En iPhone"], px: 140, oro: 0 }],
    pasos: [{ en: "uno", t: "Toca «Compartir»" }, { en: "dos", t: "Añadir a pantalla de inicio" }, { en: "tres", t: "Toca «Añadir»" }],
    tomas: [{ id: "i-iphone", llega: "cambio", web: WEB + "/descargar", quien: "Desde Safari", anclas: [["ini", 0]] }],
    camara: [["ini", LEJOS, CENTRO], ["uno-16", 1.85, 460, 30], ["dos-6", 1.85, 530], ["tres-6", 1.85, 600]],
    focos: [{ en: "uno", a: "dos-4", caja: [8, 326, 374, 92] }, { en: "dos", a: "tres-4", caja: [8, 428, 374, 92] }, { en: "tres", a: "fin-6", caja: [8, 529, 374, 92] }],
  },

  // --- 2 · Tu cliente
  hoy: {
    titulos: [{ lineas: ["Sabe qué", "le toca hoy"], oro: 1 }],
    tomas: [{ id: "c-hoy", llega: "cambio", quien: LUCIA, anclas: [["ini", 0], ["baja-4", 12], ["registro+40", 43], ["fin", 43]] }],
    camara: [["ini", LEJOS, CENTRO], ["toca-22", 1.9, 290, 34], ["baja-4", 1.9, 360, 30], ["registro-8", 1.9, 545, 28]],
    focos: [{ en: "registro", a: "fin-8", caja: [12, 452, 366, 170] }],
  },
  empieza: {
    titulos: [{ lineas: ["Ejercicio", "a ejercicio"], oro: 1 }],
    tomas: [{ id: "c-empezar", llega: "baja", anclas: [["empezar+15", 0]] }],
    camara: [["ini-6", 1.9, 380, 22], ["empezar+27", 1.35, 330, 30]],
  },
  tecnica: {
    titulos: [{ lineas: ["¿Dudas?", "Mira el vídeo"], px: 122, oro: 1 }],
    tomas: [{ id: "c-tecnica", llega: "empuja", anclas: [["video", 6]] }],
    camara: [["ini", 1.35, 330], ["nota-14", 1.95, 300, 26], ["video+14", 1.62, 330, 30]],
    focos: [{ en: "nota", a: "video-8", caja: [12, 286, 366, 74] }],
  },
  serie: {
    titulos: [{ lineas: ["Apunta", "cada serie"], oro: 1 }, { en: "descanso-6", lineas: ["El descanso,", "solo"], oro: 1 }, { en: "marca-4", lineas: ["¡Mejor", "marca!"], px: 150, oro: 1 }],
    tomas: [{ id: "c-serie", llega: "vuelve", anclas: [["peso+12", 3], ["reps", 25], ["registra", 47], ["registra+34", 80]] }],
    camara: [["ini", 1.95, 500, 14], ["registra-12", 1.9, 640, 18], ["descanso-10", 1.95, 180, 34]],
    focos: [{ en: "descanso+4", a: "marca-6", caja: [8, 62, 374, 72] }, { en: "marca", a: "fin-8", caja: [210, 192, 180, 42], r: 6 }],
  },
  envia: {
    titulos: [{ lineas: ["Lo envía", "y te llega"], oro: 1 }],
    tomas: [{ id: "c-enviar", llega: "empuja", anclas: [["enviar", 6]] }],
    camara: [["ini", 1.5, 560, 12], ["enviar+14", 1.7, 260, 30]],
    recortes: [{ en: "llega", a: "fin-4", toma: "e-avisos", cuadro: 37, caja: [18, 250, 354, 74], aumento: 2.35 }],
  },
  plan: {
    titulos: [{ lineas: ["Toda la", "semana"], oro: 1 }],
    tomas: [{ id: "c-plan", llega: "vuelve", anclas: [["plan+12", 3], ["rutina", 37]] }],
    camara: [["ini", LEJOS, CENTRO, 20], ["plan+22", 1.72, 330, 28], ["rutina+10", 1.72, 400, 26]],
  },
  comidas: {
    titulos: [{ lineas: ["Qué comer", "hoy"], oro: 1 }],
    tomas: [{ id: "c-comidas", anclas: [["nutri", 3], ["marca", 37]] }],
    camara: [["ini-6", LEJOS, CENTRO, 22], ["nutri+10", 1.8, 460, 28]],
  },
  compra: {
    titulos: [{ lineas: ["La lista", "de la compra"], px: 126, oro: 1 }],
    tomas: [{ id: "c-compra", anclas: [["compra", 3], ["compra+30", 37]] }, { id: "c-lista", de: "lista", llega: "sube", anclas: [["lista+18", 3]] }],
    camara: [["compra-14", 1.6, 300, 20], ["compra+14", 1.72, 470, 26], ["lista", 1.72, 620, 16], ["lista+26", 1.78, 260, 26]],
  },
  progreso: {
    titulos: [{ lineas: ["Ve el", "cambio"], px: 150, oro: 1 }],
    tomas: [{ id: "c-progreso", llega: "vuelve", anclas: [["prog+11", 3], ["prog+51", 43], ["peso-34", 43], ["peso+2", 79], ["medidas-34", 81], ["medidas+4", 118]] }],
    camara: [["ini", LEJOS, CENTRO, 18], ["prog+22", 1.72, 390, 28], ["fotos-8", 1.95, 390, 24], ["peso-32", 1.9, 380, 30], ["medidas-26", 1.9, 362, 26]],
    focos: [{ en: "peso+3", a: "medidas-42", caja: [8, 262, 374, 236] }],
  },
  avisos: {
    titulos: [{ lineas: ["Le llega", "tu comentario"], px: 122, oro: 1 }],
    tomas: [{ id: "c-avisos", llega: "vuelve", anclas: [["aviso-34", 3], ["aviso+16", 37], ["fin-46", 134]] }],
    camara: [["ini", LEJOS, CENTRO, 18], ["aviso-24", 1.85, 260, 28], ["fin-86", 1.85, 690, 40]],
    focos: [{ en: "fin-40", a: "fin-4", caja: [8, 700, 374, 124] }],
  },

  // --- 3 · Tú, el entrenador
  panel: {
    titulos: [{ lineas: ["Quién", "te necesita"], oro: 1 }],
    tomas: [{ id: "e-panel", llega: "cambio", quien: TUYO, anclas: [["ini", 0], ["marcos-36", 6]] }],
    camara: [["ini", LEJOS, CENTRO], ["semana-16", 1.9, 500, 30], ["marcos-34", 1.9, 400, 34], ["nerea-8", 1.9, 440, 20]],
    focos: [
      { en: "semana", a: "atencion-4", caja: [250, 462, 128, 66] }, { en: "atencion", a: "marcos-34", caja: [132, 462, 122, 66] },
      { en: "marcos", a: "marta-6", caja: [8, 270, 374, 98] }, { en: "marta", a: "nerea-6", caja: [8, 386, 374, 66] }, { en: "nerea", a: "fin-6", caja: [8, 458, 374, 82] },
    ],
  },
  ficha: {
    titulos: [{ lineas: ["Todo de", "un vistazo"], oro: 1 }],
    tomas: [{ id: "e-ficha", llega: "sube", anclas: [["abre+15", 3], ["semana", 48], ["series-8", 50]] }],
    camara: [["ini", 1.7, 560, 12], ["abre+27", 1.62, 300, 28], ["semana-6", 1.9, 270, 24], ["series", 1.8, 330, 28]],
    focos: [{ en: "semana+2", a: "series-8", caja: [8, 190, 374, 146] }],
  },
  plantilla: {
    titulos: [{ lineas: ["Un plan", "en tres toques"], px: 116, oro: 1 }],
    tomas: [{ id: "e-crear", llega: "vuelve", anclas: [["crear", 3], ["plantilla", 40]] }, { id: "e-elige", anclas: [["elige", 3], ["fin-10", 81]] }],
    camara: [["ini", 1.7, 400, 14], ["crear+12", 1.7, 250, 26], ["plantilla+12", 1.7, 560, 28], ["elige+14", 1.55, 340, 34]],
  },
  publica: {
    titulos: [{ lineas: ["Lo ajustas", "y lo publicas"], px: 122, oro: 1 }],
    tomas: [
      { id: "e-ajusta", llega: "funde", anclas: [["ajusta-4", 3], ["publicar-16", 84]] },
      { id: "e-publica", anclas: [["publicar", 3]] },
      { id: "e-publicado", anclas: [["publicar+38", 3], ["publicar+90", 7]] },
      { id: "m-plan", de: "listo-14", llega: "cambio", quien: "El móvil de Marta", anclas: [["listo+4", 37]] },
    ],
    camara: [["ini", 1.75, 520, 18], ["publicar-14", 1.75, 640, 16], ["publicar+14", 1.75, 440, 22], ["listo-14", 1.35, 330, 0], ["listo+8", 1.85, 270, 30]],
  },
  revisa: {
    titulos: [{ lineas: ["Lo que pusiste", "y lo que hizo"], px: 112, oro: 1 }],
    tomas: [{ id: "e-avisos", llega: "cambio", quien: TUYO, anclas: [["aviso-10", 3]] }, { id: "e-abre", anclas: [["abre", 3]] }],
    camara: [["ini", LEJOS, CENTRO, 0], ["aviso-4", 1.75, 260, 30], ["compara-14", 1.95, 460, 30]],
    focos: [{ en: "compara", a: "fin-6", caja: [8, 382, 374, 226] }],
  },
  comenta: {
    titulos: [{ lineas: ["Contesta", "ahí mismo"], oro: 1 }],
    tomas: [{ id: "e-comenta", anclas: [["comenta+4", 3]] }],
    camara: [["ini", 1.95, 430, 20]],
    focos: [{ en: "fin-36", a: "fin-4", caja: [8, 380, 374, 74] }],
  },
  biblioteca: {
    titulos: [{ lineas: ["1.383", "ejercicios"], px: 150, oro: 0 }],
    tomas: [{ id: "e-busca", llega: "empuja", anclas: [["busca", 6], ["tecnica-10", 76]] }, { id: "e-tecnica", anclas: [["tecnica", 3]] }],
    camara: [["ini", LEJOS, CENTRO, 16], ["busca-14", 1.8, 270, 28], ["tecnica+16", 1.62, 430, 34]],
  },

  // --- 4 · Tu nutricionista
  nutri: {
    titulos: [{ lineas: ["Solo ve a", "sus clientes"], px: 126, oro: 1 }],
    tomas: [{ id: "n-lista", llega: "cambio", quien: "El móvil de Irene", anclas: [["lista", 6], ["sin", 46]] }],
    camara: [["ini", LEJOS, CENTRO], ["lista-22", 1.7, 260, 30], ["sin+6", 1.9, 240, 24]],
  },
  dieta: {
    titulos: [{ lineas: ["La dieta,", "día a día"], oro: 1 }],
    tomas: [
      { id: "n-editar", llega: "empuja", anclas: [["escribe+10", 6], ["dias+10", 67], ["comidas-36", 74], ["comidas+8", 121]] },
      { id: "n-publica", llega: "empuja", anclas: [["pub+12", 6], ["pub+46", 40]] },
      { id: "c-comidas", de: "ve-14", llega: "cambio", quien: LUCIA, anclas: [["ve-6", 36], ["fin+60", 36]] },
    ],
    camara: [["ini", 1.5, 330, 18], ["dias-14", 1.8, 290, 26], ["comidas-18", 1.8, 470, 26], ["pub+6", 1.8, 420, 14], ["pub+34", 1.8, 290, 22], ["ve-14", 1.35, 330, 0], ["ve+8", 1.8, 470, 30]],
    focos: [{ en: "dias+12", a: "comidas-44", caja: [8, 112, 374, 374] }, { en: "comidas+10", a: "pub-4", caja: [8, 358, 374, 278] }],
  },

  // --- 5 · Clientes nuevos
  formulario: {
    titulos: [{ lineas: ["Un formulario", "para tu Instagram"], px: 94, oro: 1 }],
    tomas: [
      { id: "u-form", llega: "cambio", web: WEB + "/unete", quien: "Lo rellena quien quiera", anclas: [["toca", 15], ["nombre", 33], ["tel", 65]] },
      { id: "u-envia", web: WEB + "/unete", anclas: [["envia", 3]] },
    ],
    camara: [["ini", LEJOS, CENTRO], ["toca-18", 1.8, 400, 30], ["nombre-8", 1.8, 620, 26], ["envia+12", 1.7, 420, 34]],
  },
  lead: {
    titulos: [{ lineas: ["Y tú le", "escribes"], px: 140, oro: 1 }],
    tomas: [
      { id: "l-panel", llega: "cambio", quien: TUYO, anclas: [["llega", 6]] },
      { id: "l-wa", anclas: [["wa+12", 3], ["chat", 6]] },
      { id: "conversacion", llega: "empuja", anclas: [["chat-12", 0]] },
    ],
    camara: [["ini", 1.35, 330, 0], ["llega+14", 1.8, 260, 30], ["chat-12", 1.72, 250, 30]],
    focos: [{ en: "llega+44", a: "wa-8", caja: [8, 118, 374, 164] }],
  },

  // --- 6 · Conecta tu IA
  conecta: {
    titulos: [{ lineas: ["Pídeselo", "a una IA"], px: 140, oro: 1 }],
    tomas: [{ id: "a-perfil", llega: "cambio", quien: TUYO, anclas: [["perfil", 3], ["abre+6", 37]] }, { id: "a-copia", anclas: [["copia+4", 3]] }],
    camara: [["ini", LEJOS, CENTRO], ["perfil-16", 1.6, 300, 26], ["abre-12", 1.75, 590, 22], ["copia-14", 1.9, 470, 26]],
    focos: [{ en: "copia+16", a: "fin-4", caja: [8, 364, 374, 243] }],
  },
  acceso: {
    titulos: [{ lineas: ["Pegar, entrar", "y listo"], px: 122, oro: 1 }, { en: "gratis-6", lineas: ["También con", "cuenta gratis"], px: 122, oro: 1 }],
    pieza: "pega",
    tomas: [
      { id: "a-acceso", de: "entra-14", llega: "cambio", web: "alphayomega-api.onrender.com", quien: "Nuestra página de acceso", anclas: [["entra", 9], ["listo-28", 83]], toque: [83, 195, 620] },
      { id: "a-lista", llega: "empuja", quien: TUYO, anclas: [["listo-12", 0]] },
    ],
    camara: [["ini", 1.35, 400, 0], ["entra+4", 1.7, 560, 28], ["listo-14", 1.7, 330, 24], ["gratis", 1.8, 270, 26]],
    focos: [{ en: "listo", a: "gratis+10", caja: [8, 68, 374, 100] }],
  },
  pide: {
    titulos: [{ lineas: ["Tú pides,", "tú decides"], px: 128, oro: 1 }],
    pieza: "charla",
    tomas: [{ id: "a-marta", de: "fin-66", llega: "cambio", quien: "El móvil de Marta", anclas: [["fin-54", 37]] }],
    camara: [["fin-66", 1.5, 330, 0], ["fin-54", 1.8, 270, 30]],
  },

  cierra: { titulos: [], pieza: "cierre" },
}

/** Campanitas en los momentos que importan: [escena, instante, cuál]. */
export const AVISOS: [string, En, "logro" | "listo" | "llega" | "abre"][] = [
  ["android", "tres", "listo"], ["iphone", "tres", "listo"], ["serie", "marca", "logro"], ["envia", "llega", "llega"], ["comidas", "marca+4", "listo"],
  ["avisos", "aviso", "llega"], ["publica", "listo+8", "listo"], ["revisa", "aviso", "llega"], ["comenta", "fin-34", "listo"], ["dieta", "pub+36", "listo"],
  ["formulario", "envia+18", "logro"], ["lead", "llega+8", "llega"], ["conecta", "copia+6", "abre"], ["acceso", "listo", "logro"],
  ["pide", "pide-6", "abre"], ["pide", "resumen", "llega"], ["pide", "pregunta", "llega"], ["pide", "tu+16", "abre"], ["pide", "fin-54", "listo"],
]
