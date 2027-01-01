import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto"

import { BadRequestException, Injectable, Logger } from "@nestjs/common"
import type { Prisma } from "@prisma/client"

import { ServicioDeCorreo } from "../correo/correo.service.js"
import { PrismaService } from "../prisma/prisma.service.js"

import { cifrarContrasena } from "./contrasenas.js"
import { enlaceDeCuenta } from "./enlaces-cuenta.js"

const DIAS_DE_VALIDEZ = 7
const BYTES_DE_SECRETO = 32

function prepararEnlace() {
  const id = randomUUID()
  const secreto = randomBytes(BYTES_DE_SECRETO).toString("base64url")
  return {
    enlace: enlaceDeCuenta("activacion", `${id}.${secreto}`),
    token: { id, hash: hashDe(secreto) },
  }
}

/**
 * Enlaces de activacion: el puente entre un perfil que existe y una persona que
 * puede entrar.
 *
 * El entrenador crea el perfil y este servicio manda el enlace con el que su
 * titular fija la contrasena. Mismo patron que el token de refresco: en la base
 * solo vive el hash, y lo que viaja por correo es `<id>.<secreto>`.
 *
 * Caduca a los siete dias y solo sirve una vez, porque un correo se queda en
 * servidores ajenos y en la papelera durante anos.
 */
@Injectable()
export class ActivacionService {
  private readonly registro = new Logger(ActivacionService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly correo: ServicioDeCorreo,
  ) {}

  /**
   * El enlace nuevo solo se puede canjear cuando el proveedor acepta el correo.
   * Si falla o agota el plazo, no hay que resucitar ningún enlace anterior.
   * La espera de red tampoco retiene una conexión ni bloquea la cuenta.
   */
  async enviarEnlace(usuarioId: string, correoEsperado?: string): Promise<boolean> {
    const { enlace, token } = prepararEnlace()
    // xmin identifica la versión de la fila en PostgreSQL. Dos escrituras en el
    // mismo milisegundo pueden compartir actualizadoEn, incluso una baja y un alta.
    const [usuario] = await this.prisma.$queryRaw<
      { nombre: string; email: string; version: string }[]
    >`
      SELECT nombre, email, xmin::text AS version FROM usuarios
      WHERE id = ${usuarioId} AND estado = 'pendiente' AND "passwordHash" IS NULL
    `
    if (!usuario || (correoEsperado !== undefined && usuario.email !== correoEsperado)) {
      throw new BadRequestException("Comprueba el estado y el correo de la ficha")
    }

    try {
      await this.correo.enviar(mensajeDeActivacion(usuario.email, usuario.nombre, enlace))
    } catch {
      this.registro.error(`No se pudo enviar la activación del usuario ${usuarioId}`)
      return false
    }

    const publicado = await this.prisma.$transaction(async (tx) => {
      // Si mientras tanto cambió la ficha, se consumió el enlace o se emitió
      // otro, este correo tardío no puede sustituir la decisión más reciente.
      const pendientes = await tx.$executeRaw`
        UPDATE usuarios SET "actualizadoEn" = ${new Date()}
        WHERE id = ${usuarioId} AND estado = 'pendiente' AND "passwordHash" IS NULL
          AND email = ${usuario.email} AND xmin::text = ${usuario.version}
      `
      if (pendientes !== 1) return false
      await this.sustituirEnlace(tx, usuarioId, token)
      return true
    })
    if (publicado) this.registro.log(`Enlace de activación enviado para el usuario ${usuarioId}`)
    else this.registro.warn(`Activación descartada por cambio en la cuenta ${usuarioId}`)
    return publicado
  }

  async prepararWhatsApp(usuarioId: string, correoEsperado?: string): Promise<{ enlace: string }> {
    const { enlace, token } = prepararEnlace()
    if (!enlace.startsWith("https://")) {
      throw new BadRequestException("La activación por WhatsApp requiere un enlace HTTPS")
    }
    await this.prisma.$transaction(async (tx) => {
      // Mismo orden de bloqueo que activar, corregir correo y dar de baja:
      // primero el usuario, despues sus enlaces. Ningun reenvio puede dejar un
      // enlace vivo emitido entre la comprobacion de estado y la baja.
      const pendiente = await tx.usuario.updateMany({
        where: {
          id: usuarioId,
          estado: "pendiente",
          rol: "cliente",
          passwordHash: null,
          ...(correoEsperado !== undefined && { email: correoEsperado }),
        },
        data: { actualizadoEn: new Date() },
      })
      if (pendiente.count !== 1) {
        throw new BadRequestException("Comprueba el estado y el correo del cliente")
      }
      await this.sustituirEnlace(tx, usuarioId, token)
    })
    return { enlace }
  }

