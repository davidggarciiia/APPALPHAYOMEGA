import { NotFoundException } from "@nestjs/common"
import { RevisionEntrenadorSchema, type RevisionEntrenador } from "@alpha-omega/shared"
import type { Prisma, SesionProgramada } from "@prisma/client"
import { agendaPublica } from "../agenda/fechas.js"
import type { PrismaService } from "../prisma/prisma.service.js"
import { compararSesion, resultadoDeSesion } from "./comparacion-sesion.js"
import { aMolestia, comentariosDeSesion } from "./datos-de-revision.js"
import { leerDocumento } from "./documentos.js"

type Lectura = SesionProgramada & {
  version: number
  nombre: string
  apellidos: string | null
  revisionPrescripcion: number
  iniciada: boolean
  enviadoEn: Date | null
  revisadaEn: Date | null
  prescripcion: Prisma.JsonValue
  resultado: Prisma.JsonValue
}

/** Una sola instantánea decide si se muestra una pauta o el resultado enviado.
 * El borrador privado nunca se selecciona. */
export async function leerRevision(
  db: PrismaService,
  id: string,
  revisionVista?: number,
): Promise<RevisionEntrenador> {
  const [fila] = await db.$queryRaw<Lectura[]>`
   SELECT a.id, a."clienteId", a."fechaOriginal", a."fechaActual", a.estado, a.revision,
          u.nombre, u.apellidos, s.version, s."revisionPrescripcion", s.iniciada,
          s."enviadoEn",s."revisadaEn",
          CASE WHEN s."enviadoEn" IS NULL AND s."revisionPrescripcion" IS DISTINCT FROM ${revisionVista ?? null}::int
               THEN s.prescripcion END AS prescripcion,
          CASE WHEN s."enviadoEn" IS NOT NULL THEN s.resultado END AS resultado
   FROM sesiones_entrenamiento s
   JOIN sesiones_programadas a ON a.id=s.id AND a."clienteId"=s."clienteId"
   JOIN usuarios u ON u.id=s."clienteId"
   WHERE s.id=${id}
 `
  if (!fila) throw new NotFoundException("Entrenamiento no disponible")
  const sesion = {
    agenda: agendaPublica(fila),
    nombreCliente: [fila.nombre, fila.apellidos].filter(Boolean).join(" ").trim(),
    revisionPrescripcion: fila.revisionPrescripcion,
    permiteAjuste: !fila.iniciada && !fila.enviadoEn,
    enviadoEn: fila.enviadoEn?.toISOString() ?? null,
    revisadaEn: fila.revisadaEn?.toISOString() ?? null,
  }
  if (!fila.enviadoEn)
    return leerDocumento(
      revisionVista === fila.revisionPrescripcion
        ? { vista: "vigente", sesion }
        : { vista: "pendiente", sesion: { ...sesion, prescripcion: fila.prescripcion } },
      RevisionEntrenadorSchema,
      fila.version,
    )
  const resultado = resultadoDeSesion(id, fila.resultado, fila.version)
  const { clienteId, fechaActual, enviadoEn } = fila
  const [comparacion, comentarios, filas] = await Promise.all([
    compararSesion(db, { clienteId, fechaActual, enviadoEn, resultado }),
    comentariosDeSesion(db, id, clienteId),
    db.molestia.findMany({
      where: { sesionId: id, clienteId },
      orderBy: [{ creadaEn: "desc" }, { id: "asc" }],
    }),
  ])
  return leerDocumento(
    {
      vista: "enviada",
      sesion,
      resultado,
      comparacion,
      comentarios,
      molestias: filas.map(aMolestia),
    },
    RevisionEntrenadorSchema,
    fila.version,
  )
}
