import { Prisma } from "@prisma/client"

import { CATALOGO_DATASET } from "./catalogo-dataset.js"
import { CATALOGO_INICIAL } from "./catalogo-inicial.js"
import { CATALOGO_AMPLIADO } from "./catalogo-ampliado.js"

/**
 * Vocabulario de búsqueda. No altera la identidad de una ficha ni propone
 * sustituir un movimiento por otro. Las variantes apuntan al nombre que existe
 * hoy en la base. Renombrar o retirar un ejercicio surte efecto inmediatamente.
 */
const variantes = new Map<string, string[]>()
for (const familia of [
  ["barra", "barbell"],
  ["mancuerna", "mancuernas", "dumbbell", "dumbbells", "db"],
  ["kettlebell", "pesa rusa", "kb"],
  ["multipower", "smith"],
  ["polea", "cable"],
  ["banca", "bench"],
  ["sentadilla", "sentadillas", "squat", "squats"],
  ["zancada", "zancadas", "lunge", "lunges"],
  ["peso muerto", "deadlift"],
  ["peso muerto rumano", "rdl", "pmr"],
  ["dominada", "dominadas", "pull-up", "pull-ups", "pullup", "pullups"],
  ["flexiones", "push-up", "push-ups", "pushup", "pushups"],
  ["plancha", "plank"],
  ["remo", "row"],
  ["press militar", "ohp"],
  ["gemelo", "gemelos", "pantorrilla"],
  ["isquio", "isquios", "femoral"],
  ["abdomen", "abdominal", "abdominales", "core"],
]) {
  for (const termino of familia) variantes.set(termino, familia)
}
const conectores = new Set([
  "a",
  "al",
  "de",
  "del",
  "el",
  "en",
  "la",
  "con",
  "los",
  "las",
  "y",
  "para",
])
const legible = (nombre: string) => nombre.trim().replace(/\s+/g, " ").toLocaleLowerCase("es")

/** La eñe se conserva. El nombre único y la presentación siguen incluyendo los acentos. */
function plegar(nombre: string): string {
  return legible(nombre)
    .normalize("NFC")
    .replace(/[áéíóúü]/g, (c) => "aeiouu"["áéíóúü".indexOf(c)]!)
}

// También se pueden encontrar las fichas creadas por el entrenador sin dar de alta
// otra por cada nombre. No se asignan ejercicios ni medios mediante esta tabla.
const nombresDeUso: [string, ...string[]][] = [
  [
    "Elevación de piernas rectas colgado",
    "elevación de piernas colgado",
    "hanging straight leg raise",
  ],
  ["Gato-vaca", "gato vaca", "cat cow", "cat-cow"],
  [
    "Sentadilla con peso corporal",
    "sentadilla sin peso",
    "sentadilla libre",
    "bodyweight squat",
    "air squat",
    "sentadilla en cuclillas (potty squat)",
    "potty squat",
  ],
  ["Sentadilla con goma y talones elevados", "sentadilla con banda y talones elevados"],
  ["Peso muerto con goma", "peso muerto con banda elástica", "band deadlift"],
  [
    "Flexiones con rodillas apoyadas",
    "flexiones de rodillas",
    "flexiones sobre rodillas",
    "knee push-up",
    "kneeling push-up",
  ],
  [
    "Puente de glúteos con minibanda",
    "elevación de cadera con banda elástica",
    "puente de glúteos con banda",
    "puente de glúteos con mini banda",
    "banded glute bridge",
    "band hip lift",
  ],
  ["Plancha frontal sobre antebrazos", "plancha baja", "plancha de antebrazos", "forearm plank"],
  ["Mountain climbers", "escaladores frontales", "escaladores", "mountain climber"],
  ["Plancha alta", "plancha de manos", "high plank"],
  ["Zancada estática con paso atrás", "zancada estática atrás"],
  ["Hip thrust con minibanda en sofá", "hip thrust en sofá con banda"],
  [
    "Abducción de cadera en cuadrupedia con banda",
    "abducción de cadera en cuadrupedia con goma",
    "banded fire hydrant",
  ],
  ["Plancha dinámica", "plancha de manos a antebrazos", "plancha comando", "up down plank"],
  [
    "Elevaciones de puntas para tibial anterior",
    "elevaciones de puntas en pared",
    "tibialis raise",
  ],
  ["Eversión de tobillo con banda", "eversión de tobillo con goma", "banded ankle eversion"],
  ["Equilibrio monopodal asistido", "equilibrio a una pierna con apoyo"],
  ["Sentadilla asistida a cajón alto", "sentadilla a cajón alto con ayuda"],
  [
    "Extensión de cuádriceps unilateral en máquina",
    "extensión de cuádriceps a una pierna en máquina",
    "extensión unilateral de rodilla en máquina",
    "single leg extension",
  ],
]

