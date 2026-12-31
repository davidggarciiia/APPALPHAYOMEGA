import { ZONA_AGENDA, type CoincidenciasDePlan } from "@alpha-omega/shared"
import { Prisma } from "@prisma/client"
import { fechaSql, sumarDias } from "../agenda/fechas.js"

type Lector = Pick<Prisma.TransactionClient, "$queryRaw">

/**
 * Sesiones que se pueden retirar sin perder nada de la persona: de mañana en adelante,
 * sin borrador, sin envío, sin comentarios y sin molestias. Las de hoy se respetan porque
 * pueden estar abiertas en un móvil sin conexión.
 */
function sinEmpezar(clienteId: string, desde: string): Prisma.Sql {
  const manana = sumarDias(
    new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_AGENDA }).format(new Date()),
    1,
  )
  return Prisma.sql`
    a."clienteId" = ${clienteId} AND a."fechaActual" >= ${fechaSql(desde > manana ? desde : manana)}
    AND a.estado = 'abierta' AND NOT s.iniciada AND s."revisionBorrador" = 0
    AND s.borrador IS NULL AND s.resultado IS NULL AND s."enviadoEn" IS NULL
    AND NOT EXISTS (SELECT 1 FROM comentarios_sesion c WHERE c."sesionId" = s.id)
    AND NOT EXISTS (SELECT 1 FROM molestias m WHERE m."sesionId" = s.id)`
}

const DE_SESIONES = Prisma.sql`
  FROM sesiones_entrenamiento s
  JOIN sesiones_programadas a ON a.id = s.id AND a."clienteId" = s."clienteId"`

/** Los planes que comparten alguna semana con el nuevo y cuánto les queda sin empezar. */
export async function coincidencias(
  lector: Lector,
  clienteId: string,
  semana: string,
  semanas: number,
): Promise<CoincidenciasDePlan> {
  const filas = await lector.$queryRaw<
    { id: string; nombre: string; sesiones: number; hasta: Date }[]
  >`
    SELECT p.id, p.nombre, COUNT(*)::int AS sesiones, MAX(a."fechaActual") AS hasta
    ${DE_SESIONES} JOIN planes_entrenamiento p ON p.id = s."planId"
    WHERE ${sinEmpezar(clienteId, semana)}
    GROUP BY p.id
    HAVING MIN(a."fechaActual") < ${fechaSql(sumarDias(semana, semanas * 7))}
    ORDER BY MIN(a."fechaActual"), p.id
  `
  return {
    planes: filas.map((fila) => ({ ...fila, hasta: fila.hasta.toISOString().slice(0, 10) })),
  }
}

/** Retira esas sesiones dentro de la asignación. Lo empezado o enviado no se toca. */
export async function retirarCoincidentes(
  tx: Prisma.TransactionClient,
  clienteId: string,
  semana: string,
  semanas: number,
): Promise<void> {
  const { planes } = await coincidencias(tx, clienteId, semana, semanas)
  if (planes.length === 0) return
  // La condición se vuelve a evaluar al obtener cada bloqueo: una sesión que alguien
  // empiece mientras tanto deja de cumplirla y se queda.
  const filas = await tx.$queryRaw<{ id: string }[]>`
    SELECT s.id ${DE_SESIONES}
    WHERE ${sinEmpezar(clienteId, semana)} AND s."planId" IN (${Prisma.join(planes.map((p) => p.id))})
    ORDER BY s.id
    FOR UPDATE OF s, a
  `
  const id = { in: filas.map((fila) => fila.id) }
  const sesion = { where: { sesionId: id } }
  await tx.lecturaNovedad.deleteMany({ where: { novedad: { sesionId: id } } })
  await tx.novedadEntrenamiento.deleteMany(sesion)
  await tx.operacionEntrenamiento.deleteMany(sesion)
  await tx.cambioDeFecha.deleteMany(sesion)
  await tx.referenciaEjercicio.deleteMany(sesion)
  await tx.sesionEntrenamiento.deleteMany({ where: { id } })
  await tx.sesionProgramada.deleteMany({ where: { id } })
}
