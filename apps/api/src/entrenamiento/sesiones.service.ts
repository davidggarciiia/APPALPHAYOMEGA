import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import {
  BorradorSchema,
  type ComparacionRevision,
  type RevisionEntrenador,
  PrescripcionSchema,
  ResultadoEntrenamientoSchema,
  SesionClienteSchema,
  EstadoSesionClienteSchema,
  type EstadoSesionCliente,
  type GuardarBorrador,
  SesionEntrenadorSchema,
  type ListadoAnteriores,
  type ListadoResultados,
  type ProgresionFuerza,
  type DetalleProgresion,
  type SemanaPersonal,
  type SemanaFicha,
  type ActividadResultados,
  type ApoyoRegistro,
  type SesionCliente,
  type SesionEntrenador,
} from "@alpha-omega/shared"
import { Prisma } from "@prisma/client"
import { agendaPublica, fechaSql, sumarDias } from "../agenda/fechas.js"
import type { IdentidadVerificada } from "../identity/peticion.js"
import { PrismaService } from "../prisma/prisma.service.js"
import { leerDocumento } from "./documentos.js"
import { leerRevision } from "./revision-entrenador.js"
import { leerFuerza } from "./fuerza.js"
import { compararSesion, resultadoDeSesion } from "./comparacion-sesion.js"
import { leerProgresionEjercicio } from "./progresion-ejercicio.js"
import { actividadFicha, actividadResultados } from "./actividad-ficha.js"
import { marcaAnterior } from "./marcas-anteriores.js"
import { semanaPersonal } from "./semana-personal.js"
import { apoyoRegistro } from "./apoyo-registro.js"
export { mejorSerie } from "./marcas-anteriores.js"

export type FilaSesion = Prisma.SesionEntrenamientoGetPayload<{ include: { agenda: true } }>

export type FilaRegistro = Pick<
  FilaSesion,
  | "clienteId"
  | "version"
  | "revisionPrescripcion"
  | "revisionBorrador"
  | "enviadoEn"
  | "prescripcion"
>
type ParteSesion = "borrador" | "resultado" | "prescripcion" | "titular"
const DbNull = Prisma.DbNull

@Injectable()
export class SesionesService {
  constructor(private readonly prisma: PrismaService) {}

  comprobarAcceso(identidad: IdentidadVerificada, clienteId: string, soloCliente = false): void {
    if (
      (!soloCliente && identidad.rol === "entrenador") ||
      (identidad.rol === "cliente" && identidad.sub === clienteId)
    )
      return
    if (identidad.rol === "cliente") throw new NotFoundException("Entrenamiento no disponible")
    throw new ForbiddenException("No tienes acceso a este entrenamiento")
  }

  async fila(
    tx: Prisma.TransactionClient,
    identidad: IdentidadVerificada,
    id: string,
    soloCliente = false,
  ): Promise<FilaSesion> {
    const fila = await tx.sesionEntrenamiento.findUnique({
      where: { id, ...(identidad.rol === "cliente" ? { clienteId: identidad.sub } : {}) },
      include: { agenda: true },
    })
    if (!fila) throw new NotFoundException("Entrenamiento no disponible")
    this.comprobarAcceso(identidad, fila.clienteId, soloCliente)
    return fila
  }

  /** Lectura puntual sin incorporar la agenda ni los otros dos documentos JSON. */
  async documento(
    identidad: IdentidadVerificada,
    id: string,
    parte: ParteSesion,
  ): Promise<{ clienteId: string; version: number; valor: Prisma.JsonValue }> {
    const privada = parte === "borrador" || parte === "prescripcion"
    const cliente = identidad.rol === "cliente"
    if (!cliente && (privada || identidad.rol !== "entrenador"))
      throw new ForbiddenException("No tienes acceso a este entrenamiento")
    const fila = await this.prisma.sesionEntrenamiento.findUnique({
      where: { id, ...(cliente ? { clienteId: identidad.sub } : {}) },
      select: {
        clienteId: true,
        version: true,
        borrador: parte === "borrador",
        resultado: parte === "resultado",
        prescripcion: parte === "prescripcion",
      },
    })
    if (!fila) throw new NotFoundException("Entrenamiento no disponible")
    this.comprobarAcceso(identidad, fila.clienteId, privada)
    return {
      clienteId: fila.clienteId,
      version: fila.version,
      valor: parte === "titular" ? null : fila[parte],
    }
  }

