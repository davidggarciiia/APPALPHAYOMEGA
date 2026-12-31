import { createMcpHandler } from "@modelcontextprotocol/server"
import { toNodeHandler } from "@modelcontextprotocol/node"
import { All, Controller, Logger, Req, Res } from "@nestjs/common"
import type { Request, Response } from "express"

import { Publico } from "../identity/publico.decorator.js"
import { AccesoIaService, type PersonaConectada } from "./acceso/acceso-ia.service.js"
import { crearContextoIa } from "./contexto-ia.js"
import { direccionPublica } from "./direccion-publica.js"
import { crearServidorMcp } from "./servidor-mcp.js"

/** Webs que pueden llamar desde un navegador. Los servidores de las IA no envían `Origin`. */
const ORIGENES = ["claude.ai", "claude.com", "chatgpt.com", "localhost", "127.0.0.1"]

/**
 * El servidor MCP. Público para el guard porque se identifica con su propio token, que aquí se
 * comprueba; el de la app no vale. No guarda estado entre peticiones.
 */
@Publico()
@Controller("mcp")
export class McpController {
  private readonly registro = new Logger("Mcp")
  private readonly atender = toNodeHandler(
    createMcpHandler(
      ({ authInfo }) => {
        const { base, persona } = authInfo?.extra as { base: string; persona: PersonaConectada }
        return crearServidorMcp(crearContextoIa(base, persona.tokenInterno, persona.usuario))
      },
      {
        responseMode: "json",
        onerror: (error) => this.registro.warn(error.message),
        // Solo avisa de que en JSON no hay avisos a mitad de una llamada, y aquí no se usan.
        logger: { ...console, warn: () => undefined },
      },
    ),
  )

  constructor(private readonly acceso: AccesoIaService) {}

  @All()
  async responder(@Req() peticion: Request, @Res() respuesta: Response): Promise<void> {
    const { origin: origen, authorization: cabecera } = peticion.headers
    if (origen !== undefined && !admitido(origen)) {
      respuesta.status(403).json({ mensaje: "Origen no permitido" })
      return
    }
    const token = /^Bearer (\S+)$/i.exec(cabecera ?? "")?.[1]
    const persona = token === undefined ? null : await this.acceso.identificar(token)
    if (persona === null) {
      const ficha = `${direccionPublica()}/.well-known/oauth-protected-resource/mcp`
      respuesta
        .status(401)
        .setHeader(
          "WWW-Authenticate",
          `Bearer resource_metadata="${ficha}"${token === undefined ? "" : ', error="invalid_token"'}`,
        )
        .json({ mensaje: "Falta conectar tu cuenta" })
      return
    }
    // Sin `no-transform`, la compresión retiene la respuesta en trozos de los clientes antiguos.
    respuesta.setHeader("Cache-Control", "no-store, no-transform")
    const base = `http://127.0.0.1:${String(peticion.socket.localPort)}`
    await this.atender(
      Object.assign(peticion, {
        auth: {
          token: "",
          clientId: "",
          scopes: [],
          expiresAt: persona.caduca,
          extra: { base, persona },
        },
      }),
      respuesta,
      peticion.body as unknown,
    )
  }
}

function admitido(origen: string): boolean {
  try {
    const { hostname } = new URL(origen)
    return ORIGENES.includes(hostname) || hostname === new URL(direccionPublica()).hostname
  } catch {
    return false
  }
}
