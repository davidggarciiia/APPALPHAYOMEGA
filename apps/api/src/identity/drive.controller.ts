import {
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from "@nestjs/common"
import {
  ContenidoDriveSchema,
  ImportarDriveSchema,
  nombreDrive as titular,
  type ResumenDrive,
  VincularDriveSchema,
  type ImportarDrive,
  type VincularDrive,
  type DetalleDrive,
  type ExpedienteDrive,
  type ResultadoDriveSchema,
} from "@alpha-omega/shared"
import { Prisma } from "@prisma/client"
import { isDeepStrictEqual } from "node:util"
import { z } from "zod"
import { ZodPipe } from "../comun/zod.pipe.js"
import { PrismaService } from "../prisma/prisma.service.js"
import type { PeticionAutenticada } from "./peticion.js"
import { Roles } from "./roles.decorator.js"

function autor(p: PeticionAutenticada) {
  if (!p.usuario) throw new UnauthorizedException()
  return p.usuario.sub
}
type Nombre = { nombre: string; apellidos?: string | null }
// Mantener la clave de los expedientes existentes. Al identificar al titular sí distinguimos ñ y n.
const clave = (p: Nombre) => titular(p).normalize("NFD").replace(/\p{M}/gu, "")
const incluir = { cliente: { select: { estado: true } } } as const
const completo = {
  ...incluir,
  plantillas: {
    select: {
      rutinaId: true,
      revision: true,
      rutina: { select: { nombre: true, revision: true } },
    },
    orderBy: { rutina: { nombre: "asc" } },
  },
} as const
type Fila = Prisma.ExpedienteDriveGetPayload<{ include: typeof completo }>
type Resultado = z.infer<typeof ResultadoDriveSchema>
type Fuentes = z.infer<typeof ContenidoDriveSchema>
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
function detalle(f: Fila): DetalleDrive {
  const expediente = presentar(f)
  return {
    expediente,
    vinculos: {
      expediente_id: f.id,
      cliente_id: f.clienteId,
      estado: expediente.estado,
      revision: f.revision,
      plantillas: f.plantillas.map((p) => ({
        rutina_id: p.rutinaId,
        nombre: p.rutina.nombre,
        revision: p.revision,
        revision_actual: p.rutina.revision,
      })),
    },
  }
}
function conflicto(
  message: string,
  codigo: "estado_incompatible" | "revision_obsoleta" | "nombre_duplicado" = "estado_incompatible",
) {
  return new ConflictException({ statusCode: 409, codigo, message })
}
const revisa = () =>
  conflicto("La ficha ha cambiado. Actualiza el expediente antes de repetir.", "revision_obsoleta")
const noDisponible = () => new NotFoundException("No se encontró el expediente.")
const distinto = () =>
  conflicto("El nombre, las fuentes o la cuenta no corresponden a la misma persona.")
const idValido = new ZodPipe(z.uuid())

function unir(anterior: Fuentes, nuevo: Fuentes): Fuentes {
  const documentos = new Map(anterior.documentos.map((d) => [d.id, d]))
  for (const d of nuevo.documentos) documentos.set(d.id, d)
  const contenido = ContenidoDriveSchema.safeParse({
    ...anterior,
    ...nuevo,
    documentos: [...documentos.values()],
    sesiones: nuevo.sesiones ?? anterior.sesiones,
    revisar: nuevo.revisar ?? anterior.revisar,
  })
  if (!contenido.success)
    throw conflicto("La ficha completa supera el límite. No se ha eliminado ningún documento.")
  return contenido.data
}

async function resolverCuenta(
  tx: Prisma.TransactionClient,
  autorId: string,
  f: Fila | undefined,
  datos: VincularDrive | ImportarDrive,
  persona: Nombre,
) {
  const { correo, cliente_id } = datos
  if (f?.clienteId && cliente_id && f.clienteId !== cliente_id) throw distinto()
  const id = f?.clienteId ?? cliente_id
  const cuenta =
    id || correo
      ? await tx.usuario.findUnique({
          where: id ? { id } : { email: correo! },
          select: { id: true, nombre: true, apellidos: true, email: true, rol: true, estado: true },
        })
      : null
  if (!cuenta && id) throw distinto()
  if (cuenta) {
    if (
      cuenta.rol !== "cliente" ||
      titular(cuenta) !== titular(persona) ||
      (correo && cuenta.email !== correo)
    )
      throw distinto()
    if (cuenta.estado === "desactivado") throw conflicto("La cuenta está de baja.")
    if (
      !f?.clienteId &&
      (await tx.expedienteDrive.findFirst({
        where: { autorId, clienteId: cuenta.id },
        select: { id: true },
      }))
    )
      throw distinto()
  } else if (correo) {
    // Solo un alta nueva necesita detectar homónimos. Los reintentos resuelven por ID.
    const cartera = await tx.usuario.findMany({ select: { nombre: true, apellidos: true } })
    if (cartera.some((c) => clave(c) === clave(persona)))
      throw conflicto(
        "Ya hay una cuenta con ese nombre. Comprueba el titular antes de vincularla.",
        "nombre_duplicado",
      )
  }
  return cuenta
}

async function resolverPlantillas(
  tx: Prisma.TransactionClient,
  autorId: string,
  anterior: Fila | undefined,
  datos: VincularDrive | ImportarDrive,
) {
  const nuevas = datos.plantillas ?? []
  const quitar = "quitar" in datos ? (datos.quitar ?? []) : []
  const originales = new Map(anterior?.plantillas.map((p) => [p.rutinaId, p.revision]))
  const adjuntar = nuevas.filter((p) => originales.get(p.rutina_id) !== p.revision)
  if (nuevas.length) {
    const rutinas = await tx.rutinaGuardada.findMany({
      where: { id: { in: nuevas.map((p) => p.rutina_id) }, creadorId: autorId },
      select: { id: true, revision: true },
    })
    if (nuevas.some((p) => !rutinas.some((r) => r.id === p.rutina_id && r.revision === p.revision)))
      throw conflicto(
        "Alguna plantilla no es tuya o ha cambiado. Revisa la versión actual.",
        "revision_obsoleta",
      )
  }
  const retirar = [...new Set(quitar.filter((id) => originales.has(id)))]
  const total =
    originales.size - retirar.length + adjuntar.filter((p) => !originales.has(p.rutina_id)).length
  if (total > 28) throw conflicto("Cada expediente admite hasta 28 plantillas.")
  return { total, retirar, adjuntar }
}

@Controller("migraciones-drive")
@Roles("entrenador")
export class DriveController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  @Header("Cache-Control", "private, no-store")
  async listar(@Req() p: PeticionAutenticada): Promise<ExpedienteDrive[]> {
    const filas = await this.prisma.expedienteDrive.findMany({
      where: { autorId: autor(p) },
      include: incluir,
      orderBy: { actualizadoEn: "desc" },
    })
    return filas.map(presentar)
  }
  @Get("resumen")
  @Header("Cache-Control", "private, no-store")
  async resumen(@Req() p: PeticionAutenticada): Promise<ResumenDrive[]> {
    const filas = await this.prisma.expedienteDrive.findMany({
      where: { autorId: autor(p) },
      include: completo,
      orderBy: { actualizadoEn: "desc" },
    })
    return filas.map((f) => {
      const { id, nombre, apellidos, estado, cliente_id, documentos, sesiones } = presentar(f)
      return {
        id,
        nombre,
        apellidos,
        estado,
        cliente_id,
        documentos: documentos.length,
        sesiones: sesiones?.length ?? 0,
        plantillas: f.plantillas.length,
        pendientes: f.plantillas.filter((p) => p.revision !== p.rutina.revision).length,
      }
    })
  }
  @Get("cliente/:clienteId")
  @Header("Cache-Control", "private, no-store")
  async delCliente(
    @Req() p: PeticionAutenticada,
    @Param("clienteId", idValido) clienteId: string,
  ): Promise<{ detalle: DetalleDrive | null }> {
    const f = await this.prisma.expedienteDrive.findUnique({
      where: { autorId_clienteId: { autorId: autor(p), clienteId } },
      include: completo,
    })
    return { detalle: f ? detalle(f) : null }
  }
  @Get(":id/detalle")
  @Header("Cache-Control", "private, no-store")
  async conPlantillas(
    @Req() p: PeticionAutenticada,
    @Param("id", idValido) id: string,
  ): Promise<DetalleDrive> {
    const f = await this.prisma.expedienteDrive.findFirst({
      where: { autorId: autor(p), id },
      include: completo,
    })
    if (!f) throw noDisponible()
    return detalle(f)
  }
  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  async leer(
    @Req() p: PeticionAutenticada,
    @Param("id", idValido) id: string,
  ): Promise<ExpedienteDrive> {
    const f = await this.prisma.expedienteDrive.findFirst({
      where: { autorId: autor(p), id },
      include: incluir,
    })
    if (!f) throw noDisponible()
    return presentar(f)
  }
  @Post()
  importar(
    @Req() p: PeticionAutenticada,
    @Body(new ZodPipe(ImportarDriveSchema)) datos: ImportarDrive,
  ): Promise<Resultado> {
    return this.guardar(autor(p), datos, datos.expediente_id)
  }
  @Patch(":id/vinculos")
  vincular(
    @Req() p: PeticionAutenticada,
    @Param("id", idValido) id: string,
    @Body(new ZodPipe(VincularDriveSchema)) datos: VincularDrive,
  ): Promise<Resultado> {
    return this.guardar(autor(p), datos, id)
  }
  private async guardar(
    autorId: string,
    datos: ImportarDrive | VincularDrive,
    id?: string,
  ): Promise<Resultado> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const fuentes =
            "documentos" in datos
              ? ContenidoDriveSchema.parse({
                  nombre: datos.nombre,
                  ...(datos.apellidos !== undefined && { apellidos: datos.apellidos }),
                  documentos: datos.documentos,
                  ...(datos.sesiones && { sesiones: datos.sesiones }),
                  ...(datos.revisar && { revisar: datos.revisar }),
                })
              : undefined
          const archivos = fuentes?.documentos.map((d) => d.id) ?? []
          const filas = await tx.expedienteDrive.findMany({
            where: {
              autorId,
              OR: [
                ...(id ? [{ id }] : []),
                ...(fuentes
                  ? [{ clave: clave(fuentes) }, { archivos: { hasSome: archivos } }]
                  : []),
              ],
            },
            include: completo,
            take: 2,
          })
          const anterior = filas[0]
          if (filas.length > 1) throw distinto()
          if (id && anterior?.id !== id) throw noDisponible()
          if (datos.revision !== undefined && anterior?.revision !== datos.revision) throw revisa()
          const previo = anterior ? ContenidoDriveSchema.parse(anterior.contenido) : undefined
          if (anterior && fuentes && previo) {
            const comun = anterior.archivos.some((a) => archivos.includes(a))
            if (
              titular(previo) !== titular(fuentes) ||
              (!comun && (!id || datos.revision === undefined))
            )
              throw distinto()
          }
          const contenido = previo && fuentes ? unir(previo, fuentes) : (previo ?? fuentes)
          if (!contenido) throw noDisponible()
          const cuenta = await resolverCuenta(tx, autorId, anterior, datos, contenido)
          const { adjuntar, retirar, total } = await resolverPlantillas(
            tx,
            autorId,
            anterior,
            datos,
          )
          const { correo, solo_comprobar } = datos
          const crear = !cuenta && !!correo
          let clienteId = cuenta?.id ?? null
          // JSONB no guarda claves undefined. Evita reescrituras en una segunda sincronización.
          const cambios =
            !anterior ||
            crear ||
            clienteId !== anterior.clienteId ||
            !!adjuntar.length ||
            !!retirar.length ||
            !isDeepStrictEqual(previo, JSON.parse(JSON.stringify(contenido)))
          const resultado: Resultado = {
            id: anterior?.id ?? null,
            cliente_id: clienteId,
            estado: cuenta?.estado ?? (correo ? "pendiente" : "falta_correo"),
            documentos: contenido.documentos.length,
            sesiones: contenido.sesiones?.length ?? 0,
            simulacion: solo_comprobar,
            cuenta_creada: false,
            revision: anterior?.revision ?? 0,
            plantillas: total,
            cambios,
          }
          if (solo_comprobar || !cambios) return resultado
          if (!cuenta && correo) {
            const alta = await tx.usuario.create({
              data: {
                nombre: contenido.nombre,
                apellidos: contenido.apellidos ?? null,
                email: correo,
                rol: "cliente",
                estado: "pendiente",
              },
            })
            clienteId = alta.id
          }
          const data = { archivos: contenido.documentos.map((d) => d.id), contenido, clienteId }
          const guardado = anterior
            ? await tx.expedienteDrive.update({
                where: { id: anterior.id, autorId, revision: anterior.revision },
                data: { ...data, revision: { increment: 1 } },
              })
            : await tx.expedienteDrive.create({
                data: { ...data, autorId, clave: clave(contenido) },
              })
          const expedienteId = guardado.id
          if (retirar.length)
            await tx.plantillaDrive.deleteMany({
              where: { expedienteId, rutinaId: { in: retirar } },
            })
          for (const { rutina_id: rutinaId, revision } of adjuntar) {
            await tx.plantillaDrive.upsert({
              where: { expedienteId_rutinaId: { expedienteId, rutinaId } },
              create: { expedienteId, rutinaId, revision },
              update: { revision },
            })
          }
          return {
            ...resultado,
            id: expedienteId,
            cliente_id: clienteId,
            cuenta_creada: crear,
            revision: guardado.revision,
          }
        },
        { isolationLevel: "Serializable" },
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034", "P2025", "P2003"].includes(error.code)
      )
        throw revisa()
      throw error
    }
  }
}