  /** La condición de titularidad forma parte del bloqueo. La repetición de una
   * operación se resuelve por su identificador sin traer otra vez la pauta. */
  async bloquearRegistro(
    tx: Prisma.TransactionClient,
    identidad: IdentidadVerificada,
    id: string,
    revision: Pick<GuardarBorrador, "revisionPrescripcion" | "revisionBorrador">,
  ): Promise<FilaRegistro> {
    if (identidad.rol !== "cliente")
      throw new ForbiddenException("Solo el titular puede guardar la sesión")
    const [fila] = await tx.$queryRaw<FilaRegistro[]>`
     SELECT "clienteId","version","revisionPrescripcion","revisionBorrador","enviadoEn",
       CASE WHEN "enviadoEn" IS NULL AND "revisionPrescripcion"=${revision.revisionPrescripcion}
              AND "revisionBorrador"=${revision.revisionBorrador}
            THEN "prescripcion" ELSE NULL END AS "prescripcion"
     FROM "sesiones_entrenamiento"
     WHERE "id"=${id} AND "clienteId"=${identidad.sub}
     FOR UPDATE
    `
    if (!fila) throw new NotFoundException("Entrenamiento no disponible")
    return fila
  }

  async bloquear(
    tx: Prisma.TransactionClient,
    identidad: IdentidadVerificada,
    id: string,
    soloCliente = false,
  ): Promise<FilaSesion> {
    // Comprobar acceso antes de bloquear evita esperar sobre filas de otra cuenta.
    await this.fila(tx, identidad, id, soloCliente)
    await tx.$queryRaw`SELECT "id" FROM "sesiones_entrenamiento" WHERE "id" = ${id} FOR UPDATE`
    return this.fila(tx, identidad, id, soloCliente)
  }

  publica(
    fila: Pick<
      FilaSesion,
      | "agenda"
      | "prescripcion"
      | "version"
      | "revisionPrescripcion"
      | "iniciada"
      | "enviadoEn"
      | "revisadaEn"
    >,
    nombreCliente?: string,
  ): SesionEntrenador {
    return SesionEntrenadorSchema.parse({
      ...(nombreCliente && { nombreCliente }),
      agenda: agendaPublica(fila.agenda),
      prescripcion: leerDocumento(fila.prescripcion, PrescripcionSchema, fila.version),
      revisionPrescripcion: fila.revisionPrescripcion,
      permiteAjuste: !fila.iniciada && fila.enviadoEn === null,
      enviadoEn: fila.enviadoEn?.toISOString() ?? null,
      revisadaEn: fila.revisadaEn?.toISOString() ?? null,
    })
  }

  /** Una sola instantánea sin transferir prescripción, resultado ni borrador desde Postgres. */
  async estadoCliente(identidad: IdentidadVerificada, id: string): Promise<EstadoSesionCliente> {
    if (identidad.rol !== "cliente")
      throw new ForbiddenException("Solo el titular puede consultar el estado de su sesión")
    const [fila] = await this.prisma.$queryRaw<
      Array<{
        version: number
        revisionAgenda: number
        revisionPrescripcion: number
        revisionBorrador: number
        iniciada: boolean
        enviadoEn: Date | null
        revisadaEn: Date | null
      }>
    >`
      SELECT s."version", a."revision" AS "revisionAgenda", s."revisionPrescripcion",
             s."revisionBorrador", s."iniciada", s."enviadoEn", s."revisadaEn"
      FROM "sesiones_entrenamiento" AS s
      JOIN "sesiones_programadas" AS a ON a."id" = s."id" AND a."clienteId" = s."clienteId"
      WHERE s."id" = ${id} AND s."clienteId" = ${identidad.sub}
    `
    if (!fila) throw new NotFoundException("Entrenamiento no disponible")
    return leerDocumento(
      {
        revisionAgenda: fila.revisionAgenda,
        revisionPrescripcion: fila.revisionPrescripcion,
        revisionBorrador: fila.revisionBorrador,
        permiteAjuste: !fila.iniciada && fila.enviadoEn === null,
        enviadoEn: fila.enviadoEn?.toISOString() ?? null,
        revisadaEn: fila.revisadaEn?.toISOString() ?? null,
      },
      EstadoSesionClienteSchema,
      fila.version,
    )
  }

  async revision(
    identidad: IdentidadVerificada,
    id: string,
    revisionVista?: number,
  ): Promise<RevisionEntrenador> {
    if (identidad.rol !== "entrenador")
      throw new ForbiddenException("Esta revisión solo está disponible para el entrenador")
    return leerRevision(this.prisma, id, revisionVista)
  }

