import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from "@nestjs/common"
import {
  ContenidoDriveSchema,
  ImportarDriveSchema,
  type ImportarDrive,
  type ExpedienteDrive,
  type ResultadoDriveSchema,
} from "@alpha-omega/shared"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { ZodPipe } from "../comun/zod.pipe.js"
import { PrismaService } from "../prisma/prisma.service.js"
import type { PeticionAutenticada } from "./peticion.js"
import { Roles } from "./roles.decorator.js"

function autor(p: PeticionAutenticada) {
  if (!p.usuario) throw new UnauthorizedException()
  return p.usuario.sub
}
function clave(p: { nombre: string; apellidos?: string | null }) {
  return [p.nombre, p.apellidos]
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
}
const incluir = { cliente: { select: { estado: true } } } as const
function presentar(
  f: Prisma.ExpedienteDriveGetPayload<{ include: typeof incluir }>,
): ExpedienteDrive {
  return {
    ...ContenidoDriveSchema.parse(f.contenido),
    id: f.id,
    cliente_id: f.clienteId,
    estado: f.cliente?.estado ?? "falta_correo",
  }
}

@Controller("migraciones-drive")
@Roles("entrenador")
export class DriveController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  async listar(@Req() p: PeticionAutenticada): Promise<ExpedienteDrive[]> {
    const filas = await this.prisma.expedienteDrive.findMany({
      where: { autorId: autor(p) },
      include: incluir,
      orderBy: { actualizadoEn: "desc" },
    })
    return filas.map(presentar)
  }
  @Get(":id")
  async leer(
    @Req() p: PeticionAutenticada,
    @Param("id", new ZodPipe(z.uuid())) id: string,
  ): Promise<ExpedienteDrive> {
    const fila = await this.prisma.expedienteDrive.findFirst({
      where: { autorId: autor(p), id },
      include: incluir,
    })
    if (!fila) throw new NotFoundException()
    return presentar(fila)
  }
  @Post()
  async importar(
    @Req() p: PeticionAutenticada,
    @Body(new ZodPipe(ImportarDriveSchema)) datos: ImportarDrive,
  ): Promise<z.infer<typeof ResultadoDriveSchema>> {
    const autorId = autor(p)
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const { correo, solo_comprobar, ...contenido } = datos
          const archivos = datos.documentos.map((d) => d.id)
          const llave = clave(datos)
          const filas = await tx.expedienteDrive.findMany({
            where: { autorId, OR: [{ clave: llave }, { archivos: { hasSome: archivos } }] },
            include: incluir,
          })
          const anterior = filas[0]
          if (
            filas.length > 1 ||
            (anterior &&
              (anterior.clave !== llave || !anterior.archivos.some((id) => archivos.includes(id))))
          )
            throw new ConflictException(
              "Hay otra persona o un expediente sin documentos comunes. Revisa las fuentes.",
            )
          const previo = anterior && ContenidoDriveSchema.parse(anterior.contenido)
          if (previo) {
            if (anterior.archivos.some((id) => !archivos.includes(id)))
              throw new ConflictException(
                "Incluye también los documentos anteriores para no perderlos.",
              )
            contenido.sesiones ??= previo.sesiones
            contenido.revisar ??= previo.revisar
          }
          const cartera = await tx.usuario.findMany({
            select: {
              id: true,
              nombre: true,
              apellidos: true,
              email: true,
              rol: true,
              estado: true,
            },
          })
          const candidatos = cartera.filter((u) => clave(u) === llave)
          const titular = cartera.find((u) => u.email === correo)
          let cuenta = anterior?.clienteId
            ? cartera.find((u) => u.id === anterior.clienteId)
            : titular
          if (
            cuenta &&
            (cuenta.rol !== "cliente" ||
              clave(cuenta) !== llave ||
              (correo && cuenta.email !== correo))
          )
            throw new ConflictException("El correo o el nombre no corresponde a esta ficha.")
          if (!cuenta && candidatos.length)
            throw new ConflictException(
              "Ya hay una cuenta con ese nombre. Confirma su correo antes de vincularla.",
            )
          if (cuenta?.estado === "desactivado")
            throw new ConflictException("La cuenta está de baja.")
          const crear = !cuenta && !!correo
          const resultado: Pick<
            z.infer<typeof ResultadoDriveSchema>,
            "estado" | "sesiones" | "documentos"
          > = {
            documentos: archivos.length,
            sesiones: contenido.sesiones?.length ?? 0,
            estado: cuenta?.estado ?? (correo ? "pendiente" : "falta_correo"),
          }
          if (solo_comprobar)
            return {
              ...resultado,
              id: anterior?.id ?? null,
              cliente_id: cuenta?.id ?? null,
              simulacion: true,
              cuenta_creada: false,
            }
          // Alta en la misma transacción que el expediente. El envío se solicita aparte desde la cartera.
          if (!cuenta && correo)
            cuenta = await tx.usuario.create({
              data: {
                nombre: datos.nombre,
                apellidos: datos.apellidos ?? null,
                email: correo,
                rol: "cliente",
                estado: "pendiente",
              },
            })
          const data = { archivos, contenido, clienteId: cuenta?.id ?? null }
          const ficha = anterior
            ? await tx.expedienteDrive.update({ where: { id: anterior.id }, data })
            : await tx.expedienteDrive.create({ data: { ...data, autorId, clave: llave } })
          return {
            ...resultado,
            id: ficha.id,
            cliente_id: ficha.clienteId,
            simulacion: false,
            cuenta_creada: crear,
          }
        },
        { isolationLevel: "Serializable" },
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code)
      )
        throw new ConflictException("La cartera ha cambiado. Consulta la ficha antes de repetir.")
      throw error
    }
  }
}
