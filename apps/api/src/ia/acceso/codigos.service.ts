import { createHash, randomBytes } from "node:crypto"

import type { Ia } from "@alpha-omega/shared"
import { Injectable } from "@nestjs/common"

const VIDA_MS = 60_000
/** Muy por encima de lo que piden dos personas; evita que la memoria crezca sin límite. */
const MAXIMO = 500

export type Permiso = {
  usuarioId: string
  /** El de cuando entró. Si cambia antes del canje, la contraseña es otra y el código no vale. */
  passwordHash: string
  ia: Ia
  clienteId: string
  vuelta: string
  /** `code_challenge` S256: solo quien empezó la conexión puede terminarla. */
  reto: string
}

/**
 * Códigos de un solo uso entre la página de acceso y el canje. En memoria, como los límites de
 * intentos: la API corre en una sola máquina y, si se reinicia en ese minuto, basta con repetir.
 */
@Injectable()
export class CodigosDeAcceso {
  private readonly pendientes = new Map<string, Permiso & { caduca: number }>()

  emitir(permiso: Permiso): string {
    const ahora = Date.now()
    for (const [clave, { caduca }] of this.pendientes)
      if (caduca <= ahora || this.pendientes.size >= MAXIMO) this.pendientes.delete(clave)
    const codigo = randomBytes(32).toString("base64url")
    this.pendientes.set(huella(codigo), { ...permiso, caduca: ahora + VIDA_MS })
    return codigo
  }

  /** Lo retira aunque luego no cuadre: un código que falla no se puede volver a probar. */
  usar(codigo: string): Permiso | null {
    const clave = huella(codigo)
    const permiso = this.pendientes.get(clave)
    this.pendientes.delete(clave)
    return permiso !== undefined && permiso.caduca > Date.now() ? permiso : null
  }
}

const huella = (texto: string): string => createHash("sha256").update(texto).digest("base64url")
