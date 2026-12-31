import {
  AtenderMolestiaSchema,
  CambiarFechaSchema,
  CambiarPrescripcionSchema,
  ComentarSesionSchema,
  SECCIONES_DE_SESION,
  type CoincidenciasDePlan,
  type ComparacionRevision,
  type EjercicioPrescrito,
  type EstadoConsentimiento,
  type ListadoComentarios,
  type ListadoMolestias,
  type ListadoResultados,
  type ListadoSesiones,
  type Molestia,
  type Prescripcion,
  type ResultadoEntrenamiento,
  type ResumenSemanal,
  type ResumenSesion,
  type SesionEntrenador,
  type SesionProgramada,
} from "@alpha-omega/shared"
import { z } from "zod"

import { lunesDeSemana, sumarDias } from "../../agenda/fechas.js"
import { ErrorDeHerramienta, herramienta, validar, type ContextoIa } from "../herramienta.js"
import { aplicarCambios, CambioEscrito, type CambioListo } from "./ajustes-sesion.js"
import {
  faltaConsentimiento,
  Fecha,
  IdCliente,
  leerCliente,
  momentoDe,
  operacionDe,
  recortar,
  sinVacios,
  SOLO_COMPROBADO,
  SoloComprobar,
} from "./ayuda-seguimiento.js"
import { encontrarEnLista, porTandas, resolverEjercicios } from "./ejercicios-por-nombre.js"
import {
  convertirEjercicio,
  EjercicioEscrito,
  exigirSinProblemas,
  type Hallazgos,
} from "./pauta.js"
import { avisosDeKilos } from "./kilos.js"
import { leerEmpezadas, leerSesion, siNoExiste } from "./lecturas-entreno.js"
import {
  cumplimiento,
  estadoDeSesion,
  molestiaLeida,
  resumenDeResultado,
  sesionDeAgenda,
} from "./sesiones-lectura.js"
import { contar, fechaConDia, hechoEnTexto, numero, pautaEnTexto } from "./texto-entreno.js"

const SOLO_ENTRENADOR = ["entrenador"] as const
const IdSesion = z.uuid().describe("Id de la sesión. Sale de ver_sesiones o ver_cliente.")
const MAX_SEMANAS = 8

const porEnviar = ({ enviadoEn, agenda }: ResumenSesion, hoy: string): boolean =>
  !enviadoEn && agenda.fechaActual >= hoy

const verSesiones = herramienta({
  nombre: "ver_sesiones",
  titulo: "Entrenos de un cliente por fechas",
  descripcion:
    "Los entrenos de un cliente por semanas enteras, pasados y futuros, con su id y su estado (enviado, empezado, sin enviar, pendiente). De los enviados da además series hechas, esfuerzo y la nota que dejó. Úsala para saber qué hizo el mes pasado, qué se saltó o qué le toca, y para conseguir el sesion_id que piden ver_sesion, ajustar_sesion, mover_sesion y comentar_sesion.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    desde: Fecha.optional().describe(
      "Por defecto, el lunes de esta semana. Cuenta la semana entera.",
    ),
    semanas: z
      .int()
      .min(1)
      .max(MAX_SEMANAS)
      .default(1)
      .describe(`Cuántas semanas ver desde esa, hasta ${MAX_SEMANAS}.`),
  }),
  async hacer(contexto, { cliente_id, desde, semanas }) {
    const cliente = await leerCliente(contexto, cliente_id)
    const lunes = lunesDeSemana(desde ?? contexto.hoy)
    const base = `/entrenamiento/clientes/${cliente_id}`
    const [listados, { resultados }] = await Promise.all([
      porTandas(
        Array.from({ length: semanas }, (_, i) => sumarDias(lunes, i * 7)),
        (semana) => contexto.pedir<ListadoSesiones>("GET", `${base}/sesiones?semana=${semana}`),
      ),
      contexto.pedir<ListadoResultados>("GET", `${base}/resultados?limite=60`),
    ])
    const enviados = new Map(resultados.map((r) => [r.agenda.id, resumenDeResultado(r)]))
    const sesiones = listados.flatMap((l) => l.sesiones)
    const empezadas = await leerEmpezadas(contexto, sesiones)
    const hechos = sesiones.filter((s) => s.enviadoEn).length
    const porHacer = sesiones.filter((s) => porEnviar(s, contexto.hoy)).length
    return sinVacios({
      cliente: cliente.nombre,
      fechas: `del ${lunes} al ${sumarDias(lunes, semanas * 7 - 1)}`,
      resumen:
        sesiones.length === 0
          ? "No tiene entrenos en esas fechas."
          : `${contar(hechos, "enviado")} de ${sesiones.length - porHacer}${porHacer ? ` hasta hoy, ${porHacer} por hacer` : ""}`,
      sesiones: sesiones.map((s) => ({
        ...sesionDeAgenda(s, contexto.hoy, empezadas),
        ...enviados.get(s.agenda.id),
      })),
    })
  },
})

