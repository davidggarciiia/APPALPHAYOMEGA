import { createHash } from "node:crypto"

import type { Credenciales, Ia } from "@alpha-omega/shared"
import { Injectable, Logger, UnauthorizedException } from "@nestjs/common"
import { JwtService } from "@nestjs/jwt"

import { AuthService } from "../../identity/auth.service.js"
import { ContenidoDelTokenSchema, type ContenidoDelToken } from "../../identity/peticion.js"
import {
  TokensRefrescoService,
  type SesionEmitida,
} from "../../identity/tokens-refresco.service.js"
import { PrismaService } from "../../prisma/prisma.service.js"
import { direccionMcp, direccionPublica } from "../direccion-publica.js"
import type { ContextoIa } from "../herramienta.js"
import { iasDeCliente } from "./clientes-ia.js"
import { CodigosDeAcceso } from "./codigos.service.js"
import { claveDe } from "./firmas.js"

const ACCESO_SEGUNDOS = 900
/** Para las llamadas que hace una herramienta; cubre la más larga que admite Claude (240 s). */
const INTERNO_SEGUNDOS = 300

type RolConIa = ContextoIa["usuario"]["rol"]

export type TokensOauth = {
  access_token: string
  token_type: "Bearer"
  expires_in: number
  refresh_token: string
  scope: string
}

export type PersonaConectada = {
  usuario: ContextoIa["usuario"]
  /** Token normal de la API. No sale de este proceso: la IA nunca lo ve. */
  tokenInterno: string
  caduca: number
}

/** La cuenta existe y la contraseña es buena, pero su rol no usa esta conexión. */
export class RolSinIa extends Error {}

const puedeConectar = (rol: string): rol is RolConIa =>
  rol === "entrenador" || rol === "nutricionista"

@Injectable()
export class AccesoIaService {
  private readonly registro = new Logger(AccesoIaService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly jwt: JwtService,
    private readonly refrescos: TokensRefrescoService,
    private readonly codigos: CodigosDeAcceso,
  ) {}

  /** Comprueba quién es y devuelve el código de un solo uso que se lleva su IA. */
  async autorizar(
    credenciales: Credenciales,
    origen: string,
    solicitud: { clienteId: string; vuelta: string; reto: string; ia: Ia },
  ): Promise<string> {
    const usuario = await this.auth.comprobarCredenciales(credenciales, origen)
    if (!puedeConectar(usuario.rol) || usuario.passwordHash === null) throw new RolSinIa()
    return this.codigos.emitir({
      ...solicitud,
      usuarioId: usuario.id,
      passwordHash: usuario.passwordHash,
    })
  }

  async canjearCodigo(datos: {
    codigo: string
    verificador: string
    clienteId: string
    vuelta: string
  }): Promise<TokensOauth | null> {
    const permiso = this.codigos.usar(datos.codigo)
    if (
      permiso === null ||
      permiso.clienteId !== datos.clienteId ||
      permiso.vuelta !== datos.vuelta ||
      permiso.reto !== createHash("sha256").update(datos.verificador).digest("base64url")
    )
      return null
    const abierta = await this.prisma.$transaction(async (tx) => {
      // El candado de siempre: cambiar la contraseña o dar de baja no se cruza con abrir sesión.
      await tx.usuario.updateMany({
        where: { id: permiso.usuarioId },
        data: { actualizadoEn: new Date() },
      })
      const usuario = await tx.usuario.findUnique({ where: { id: permiso.usuarioId } })
      if (
        usuario === null ||
        usuario.estado !== "activo" ||
        !puedeConectar(usuario.rol) ||
        usuario.passwordHash !== permiso.passwordHash
      )
        return null
      return { usuario, sesion: await this.refrescos.emitir(usuario.id, tx, permiso.ia) }
    })
    if (abierta === null) return null
    this.registro.log(`IA conectada (${permiso.ia}) por ${abierta.usuario.rol}`)
    return this.componer(abierta.usuario, abierta.sesion)
  }

  async renovar(token: string, clienteId: string): Promise<TokensOauth | null> {
    let canje: Awaited<ReturnType<TokensRefrescoService["canjear"]>>
    try {
      canje = await this.refrescos.canjear(token, iasDeCliente(clienteId))
    } catch (error) {
      if (error instanceof UnauthorizedException) return null
      throw error
    }
    const usuario = await this.prisma.usuario.findUnique({ where: { id: canje.usuarioId } })
    if (usuario === null || usuario.estado !== "activo" || !puedeConectar(usuario.rol)) {
      await this.refrescos.revocarTodosDe(canje.usuarioId)
      return null
    }
    return this.componer(usuario, canje.nuevo)
  }

  /** Un token que no existe se da por revocado, como pide el estándar (RFC 7009). */
  async revocar(token: string): Promise<void> {
    try {
      await this.refrescos.revocar(token)
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error
    }
  }

  /** Nulo si el acceso no es de una IA, ha caducado o se ha desconectado. */
  async identificar(token: string): Promise<PersonaConectada | null> {
    let firmado: ContenidoDelToken & { exp: number }
    try {
      const datos = await this.jwt.verifyAsync<{ exp: number }>(token, {
        secret: claveDe("acceso"),
        algorithms: ["HS256"],
        audience: direccionMcp(),
        issuer: direccionPublica(),
      })
      firmado = { ...ContenidoDelTokenSchema.parse(datos), exp: datos.exp }
    } catch {
      return null
    }
    if (!(await this.refrescos.sesionSigueViva(firmado.sid))) return null
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: firmado.sub },
      select: { id: true, rol: true, estado: true },
    })
    if (usuario === null || usuario.estado !== "activo" || !puedeConectar(usuario.rol)) return null
    const contenido: ContenidoDelToken = { sub: usuario.id, rol: usuario.rol, sid: firmado.sid }
    return {
      usuario: { id: usuario.id, rol: usuario.rol },
      tokenInterno: await this.jwt.signAsync(contenido, { expiresIn: INTERNO_SEGUNDOS }),
      caduca: firmado.exp,
    }
  }

  private async componer(
    usuario: { id: string; rol: ContenidoDelToken["rol"] },
    sesion: SesionEmitida,
  ): Promise<TokensOauth> {
    const contenido: ContenidoDelToken = { sub: usuario.id, rol: usuario.rol, sid: sesion.id }
    return {
      access_token: await this.jwt.signAsync(contenido, {
        secret: claveDe("acceso"),
        audience: direccionMcp(),
        issuer: direccionPublica(),
        expiresIn: ACCESO_SEGUNDOS,
      }),
      token_type: "Bearer",
      expires_in: ACCESO_SEGUNDOS,
      refresh_token: sesion.token,
      scope: ALCANCE,
    }
  }
}

/** Uno solo: lo que puede hacer cada persona ya lo decide su rol en la API. */
export const ALCANCE = "gestionar"
