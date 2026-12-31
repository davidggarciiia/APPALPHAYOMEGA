import {
  AsignarPlanSchema,
  CambiarBloqueSchema,
  faseDeSemana,
  type AjustesDeFase,
  type AsignarPlan,
  type CoincidenciasDePlan,
  type EjercicioEnRutina,
  type FaseDeBloque,
  type ListadoSesiones,
  type PlanAsignado,
  type PlanConPatron,
  type PlanVigente,
  type PlanVigenteRespuesta,
} from "@alpha-omega/shared"
import { z } from "zod"

import { lunesDeSemana, sumarDias } from "../../agenda/fechas.js"
import { ErrorDeHerramienta, herramienta, validar, type ContextoIa } from "../herramienta.js"
import {
  Fecha,
  IdCliente,
  leerCliente,
  operacionDe,
  sinVacios,
  SOLO_COMPROBADO,
  SoloComprobar,
  type Persona,
} from "./ayuda-seguimiento.js"
import { ajustarFases, cambiarDias, leerBase, ponerCargas } from "./base-de-plan.js"
import { fichasDeEjercicios, porTandas } from "./ejercicios-por-nombre.js"
import { conIdsPropios } from "./identificadores.js"
import { avisosDeKilos, leerMarcas, marca, mayorPeso } from "./kilos.js"
import { leerPlan, leerSesion, siNoExiste } from "./lecturas-entreno.js"
import {
  BloqueEscrito,
  escribirBloque,
  escribirSesiones,
  leerBloque,
  porcentaje,
  SesionesEscritas,
} from "./pauta.js"
import { contar, DIAS, fechaConDia, numero, pautaEnTexto, rango } from "./texto-entreno.js"

const SOLO_ENTRENADOR = ["entrenador"] as const
type Coincidente = CoincidenciasDePlan["planes"][number]

export const finDe = (plan: Pick<PlanVigente, "semanaInicial" | "semanas">): string =>
  sumarDias(plan.semanaInicial, plan.semanas * 7 - 1)

/** Los planes con entrenos sin empezar desde mañana. Uno sustituido ya no está aquí. */
export async function leerPendientes(
  contexto: ContextoIa,
  clienteId: string,
): Promise<Coincidente[]> {
  const { planes } = await contexto.pedir<CoincidenciasDePlan>(
    "GET",
    `/entrenamiento/clientes/${clienteId}/coincidencias?semana=${lunesDeSemana(contexto.hoy)}&semanas=52`,
  )
  return planes
}

export function loQueQueda(planId: string, pendientes: readonly Coincidente[]): string {
  const plan = pendientes.find((p) => p.id === planId)
  return plan
    ? `${contar(plan.sesiones, "entreno")} sin empezar desde mañana, hasta el ${plan.hasta}`
    : "ningún entreno sin empezar desde mañana"
}

/**
 * La semana tipo guarda los kilos del primer día. Aquí van los del próximo entreno, que pueden
 * haber subido con ajustar_sesion, y su marca reciente: de ahí parte el bloque siguiente.
 */