  async leer(
    identidad: IdentidadVerificada,
    id: string,
    identificar = false,
  ): Promise<SesionCliente | SesionEntrenador> {
    if (identificar) {
      if (identidad.rol !== "entrenador")
        throw new ForbiddenException("Solo el entrenador puede identificar al cliente de la sesión")
      // La agenda vincula la sesión a su cliente. Se proyecta únicamente la identidad
      // que verá el entrenador. Ni el borrador ni el resultado se leen para la cabecera.
      const fila = await this.prisma.sesionEntrenamiento.findUnique({
        where: { id },
        select: {
          agenda: { include: { cliente: { select: { nombre: true, apellidos: true } } } },
          prescripcion: true,
          version: true,
          revisionPrescripcion: true,
          iniciada: true,
          enviadoEn: true,
          revisadaEn: true,
        },
      })
      if (!fila) throw new NotFoundException("Entrenamiento no disponible")
      this.comprobarAcceso(identidad, fila.agenda.clienteId)
      const { nombre, apellidos } = fila.agenda.cliente
      return this.publica(fila, [nombre, apellidos].filter(Boolean).join(" ").trim())
    }
    const fila = await this.fila(this.prisma, identidad, id)
    const publica = this.publica(fila)
    return identidad.rol === "cliente"
      ? SesionClienteSchema.parse({
          ...publica,
          borrador:
            fila.borrador === null
              ? null
              : leerDocumento(fila.borrador, BorradorSchema, fila.version),
        })
      : publica
  }

  /**
   * Para cada ejercicio, las series hechas en su última sesión enviada y la
   * mejor serie para progresión. Una última sesión omitida no recupera otra antigua.
   */
  async anteriores(identidad: IdentidadVerificada, id: string): Promise<ListadoAnteriores> {
    const fila = await this.fila(this.prisma, identidad, id)
    const ejerciciosBuscados = [
      ...new Set(
        leerDocumento(fila.prescripcion, PrescripcionSchema, fila.version).ejercicios.map(
          (e) => e.ejercicioId,
        ),
      ),
    ]
    const anteriores: ListadoAnteriores["anteriores"] = []
    const enviadas = await this.prisma.$queryRaw<
      Array<{ ejercicioIds: string[]; resultado: Prisma.JsonValue; version: number }>
    >(Prisma.sql`
      WITH ultimas AS (
        SELECT DISTINCT ON (r."ejercicioId") r."ejercicioId", s."id"
        FROM "referencias_ejercicio" r
        JOIN "sesiones_entrenamiento" s ON s."id" = r."sesionId"
        WHERE r."ejercicioId" IN (${Prisma.join(ejerciciosBuscados)})
          AND s."clienteId" = ${fila.clienteId}
          AND s."id" <> ${id}
          AND s."enviadoEn" IS NOT NULL
          AND s."resultado" IS NOT NULL
        ORDER BY r."ejercicioId", s."enviadoEn" DESC, s."id" DESC
      )
      SELECT array_agg(ultimas."ejercicioId") AS "ejercicioIds", s."resultado", s."version"
      FROM ultimas JOIN "sesiones_entrenamiento" s ON s."id" = ultimas."id"
      GROUP BY s."id"
    `)
    for (const enviada of enviadas) {
      const resultado = leerDocumento(
        enviada.resultado,
        ResultadoEntrenamientoSchema,
        enviada.version,
      )
      for (const ejercicioId of enviada.ejercicioIds) {
        const marca = marcaAnterior(resultado, ejercicioId)
        if (marca) anteriores.push(marca)
      }
    }
    return { anteriores }
  }

  async apoyo(identidad: IdentidadVerificada, id: string): Promise<ApoyoRegistro> {
    const fila = await this.fila(this.prisma, identidad, id, true)
    const pauta = leerDocumento(fila.prescripcion, PrescripcionSchema, fila.version)
    return apoyoRegistro(this.prisma, fila, pauta)
  }

  /** La revisión parte de la fecha de la sesión abierta. Una posterior nunca
   * debe explicar la evolución de una sesión antigua, ni siquiera el mismo día. */
  async comparacion(identidad: IdentidadVerificada, id: string): Promise<ComparacionRevision> {
    if (identidad.rol !== "entrenador")
      throw new ForbiddenException("Solo el entrenador puede consultar esta comparación")
    const [actual] = await this.prisma.$queryRaw<
      {
        clienteId: string
        enviadoEn: Date
        fechaActual: Date
        resultado: Prisma.JsonValue
        version: number
      }[]
    >`
     SELECT s."clienteId",s."enviadoEn",a."fechaActual",s.resultado,s.version
     FROM sesiones_entrenamiento s JOIN sesiones_programadas a ON a.id=s.id AND a."clienteId"=s."clienteId"
     WHERE s.id=${id} AND s."enviadoEn" IS NOT NULL AND s.resultado IS NOT NULL
    `
    if (!actual) throw new NotFoundException("Sesión enviada no disponible")
    return compararSesion(this.prisma, {
      clienteId: actual.clienteId,
      fechaActual: actual.fechaActual,
      enviadoEn: actual.enviadoEn,
      resultado: resultadoDeSesion(id, actual.resultado, actual.version),
    })
  }