function comoLlego({ checkin, cierre, tiempoActivoSegundos }: ResultadoEntrenamiento) {
  return sinVacios({
    sensacion_al_empezar: checkin && `${checkin.sensacion}/5`,
    molestia_al_empezar: checkin?.molestia,
    esfuerzo: cierre && `${cierre.esfuerzo}/10`,
    energia_al_acabar: cierre && `${cierre.energia}/5`,
    algo_le_resulto_incomodo: cierre?.incomodo || null,
    minutos: tiempoActivoSegundos ? Math.round(tiempoActivoSegundos / 60) : null,
  })
}

function evolucion({ marcas, estado }: ComparacionRevision["ejercicios"][number]): string {
  const [actual, ...antes] = marcas.map((m) => `${numero(m.pesoKg)} kg × ${m.repeticiones}`)
  const previas = antes.map((marca, i) => `${marca} (${marcas[i + 1]!.fecha})`)
  return `Mejor serie ${actual}; antes ${previas.join(" y ")}${estado ? `. ${estado}` : ""}`
}

const ejercicioPautado = (e: EjercicioPrescrito, i: number) => ({
  n: i + 1,
  ejercicio: e.nombre,
  seccion: e.seccion && e.seccion !== "principal" ? e.seccion : null,
  pauta: pautaEnTexto(e),
  nota: [e.nota, e.indicaciones].filter(Boolean).join(" · ") || null,
})