async function kilosAhora(
  contexto: ContextoIa,
  { clienteId, patron }: PlanConPatron,
  nombreDe: (ejercicioId: string) => string,
): Promise<string[]> {
  const lunes = lunesDeSemana(contexto.hoy)
  const [marcas, ...listados] = await Promise.all([
    leerMarcas(contexto, clienteId),
    ...[lunes, sumarDias(lunes, 7)].map((semana) =>
      contexto.pedir<ListadoSesiones>(
        "GET",
        `/entrenamiento/clientes/${clienteId}/sesiones?semana=${semana}`,
      ),
    ),
  ])
  const proximas = await porTandas(
    listados
      .flatMap((l) => l.sesiones)
      .filter((s) => !s.enviadoEn && s.agenda.fechaActual >= contexto.hoy),
    (s) => leerSesion(contexto, s.agenda.id),
  )
  return patron.sesiones.flatMap((sesion) =>
    sesion.ejercicios.flatMap((e) => {
      if (e.tipoCarga === "sinCarga" || e.seccion === "calentamiento") return []
      const inicio = mayorPeso(e.series)
      const reciente = marcas.get(e.ejercicioId)
      // Cada semana conserva los identificadores de la semana tipo.
      const proxima = proximas.find((s) => s.prescripcion.ejercicios.some((x) => x.id === e.id))
      const pautado = proxima?.prescripcion.ejercicios.find((x) => x.id === e.id)
      const kilos = pautado ? mayorPeso(pautado.series) : null
      if (!reciente && (kilos === null || kilos === inicio)) return []
      const fase = proxima?.prescripcion.fase
      return [
        [
          `${sesion.nombre} · ${nombreDe(e.ejercicioId)}: empezó ${inicio === null ? "sin kilos fijados" : `con ${numero(inicio)} kg`}`,
          proxima &&
            kilos !== null &&
            `pautado el ${proxima.agenda.fechaActual}${fase ? ` (${fase.nombre})` : ""}: ${numero(kilos)} kg`,
          reciente && `mejor marca reciente, de cualquier día: ${marca(reciente)}`,
        ]
          .filter(Boolean)
          .join("; "),
      ]
    }),
  )
}

const verPlan = herramienta({
  nombre: "ver_plan",
  titulo: "Ver el plan de un cliente",
  descripcion:
    "El plan de entrenamiento de un cliente: fechas, bloque (objetivos, fases, notas) y la semana tipo completa. Las sesiones vienen escritas igual que las pide publicar_plan, así que para preparar el siguiente bloque puedes copiarlas, cambiar lo que haga falta y enviarlas. Sus kilos son los del primer día del plan: para el bloque siguiente parte de kilos_ahora, que trae los del próximo entreno y su mejor marca reciente. Los demás ajustes hechos a sesiones sueltas se ven con ver_sesion.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente.optional(),
    fecha: Fecha.optional().describe(
      "Con cliente_id: el plan que tiene ese día. Por defecto, el de hoy o, si no hay, el que empieza la semana que viene.",
    ),
    plan_id: z.uuid().optional().describe("En lugar de cliente_id, si ya sabes qué plan es."),
  }),
  async hacer(contexto, { cliente_id, fecha, plan_id }) {
    let id = plan_id
    if (!id) {
      if (!cliente_id) throw new ErrorDeHerramienta("Indica cliente_id o plan_id.")
      const lunes = lunesDeSemana(fecha ?? contexto.hoy)
      for (const semana of fecha ? [lunes] : [lunes, sumarDias(lunes, 7)]) {
        const { plan } = await siNoExiste(
          contexto.pedir<PlanVigenteRespuesta>(
            "GET",
            `/entrenamiento/clientes/${cliente_id}/plan?semana=${semana}`,
          ),
          "No hay ningún cliente con ese id. El cliente_id sale de buscar_clientes.",
        )
        if ((id = plan?.id)) break
      }
      if (!id) {
        const { nombre } = await leerCliente(contexto, cliente_id)
        return { cliente: nombre, plan: "No tiene ningún plan en esas fechas." }
      }
    }
    const plan = await leerPlan(contexto, id)
    const [cliente, fichas, pendientes] = await Promise.all([
      leerCliente(contexto, plan.clienteId),
      fichasDeEjercicios(
        contexto,
        plan.patron.sesiones.flatMap((s) => s.ejercicios.map((e) => e.ejercicioId)),
      ),
      leerPendientes(contexto, plan.clienteId),
    ])
    const nombreDe = (e: string): string => fichas.get(e)?.nombre ?? e
    const semana =
      (Date.parse(lunesDeSemana(contexto.hoy)) - Date.parse(plan.semanaInicial)) / 604_800_000 + 1
    return sinVacios({
      cliente: cliente.nombre,
      cliente_id: cliente.id,
      plan: plan.nombre,
      plan_id: plan.id,
      fechas: `del ${plan.semanaInicial} al ${finDe(plan)}`,
      semanas: plan.semanas,
      semana_actual: semana >= 1 && semana <= plan.semanas ? semana : null,
      quedan: loQueQueda(plan.id, pendientes),
      fase_actual: faseDeSemana(plan.bloque?.fases ?? [], semana)?.nombre,
      bloque: plan.bloque && escribirBloque(plan.bloque),
      kilos_ahora: await kilosAhora(contexto, plan, nombreDe),
      sesiones: escribirSesiones(plan.patron, nombreDe),
    })
  },
})

