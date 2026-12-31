import { CredencialesSchema, type Ia } from "@alpha-omega/shared"
import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpException,
  Ip,
  Post,
  Query,
  Res,
  UnauthorizedException,
} from "@nestjs/common"
import type { Response } from "express"
import { z } from "zod"

import { Publico } from "../../identity/publico.decorator.js"
import { direccionMcp, direccionPublica } from "../direccion-publica.js"
import { AccesoIaService, ALCANCE, RolSinIa, type TokensOauth } from "./acceso-ia.service.js"
import { clientePermite, iaDeVuelta, registrarCliente } from "./clientes-ia.js"
import { abrirSellado, sellar } from "./firmas.js"
import { paginaDeAcceso, paginaDeFallo, paginaDeVuelta, POLITICA_DE_LA_PAGINA } from "./pagina.js"

const MINUTOS_PARA_ENTRAR = 15

const ClienteIdSchema = z.string().min(1).max(4_000)

const RegistroSchema = z.object({
  redirect_uris: z.array(z.string().max(500)).min(1).max(5),
  client_name: z.string().max(200).optional(),
})

const VueltaSchema = z.object({
  client_id: ClienteIdSchema,
  redirect_uri: z.string().max(500),
  state: z.string().max(2_000).optional(),
})

const PeticionSchema = z.object({
  response_type: z.literal("code"),
  code_challenge: z.string().regex(/^[\w-]{43}$/),
  code_challenge_method: z.literal("S256"),
})

const SolicitudSchema = z.object({
  clienteId: z.string(),
  vuelta: z.string(),
  reto: z.string(),
  estado: z.string().optional(),
  hasta: z.number(),
})
type Solicitud = z.infer<typeof SolicitudSchema>

const EntradaSchema = z.object({
  solicitud: z.string().max(12_000),
  email: z.string().max(300),
  contrasena: z.string().max(300),
})

const CanjeSchema = z.discriminatedUnion("grant_type", [
  z.object({
    grant_type: z.literal("authorization_code"),
    client_id: ClienteIdSchema,
    code: z.string().max(200),
    code_verifier: z.string().regex(/^[\w.~-]{43,128}$/),
    redirect_uri: z.string().max(500),
    resource: z.string().max(500).optional(),
  }),
  z.object({
    grant_type: z.literal("refresh_token"),
    client_id: ClienteIdSchema,
    refresh_token: z.string().max(500),
    resource: z.string().max(500).optional(),
  }),
])

/**
 * Entrada de las IA a la cuenta (OAuth 2.1 con PKCE, SPEC-ia.md). La API es su propio servidor de
 * acceso: usa las mismas cuentas, el mismo límite de intentos y los mismos tokens rotatorios que
 * la app. Nada se escribe en la base hasta que alguien ha entrado y su IA termina el canje.
 */
@Publico()
@Controller()
export class OauthController {
  constructor(private readonly acceso: AccesoIaService) {}

  @Get([".well-known/oauth-protected-resource", ".well-known/oauth-protected-resource/mcp"])
  describirRecurso(): object {
    return {
      resource: direccionMcp(),
      authorization_servers: [direccionPublica()],
      scopes_supported: [ALCANCE],
      bearer_methods_supported: ["header"],
      resource_name: "Alpha & Omega Training",
    }
  }

  @Get(".well-known/oauth-authorization-server")
  describirAcceso(): object {
    const base = direccionPublica()
    return {
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      revocation_endpoint: `${base}/oauth/revoke`,
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
      scopes_supported: [ALCANCE],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    }
  }

  @Post("oauth/register")
  registrar(@Body() cuerpo: unknown): object {
    const datos = RegistroSchema.safeParse(cuerpo)
    if (!datos.success) throw falloOauth("invalid_client_metadata")
    const direcciones = datos.data.redirect_uris
    if (direcciones.some((direccion) => iaDeVuelta(direccion) === null))
      throw falloOauth("invalid_redirect_uri", "Esta IA no se puede conectar todavía.")
    return {
      client_id: registrarCliente(direcciones),
      client_id_issued_at: Math.floor(Date.now() / 1000),
      ...(datos.data.client_name !== undefined && { client_name: datos.data.client_name }),
      redirect_uris: direcciones,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: ALCANCE,
    }
  }

  @Get("oauth/authorize")
  pedirAcceso(@Query() consulta: unknown, @Res() respuesta: Response): void {
    const quien = VueltaSchema.safeParse(consulta)
    // Sin una dirección de confianza no se redirige: la página se queda aquí.
    if (!quien.success || !clientePermite(quien.data.client_id, quien.data.redirect_uri)) {
      mostrar(
        respuesta,
        400,
        paginaDeFallo(
          "Esta conexión no es válida",
          "Vuelve a tu IA y añade la conexión otra vez. Solo se admiten Claude y ChatGPT.",
        ),
      )
      return
    }
    const { client_id: clienteId, redirect_uri: vuelta, state: estado } = quien.data
    const peticion = PeticionSchema.safeParse(consulta)
    const recurso = z.object({ resource: z.string().optional() }).safeParse(consulta)
    const fallo = !peticion.success
      ? "invalid_request"
      : !recurso.success || !esNuestro(recurso.data.resource)
        ? "invalid_target"
        : null
    if (!peticion.success || fallo !== null) {
      respuesta.redirect(302, volver(vuelta, { error: fallo ?? "invalid_request", state: estado }))
      return
    }
    const solicitud: Solicitud = {
      clienteId,
      vuelta,
      reto: peticion.data.code_challenge,
      ...(estado !== undefined && { estado }),
      hasta: Date.now() + MINUTOS_PARA_ENTRAR * 60_000,
    }
    mostrar(respuesta, 200, this.pagina(solicitud))
  }