const verSesion = herramienta({
  nombre: "ver_sesion",
  titulo: "Ver un entreno",
  descripcion:
    "Un entreno concreto. Si el cliente ya lo envió: lo pautado frente a lo hecho serie a serie, la evolución frente a las sesiones anteriores, cómo llegó y acabó, su nota, las molestias y los comentarios. Si está pendiente: la pauta numerada y la revision que pide ajustar_sesion.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({ sesion_id: IdSesion }),
  async hacer(contexto, { sesion_id: id }) {
    const sesion = await leerSesion(contexto, id)
    const { agenda, prescripcion } = sesion
    const cabecera = {
      cliente: sesion.nombreCliente,
      cliente_id: agenda.clienteId,
      sesion: prescripcion.nombre,
      sesion_id: id,
      fecha: fechaConDia(agenda.fechaActual),
      movida_desde: agenda.fechaOriginal !== agenda.fechaActual ? agenda.fechaOriginal : null,
      fase: prescripcion.fase?.nombre,
      nota_de_la_sesion: prescripcion.nota,
    }
    if (!sesion.enviadoEn)
      return sinVacios({
        ...cabecera,
        estado: estadoDeSesion(sesion, contexto.hoy, !sesion.permiteAjuste),
        se_puede_ajustar: sesion.permiteAjuste
          ? "sí"
          : "no: el cliente ya la ha empezado y su pauta se conserva",
        revision: sesion.revisionPrescripcion,
        duracion: prescripcion.duracion,
        circuito: prescripcion.circuito && contar(prescripcion.circuito.vueltas, "vuelta"),
        ejercicios: prescripcion.ejercicios.map((e, i) => sinVacios(ejercicioPautado(e, i))),
      })

    const base = `/entrenamiento/sesiones/${id}`
    const [resultado, comparacion, { comentarios }, { molestias }, salud] = await Promise.all([
      contexto.pedir<ResultadoEntrenamiento>("GET", `${base}/resultado`),
      contexto.pedir<ComparacionRevision>("GET", `${base}/comparacion`),
      contexto.pedir<ListadoComentarios>("GET", `${base}/comentarios`),
      contexto.pedir<ListadoMolestias>(
        "GET",
        `/entrenamiento/clientes/${agenda.clienteId}/molestias?limite=100`,
      ),
      contexto.pedir<EstadoConsentimiento>(
        "GET",
        `/seguimiento/clientes/${agenda.clienteId}/consentimiento`,
      ),
    ])
    const series = new Map(resultado.series.map((s) => [s.serieId, s]))
    const comparados = new Map(comparacion.ejercicios.map((e) => [e.ejercicioId, evolucion(e)]))
    return sinVacios({
      ...cabecera,
      estado: `enviado el ${momentoDe(sesion.enviadoEn)}`,
      series_hechas: cumplimiento(resultado),
      ...comoLlego(resultado),
      nota_del_cliente: resultado.notas,
      ejercicios: resultado.prescripcion.ejercicios.map((e, i) => {
        const hechas = e.series.flatMap((s) => {
          const real = series.get(s.id)
          return real?.hecha ? [hechoEnTexto(real.valores)] : []
        })
        return sinVacios({
          ...ejercicioPautado(e, i),
          hecho: hechas.length > 0 ? hechas.join(", ") : "nada",
          series_sin_hacer: e.series.length - hechas.length || null,
          evolucion: comparados.get(e.ejercicioId),
        })
      }),
      molestias: salud.vigente
        ? molestias.filter((m) => m.sesionId === id).map(molestiaLeida)
        : "No se enseñan sin su consentimiento de datos de salud.",
      comentarios: comentarios.map((c) =>
        sinVacios({
          cuando: momentoDe(c.creadoEn),
          sobre: c.ejercicio,
          ...(c.autor.rol === "cliente"
            ? { comentario_del_cliente: c.texto }
            : { comentario_tuyo: c.texto }),
        }),
      ),
    })
  },
})

type Objetivo = { sesion: SesionEntrenador; hecho: string[]; avisos: string[]; cuerpo: unknown }

/**
 * Las sesiones pendientes que salen de la misma sesión de la semana tipo. Se reconocen porque
 * comparten los identificadores de sus ejercicios; el nombre puede repetirse o cambiarse.
 */
async function siguientes(
  contexto: ContextoIa,
  { agenda, prescripcion }: SesionEntrenador,
): Promise<SesionEntrenador[]> {
  const base = `/entrenamiento/clientes/${agenda.clienteId}`
  const lunes = lunesDeSemana(agenda.fechaActual)
  const { planes } = await contexto.pedir<CoincidenciasDePlan>(
    "GET",
    `${base}/coincidencias?semana=${lunes}&semanas=1`,
  )
  const hasta = planes.reduce((ultima, p) => (p.hasta > ultima ? p.hasta : ultima), lunes)
  const semanas: string[] = []
  for (let semana = lunes; semana <= hasta; semana = sumarDias(semana, 7)) semanas.push(semana)
  const listados = await porTandas(semanas, (semana) =>
    contexto.pedir<ListadoSesiones>("GET", `${base}/sesiones?semana=${semana}`),
  )
  const ids = listados
    .flatMap((l) => l.sesiones)
    .filter(
      (s) => s.agenda.id !== agenda.id && !s.enviadoEn && s.agenda.fechaActual > agenda.fechaActual,
    )
    .map((s) => s.agenda.id)
  const propios = new Set(prescripcion.ejercicios.map((e) => e.id))
  const sesiones = await porTandas(ids, (id) => leerSesion(contexto, id))
  return sesiones.filter((s) => s.prescripcion.ejercicios.some((e) => propios.has(e.id)))
}

/** La fase la pone el plan: no se envía al cambiar una pauta. */
const sinFase = ({ fase: _, ...pauta }: Prescripcion): Omit<Prescripcion, "fase"> => pauta