/** El mismo encargo ya publicado y vivo: sus identificadores salen de su contenido. */
async function yaPublicado(
  contexto: ContextoIa,
  planes: readonly Coincidente[],
  solicitud: Pick<AsignarPlan, "patron">,
): Promise<Coincidente | undefined> {
  for (const plan of planes) {
    const { patron } = await leerPlan(contexto, plan.id)
    if (patron.sesiones[0]!.id === solicitud.patron.sesiones[0]!.id) return plan
  }
  return undefined
}

/** Lo que una fase no va a cambiar, que es lo que nadie espera de una descarga. */
function avisosDeFases(
  { patron, bloque }: AsignarPlan,
  nombres: ReadonlyMap<string, string>,
): string[] {
  const fases = (cambia: (a: AjustesDeFase) => boolean): string =>
    [
      ...new Set(
        bloque?.fases.flatMap((f) => (f.ajustes && cambia(f.ajustes) ? `«${f.nombre}»` : [])),
      ),
    ].join(" y ")
  const cuales = (elegir: (e: EjercicioEnRutina) => boolean | undefined): string =>
    [
      ...new Set(
        patron.sesiones.flatMap((s) =>
          s.ejercicios.filter(elegir).map((e) => nombres.get(e.ejercicioId)),
        ),
      ),
    ].join(", ")
  const deKilos = fases((a) => (a.factorCarga ?? 1) !== 1)
  const deSeries = fases((a) => (a.factorSeries ?? 1) < 1)
  const sinKilos = cuales((e) => e.tipoCarga === "conCargaExterna" && mayorPeso(e.series) === null)
  const basicos = cuales((e) => e.compuesto)
  return [
    ...(deKilos && sinKilos
      ? [
          `${deKilos} no cambiará los kilos de: ${sinKilos}. No los tienen fijados, así que no hay de dónde bajar o subir. Ponles kg (mira ver_progresion) o explícalo en el detalle de la fase.`,
        ]
      : []),
    ...(deSeries && basicos
      ? [
          `${deSeries} solo quita series a los accesorios. Conservan todas las suyas: ${basicos}. Para quitárselas también, no los marques como compuesto (irán con el RIR de los accesorios) o, ya publicado, usa ajustar_sesion en los entrenos de esa fase.`,
        ]
      : []),
  ]
}

function avisosDelPlan(solicitud: AsignarPlan, cliente: Persona, hoy: string): string[] {
  const { patron, bloque, semanaInicial } = solicitud
  const pasadas = patron.sesiones.filter(
    (s) => sumarDias(semanaInicial, s.diaSemana - 1) < hoy,
  ).length
  const dias = patron.sesiones.map((s) => s.diaSemana)
  const repetido = dias.find((d, i) => dias.indexOf(d) !== i)
  const hayBasicos = patron.sesiones.some((s) => s.ejercicios.some((e) => e.compuesto))
  const fasesConCambios = bloque?.fases.some(
    (f) => f.ajustes?.rirCompuestos || f.ajustes?.factorSeries !== undefined,
  )
  return [
    cliente.estado === "pendiente" &&
      `${cliente.nombre} aún no ha activado su cuenta: verá el plan cuando entre.`,
    pasadas > 0 &&
      `${contar(pasadas, "sesión", "sesiones")} de la primera semana ${pasadas === 1 ? "cae" : "caen"} en días que ya han pasado.`,
    repetido !== undefined && `Hay dos sesiones el mismo día (${DIAS[repetido - 1]}).`,
    fasesConCambios &&
      !hayBasicos &&
      "Ningún ejercicio está marcado como compuesto: las fases tratarán todos como accesorios, también al quitar series.",
  ].filter((aviso) => typeof aviso === "string")
}

