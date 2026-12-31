import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import {
  BloqueSchema,
  PatronRutinaSchema,
  PlanAsignadoSchema,
  aplicarAjustesDeFase,
  faseDeSemana,
  type AsignarPlan,
  type Bloque,
  type CambiarBloque,
  type CoincidenciasDePlan,
  type ConsultarCoincidencias,
  type PlanAsignado,
  type PlanConPatron,
  type PlanVigente,
  type PlanVigenteRespuesta,
  type PautaSemanal,
} from "@alpha-omega/shared"
import type { PlanEntrenamiento } from "@prisma/client"
import { Prisma } from "@prisma/client"
import { PrismaService } from "../prisma/prisma.service.js"
import type { IdentidadVerificada } from "../identity/peticion.js"
import { fechaSql, sumarDias } from "../agenda/fechas.js"
import {
  catalogoParaPrescribir,
  conflicto,
  hashPeticion,
  invalida,
  leerDocumento,
  prescripcionConNombres,
} from "./documentos.js"
import { registrarNovedad } from "./novedades.js"
import { sesionesDePauta } from "./semana-personal.js"
import { coincidencias, retirarCoincidentes } from "./sustitucion-plan.js"

// El patrón completo y la respuesta a la asignación pueden cubrir 52 semanas.
const datosDelBloque = {
  id: true,
  nombre: true,
  semanaInicial: true,
  semanas: true,
  version: true,
  bloque: true,
} as const

function esInterbloqueo(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false
  return error.code === "P2034" || JSON.stringify(error.meta ?? {}).includes("40P01")
}

@Injectable()
export class PlanesService {
  constructor(private readonly prisma: PrismaService) {}

  async asignar(
    identidad: IdentidadVerificada,
    clienteId: string,
    datos: AsignarPlan,
  ): Promise<PlanAsignado> {
    try {
      return await this.intentarAsignar(identidad, clienteId, datos)
    } catch (error) {
      // Si el cliente guarda a la vez una sesión que se sustituye, PostgreSQL corta una de
      // las dos. Repetir es seguro: la operación es idempotente.
      if (!esInterbloqueo(error)) throw error
      return this.intentarAsignar(identidad, clienteId, datos)
    }
  }