const ajustarSesion = herramienta({
  nombre: "ajustar_sesion",
  titulo: "Ajustar la pauta de un entreno",
  descripcion:
    "Cambia un entreno que el cliente aún no ha empezado: kilos, series, repeticiones, RIR, descanso, notas, sustituir o quitar un ejercicio y añadir otros. Con alcance esta_y_siguientes aplica lo mismo a esa sesión en el resto del plan (en una descarga mantiene la proporción de kilos y series). Lee antes ver_sesion y envía su revision. Por defecto solo comprueba: enseña el antes y el después, con sus avisos. El cliente recibe un aviso cuando se guarda.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    sesion_id: IdSesion,
    revision: z
      .int()
      .describe(
        "La revision que devuelve ver_sesion. Evita aplicar dos veces el mismo cambio o pisar otro.",
      ),
    alcance: z
      .enum(["solo_esta", "esta_y_siguientes"])
      .default("solo_esta")
      .describe("Si dudas, pregunta al entrenador."),
    cambios: z.array(CambioEscrito).max(40).default([]).describe("Uno por ejercicio que cambia."),
    anadir: z
      .array(EjercicioEscrito)
      .max(20)
      .default([])
      .describe("Ejercicios nuevos; van al final de su sección."),
    nombre: z.string().max(120).optional().describe("Nombre nuevo de la sesión."),
    nota_de_la_sesion: z
      .string()
      .max(300)
      .optional()
      .describe("Nota para el cliente sobre toda la sesión. Vacía, la quita."),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, e) {
    if (
      e.cambios.length + e.anadir.length === 0 &&
      e.nombre === undefined &&
      e.nota_de_la_sesion === undefined
    )
      throw new ErrorDeHerramienta("No has dicho qué cambiar.")
    const sesion = await leerSesion(contexto, e.sesion_id)
    if (!sesion.permiteAjuste)
      throw new ErrorDeHerramienta(
        `«${sesion.prescripcion.nombre}» de ${sesion.nombreCliente} ya está empezada o enviada y no se puede cambiar. Ajusta la siguiente (ver_sesiones).`,
      )
    if (sesion.revisionPrescripcion !== e.revision)
      throw new ErrorDeHerramienta(
        `La sesión ha cambiado desde que la leíste (revisión ${sesion.revisionPrescripcion}, enviaste la ${e.revision}). Puede que tu cambio ya esté hecho: vuelve a leerla con ver_sesion.`,
      )

    const pautados = sesion.prescripcion.ejercicios
    const resueltos = await resolverEjercicios(contexto, [
      ...e.cambios.flatMap((c) => c.cambiar_por ?? []),
      ...e.anadir.map((a) => a.ejercicio),
    ])
    const problemas = [...resueltos.values()].flatMap((r) => ("fallo" in r ? [r.fallo] : []))
    const cambios = e.cambios.flatMap((cambio): CambioListo[] => {
      const cual =
        typeof cambio.ejercicio === "number" || /^\d+$/.test(cambio.ejercicio)
          ? pautados[Number(cambio.ejercicio) - 1]
          : encontrarEnLista(cambio.ejercicio, pautados)
      if (!cual) {
        const lista = pautados.map((p, i) => `${i + 1}. ${p.nombre}`).join(", ")
        problemas.push(
          `No sé a qué ejercicio de la sesión te refieres con «${cambio.ejercicio}». Son: ${lista}`,
        )
        return []
      }
      const nuevo = cambio.cambiar_por ? resueltos.get(cambio.cambiar_por) : undefined
      return [
        {
          ...cambio,
          idPrescrito: cual.id,
          ...(nuevo && "ejercicio" in nuevo && { sustituto: nuevo.ejercicio }),
        },
      ]
    })
    const hallazgos: Hallazgos = { problemas, avisos: [] }
    const anadidos = e.anadir.flatMap((escrito, i): EjercicioPrescrito[] => {
      const resolucion = resueltos.get(escrito.ejercicio)
      if (!resolucion || "fallo" in resolucion) return []
      const vueltas = sesion.prescripcion.circuito?.vueltas
      if (escrito.seccion === "circuito" && !vueltas)
        problemas.push(`${resolucion.ejercicio.nombre}: esta sesión no tiene circuito`)
      const nuevo = convertirEjercicio(escrito, resolucion.ejercicio, vueltas, hallazgos)
      if (!nuevo) return []
      // Los mismos en cada semana: así un ajuste posterior encuentra también las siguientes.
      const raiz = operacionDe(e.sesion_id, e.revision, i)
      return [
        {
          ...nuevo,
          id: raiz,
          nombre: resolucion.ejercicio.nombre,
          series: nuevo.series.map((s, n) => ({ ...s, id: operacionDe(raiz, n) })),
        },
      ]
    })
    exigirSinProblemas(problemas)

    const preparar = (actual: SesionEntrenador): Objetivo | null => {
      const pauta = sinFase(actual.prescripcion)
      const aplicado = aplicarCambios(actual.prescripcion, cambios, sesion.prescripcion.fase)
      exigirSinProblemas(aplicado.problemas)
      const hecho = [
        ...aplicado.hecho,
        ...anadidos.map((a) => `Se añade ${a.nombre}: ${pautaEnTexto(a)}`),
        ...(e.nombre && e.nombre !== pauta.nombre ? [`Se llamará «${e.nombre}»`] : []),
        ...(e.nota_de_la_sesion !== undefined ? ["Cambia la nota de la sesión"] : []),
      ]
      if (hecho.length === 0) return null
      const { nota, ...resto } = pauta
      const notaNueva = e.nota_de_la_sesion === undefined ? nota : e.nota_de_la_sesion.trim()
      const cuerpo = validar(CambiarPrescripcionSchema, {
        ...resto,
        ...(notaNueva && { nota: notaNueva }),
        nombre: e.nombre ?? pauta.nombre,
        revisionPrescripcion: actual.revisionPrescripcion,
        ejercicios: insertar(aplicado.ejercicios, anadidos).map(({ nombre: _, ...x }) => x),
      })
      return { sesion: actual, hecho, avisos: aplicado.avisos, cuerpo }
    }

    const primera = preparar(sesion)
    if (!primera)
      return {
        cliente: sesion.nombreCliente,
        hecho: "La sesión ya estaba así: no se ha cambiado nada.",
      }
    const demas = e.alcance === "solo_esta" ? [] : await siguientes(contexto, sesion)
    const empezadas = demas.filter((s) => !s.permiteAjuste)
    const objetivos = [
      primera,
      ...demas.filter((s) => s.permiteAjuste).flatMap((s) => preparar(s) ?? []),
    ]
    const enLista = ({ sesion: s, hecho }: Objetivo) => ({
      fecha: fechaConDia(s.agenda.fechaActual),
      sesion_id: s.agenda.id,
      ...(s.prescripcion.fase && { fase: s.prescripcion.fase.nombre }),
      cambios: hecho,
    })
    const comun = {
      cliente: sesion.nombreCliente,
      sesion: sesion.prescripcion.nombre,
      avisos: [
        ...hallazgos.avisos,
        ...primera.avisos,
        ...avisosDeKilos(anadidos, new Map(anadidos.map((a) => [a.ejercicioId, a.nombre]))),
        ...empezadas.map(
          (s) => `La del ${s.agenda.fechaActual} ya está empezada y se queda como estaba.`,
        ),
      ],
    }
    if (e.solo_comprobar)
      return sinVacios({
        ...comun,
        hecho: SOLO_COMPROBADO,
        cambiarian: objetivos.map(enLista),
      })

    // Una a una y empezando por la leída: si se repite la llamada, su revisión la detiene.
    const cambiadas: Objetivo[] = []
    const fallidas: { fecha: string; sesion_id: string; motivo: string }[] = []
    for (const objetivo of objetivos)
      try {
        const { id } = objetivo.sesion.agenda
        await contexto.pedir("PATCH", `/entrenamiento/sesiones/${id}/prescripcion`, objetivo.cuerpo)
        cambiadas.push(objetivo)
      } catch (error) {
        if (!(error instanceof ErrorDeHerramienta) || cambiadas.length === 0) throw error
        fallidas.push({
          fecha: objetivo.sesion.agenda.fechaActual,
          sesion_id: objetivo.sesion.agenda.id,
          motivo: error.message,
        })
      }
    const { visibles, aviso } = recortar(cambiadas.map(enLista), 12)
    return sinVacios({
      ...comun,
      hecho: `${contar(cambiadas.length, "sesión cambiada", "sesiones cambiadas")}.`,
      cambiadas: visibles,
      aviso_cambiadas: aviso,
      no_cambiadas: fallidas,
    })
  },
})