// Solo se cotejan nombres de fichas que han pasado antes el filtro de visibilidad.
const nombresOriginales = [
  ...nombresDeUso.flatMap(([nombre, ...otros]) => otros.map((alias) => ({ nombre, alias }))),
  ...CATALOGO_DATASET.map(({ nombre, origen }) => ({ nombre, alias: origen.nombre })),
  ...[...CATALOGO_INICIAL, ...CATALOGO_AMPLIADO].flatMap(({ nombre, equivalentes }) =>
    (equivalentes ?? []).map((alias) => ({ nombre, alias })),
  ),
].map(({ nombre, alias }) => ({ nombre: legible(nombre), alias: plegar(alias) }))

export function prepararBusqueda(buscar: string): {
  texto: string
  terminos: string[][]
  equivalentes: string[]
  exactos: string[]
} {
  const texto = plegar(buscar)
  const compuesto = texto.replace(/\b(push|pull) (ups?)\b/g, "$1-$2")
  const palabras = [
    ...new Set(compuesto.split(/\s+/).filter((palabra) => !conectores.has(palabra))),
  ]
  const terminos = (palabras.length ? palabras : [texto]).map((t) => variantes.get(t) ?? [t])
  const equivalentes = new Set<string>()
  const exactos = new Set<string>()
  if (palabras.some((p) => p.length >= 3)) {
    for (const { nombre, alias } of nombresOriginales) {
      if (alias === compuesto) exactos.add(nombre)
      if (palabras.every((p) => alias.includes(p))) equivalentes.add(nombre)
    }
  }
  return {
    texto,
    terminos: [...new Set(terminos)],
    equivalentes: [...equivalentes],
    exactos: [...exactos],
  }
}

/** Los términos son parámetros. strpos trata % y _ literalmente. */
export function coincidenciasPorNombre(buscar: string, donde: Prisma.Sql): Prisma.Sql {
  const { texto, terminos, equivalentes, exactos } = prepararBusqueda(buscar)
  const palabras = terminos.map(
    (opciones) =>
      Prisma.sql`(${Prisma.join(
        opciones.map((opcion) => Prisma.sql`strpos(plano, ${opcion}) > 0`),
        " OR ",
      )})`,
  )
  const alias = equivalentes.length
    ? Prisma.sql`OR nombre IN (${Prisma.join(equivalentes)})`
    : Prisma.empty
  const coincideAlias = exactos.length
    ? Prisma.sql`WHEN nombre IN (${Prisma.join(exactos)}) THEN 1`
    : Prisma.empty
  // Materializar evita plegar un nombre tantas veces como términos y sinónimos.
  // En UTF-8 los nombres de un byte por carácter ya están en ASCII, sin tildes.
  return Prisma.sql`
    WITH nombres AS MATERIALIZED (
      SELECT e.id, e."nombreNormalizado" AS nombre,
             CASE WHEN octet_length(e."nombreNormalizado") = char_length(e."nombreNormalizado")
                  THEN e."nombreNormalizado"
                  ELSE translate(
                    CASE WHEN e."nombreNormalizado" IS NFC NORMALIZED THEN e."nombreNormalizado"
                         ELSE normalize(e."nombreNormalizado") END, 'áéíóúü', 'aeiouu')
             END AS plano
      FROM ejercicios e WHERE ${donde}
    )
      SELECT id, nombre, CASE WHEN plano = ${texto} THEN 0
                              ${coincideAlias}
                              WHEN starts_with(plano, ${texto}) THEN 2 ELSE 3 END AS prioridad
      FROM nombres WHERE (${Prisma.join(palabras, " AND ")}) ${alias}
  `
}
