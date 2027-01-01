import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import { z } from "zod"

import { cargarEntornoLocal, leerVariable } from "../config/entorno.js"
import { urlDeConexion } from "../config/postgres.js"
import { CATALOGO_AMPLIADO } from "./catalogo-ampliado.js"
import { CATALOGO_DATASET } from "./catalogo-dataset.js"
import { normalizarNombre } from "./catalogo-ejercicios.service.js"
import { CATALOGO_ESENCIAL } from "./catalogo-esencial.js"
import { CATALOGO_INICIAL } from "./catalogo-inicial.js"

export type FilaPublicada = { id: string; nombre: string; nombreNormalizado: string }

const esenciales = new Set(CATALOGO_ESENCIAL.map(normalizarNombre))
const deLaBiblioteca = new Set(
  [...CATALOGO_INICIAL, ...CATALOGO_AMPLIADO, ...CATALOGO_DATASET].map((ficha) =>
    normalizarNombre(ficha.nombre),
  ),
)

/** Solo sobra lo que trajo la biblioteca: lo creado a mano o ya usado no se toca. */
export function sobrantes(
  publicados: readonly FilaPublicada[],
  enUso: ReadonlySet<string>,
): FilaPublicada[] {
  return publicados.filter(
    (fila) =>
      deLaBiblioteca.has(fila.nombreNormalizado) &&
      !esenciales.has(fila.nombreNormalizado) &&
      !enUso.has(fila.id),
  )
}

const Ids = z.array(z.object({ id: z.string() }))

/** Lo que aparece en un plan, una rutina guardada o una sesión: retirarlo impediría repetirlo. */
async function ejerciciosEnUso(prisma: Pick<PrismaClient, "$queryRaw">): Promise<Set<string>> {
  const filas = await prisma.$queryRaw<unknown>`
    SELECT DISTINCT jsonb_path_query(documento, 'strict $.**.ejercicioId') #>> '{}' AS id
    FROM (
      SELECT patron AS documento FROM planes_entrenamiento
      UNION ALL SELECT patron FROM rutinas_guardadas
      UNION ALL SELECT prescripcion FROM sesiones_entrenamiento
    ) d`
  return new Set(Ids.parse(filas).map((fila) => fila.id))
}

export async function reducirCatalogo(
  prisma: PrismaClient,
  confirmar: boolean,
): Promise<{ quedan: number; retirados: FilaPublicada[] }> {
  return prisma.$transaction(
    async (tx) => {
      const publicados = await tx.ejercicio.findMany({
        where: { estado: "publicado" },
        select: { id: true, nombre: true, nombreNormalizado: true },
        orderBy: { nombreNormalizado: "asc" },
      })
      const retirados = sobrantes(publicados, await ejerciciosEnUso(tx))
      if (confirmar)
        await tx.ejercicio.updateMany({
          where: { id: { in: retirados.map((fila) => fila.id) }, estado: "publicado" },
          data: { estado: "retirado", retiradoEn: new Date() },
        })
      return { quedan: publicados.length - retirados.length, retirados }
    },
    { timeout: 60_000 },
  )
}

async function principal(): Promise<void> {
  cargarEntornoLocal()
  const confirmar = process.argv.includes("--confirmar")
  console.log(`Base de datos destino: ${leerVariable("POSTGRES_DB")}`)
  const prisma = new PrismaClient({ adapter: new PrismaPg(urlDeConexion()) })
  try {
    const { quedan, retirados } = await reducirCatalogo(prisma, confirmar)
    if (process.argv.includes("--detalle"))
      for (const fila of retirados) console.log(`  ${fila.nombre}`)
    console.log(
      `${confirmar ? "Hecho" : "Simulación, no se escribe nada"}: ${retirados.length} retirados, ` +
        `${quedan} a la vista.`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

function ejecutadoComoScript(): boolean {
  const script = process.argv[1]
  if (script === undefined) return false
  try {
    return realpathSync.native(script) === realpathSync.native(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (ejecutadoComoScript()) {
  principal().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "No se pudo reducir el catálogo.")
    process.exitCode = 1
  })
}