/** Cada ejercicio nuevo, detrás del último de su sección. */
function insertar(
  actuales: readonly EjercicioPrescrito[],
  nuevos: readonly EjercicioPrescrito[],
): Prescripcion["ejercicios"] {
  const orden = (e: EjercicioPrescrito): number =>
    SECCIONES_DE_SESION.indexOf(e.seccion ?? "principal")
  const lista = [...actuales]
  for (const nuevo of nuevos) {
    const siguiente = lista.findIndex((e) => orden(e) > orden(nuevo))
    lista.splice(siguiente < 0 ? lista.length : siguiente, 0, nuevo)
  }
  return lista
}

const moverSesion = herramienta({
  nombre: "mover_sesion",
  titulo: "Cambiar de día un entreno",
  descripcion:
    "Pasa un entreno no enviado a otro día de su misma semana (lunes a domingo). La app no permite llevarlo a otra semana. El cliente recibe un aviso.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    sesion_id: IdSesion,
    fecha: Fecha.describe("El día nuevo, AAAA-MM-DD."),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { sesion_id, fecha, solo_comprobar }) {
    const { agenda, prescripcion, nombreCliente, enviadoEn } = await leerSesion(contexto, sesion_id)
    if (enviadoEn)
      throw new ErrorDeHerramienta("Ese entreno ya está enviado y no puede cambiar de día.")
    const lunes = lunesDeSemana(agenda.fechaOriginal)
    if (lunesDeSemana(fecha) !== lunes)
      throw new ErrorDeHerramienta(
        `Solo se puede mover dentro de su semana: del ${lunes} al ${sumarDias(lunes, 6)}.`,
      )
    const comun = {
      cliente: nombreCliente,
      sesion: prescripcion.nombre,
      antes: fechaConDia(agenda.fechaActual),
      ahora: fechaConDia(fecha),
    }
    if (agenda.fechaActual === fecha) return { ...comun, hecho: "Ya estaba ese día." }
    const { sesiones } = await contexto.pedir<ListadoSesiones>(
      "GET",
      `/entrenamiento/clientes/${agenda.clienteId}/sesiones?semana=${lunes}`,
    )
    const mismoDia = sesiones
      .filter((s) => s.agenda.fechaActual === fecha)
      .map((s) => s.nombre)
      .join(", ")
    const avisos = [
      mismoDia && `Ese día ya tiene: ${mismoDia}.`,
      fecha < contexto.hoy && "Ese día ya ha pasado.",
    ].filter(Boolean)
    if (!solo_comprobar)
      await contexto.pedir<SesionProgramada>(
        "PATCH",
        `/agenda/sesiones/${sesion_id}/fecha`,
        validar(CambiarFechaSchema, { fecha, revision: agenda.revision }),
      )
    return sinVacios({
      ...comun,
      hecho: solo_comprobar ? SOLO_COMPROBADO : "Entreno movido.",
      avisos,
    })
  },
})