  private async intentarAsignar(
    identidad: IdentidadVerificada,
    clienteId: string,
    datos: AsignarPlan,
  ): Promise<PlanAsignado> {
    if (identidad.rol !== "entrenador") throw new ForbiddenException()
    const hash = hashPeticion({ clienteId, datos })
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan:${identidad.sub}:${datos.operacionId}`}))`
        const anterior = await tx.planEntrenamiento.findUnique({
          where: {
            creadorId_operacionId: { creadorId: identidad.sub, operacionId: datos.operacionId },
          },
        })
        if (anterior) {
          if (anterior.hashPeticion !== hash)
            throw conflicto(
              "operacion_incompatible",
              "Esta operación ya se utilizó con otro contenido",
            )
          // La revisión editable del bloque no cambia el formato de esta respuesta.
          return leerDocumento(anterior.respuesta, PlanAsignadoSchema, 1)
        }
        await tx.$queryRaw`SELECT "id" FROM "usuarios" WHERE "id" = ${clienteId} FOR UPDATE`
        const cliente = await tx.usuario.findUnique({ where: { id: clienteId } })
        if (!cliente || cliente.rol !== "cliente")
          throw new NotFoundException("Cliente no disponible")
        if (cliente.estado === "desactivado")
          throw conflicto(
            "operacion_incompatible",
            "No puedes asignar entrenamientos a una cuenta desactivada",
          )
        const nombres = await catalogoParaPrescribir(
          tx,
          datos.patron.sesiones.flatMap((sesion) => sesion.ejercicios),
        )
        const definiciones = Array.from({ length: datos.semanas }, (_, semana) =>
          datos.patron.sesiones.map((sesion) => {
            const fase = faseDeSemana(datos.bloque?.fases ?? [], semana + 1)
            const prescripcion = prescripcionConNombres(sesion, nombres)
            return {
              id: randomUUID(),
              fecha: sumarDias(datos.semanaInicial, semana * 7 + sesion.diaSemana - 1),
              prescripcion: fase?.ajustes
                ? {
                    ...aplicarAjustesDeFase(prescripcion, fase.ajustes),
                    fase: { nombre: fase.nombre, ajustes: fase.ajustes },
                  }
                : prescripcion,
            }
          }),
        ).flat()
        if (datos.sustituir)
          await retirarCoincidentes(tx, clienteId, datos.semanaInicial, datos.semanas)
        const planId = randomUUID()
        const respuesta = PlanAsignadoSchema.parse({
          id: planId,
          operacionId: datos.operacionId,
          sesiones: definiciones.map((sesion) => ({
            agenda: {
              id: sesion.id,
              clienteId,
              fechaOriginal: sesion.fecha,
              fechaActual: sesion.fecha,
              estado: "abierta",
              revision: 0,
            },
            nombre: sesion.prescripcion.nombre,
            enviadoEn: null,
          })),
        })
        await tx.planEntrenamiento.create({
          data: {
            id: planId,
            clienteId,
            creadorId: identidad.sub,
            operacionId: datos.operacionId,
            hashPeticion: hash,
            nombre: datos.nombre,
            semanaInicial: fechaSql(datos.semanaInicial),
            semanas: datos.semanas,
            patron: datos.patron,
            respuesta,
            ...(datos.bloque && { bloque: datos.bloque }),
          },
        })
        await tx.sesionProgramada.createMany({
          data: definiciones.map((sesion) => ({
            id: sesion.id,
            clienteId,
            fechaOriginal: fechaSql(sesion.fecha),
            fechaActual: fechaSql(sesion.fecha),
          })),
        })
        await tx.sesionEntrenamiento.createMany({
          data: definiciones.map((sesion) => ({
            id: sesion.id,
            clienteId,
            planId,
            prescripcion: sesion.prescripcion,
          })),
        })
        await tx.referenciaEjercicio.createMany({
          data: definiciones.flatMap((sesion) =>
            sesion.prescripcion.ejercicios.map((ejercicio) => ({
              sesionId: sesion.id,
              idPrescrito: ejercicio.id,
              ejercicioId: ejercicio.ejercicioId,
            })),
          ),
        })
        // Un aviso por plan, enlazado a su primera sesión.
        const primera = definiciones.reduce((a, b) => (b.fecha < a.fecha ? b : a))
        await registrarNovedad(tx, {
          sesionId: primera.id,
          clienteId,
          autorId: identidad.sub,
          audiencia: "cliente",
          tipo: "plan_publicado",
        })
        return respuesta
      },
      { timeout: 20000 },
    )
  }

  /** Lo que ya tiene el cliente en esas semanas, para decidir antes de publicar otro plan. */
  async coincidencias(
    identidad: IdentidadVerificada,
    clienteId: string,
    { semana, semanas }: ConsultarCoincidencias,
  ): Promise<CoincidenciasDePlan> {
    if (identidad.rol !== "entrenador") throw new ForbiddenException()
    return coincidencias(this.prisma, clienteId, semana, semanas)
  }

  /** El plan publicado con su semana tipo. Los ajustes de sesiones sueltas no forman parte de él. */
  async leer(identidad: IdentidadVerificada, planId: string): Promise<PlanConPatron> {
    if (identidad.rol !== "entrenador") throw new ForbiddenException()
    const plan = await this.prisma.planEntrenamiento.findUnique({
      where: { id: planId },
      select: { ...datosDelBloque, clienteId: true, patron: true },
    })
    if (!plan) throw new NotFoundException("Plan no disponible")
    return {
      ...planVigente(plan),
      clienteId: plan.clienteId,
      patron: leerDocumento(plan.patron, PatronRutinaSchema, 1),
    }
  }

  /** El plan que cubre la semana consultada; si se solapan, el último asignado. */
  async vigente(
    identidad: IdentidadVerificada,
    clienteId: string,
    semana: string,
  ): Promise<PlanVigenteRespuesta> {
    if (identidad.rol === "cliente" && identidad.sub !== clienteId)
      throw new NotFoundException("Plan no disponible")
    const cliente = await this.prisma.usuario.findFirst({
      where: { id: clienteId, rol: "cliente" },
      select: { id: true },
    })
    if (!cliente) throw new NotFoundException("Cliente no disponible")
    const candidatos = await this.prisma.planEntrenamiento.findMany({
      select: datosDelBloque,
      where: {
        clienteId,
        semanaInicial: { lte: fechaSql(semana), gt: fechaSql(sumarDias(semana, -52 * 7)) },
        // Un plan sustituido deja de estar vigente desde la semana en que se quedó sin sesiones.
        sesiones: { some: { agenda: { fechaActual: { gte: fechaSql(semana) } } } },
      },
      orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
    })
    const plan = candidatos.find(
      (fila) => sumarDias(fechaDe(fila.semanaInicial), fila.semanas * 7) > semana,
    )
    return { plan: plan ? planVigente(plan) : null }
  }

  async pauta(
    identidad: IdentidadVerificada,
    clienteId: string,
    semana: string,
  ): Promise<PautaSemanal> {
    if (identidad.rol !== "cliente") throw new ForbiddenException()
    if (identidad.sub !== clienteId) throw new NotFoundException("Plan no disponible")
    const [{ plan }, sesiones] = await Promise.all([
      this.vigente(identidad, clienteId, semana),
      sesionesDePauta(this.prisma, identidad.sub, semana),
    ])
    return { clienteId, semana, plan, sesiones }
  }

  async cambiarBloque(
    identidad: IdentidadVerificada,
    planId: string,
    datos: CambiarBloque,
  ): Promise<PlanVigente> {
    if (identidad.rol !== "entrenador") throw new ForbiddenException()
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "planes_entrenamiento" WHERE "id" = ${planId} FOR UPDATE`
      const plan = await tx.planEntrenamiento.findUnique({
        where: { id: planId },
        select: datosDelBloque,
      })
      if (!plan) throw new NotFoundException("Plan no disponible")
      if (plan.version !== datos.version)
        throw conflicto(
          "revision_obsoleta",
          "El plan cambió mientras lo editabas. Vuelve a abrirlo.",
        )
      if (datos.bloque.fases.some((fase) => fase.hasta > plan.semanas))
        throw invalida("Las fases deben caber en las semanas del plan")
      const anterior = plan.bloque === null ? null : BloqueSchema.parse(plan.bloque)
      if (
        JSON.stringify(ajustesPorSemana(anterior, plan.semanas)) !==
        JSON.stringify(ajustesPorSemana(datos.bloque, plan.semanas))
      )
        throw invalida(
          "Los ajustes se aplican al asignar. Crea un plan nuevo para cambiar la prescripción de una fase.",
        )
      const actualizado = await tx.planEntrenamiento.update({
        select: datosDelBloque,
        where: { id: planId },
        data: { bloque: datos.bloque, version: { increment: 1 } },
      })
      return planVigente(actualizado)
    })
  }
}

function ajustesPorSemana(bloque: Bloque | null, semanas: number): unknown[] {
  return Array.from({ length: semanas }, (_, n) => {
    const ajustes = faseDeSemana(bloque?.fases ?? [], n + 1)?.ajustes
    return [
      ajustes?.rirCompuestos?.min ?? null,
      ajustes?.rirCompuestos?.max ?? null,
      ajustes?.rirAccesorios?.min ?? null,
      ajustes?.rirAccesorios?.max ?? null,
      ajustes?.factorSeries ?? 1,
      ajustes?.factorCarga ?? null,
    ]
  })
}

function planVigente(fila: Pick<PlanEntrenamiento, keyof typeof datosDelBloque>): PlanVigente {
  return {
    id: fila.id,
    nombre: fila.nombre,
    semanaInicial: fechaDe(fila.semanaInicial),
    semanas: fila.semanas,
    version: fila.version,
    bloque: fila.bloque === null ? null : BloqueSchema.parse(fila.bloque),
  }
}

function fechaDe(fecha: Date): string {
  return fecha.toISOString().slice(0, 10)
}
