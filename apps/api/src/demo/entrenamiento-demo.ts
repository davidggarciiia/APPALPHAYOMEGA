import { randomUUID } from "node:crypto"

import type {
  Bloque,
  ComentarioSesion,
  EjercicioEnRutina,
  Molestia,
  PlanAsignado,
  Prescripcion,
  ResultadoEntrenamiento,
  RutinaGuardada,
  SeriePrescrita,
  SerieRegistrada,
  SesionEnRutina,
} from "@alpha-omega/shared"
import type { Prisma } from "@prisma/client"

import { lunesDeSemana, sumarDias } from "../agenda/fechas.js"
import { normalizarNombre } from "../catalogo-ejercicios/catalogo-ejercicios.service.js"
import { Azar } from "./azar.js"
import {
  antesDeAhora,
  diaDeLaSemana,
  diasEntre,
  enTandas,
  instante,
  type ContextoDemo,
} from "./contexto-demo.js"
import {
  PLAN_JAVIER,
  planesDemo,
  type EjercicioDemo,
  type PlanDemo,
  type SesionDemo,
} from "./planes-demo.js"
import { RUTINAS_DEMO } from "./seguridad-demo.js"

// ─── Del guion de la demo a la rutina de la API ───

type EjercicioConIds = EjercicioDemo & { id: string; serieIds: string[] }
type SesionConIds = { demo: SesionDemo; rutina: SesionEnRutina; ejercicios: EjercicioConIds[] }

/** Todos los ejercicios que usa la demo, para comprobar el catálogo antes de escribir nada. */
export function ejerciciosNecesarios(hoy: string): string[] {
  const sesiones = [...planesDemo(hoy).flatMap((p) => p.sesiones), ...PLAN_JAVIER.sesiones]
  return [...new Set(sesiones.flatMap((s) => s.ejercicios.map((e) => e.nombre)))]
}

function seriePrescrita(ejercicio: EjercicioDemo, id: string): SeriePrescrita {
  const pesoKg = ejercicio.carga?.desde ?? null
  const { medida } = ejercicio
  switch (medida.tipo) {
    case "repeticiones":
      return {
        id,
        tipoMedicion: "repeticiones",
        pesoKg,
        repeticiones: medida.reps,
        ...(medida.repsMax > medida.reps && { repeticionesMax: medida.repsMax }),
      }
    case "tiempo":
      return { id, tipoMedicion: "tiempo", pesoKg, segundos: medida.segundos }
    case "distancia":
      return { id, tipoMedicion: "distancia", pesoKg, metros: medida.metros }
  }
}

function conIds(ctx: ContextoDemo, demo: SesionDemo, diaSemana: number): SesionConIds {
  const ejercicios = demo.ejercicios.map((ejercicio) => ({
    ...ejercicio,
    id: randomUUID(),
    serieIds: Array.from({ length: ejercicio.series }, () => randomUUID()),
  }))
  return {
    demo,
    ejercicios,
    rutina: {
      id: randomUUID(),
      nombre: demo.nombre,
      diaSemana,
      duracion: demo.duracion,
      ...(demo.nota && { nota: demo.nota }),
      ...(demo.circuito && { circuito: demo.circuito }),
      ejercicios: ejercicios.map((e): EjercicioEnRutina => ({
        id: e.id,
        ejercicioId: ctx.ejercicios.get(normalizarNombre(e.nombre))!,
        indicaciones: null,
        seccion: e.seccion,
        tipoCarga: e.carga ? "conCargaExterna" : "sinCarga",
        ...(e.rir && {
          rir: { min: e.rir[0], max: e.rir[1] },
          modoRir: "cadaSerie" as const,
        }),
        ...(e.carga && { subidaKg: e.carga.paso }),
        ...(e.descanso && { descanso: e.descanso }),
        ...(e.dosis && { dosis: e.dosis }),
        ...(e.nota && { nota: e.nota }),
        ...(e.compuesto && { compuesto: true }),
        ...(e.alternativas && { alternativas: e.alternativas }),
        series: e.serieIds.map((id) => seriePrescrita(e, id)),
      })),
    },
  }
}

type Agendada = { id: string; fecha: string; sesion: SesionConIds; prescripcion: Prescripcion }

