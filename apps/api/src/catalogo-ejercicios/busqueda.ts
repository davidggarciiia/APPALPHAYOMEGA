import type { BuscarEjercicios } from "@alpha-omega/shared"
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

// Solo nombres del conjunto MIT ya integrado. Esta tabla nunca se entrega al móvil.
const nombresOriginales = [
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
  const exactos: string[] = []
  if (palabras.some((p) => p.length >= 3)) {
    for (const { nombre, alias } of nombresOriginales) {
      if (alias === compuesto) exactos.push(nombre)
      if (palabras.every((p) => alias.includes(p))) equivalentes.add(nombre)
    }
  }
  return { texto, terminos: [...new Set(terminos)], equivalentes: [...equivalentes], exactos }
}

/**
 * Prisma.contains no puede plegar tildes. PostgreSQL calcula el total y los
 * identificadores de esta página en una sola lectura. Los términos se enlazan
 * como datos y strpos trata % y _ literalmente, sin patrones del usuario.
 */
export function paginaPorNombre(filtros: BuscarEjercicios, buscar: string): Prisma.Sql {
  const { texto, terminos, equivalentes, exactos } = prepararBusqueda(buscar)
  const condiciones = [Prisma.sql`TRUE`]
  if (filtros.estado !== "todos")
    condiciones.push(Prisma.sql`e.estado = ${filtros.estado}::"EstadoEjercicio"`)
  if (filtros.grupoPrincipal)
    condiciones.push(Prisma.sql`e."grupoPrincipal" = ${filtros.grupoPrincipal}::"GrupoMuscular"`)
  if (filtros.grupo)
    condiciones.push(Prisma.sql`(
    e."grupoPrincipal" = ${filtros.grupo}::"GrupoMuscular" OR EXISTS (
      SELECT 1 FROM grupos_secundarios_de_ejercicio s
      WHERE s."ejercicioId" = e.id AND s.grupo = ${filtros.grupo}::"GrupoMuscular"
    )
  )`)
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
  return Prisma.sql`
    WITH nombres AS MATERIALIZED (
      SELECT e.id, e."nombreNormalizado" AS nombre,
             translate(CASE WHEN e."nombreNormalizado" IS NFC NORMALIZED THEN e."nombreNormalizado"
                            ELSE normalize(e."nombreNormalizado") END, 'áéíóúü', 'aeiouu') AS plano
      FROM ejercicios e WHERE ${Prisma.join(condiciones, " AND ")}
    ), coincidencias AS (
      SELECT id, nombre, CASE WHEN plano = ${texto} THEN 0
                              ${coincideAlias}
                              WHEN starts_with(plano, ${texto}) THEN 2 ELSE 3 END AS prioridad
      FROM nombres WHERE (${Prisma.join(palabras, " AND ")}) ${alias}
    )
    SELECT ARRAY(SELECT id FROM coincidencias ORDER BY prioridad, nombre, id
                 LIMIT ${filtros.limite} OFFSET ${filtros.desplazamiento}) AS ids,
           (SELECT count(*)::int FROM coincidencias) AS total
  `
}