function faseEnTexto({ desde, hasta, nombre, ajustes: a }: FaseDeBloque): string {
  const cambios = [
    a?.factorCarga !== undefined && `kilos al ${numero(porcentaje(a.factorCarga))} %`,
    a?.factorSeries !== undefined &&
      `series de los accesorios al ${numero(porcentaje(a.factorSeries))} %`,
    a?.rirCompuestos && `RIR ${rango(a.rirCompuestos.min, a.rirCompuestos.max)} en los básicos`,
    a?.rirAccesorios && `RIR ${rango(a.rirAccesorios.min, a.rirAccesorios.max)} en los accesorios`,
  ].filter(Boolean)
  const semanas = desde === hasta ? `Semana ${desde}` : `Semanas ${desde}-${hasta}`
  return `${semanas}: ${nombre}${cambios.length > 0 ? ` (${cambios.join(", ")})` : ""}`
}

export const describirCoincidente = (p: Coincidente): string =>
  `«${p.nombre}» (${contar(p.sesiones, "sesión", "sesiones")} sin empezar, hasta el ${p.hasta})`

const publicarPlan = herramienta({
  nombre: "publicar_plan",
  titulo: "Publicar un plan a un cliente",
  descripcion:
    "Crea las sesiones de un cliente durante varias semanas a partir de una semana tipo y le llega un aviso a la app. Las sesiones se escriben aquí (sesiones), salen de una rutina guardada (rutina_id) o repiten otro plan (plan_id). Antes: mira la ficha con ver_cliente y busca los ejercicios con buscar_ejercicios. Por defecto solo comprueba: enseña el resumen al entrenador, con sus avisos, y publica cuando lo apruebe. Si algún ejercicio no se reconoce, no publica nada y dice los parecidos. Si el cliente ya tiene entrenos sin empezar en esas fechas, pide que el entrenador decida si se sustituyen.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    nombre: z
      .string()
      .max(120)
      .optional()
      .describe("Nombre del plan que verá el cliente. Obligatorio si escribes las sesiones."),
    empieza: Fecha.optional().describe(
      "Un día de la primera semana, AAAA-MM-DD; el plan empieza el lunes de esa semana. Por defecto, el lunes que viene.",
    ),
    semanas: z
      .int()
      .min(1)
      .max(52)
      .optional()
      .describe("Cuántas semanas dura, de 1 a 52. Solo es opcional al repetir un plan."),
    sesiones: SesionesEscritas.optional().describe(
      "La semana tipo: una entrada por sesión, hasta 14. Se repite igual todas las semanas, salvo lo que cambien las fases del bloque.",
    ),
    rutina_id: z
      .uuid()
      .optional()
      .describe("En lugar de sesiones: una rutina guardada (ver_rutinas)."),
    plan_id: z
      .uuid()
      .optional()
      .describe("En lugar de sesiones: repetir la semana tipo y el bloque de otro plan."),
    dias: z
      .array(z.union([z.int(), z.string()]))
      .max(14)
      .optional()
      .describe(
        'Con rutina_id o plan_id: cambia los días, uno por sesión y en su orden: ["martes", "jueves"].',
      ),
    cargas: z
      .array(
        z.strictObject({
          ejercicio: z.string().describe("Su nombre en la rutina o el plan."),
          kg: z.number().min(0).max(1000).describe("Kilos de cada serie."),
        }),
      )
      .max(100)
      .optional()
      .describe(
        "Con rutina_id o plan_id: kilos de cada ejercicio para este cliente. Solo los que te digan o salgan de ver_progresion.",
      ),
    bloque: BloqueEscrito.optional().describe(
      "Lo que el cliente ve sobre el plan: objetivos, fases, otros deportes, notas y pasos. Opcional.",
    ),
    si_ya_tiene_plan: z
      .enum(["preguntar", "sustituir", "mantener_los_dos"])
      .default("preguntar")
      .describe(
        "Qué hacer si ya tiene entrenos sin empezar desde esa semana. preguntar: no publica y te lo dice. sustituir: retira los que siguen sin empezar desde mañana; lo hecho, empezado, comentado o de hoy se queda. mantener_los_dos: tendrá los entrenos de ambos. Decide el entrenador, no tú.",
      ),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, e) {
    const cliente = await leerCliente(contexto, e.cliente_id)
    if (cliente.estado === "desactivado")
      throw new ErrorDeHerramienta(
        `${cliente.nombre} está de baja. Reactiva la cuenta antes de publicarle un plan.`,
      )
    const estaSemana = lunesDeSemana(contexto.hoy)
    const semanaInicial = e.empieza ? lunesDeSemana(e.empieza) : sumarDias(estaSemana, 7)
    if (semanaInicial < estaSemana)
      throw new ErrorDeHerramienta(
        `La semana del ${semanaInicial} ya ha pasado (hoy es ${contexto.hoy}).`,
      )

    const marcas = await leerMarcas(contexto, cliente.id)
    const base = await leerBase(contexto, e, marcas.keys())
    const nombre = e.nombre ?? base.nombre
    const semanas = e.semanas ?? base.semanas
    if (!nombre || !semanas)
      throw new ErrorDeHerramienta("Faltan datos: el nombre del plan y cuántas semanas dura.")
    let { patron } = base
    if (e.dias) patron = cambiarDias(patron, e.dias)
    if (e.cargas) patron = ponerCargas({ ...base, patron }, e.cargas)
    const heredado = base.bloque && ajustarFases(base.bloque, semanas)
    const bloque = e.bloque ? leerBloque(e.bloque, heredado) : heredado
    const datos = {
      nombre,
      semanaInicial,
      semanas,
      patron: conIdsPropios(patron, `plan ${cliente.id} ${nombre} ${semanaInicial} ${semanas}`),
      ...(bloque && { bloque }),
    }

    const { planes } = await contexto.pedir<CoincidenciasDePlan>(
      "GET",
      `/entrenamiento/clientes/${cliente.id}/coincidencias?semana=${semanaInicial}&semanas=${semanas}`,
    )
    const sustituir = e.si_ya_tiene_plan === "sustituir" && planes.length > 0
    // La operación depende de lo que el cliente tenga ahora: repetir la llamada no duplica el
    // plan, pero volver a publicarlo después de haberlo sustituido por otro sí es un plan nuevo.
    const solicitud = validar(AsignarPlanSchema, {
      ...datos,
      ...(sustituir && { sustituir: true }),
      operacionId: operacionDe(
        cliente.id,
        JSON.stringify(datos),
        String(sustituir),
        ...planes.map((p) => p.id).sort(),
      ),
    })

    const resumen = {
      cliente: cliente.nombre,
      plan: nombre,
      fechas: `del ${semanaInicial} al ${finDe(solicitud)}`,
      sesiones: `${solicitud.patron.sesiones.length} por semana, ${semanas * solicitud.patron.sesiones.length} en total`,
    }
    const repetido = await yaPublicado(contexto, planes, solicitud)
    if (repetido && !(sustituir && planes.length > 1))
      return {
        ...resumen,
        plan_id: repetido.id,
        hecho: "Este mismo plan ya estaba publicado para esas fechas: no se ha duplicado.",
      }

    const queTiene = planes.map(describirCoincidente).join(" y ")
    const decision =
      planes.length === 0
        ? undefined
        : e.si_ya_tiene_plan === "sustituir"
          ? `Se retiran los entrenos sin empezar de ${queTiene}. Lo hecho, lo empezado y lo de hoy se conserva.`
          : e.si_ya_tiene_plan === "mantener_los_dos"
            ? `Sigue teniendo también ${queTiene}: hará los entrenos de ambos.`
            : `Ya tiene ${queTiene}. Pregunta al entrenador si se sustituyen o se mantienen los dos y dilo en si_ya_tiene_plan.`
    const detalle = {
      semana_tipo: solicitud.patron.sesiones.map((sesion) => ({
        dia: DIAS[sesion.diaSemana - 1],
        sesion: sesion.nombre,
        ejercicios: sesion.ejercicios.map(
          (x) =>
            `${x.seccion && x.seccion !== "principal" ? `[${x.seccion}] ` : ""}${base.nombres.get(x.ejercicioId)}: ${pautaEnTexto(x)}`,
        ),
      })),
      fases: bloque?.fases.map(faseEnTexto),
      planes_que_ya_tiene: decision,
      avisos: [
        ...avisosDelPlan(solicitud, cliente, contexto.hoy),
        ...avisosDeKilos(
          solicitud.patron.sesiones.flatMap((s) => s.ejercicios),
          base.nombres,
          marcas,
        ),
        ...avisosDeFases(solicitud, base.nombres),
        ...base.avisos,
      ],
    }
    if (e.solo_comprobar) return sinVacios({ hecho: SOLO_COMPROBADO, ...resumen, ...detalle })
    if (planes.length > 0 && e.si_ya_tiene_plan === "preguntar")
      throw new ErrorDeHerramienta(`No se ha publicado nada. ${cliente.nombre}: ${decision}`)

    const asignado = await contexto.pedir<PlanAsignado>(
      "POST",
      `/entrenamiento/clientes/${cliente.id}/planes`,
      solicitud,
    )
    return sinVacios({
      hecho: `Plan publicado. ${cliente.nombre} ya lo tiene en su app.`,
      ...resumen,
      plan_id: asignado.id,
      primera_semana: asignado.sesiones
        .slice(0, solicitud.patron.sesiones.length)
        .sort((a, b) => a.agenda.fechaActual.localeCompare(b.agenda.fechaActual))
        .map((s) => ({
          fecha: fechaConDia(s.agenda.fechaActual),
          sesion: s.nombre,
          sesion_id: s.agenda.id,
        })),
      planes_que_ya_tenia: decision,
      avisos: detalle.avisos,
    })
  },
})