async function asignar(
  ctx: ContextoDemo,
  clienteId: string,
  plan: { nombre: string; semanas: number; bloque: Bloque },
  semanaInicial: string,
  sesiones: SesionConIds[],
): Promise<Agendada[]> {
  const asignado = await ctx.api.pedir<PlanAsignado>(
    ctx.entrenador,
    "POST",
    `/entrenamiento/clientes/${clienteId}/planes`,
    {
      operacionId: randomUUID(),
      nombre: plan.nombre,
      semanaInicial,
      semanas: plan.semanas,
      patron: { sesiones: sesiones.map((s) => s.rutina) },
      bloque: plan.bloque,
    },
  )
  // Publicado el viernes anterior a la primera semana.
  const creadoEn = antesDeAhora(instante(sumarDias(semanaInicial, -3), 12, 10))
  await ctx.prisma.planEntrenamiento.update({ where: { id: asignado.id }, data: { creadoEn } })
  await ctx.prisma.novedadEntrenamiento.updateMany({
    where: { clienteId, tipo: "plan_publicado" },
    data: { creadaEn: creadoEn },
  })
  const filas = await ctx.prisma.sesionEntrenamiento.findMany({
    where: { planId: asignado.id },
    select: { id: true, prescripcion: true },
  })
  const prescripciones = new Map(filas.map((f) => [f.id, f.prescripcion as Prescripcion]))
  return asignado.sesiones
    .map(({ nombre, agenda }) => ({
      id: agenda.id,
      fecha: agenda.fechaActual,
      sesion: sesiones.find((s) => s.demo.nombre === nombre)!,
      prescripcion: prescripciones.get(agenda.id)!,
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// ─── Progresión ───

/**
 * Doble progresión: primero suben las repeticiones dentro del rango y luego la carga. Devuelve
 * los kilos de esa semana y cuánto del rango de repeticiones se alcanza (0 a 1).
 */
function alcanzado(
  plan: PlanDemo,
  ejercicio: EjercicioDemo,
  orden: number,
  semana: number,
): { kilos: number | null; rango: number } {
  const total = Math.max(1, plan.semanasAtras)
  // La mejor marca llega esta semana; la mitad de los demás ejercicios, una antes.
  const adelanto = ejercicio.marca ? 0 : orden % 2
  // Quien va a menos se queda donde estaba hace dos semanas y desde ahí pierde carga.
  const perdidas = ejercicio.descenso ? Math.max(0, semana - (total - 2)) : 0
  const progreso = Math.min(1, (semana - perdidas + adelanto) / total)
  if (!ejercicio.carga) return { kilos: null, rango: progreso }
  const { desde, hasta, paso } = ejercicio.carga
  const pasos = ((hasta - desde) / paso) * progreso
  const subidas = Math.floor(pasos + 1e-9)
  const kilos = desde + (subidas - perdidas) * paso
  return {
    kilos: semana === plan.descarga ? Math.round((kilos * 0.9) / paso) * paso : kilos,
    rango: Math.max(0, pasos - subidas),
  }
}

/**
 * La pauta de las semanas pasadas lleva la carga que tocó. De hoy en adelante va sin kilos:
 * los propone la app a partir de la última vez (docs/PROGRESION.md).
 */
async function subirCargas(
  ctx: ContextoDemo,
  plan: PlanDemo,
  semanaInicial: string,
  agenda: Agendada[],
): Promise<void> {
  await enTandas(agenda, async (agendada) => {
    const semana = Math.floor(diasEntre(semanaInicial, agendada.fecha) / 7)
    agendada.prescripcion.ejercicios.forEach((prescrito, orden) => {
      // El bajón de un cliente está en lo que hace, no en lo que se le pide.
      const pautado = { ...agendada.sesion.ejercicios[orden]!, descenso: undefined }
      const { kilos } = alcanzado(plan, pautado, orden, semana)
      const pautados = agendada.fecha < ctx.hoy ? kilos : null
      for (const serie of prescrito.series) serie.pesoKg = pautados
    })
    await ctx.prisma.sesionEntrenamiento.update({
      where: { id: agendada.id },
      select: { id: true },
      data: { prescripcion: agendada.prescripcion },
    })
  })
}

function registrarSeries(
  ctx: ContextoDemo,
  plan: PlanDemo,
  { sesion }: Agendada,
  semana: number,
  dejado: EjercicioConIds | undefined,
): SerieRegistrada[] {
  return sesion.ejercicios.flatMap((ejercicio, orden) => {
    const { kilos: pesoKg, rango } = alcanzado(plan, ejercicio, orden, semana)
    const { medida } = ejercicio
    return ejercicio.serieIds.map((serieId, numero): SerieRegistrada => {
      const ultima = numero === ejercicio.serieIds.length - 1
      // Tras avisar de una molestia deja la última serie de ese ejercicio.
      const hecha = !(ultima && ejercicio === dejado)
      const comun = {
        serieId,
        hecha,
        pesoKg: hecha ? pesoKg : null,
        ...(!hecha && { omitida: true as const }),
        ...(hecha && ejercicio.rir && { rir: ejercicio.rir[ultima ? 0 : 1] }),
      }
      switch (medida.tipo) {
        case "repeticiones": {
          const tope = medida.reps + Math.round((medida.repsMax - medida.reps) * rango)
          // La primera serie marca la progresión; en las demás puede faltar una repetición.
          const cansancio = numero > 0 && rango < 0.9 && ctx.azar.probabilidad(0.3) ? 1 : 0
          return {
            ...comun,
            tipoMedicion: "repeticiones",
            repeticiones: hecha ? Math.max(1, tope - cansancio) : null,
          }
        }
        case "tiempo":
          return { ...comun, tipoMedicion: "tiempo", segundos: hecha ? medida.segundos : null }
        case "distancia":
          return { ...comun, tipoMedicion: "distancia", metros: hecha ? medida.metros : null }
      }
    })
  })
}

// ─── Sesiones enviadas ───

/**
 * Lo que la API sella con la hora actual (envío, revisión, avisos, comentarios)
 * se mueve al día en que habría pasado. Solo marcas de tiempo.
 */
async function fecharSesion(
  { prisma }: ContextoDemo,
  clienteId: string,
  resultado: ResultadoEntrenamiento,
  enviadoEn: Date,
  revisadaEn: Date | null,
): Promise<void> {
  const { sesionId } = resultado
  const fechado = { ...resultado, enviadoEn: enviadoEn.toISOString() } as Prisma.InputJsonObject
  const minutos = (desde: Date, n: number): Date => new Date(desde.getTime() + n * 60_000)
  const avisoEn = minutos(enviadoEn, -20)
  const comentadoEn = minutos(enviadoEn, 4)
  const respondidoEn = revisadaEn && minutos(revisadaEn, 1)
  const novedades = (tipo: string[], audiencia: string, creadaEn: Date) =>
    prisma.novedadEntrenamiento.updateMany({
      where: { sesionId, tipo: { in: tipo }, audiencia },
      data: { creadaEn },
    })
  await prisma.$transaction([
    prisma.sesionEntrenamiento.update({
      where: { id: sesionId },
      select: { id: true },
      data: { enviadoEn, resultado: fechado, ...(revisadaEn && { revisadaEn }) },
    }),
    prisma.operacionEntrenamiento.updateMany({
      where: { sesionId, tipo: "envio" },
      data: { creadoEn: enviadoEn, respuesta: fechado },
    }),
    novedades(["entrenamiento_enviado"], "entrenador", enviadoEn),
    novedades(["molestia"], "entrenador", avisoEn),
    novedades(["comentario"], "entrenador", comentadoEn),
    prisma.molestia.updateMany({ where: { sesionId }, data: { creadaEn: avisoEn } }),
    prisma.comentarioSesion.updateMany({
      where: { sesionId, autorId: clienteId },
      data: { creadoEn: comentadoEn },
    }),
    ...(revisadaEn && respondidoEn
      ? [
          novedades(["sesion_revisada", "molestia_atendida"], "cliente", revisadaEn),
          novedades(["comentario"], "cliente", respondidoEn),
          prisma.comentarioSesion.updateMany({
            where: { sesionId, autorId: { not: clienteId } },
            data: { creadoEn: respondidoEn },
          }),
          prisma.molestia.updateMany({
            where: { sesionId, estado: "atendida" },
            data: { atendidaEn: revisadaEn },
          }),
        ]
      : []),
  ])
}

/** Las sesiones pasadas que se hicieron: las últimas dos semanas, todas salvo pausa. */
function lasHechas(ctx: ContextoDemo, plan: PlanDemo, agenda: Agendada[]): Agendada[] {
  return agenda.filter(({ fecha }) => {
    const hace = diasEntre(fecha, ctx.hoy)
    if (hace <= 0) return false
    if (plan.pausaDias !== undefined)
      return hace > plan.pausaDias && ctx.azar.probabilidad(plan.adherencia)
    return hace <= 20 || ctx.azar.probabilidad(plan.adherencia)
  })
}

async function sembrarPlan(ctx: ContextoDemo, plan: PlanDemo): Promise<number> {
  const cliente = ctx.clientes[plan.clave]
  const semanaInicial = sumarDias(lunesDeSemana(ctx.hoy), -7 * plan.semanasAtras)
  const agenda = await asignar(
    ctx,
    cliente.id,
    plan,
    semanaInicial,
    plan.sesiones.map((s, i) =>
      conIds(ctx, s, diaDeLaSemana(sumarDias(ctx.hoy, plan.desdeHoy[i]!))),
    ),
  )
  await subirCargas(ctx, plan, semanaInicial, agenda)

  const hechas = lasHechas(ctx, plan, agenda)
  const { molestia } = plan
  const conMolestia =
    molestia &&
    (molestia.cuando === "primera" ? hechas : [...hechas].reverse()).find(({ sesion }) =>
      sesion.ejercicios.some((e) => molestia.ejercicios.includes(e.nombre)),
    )
  const comentar = (
    autor: "cliente" | "entrenador",
    sesionId: string,
    texto: string,
    id?: string,
  ) =>
    ctx.api.pedir<ComentarioSesion>(
      autor === "cliente" ? cliente : ctx.entrenador,
      "POST",
      `/entrenamiento/sesiones/${sesionId}/comentarios`,
      { operacionId: randomUUID(), ejercicioPrescritoId: id ?? null, texto },
    )

  for (const [indice, agendada] of hechas.entries()) {
    const { id, fecha, sesion } = agendada
    const esUltima = indice === hechas.length - 1
    const semana = Math.floor(diasEntre(semanaInicial, fecha) / 7)
    const inicio = instante(fecha, plan.hora[0], plan.hora[1] + ctx.azar.entero(0, 20))
    const tiempoActivoSegundos = ctx.azar.entero(46, 68) * 60
    const enviadoEn = antesDeAhora(new Date(inicio.getTime() + (tiempoActivoSegundos + 240) * 1000))

    let aviso: Molestia | undefined
    let dejado: EjercicioConIds | undefined
    if (molestia && agendada === conMolestia) {
      dejado = sesion.ejercicios.find((e) => molestia.ejercicios.includes(e.nombre))!
      const { zona, intensidad, sintomas, nota } = molestia
      aviso = await ctx.api.pedir<Molestia>(
        cliente,
        "POST",
        `/entrenamiento/sesiones/${id}/molestias`,
        {
          operacionId: randomUUID(),
          ejercicioPrescritoId: dejado.id,
          serie: dejado.series,
          zona,
          intensidad,
          sintomas,
          nota,
        },
      )
    }

    const resultado = await ctx.api.pedir<ResultadoEntrenamiento>(
      cliente,
      "POST",
      `/entrenamiento/sesiones/${id}/enviar`,
      {
        operacionId: randomUUID(),
        revisionPrescripcion: 0,
        revisionBorrador: 0,
        registro: {
          series: registrarSeries(ctx, plan, agendada, semana, dejado),
          notas: ctx.azar.probabilidad(0.2) ? ctx.azar.elegir(plan.notasCliente) : null,
          checkin: {
            sensacion: ctx.azar.entero(3, 5),
            molestia: ctx.azar.probabilidad(0.15) ? "agujetas" : "nada",
          },
          cierre: {
            esfuerzo: ctx.azar.entero(6, 8),
            energia: ctx.azar.entero(3, 5),
            incomodo: aviso !== undefined,
          },
          inicio: inicio.toISOString(),
          tiempoActivoSegundos,
        },
      },
    )
    if (esUltima && plan.preguntaFinal) {
      const { ejercicio, texto } = plan.preguntaFinal
      await comentar(
        "cliente",
        id,
        texto,
        sesion.ejercicios.find((e) => e.nombre === ejercicio)?.id,
      )
    }

    let revisadaEn: Date | null = null
    if (indice < hechas.length - plan.sinRevisarUltimas) {
      await ctx.api.pedir(ctx.entrenador, "PUT", `/entrenamiento/sesiones/${id}/revision`)
      revisadaEn = antesDeAhora(instante(sumarDias(fecha, 1), 9, ctx.azar.entero(0, 50)))
      const vez = (indice + 1) / plan.comentarCada
      if (esUltima && plan.comentarioFinal) await comentar("entrenador", id, plan.comentarioFinal)
      else if (Number.isInteger(vez))
        await comentar("entrenador", id, plan.comentarios[(vez - 1) % plan.comentarios.length]!)
      if (aviso && molestia?.respuesta)
        await ctx.api.pedir(
          ctx.entrenador,
          "POST",
          `/entrenamiento/molestias/${aviso.id}/atender`,
          {
            respuesta: molestia.respuesta,
          },
        )
    }
    await fecharSesion(ctx, cliente.id, resultado, enviadoEn, revisadaEn)
  }
  return hechas.length
}

/** Lo revisado y lo de hace más de tres días ya está leído; lo demás sigue como novedad. */
async function leerNovedades(ctx: ContextoDemo): Promise<void> {
  const novedades = await ctx.prisma.novedadEntrenamiento.findMany({
    where: {
      clienteId: { in: Object.values(ctx.clientes).map((c) => c.id) },
      OR: [
        { creadaEn: { lt: new Date(Date.now() - 3 * 86_400_000) } },
        { audiencia: "entrenador", sesion: { revisadaEn: { not: null } } },
      ],
    },
    select: { id: true, clienteId: true, audiencia: true, creadaEn: true },
  })
  await ctx.prisma.lecturaNovedad.createMany({
    data: novedades.map(({ id, clienteId, audiencia, creadaEn }) => ({
      novedadId: id,
      usuarioId: audiencia === "entrenador" ? ctx.entrenador.id : clienteId,
      leidaEn: antesDeAhora(new Date(creadaEn.getTime() + 12 * 3_600_000)),
    })),
    skipDuplicates: true,
  })
}

/** Tres planes de la demo, sin cargas, como plantillas del entrenador. */
async function sembrarRutinas(ctx: ContextoDemo): Promise<void> {
  const planes = planesDemo(ctx.hoy)
  const plantillas = [
    { clave: "lucia", nombre: "Recomposición · 4 días", dias: [1, 2, 4, 5] },
    { clave: "marcos", nombre: "Fuerza · 3 días", dias: [1, 3, 5] },
    { clave: "sara", nombre: "Iniciación · 2 días", dias: [2, 4] },
  ]
  for (const [i, { clave, nombre, dias }] of plantillas.entries()) {
    const sesiones = planes
      .find((p) => p.clave === clave)!
      .sesiones.slice(0, dias.length)
      .map((demo, n) => conIds(ctx, demo, dias[n]!).rutina)
    for (const { ejercicios } of sesiones)
      for (const { series } of ejercicios) for (const serie of series) serie.pesoKg = null
    const { id } = await ctx.api.pedir<RutinaGuardada>(
      ctx.entrenador,
      "POST",
      "/entrenamiento/rutinas",
      { nombre, patron: { sesiones } },
    )
    await ctx.prisma.rutinaGuardada.update({ where: { id }, data: { id: RUTINAS_DEMO[i]! } })
  }
}

export async function sembrarEntrenamiento(ctx: ContextoDemo): Promise<number> {
  let enviadas = 0
  // Cada cliente es independiente; de dos en dos para no saturar la base.
  await enTandas(
    planesDemo(ctx.hoy),
    async (plan) => {
      // Cada uno con su semilla: el orden en que respondan no cambia las cifras.
      const azar = new Azar(ctx.azar.entero(1, 1e9))
      const hechas = await sembrarPlan({ ...ctx, azar }, plan)
      enviadas += hechas
    },
    2,
  )
  await asignar(
    ctx,
    ctx.ids.javier,
    PLAN_JAVIER,
    sumarDias(lunesDeSemana(ctx.hoy), 7),
    PLAN_JAVIER.sesiones.map((s, i) => conIds(ctx, s, PLAN_JAVIER.dias[i]!)),
  )
  await sembrarRutinas(ctx)
  await leerNovedades(ctx)
  return enviadas
}
