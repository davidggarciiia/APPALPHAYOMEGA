import { randomUUID } from "node:crypto"

import type { EnlaceTemporal, Rol } from "@alpha-omega/shared"
import { JwtService } from "@nestjs/jwt"
import type { NestExpressApplication } from "@nestjs/platform-express"

import type { ContenidoDelToken } from "../identity/peticion.js"
import { TokensRefrescoService } from "../identity/tokens-refresco.service.js"

export type Cuenta = { id: string; rol: Rol; token: string }

type Metodo = "GET" | "POST" | "PUT" | "PATCH"

/** Lo que dijo la API, nunca lo que se le envió: puede llevar la contraseña. */
function textoDeError(texto: string): string {
  try {
    const { message, codigo } = JSON.parse(texto) as { message?: unknown; codigo?: unknown }
    return [codigo, ...(Array.isArray(message) ? message : [message])].filter(Boolean).join("; ")
  } catch {
    return texto
  }
}

/**
 * Cliente HTTP mínimo contra la API arrancada en el propio proceso. Todo lo
 * que la API permite se escribe por aquí, con sus validaciones y sus permisos,
 * igual que lo haría la app.
 *
 * Actúa en nombre de cada cuenta sin iniciar sesión: el entrenador es el real, su contraseña no
 * se conoce y no se le abre ninguna sesión. Los permisos llevan un identificador de sesión que
 * solo reconoce este proceso; la API desplegada los rechaza.
 */
export class ApiDemo {
  private readonly sesion = randomUUID()
  private readonly jwt: JwtService

  constructor(
    app: NestExpressApplication,
    private readonly base: string,
  ) {
    this.jwt = app.get(JwtService)
    const refrescos = app.get(TokensRefrescoService)
    const sigueViva = refrescos.sesionSigueViva.bind(refrescos)
    refrescos.sesionSigueViva = async (id) => id === this.sesion || sigueViva(id)
  }

  async actuarComo(id: string, rol: Rol): Promise<Cuenta> {
    const contenido: ContenidoDelToken = { sub: id, rol, sid: this.sesion }
    return { id, rol, token: await this.jwt.signAsync(contenido, { expiresIn: "6h" }) }
  }

  async pedir<T>(
    cuenta: Cuenta | null,
    metodo: Metodo,
    ruta: string,
    cuerpo?: unknown,
  ): Promise<T> {
    const respuesta = await fetch(`${this.base}${ruta}`, {
      method: metodo,
      headers: {
        ...(cuenta && { Authorization: `Bearer ${cuenta.token}` }),
        ...(cuerpo !== undefined && { "Content-Type": "application/json" }),
      },
      ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
    })
    const texto = await respuesta.text()
    if (!respuesta.ok)
      throw new Error(`${metodo} ${ruta} → ${respuesta.status}: ${textoDeError(texto)}`)
    return (texto === "" ? null : JSON.parse(texto)) as T
  }

  /** Sube el archivo al enlace temporal, como hace el móvil. */
  async subirArchivo(enlace: EnlaceTemporal, datos: Buffer): Promise<void> {
    const url = new URL(enlace.url)
    // El almacén local lo sirve la propia API, que aquí escucha en otro puerto.
    const destino = url.pathname.startsWith("/medios/almacen-local/")
      ? `${this.base}${url.pathname}${url.search}`
      : url
    const respuesta = await fetch(destino, {
      method: enlace.metodo,
      headers: enlace.cabeceras,
      body: new Uint8Array(datos),
    })
    if (!respuesta.ok)
      throw new Error(`El almacén de fotos ha respondido ${respuesta.status} al subir una foto`)
  }
}