const editarBloque = herramienta({
  nombre: "editar_bloque",
  titulo: "Cambiar objetivos, notas o pasos del plan",
  descripcion:
    "Cambia lo que el cliente lee sobre su plan ya publicado: objetivos, notas, otros deportes, pasos diarios y el texto de las fases. Envía solo los campos que cambian, enteros (la lista nueva sustituye a la anterior). No cambia series, kilos ni RIR: para eso usa ajustar_sesion o publica un plan nuevo.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    plan_id: z.uuid().describe("Sale de ver_cliente o ver_plan."),
    cambios: BloqueEscrito.describe("Solo lo que cambia. Lo demás se conserva."),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { plan_id, cambios, solo_comprobar }) {
    if (Object.keys(cambios).length === 0)
      throw new ErrorDeHerramienta("No has dicho qué cambiar del bloque.")
    const plan = await leerPlan(contexto, plan_id)
    const cliente = await leerCliente(contexto, plan.clienteId)
    const datos = validar(CambiarBloqueSchema, {
      version: plan.version,
      bloque: leerBloque(cambios, plan.bloque),
    })
    if (datos.bloque.fases.some((fase) => fase.hasta > plan.semanas))
      throw new ErrorDeHerramienta(`El plan dura ${plan.semanas} semanas: una fase no cabe.`)
    if (!solo_comprobar)
      await contexto.pedir("PATCH", `/entrenamiento/planes/${plan_id}/bloque`, datos)
    return {
      hecho: solo_comprobar ? SOLO_COMPROBADO : "Bloque guardado. El cliente ya lo ve así.",
      cliente: cliente.nombre,
      plan: plan.nombre,
      bloque: escribirBloque(datos.bloque),
    }
  },
})

export const HERRAMIENTAS_DE_PLANES = [verPlan, publicarPlan, editarBloque]