const comentarSesion = herramienta({
  nombre: "comentar_sesion",
  titulo: "Comentar un entreno al cliente",
  descripcion:
    "Le deja al cliente un comentario en un entreno que ya envió, sobre toda la sesión o sobre un ejercicio, y le llega un aviso. También puede marcar la sesión como revisada. Lee antes ver_sesion para no escribir algo que no encaje con lo que hizo, y enseña el texto al entrenador: se publica con su nombre.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    sesion_id: IdSesion,
    texto: z
      .string()
      .max(2000)
      .optional()
      .describe("Lo que leerá el cliente, con la voz del entrenador."),
    ejercicio: z
      .string()
      .optional()
      .describe("Nombre del ejercicio de la sesión, si el comentario es sobre uno."),
    marcar_revisada: z.boolean().default(false).describe("Marca además la sesión como revisada."),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { sesion_id, texto, ejercicio, marcar_revisada, solo_comprobar }) {
    if (!texto?.trim() && !marcar_revisada)
      throw new ErrorDeHerramienta("Escribe un texto o pide marcar la sesión como revisada.")
    const { prescripcion, nombreCliente, enviadoEn, agenda } = await leerSesion(contexto, sesion_id)
    if (!enviadoEn)
      throw new ErrorDeHerramienta(
        `${nombreCliente} aún no ha enviado «${prescripcion.nombre}» del ${agenda.fechaActual}. Solo se comentan entrenos enviados.`,
      )
    const hecho: string[] = []
    const sesion = `${prescripcion.nombre}, ${fechaConDia(agenda.fechaActual)}`
    if (texto?.trim()) {
      const sobre = ejercicio ? encontrarEnLista(ejercicio, prescripcion.ejercicios) : null
      if (ejercicio && !sobre)
        throw new ErrorDeHerramienta(
          `«${ejercicio}» no está en la sesión. Sus ejercicios: ${prescripcion.ejercicios.map((e) => e.nombre).join(", ")}.`,
        )
      const comentario = validar(ComentarSesionSchema, {
        operacionId: operacionDe("comentario", sesion_id, sobre?.id ?? null, texto.trim()),
        ejercicioPrescritoId: sobre?.id ?? null,
        texto,
      })
      if (solo_comprobar)
        return {
          hecho: SOLO_COMPROBADO,
          cliente: nombreCliente,
          sesion,
          leera: comentario.texto,
          sobre: sobre?.nombre ?? "toda la sesión",
          ...(marcar_revisada && { ademas: "Se marcará como revisada." }),
        }
      await contexto.pedir("POST", `/entrenamiento/sesiones/${sesion_id}/comentarios`, comentario)
      hecho.push(`Comentario enviado${sobre ? ` sobre ${sobre.nombre}` : ""}`)
    }
    // Marcarla como revisada no le llega a nadie: no espera al sí.
    if (marcar_revisada) {
      await contexto.pedir("PUT", `/entrenamiento/sesiones/${sesion_id}/revision`)
      hecho.push("Sesión marcada como revisada")
    }
    return {
      cliente: nombreCliente,
      sesion,
      hecho: `${hecho.join(". ")}.`,
    }
  },
})

