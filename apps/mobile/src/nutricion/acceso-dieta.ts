import type { DietaPublicada } from "@alpha-omega/shared"
import type { AlmacenLocal } from "../entrenamiento/almacen-local"
import { ErrorDePermiso, ErrorDeSesion, ErrorDelServidor } from "../lib/http"
import { leerCopia, type CopiaDeDieta } from "./copia-local"

export function verificarTitular(
  dieta: Pick<DietaPublicada, "clienteId"> | null,
  clienteId: string,
): void {
  if (dieta && dieta.clienteId !== clienteId) throw new ErrorDePermiso()
}

/** Un rechazo explícito (incluido el consentimiento retirado) no es un fallo temporal. */
export async function copiaTrasFallo(
  error: unknown,
  almacen: AlmacenLocal,
  cuenta: string,
  clienteId = cuenta,
): Promise<CopiaDeDieta | null> {
  if (
    error instanceof ErrorDeSesion ||
    error instanceof ErrorDePermiso ||
    (error instanceof ErrorDelServidor && error.codigo >= 400 && error.codigo < 500)
  )
    return null
  const copia = await leerCopia(almacen, cuenta).catch(() => null)
  return copia?.dieta && copia.dieta.clienteId !== clienteId ? null : copia
}
