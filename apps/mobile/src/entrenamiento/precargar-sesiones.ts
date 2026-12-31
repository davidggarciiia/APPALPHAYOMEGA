import type { ListadoSesiones } from "@alpha-omega/shared"

import { almacenDispositivo } from "./almacen-dispositivo"
import type { ApiEntrenamiento } from "./api"
import {
  claveSesion,
  DocumentoSesionSchema,
  nuevoDocumento,
  type DocumentoSesion,
} from "./documento-local"
import { hoyAgenda } from "./fechas"

/** Las que se pueden entrenar antes de volver a abrir la app con cobertura. */
const MAXIMO = 3
/** El plan puede cambiar: una copia sin estrenar se vuelve a pedir pasado este tiempo. */
const VIGENCIA_MS = 30 * 60_000
const comprobadas = new Map<string, number>()

/** Solo se renueva una copia que nadie ha usado: lo anotado nunca se toca desde aquí. */
function sinEstrenar(local: DocumentoSesion): boolean {
  return (
    local.secuencia === 0 &&
    !local.pendiente &&
    !local.intencionEnvio &&
    !local.envioPendiente &&
    !local.resultado &&
    !local.respaldo &&
    !local.respaldosLocales?.length &&
    !local.ejercicioElegidoId &&
    !local.edicion.tramoActivoDesde
  )
}

/**
 * Guarda en el dispositivo las próximas sesiones pendientes. Así se abren al momento y se
 * puede entrenar en un sótano sin cobertura aunque ese día no se hayan abierto antes.
 */
export async function precargarSesiones(
  clienteId: string,
  api: Pick<ApiEntrenamiento, "leerCliente">,
  sesiones: ListadoSesiones["sesiones"],
  signal: AbortSignal,
): Promise<void> {
  const hoy = hoyAgenda()
  const proximas = sesiones
    .filter(({ agenda, enviadoEn }) => enviadoEn === null && agenda.fechaActual >= hoy)
    .sort((a, b) => a.agenda.fechaActual.localeCompare(b.agenda.fechaActual))
    .slice(0, MAXIMO)
  for (const { agenda } of proximas) {
    const vista = `${clienteId}:${agenda.id}:${agenda.revision}`
    if (Date.now() - (comprobadas.get(vista) ?? 0) < VIGENCIA_MS) continue
    const clave = claveSesion(agenda.id)
    const local = await almacenDispositivo.leer(clienteId, clave, DocumentoSesionSchema)
    if (signal.aborted) return
    if (!local || sinEstrenar(local)) {
      const sesion = await api.leerCliente(agenda.id, signal)
      if (signal.aborted) return
      const igual =
        local?.sesion.revisionPrescripcion === sesion.revisionPrescripcion &&
        local.sesion.agenda.revision === sesion.agenda.revision &&
        local.revisionBorrador === (sesion.borrador?.revision ?? 0)
      // Con `anterior`, si la sesión se abre mientras tanto gana lo que escriba esa pantalla.
      if (!igual && sesion.enviadoEn === null)
        await almacenDispositivo.guardar(clienteId, clave, nuevoDocumento(sesion), {
          anterior: local,
        })
    }
    comprobadas.set(vista, Date.now())
  }
}

/** Al salir se borran las copias: la próxima entrada tiene que volver a prepararlas. */
export function olvidarPrecargas(): void {
  comprobadas.clear()
}