const verMolestias = herramienta({
  nombre: "ver_molestias",
  titulo: "Molestias de un cliente",
  descripcion:
    'Las molestias que un cliente ha avisado entrenando: zona, intensidad, síntomas, ejercicio y su nota. Por defecto, solo las abiertas. Con cuales: "todas" incluye las atendidas, para ver si una zona se repite antes de elegir ejercicios.',
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    cuales: z
      .enum(["abiertas", "todas"])
      .default("abiertas")
      .describe("todas incluye las atendidas."),
  }),
  async hacer(contexto, { cliente_id, cuales }) {
    const cliente = await leerCliente(contexto, cliente_id)
    const falta = await faltaConsentimiento(contexto, cliente)
    if (falta) return { cliente: cliente.nombre, molestias: `No se enseñan: ${falta}` }
    const { molestias, total } = await contexto.pedir<ListadoMolestias>(
      "GET",
      `/entrenamiento/clientes/${cliente_id}/molestias?estado=${cuales === "abiertas" ? "abierta" : "todas"}&limite=30`,
    )
    const { visibles, aviso } = recortar(molestias.map(molestiaLeida), 30, total)
    return sinVacios({
      cliente: cliente.nombre,
      resumen:
        total === 0 ? `No tiene molestias${cuales === "abiertas" ? " abiertas" : ""}.` : null,
      molestias: visibles,
      aviso,
    })
  },
})

/**
 * La API no lee una molestia suelta. El resumen de la semana trae las abiertas de todos los
 * clientes activos: dice de quién es, y su ficha, qué contó.
 */