  @Post("oauth/authorize")
  async entrar(
    @Body() cuerpo: unknown,
    @Headers("sec-fetch-site") procedencia: string | undefined,
    @Ip() origen: string,
    @Res() respuesta: Response,
  ): Promise<void> {
    const entrada = EntradaSchema.safeParse(cuerpo)
    const abierta = entrada.success ? abrirSolicitud(entrada.data.solicitud) : null
    // La página solo se envía a sí misma: otra web no puede entrar en nombre de nadie.
    const ajena = procedencia !== undefined && procedencia !== "same-origin"
    if (!entrada.success || abierta === null || ajena) {
      mostrar(
        respuesta,
        400,
        paginaDeFallo(
          "La conexión ha caducado",
          "Vuelve a tu IA y pulsa otra vez en conectar. Tienes quince minutos para entrar.",
        ),
      )
      return
    }
    const { solicitud, ia } = abierta
    const repetir = (estado: number, fallo: string): void => {
      mostrar(respuesta, estado, this.pagina(solicitud, { email: entrada.data.email, fallo }))
    }
    const credenciales = CredencialesSchema.safeParse(entrada.data)
    if (!credenciales.success) {
      repetir(400, "Escribe tu correo y tu contraseña.")
      return
    }
    try {
      const codigo = await this.acceso.autorizar(credenciales.data, origen, { ...solicitud, ia })
      const vuelta = volver(solicitud.vuelta, { code: codigo, state: solicitud.estado })
      mostrar(respuesta, 200, paginaDeVuelta(ia, vuelta))
    } catch (error) {
      if (error instanceof RolSinIa)
        repetir(403, "Esta conexión es solo para el entrenador y el nutricionista.")
      else if (error instanceof UnauthorizedException)
        repetir(401, "El correo o la contraseña no son correctos.")
      else if (error instanceof HttpException && error.getStatus() === 429)
        repetir(429, "Demasiados intentos. Espera un poco antes de volver a probar.")
      else throw error
    }
  }

  @Post("oauth/token")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async canjear(@Body() cuerpo: unknown): Promise<TokensOauth> {
    const datos = CanjeSchema.safeParse(cuerpo)
    if (!datos.success) {
      const tipo = z.object({ grant_type: z.string() }).safeParse(cuerpo)
      const conocido =
        !tipo.success || ["authorization_code", "refresh_token"].includes(tipo.data.grant_type)
      throw falloOauth(conocido ? "invalid_request" : "unsupported_grant_type")
    }
    if (!esNuestro(datos.data.resource)) throw falloOauth("invalid_target")
    const tokens =
      datos.data.grant_type === "authorization_code"
        ? await this.acceso.canjearCodigo({
            codigo: datos.data.code,
            verificador: datos.data.code_verifier,
            clienteId: datos.data.client_id,
            vuelta: datos.data.redirect_uri,
          })
        : await this.acceso.renovar(datos.data.refresh_token, datos.data.client_id)
    if (tokens === null)
      throw falloOauth("invalid_grant", "La conexión ya no vale. Conéctala otra vez.")
    return tokens
  }

  @Post("oauth/revoke")
  @HttpCode(200)
  async revocar(@Body() cuerpo: unknown): Promise<void> {
    const datos = z.object({ token: z.string().max(2_000) }).safeParse(cuerpo)
    if (!datos.success) throw falloOauth("invalid_request")
    await this.acceso.revocar(datos.data.token)
  }

  private pagina(solicitud: Solicitud, repetida: { email?: string; fallo?: string } = {}): string {
    return paginaDeAcceso({
      ia: iaDeVuelta(solicitud.vuelta) ?? "local",
      solicitud: sellar("solicitud", solicitud),
      cancelar: volver(solicitud.vuelta, { error: "access_denied", state: solicitud.estado }),
      destino: new URL(solicitud.vuelta).host,
      ...repetida,
    })
  }
}

function abrirSolicitud(sellada: string): { solicitud: Solicitud; ia: Ia } | null {
  const datos = SolicitudSchema.safeParse(abrirSellado("solicitud", sellada))
  if (!datos.success || datos.data.hasta < Date.now()) return null
  const ia = iaDeVuelta(datos.data.vuelta)
  return ia === null ? null : { solicitud: datos.data, ia }
}

function mostrar(respuesta: Response, estado: number, html: string): void {
  respuesta
    .status(estado)
    .setHeader("Content-Security-Policy", POLITICA_DE_LA_PAGINA)
    .type("html")
    .send(html)
}

/** `iss` deja a la IA comprobar que la respuesta viene de aquí (RFC 9207). */
function volver(vuelta: string, datos: Record<string, string | undefined>): string {
  const url = new URL(vuelta)
  for (const [clave, valor] of Object.entries({ ...datos, iss: direccionPublica() }))
    if (valor !== undefined) url.searchParams.set(clave, valor)
  return url.href
}

/** Las IA dicen para quién piden el acceso; las antiguas, no. La barra final no importa. */
const esNuestro = (recurso: string | undefined): boolean =>
  recurso === undefined || recurso.replace(/\/$/, "") === direccionMcp()

const falloOauth = (error: string, descripcion?: string): HttpException =>
  new HttpException(
    { error, ...(descripcion !== undefined && { error_description: descripcion }) },
    400,
  )
