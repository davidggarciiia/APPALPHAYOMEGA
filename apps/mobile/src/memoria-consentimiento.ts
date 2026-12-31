import { z } from "zod"
import { VERSION_CONSENTIMIENTO } from "@alpha-omega/shared"

import type { MemoriaConsentimiento } from "./consentimiento"
import { almacenDispositivo } from "./entrenamiento/almacen-dispositivo"

const CLAVE = "consentimiento"
const RecuerdoSchema = z.strictObject({ version: z.string(), aceptadoEn: z.string().nullable() })

/** Se guarda cifrado con el resto de la cuenta. Una versión nueva del texto lo invalida. */
export function memoriaDeConsentimiento(cuenta: string): MemoriaConsentimiento {
  return {
    leer: async () => {
      const recuerdo = await almacenDispositivo.leer(cuenta, CLAVE, RecuerdoSchema)
      return recuerdo?.version === VERSION_CONSENTIMIENTO
        ? { aceptadoEn: recuerdo.aceptadoEn }
        : null
    },
    // Asíncronas a propósito: un fallo del almacén nunca debe parecer un fallo del servidor.
    guardar: async (aceptadoEn) =>
      almacenDispositivo.guardar(cuenta, CLAVE, { version: VERSION_CONSENTIMIENTO, aceptadoEn }),
    olvidar: async () => almacenDispositivo.borrar(cuenta, CLAVE),
  }
}