  private async sustituirEnlace(
    tx: Prisma.TransactionClient,
    usuarioId: string,
    token: { id: string; hash: string },
  ): Promise<void> {
    await tx.tokenActivacion.updateMany({
      where: { usuarioId, usadoEn: null },
      data: { usadoEn: new Date() },
    })
    await tx.tokenActivacion.create({
      data: {
        ...token,
        usuarioId,
        expiraEn: new Date(Date.now() + DIAS_DE_VALIDEZ * 24 * 60 * 60 * 1000),
      },
    })
  }

  /**
   * Canjea el enlace por una contrasena y activa la cuenta.
   *
   * Las tres escrituras van en una transaccion. Sin ella, un fallo a mitad
   * dejaria la contrasena puesta con la cuenta todavia pendiente, o el token
   * gastado sin contrasena: en los dos casos alguien se queda fuera de su propia
   * cuenta con el unico enlace que tenia ya consumido.
   */
  async activar(token: string, contrasena: string): Promise<void> {
    const fila = await this.buscarValido(token)
    const passwordHash = await cifrarContrasena(contrasena)

    await this.prisma.$transaction(async (tx) => {
      // El usuario va primero para serializar el canje con baja y correccion
      // de correo. Si el enlace falla despues, la transaccion deshace el cambio.
      const activado = await tx.usuario.updateMany({
        where: { id: fila.usuarioId, estado: "pendiente", passwordHash: null },
        data: { passwordHash, estado: "activo" },
      })
      if (activado.count !== 1) {
        throw new BadRequestException("Este enlace ya no es valido")
      }

      const { count } = await tx.tokenActivacion.updateMany({
        where: { id: fila.id, usadoEn: null, expiraEn: { gt: new Date() } },
        data: { usadoEn: new Date() },
      })

      // Escritura condicional: si dos peticiones llegan a la vez con el mismo
      // enlace, la base arbitra y solo una lo consume.
      if (count !== 1) {
        throw new BadRequestException("Este enlace ya no es valido")
      }
    })

    this.registro.log(`Cuenta activada: usuario ${fila.usuarioId}`)
  }

  private async buscarValido(token: string): Promise<{ id: string; usuarioId: string }> {
    const separador = token.indexOf(".")
    if (separador === -1) {
      throw new BadRequestException("Este enlace ya no es valido")
    }

    const id = token.slice(0, separador)
    const secreto = token.slice(separador + 1)

    const fila = await this.prisma.tokenActivacion.findUnique({ where: { id } })

    // Inexistente, usado, caducado o con el secreto equivocado dan el mismo
    // error. Distinguirlos diria a un atacante si un identificador existe.
    if (
      fila === null ||
      fila.usadoEn !== null ||
      fila.expiraEn.getTime() <= Date.now() ||
      !coincideElHash(fila.hash, secreto)
    ) {
      throw new BadRequestException("Este enlace ya no es valido")
    }

    return { id: fila.id, usuarioId: fila.usuarioId }
  }
}

function mensajeDeActivacion(
  para: string,
  nombre: string,
  enlace: string,
): { para: string; asunto: string; html: string; texto: string } {
  return {
    para,
    asunto: "Activa tu cuenta de Alpha & Omega Training",
    html: `<div style="font-family:system-ui,sans-serif;background:#0A0A0A;color:#F5F5F0;padding:32px">
  <p style="color:#C9A227;letter-spacing:4px;font-weight:700;margin:0">ALPHA &amp; OMEGA</p>
  <p style="color:#8A8A85;letter-spacing:8px;font-size:11px;margin:4px 0 24px">TRAINING</p>
  <p>Hola ${escapar(nombre)},</p>
  <p>Tu entrenador te ha creado una cuenta. Elige tu contrase&ntilde;a para empezar:</p>
  <p style="margin:24px 0"><a href="${enlace}" style="background:#C9A227;color:#0A0A0A;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;letter-spacing:2px">ACTIVAR MI CUENTA</a></p>
  <p style="color:#8A8A85;font-size:13px">El enlace caduca en 7 d&iacute;as y solo sirve una vez. Si no esperabas este correo, ign&oacute;ralo.</p>
</div>`,
    texto: `Hola ${nombre},\n\nTu entrenador te ha creado una cuenta en Alpha & Omega Training. Elige tu contrasena aqui:\n\n${enlace}\n\nEl enlace caduca en 7 dias y solo sirve una vez. Si no esperabas este correo, ignoralo.`,
  }
}

/**
 * El nombre lo escribe el entrenador, asi que es texto de fuera y no puede
 * incrustarse en HTML tal cual: unas comillas bien puestas cambiarian la
 * estructura del correo.
 */
function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function hashDe(secreto: string): string {
  return createHash("sha256").update(secreto).digest("hex")
}

function coincideElHash(guardado: string, secreto: string): boolean {
  const calculado = Buffer.from(hashDe(secreto), "hex")
  const esperado = Buffer.from(guardado, "hex")

  if (calculado.length !== esperado.length) {
    return false
  }

  return timingSafeEqual(calculado, esperado)
}
