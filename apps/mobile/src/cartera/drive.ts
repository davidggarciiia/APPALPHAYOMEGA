import {
  DetalleDriveSchema,
  ExpedienteDelClienteSchema,
  ResultadoDriveSchema,
  VincularDriveSchema,
  type DetalleDrive,
  type ExpedienteDrive,
  type VincularDrive,
} from "@alpha-omega/shared"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { ErrorDePeticion } from "../lib/http"
import { faltaDe } from "../lib/errores"

export const estados = {
  falta_correo: "Sin cuenta",
  pendiente: "Pendiente de activación",
  activo: "Cuenta activa",
  desactivado: "Cuenta de baja",
}
export const nombreCompleto = (f: Pick<ExpedienteDrive, "nombre" | "apellidos">): string =>
  [f.nombre, f.apellidos].filter(Boolean).join(" ")
export const rutaDrive = "/migraciones-drive"
export type Origen = { expediente: string } | { cliente: string }
export type Cambios = Omit<VincularDrive, "revision" | "solo_comprobar">

export async function leerDrive(
  pedir: PeticionAutenticada,
  origen: Origen,
  signal: AbortSignal,
): Promise<DetalleDrive | null> {
  const d =
    "cliente" in origen
      ? (
          await pedir(
            rutaDrive + "/cliente/" + encodeURIComponent(origen.cliente),
            ExpedienteDelClienteSchema,
            { signal },
          )
        ).detalle
      : await pedir(
          rutaDrive + "/" + encodeURIComponent(origen.expediente) + "/detalle",
          DetalleDriveSchema,
          { signal },
        )
  if (!d) return null
  const { expediente: f, vinculos: v } = d
  if (
    f.id !== v.expediente_id ||
    f.cliente_id !== v.cliente_id ||
    f.estado !== v.estado ||
    ("cliente" in origen ? f.cliente_id !== origen.cliente : f.id !== origen.expediente)
  )
    throw Error()
  return d
}

/** Nunca reenvía los documentos para cambiar la cuenta o las plantillas. La lectura final se hace por ID. */
export async function vincularDrive(
  pedir: PeticionAutenticada,
  actual: DetalleDrive,
  cambios: Cambios,
  signal: AbortSignal,
): Promise<DetalleDrive> {
  const {
    expediente: { id, cliente_id },
    vinculos: { revision },
  } = actual
  const datos = VincularDriveSchema.parse({ ...cambios, revision, solo_comprobar: false })
  const r = await pedir(
    rutaDrive + "/" + encodeURIComponent(id) + "/vinculos",
    ResultadoDriveSchema,
    {
      method: "PATCH",
      body: JSON.stringify(datos),
      signal,
    },
  )
  const clienteEsperado = cliente_id ?? datos.cliente_id
  if (
    signal.aborted ||
    r.simulacion ||
    r.id !== id ||
    (clienteEsperado && clienteEsperado !== r.cliente_id) ||
    (datos.correo && !r.cliente_id)
  )
    throw Error()
  const d = await leerDrive(pedir, { expediente: id }, signal)
  if (
    !d ||
    d.expediente.cliente_id !== r.cliente_id ||
    d.vinculos.revision !== r.revision ||
    d.vinculos.plantillas.length !== r.plantillas ||
    datos.plantillas?.some(
      (p) =>
        !d.vinculos.plantillas.some(
          (v) =>
            v.rutina_id === p.rutina_id &&
            v.revision === p.revision &&
            v.revision_actual === p.revision,
        ),
    ) ||
    datos.quitar?.some((id) => d.vinculos.plantillas.some((v) => v.rutina_id === id))
  )
    throw Error()
  return d
}

export function errorDeVinculo(e: unknown): string {
  return e instanceof ErrorDePeticion && e.codigo === 409
    ? e.message
    : faltaDe(e, "No se pudo confirmar el cambio. Actualiza el expediente antes de repetir.").texto
}