  /** Las últimas sesiones enviadas, con su resultado, para la ficha del cliente. */
  async resultados(
    identidad: IdentidadVerificada,
    clienteId: string,
    limite: number,
  ): Promise<ListadoResultados> {
    this.comprobarAcceso(identidad, clienteId)
    const cliente = await this.prisma.usuario.findFirst({
      where: { id: clienteId, rol: "cliente" },
      select: { id: true },
    })
    if (!cliente) throw new NotFoundException("Cliente no disponible")
    const filas = await this.prisma.sesionEntrenamiento.findMany({
      where: { clienteId, resultado: { not: DbNull } },
      select: { agenda: true, resultado: true, version: true },
      orderBy: [{ enviadoEn: "desc" }, { id: "asc" }],
      take: limite,
    })
    return {
      resultados: filas.map((fila) => ({
        agenda: agendaPublica(fila.agenda),
        resultado: leerDocumento(fila.resultado, ResultadoEntrenamientoSchema, fila.version),
      })),
    }
  }

  async fuerza(
    identidad: IdentidadVerificada,
    clienteId: string,
    conRir = false,
  ): Promise<ProgresionFuerza> {
    this.comprobarAcceso(identidad, clienteId)
    const fuerza = await leerFuerza(this.prisma, clienteId, conRir)
    if (!fuerza) throw new NotFoundException("Cliente no disponible")
    return fuerza
  }

  async progresionEjercicio(
    identidad: IdentidadVerificada,
    clienteId: string,
    ejercicioId: string,
  ): Promise<DetalleProgresion> {
    if (identidad.rol !== "entrenador")
      throw new ForbiddenException("Esta progresión solo está disponible para el entrenador")
    const detalle = await leerProgresionEjercicio(this.prisma, clienteId, ejercicioId)
    if (!detalle) throw new NotFoundException("Cliente no disponible")
    return detalle
  }

  async actividadResultados(
    identidad: IdentidadVerificada,
    clienteId: string,
    limite: number,
    conAvisos: boolean,
  ): Promise<ActividadResultados> {
    if (identidad.rol !== "entrenador") throw new ForbiddenException("Esta vista es del entrenador")
    const actividad = await actividadResultados(this.prisma, clienteId, limite, conAvisos)
    if (!actividad) throw new NotFoundException("Cliente no disponible")
    return actividad
  }

  async actividadFicha(
    identidad: IdentidadVerificada,
    clienteId: string,
    semana: string,
  ): Promise<SemanaFicha> {
    if (identidad.rol !== "entrenador") throw new ForbiddenException("Esta vista es del entrenador")
    const actividad = await actividadFicha(this.prisma, clienteId, semana)
    if (!actividad) throw new NotFoundException("Cliente no disponible")
    return actividad
  }

  async semana(
    identidad: IdentidadVerificada,
    clienteId: string,
    semana: string,
    incluirInicios = false,
  ): Promise<SemanaPersonal> {
    this.comprobarAcceso(identidad, clienteId)
    const cliente = await this.prisma.usuario.findFirst({
      where: { id: clienteId, rol: "cliente" },
      select: { id: true },
    })
    if (!cliente) throw new NotFoundException("Cliente no disponible")
    if (incluirInicios && identidad.rol === "cliente") {
      return semanaPersonal(this.prisma, identidad.sub, semana)
    }
    const filas = await this.prisma.sesionEntrenamiento.findMany({
      where: {
        clienteId,
        agenda: { fechaActual: { gte: fechaSql(semana), lt: fechaSql(sumarDias(semana, 7)) } },
      },
      select: { agenda: true, prescripcion: true, version: true, enviadoEn: true },
      orderBy: [{ agenda: { fechaActual: "asc" } }, { id: "asc" }],
    })
    const sesiones = filas.map((fila) => ({
      agenda: agendaPublica(fila.agenda),
      nombre: leerDocumento(fila.prescripcion, PrescripcionSchema, fila.version).nombre,
      enviadoEn: fila.enviadoEn?.toISOString() ?? null,
    }))
    return { sesiones, total: sesiones.length }
  }
}