/** Contestar no cambia el plan: lo que viene, para ver si lo dicho obliga a ajustarlo. */
async function proximosEntrenos(
  contexto: ContextoIa,
  clienteId: string,
): Promise<Record<string, unknown>> {
  const lunes = lunesDeSemana(contexto.hoy)
  const listados = await Promise.all(
    [lunes, sumarDias(lunes, 7)].map((semana) =>
      contexto.pedir<ListadoSesiones>(
        "GET",
        `/entrenamiento/clientes/${clienteId}/sesiones?semana=${semana}`,
      ),
    ),
  )
  const pendientes = listados
    .flatMap((l) => l.sesiones)
    .filter((s) => porEnviar(s, contexto.hoy))
    .slice(0, 4)
  if (pendientes.length === 0) return {}
  const leidas = await porTandas(pendientes, (s) => leerSesion(contexto, s.agenda.id))
  return {
    sus_proximos_entrenos: leidas.map(({ agenda, prescripcion }) => ({
      fecha: fechaConDia(agenda.fechaActual),
      sesion: prescripcion.nombre,
      sesion_id: agenda.id,
      ejercicios: prescripcion.ejercicios.map((e) => e.nombre),
    })),
    ojo: "La respuesta no cambia el plan. Si le dices que quite un ejercicio o baje la carga y sigue en estos entrenos, avisa al entrenador y ofrécele cambiarlos con ajustar_sesion.",
  }
}

async function buscarMolestia(contexto: ContextoIa, id: string): Promise<Record<string, unknown>> {
  const { clientes } = await contexto.pedir<ResumenSemanal>(
    "GET",
    `/entrenamiento/resumen-semanal?semana=${lunesDeSemana(contexto.hoy)}`,
  )
  const de = clientes.find((c) => c.molestiasAbiertas.some((m) => m.id === id))
  if (!de)
    return {
      aviso:
        "No está entre las molestias abiertas: puede que ya esté atendida o que el cliente esté de baja. Compruébalo con ver_molestias.",
    }
  const cliente = await leerCliente(contexto, de.clienteId)
  const falta = await faltaConsentimiento(contexto, cliente)
  if (falta) return { cliente: cliente.nombre, molestia: `No se enseña: ${falta}` }
  const { molestias } = await contexto.pedir<ListadoMolestias>(
    "GET",
    `/entrenamiento/clientes/${cliente.id}/molestias?estado=abierta&limite=100`,
  )
  const molestia = molestias.find((m) => m.id === id)
  return {
    cliente: cliente.nombre,
    ...(molestia && { molestia: molestiaLeida(molestia) }),
    ...(await proximosEntrenos(contexto, cliente.id)),
  }
}

const atenderMolestia = herramienta({
  nombre: "atender_molestia",
  titulo: "Responder a una molestia",
  descripcion:
    "Contesta al aviso de molestia de un cliente y lo da por atendido. Solo admite una respuesta y no se puede cambiar, así que enseña antes el texto al entrenador. No des diagnósticos ni consejos médicos: si es roja o se repite, lo prudente es parar y consultar a un profesional sanitario. Si hay que cambiar el entreno, usa después ajustar_sesion.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    molestia_id: z.uuid().describe("Sale de ver_cliente, ver_molestias o ver_sesion."),
    respuesta: z.string().max(1000).describe("Lo que leerá el cliente, hasta 1000 caracteres."),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { molestia_id, respuesta, solo_comprobar }) {
    const datos = validar(AtenderMolestiaSchema, { respuesta })
    if (solo_comprobar)
      return {
        hecho: SOLO_COMPROBADO,
        ...(await buscarMolestia(contexto, molestia_id)),
        leera: datos.respuesta,
      }
    const atendida = await siNoExiste(
      contexto.pedir<Molestia>("POST", `/entrenamiento/molestias/${molestia_id}/atender`, datos),
      "No hay ninguna molestia con ese id. El molestia_id sale de ver_molestias, ver_cliente o ver_sesion.",
    )
    const cliente = await leerCliente(contexto, atendida.clienteId)
    return {
      hecho: "Respuesta enviada y molestia atendida.",
      cliente: cliente.nombre,
      molestia: molestiaLeida(atendida),
      ...(await proximosEntrenos(contexto, cliente.id)),
    }
  },
})

export const HERRAMIENTAS_DE_SESIONES = [
  verSesiones,
  verSesion,
  ajustarSesion,
  moverSesion,
  comentarSesion,
  verMolestias,
  atenderMolestia,
]
