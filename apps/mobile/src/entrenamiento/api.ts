import {
  AsignarPlanSchema,
  ListadoSesionesSchema,
  PREFERENCIA_INICIOS,
  PREFERENCIA_PAUTA,
  LecturaPautaSchema,
  type LecturaPauta,
  PREFERENCIA_REVISION,
  LecturaRevisionSchema,
  type LecturaRevision,
  PREFERENCIA_ACTIVIDAD,
  PREFERENCIA_ENTREGAS,
  ActividadResultadosSchema,
  DetalleProgresionSchema,
  type DetalleProgresion,
  type ActividadResultados,
  SemanaFichaSchema,
  type SemanaFicha,
  SemanaPersonalSchema,
  type SemanaPersonal,
  PlanAsignadoSchema,
  SesionClienteSchema,
  LecturaEstadoClienteSchema,
  type LecturaEstadoCliente,
  SesionEntrenadorSchema,
  PREFERENCIA_CONFIRMACION_BORRADOR,
  RespuestaBorradorSchema,
  GuardarBorradorSchema,
  EnviarEntrenamientoSchema,
  ResultadoEntrenamientoSchema,
  CambiarFechaSchema,
  SesionProgramadaSchema,
  ListadoCambiosSchema,
  CambiarPrescripcionSchema,
  ApoyoRegistroSchema,
  ComparacionRevisionSchema,
  type ComparacionRevision,
  type ApoyoRegistro,
  ListadoAnterioresSchema,
  ListadoMolestiasSchema,
  MolestiaSchema,
  RegistrarMolestiaSchema,
  PlanVigenteRespuestaSchema,
  ListadoResultadosSchema,
  ComentarSesionSchema,
  ComentarioSesionSchema,
  ListadoComentariosSchema,
  ListadoNovedadesSchema,
  MarcarNovedadesLeidasSchema,
  NovedadesLeidasSchema,
  type ListadoResultados,
  type ComentarSesion,
  type ComentarioSesion,
  type ListadoComentarios,
  type ListadoNovedades,
  type MarcarNovedadesLeidas,
  type NovedadesLeidas,
  PlanVigenteSchema,
  PlanConPatronSchema,
  type PlanConPatron,
  CoincidenciasDePlanSchema,
  type CoincidenciasDePlan,
  CambiarBloqueSchema,
  type CambiarBloque,
  type PlanVigente,
  type PlanVigenteRespuesta,
  type ListadoAnteriores,
  type ListadoMolestias,
  type Molestia,
  type RegistrarMolestia,
  type CambiarPrescripcion,
  type CambiarFecha,
  type SesionProgramada,
  type ListadoCambios,
  type GuardarBorrador,
  type EnviarEntrenamiento,
  type Borrador,
  type ResultadoEntrenamiento,
  type AsignarPlan,
  type PlanAsignado,
  type ListadoSesiones,
  type SesionCliente,
  type SesionEntrenador,
} from "@alpha-omega/shared"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

export type ApiEntrenamiento = {
  asignar: (clienteId: string, datos: AsignarPlan) => Promise<PlanAsignado>
  semana: (clienteId: string, semana: string, signal?: AbortSignal) => Promise<ListadoSesiones>
  semanaFicha?: (clienteId: string, semana: string, signal?: AbortSignal) => Promise<SemanaFicha>
  semanaPersonal?: (
    clienteId: string,
    semana: string,
    signal?: AbortSignal,
  ) => Promise<SemanaPersonal>
  leerCliente: (id: string, signal?: AbortSignal) => Promise<SesionCliente>
  estadoCliente?: (id: string, signal?: AbortSignal) => Promise<LecturaEstadoCliente>
  leerEntrenador: (id: string, signal?: AbortSignal) => Promise<SesionEntrenador>
  revision?: (id: string, revisionVista?: number, signal?: AbortSignal) => Promise<LecturaRevision>
  guardar: (id: string, datos: GuardarBorrador) => Promise<Borrador>
  enviar: (id: string, datos: EnviarEntrenamiento) => Promise<ResultadoEntrenamiento>
  resultado: (id: string, signal?: AbortSignal) => Promise<ResultadoEntrenamiento>
  mover: (id: string, datos: CambiarFecha) => Promise<SesionProgramada>
  cambios: (id: string, desplazamiento?: number) => Promise<ListadoCambios>
  ajustar: (id: string, datos: CambiarPrescripcion) => Promise<SesionEntrenador>
  /** La mejor serie de la última vez de cada ejercicio de la sesión. */
  anteriores: (id: string) => Promise<ListadoAnteriores>
  comparacion?: (id: string, signal?: AbortSignal) => Promise<ComparacionRevision>
  apoyo?: (id: string, signal?: AbortSignal) => Promise<ApoyoRegistro>
  avisarMolestia: (id: string, datos: RegistrarMolestia) => Promise<Molestia>
  molestias: (
    clienteId: string,
    estado?: "abierta" | "atendida" | "todas",
    signal?: AbortSignal,
  ) => Promise<ListadoMolestias>
  atenderMolestia: (id: string, respuesta: string) => Promise<Molestia>
  /** El plan que cubre la semana (su bloque, fases y notas), o null. */
  plan: (clienteId: string, semana: string, signal?: AbortSignal) => Promise<PlanVigenteRespuesta>
  /** El plan publicado con su semana tipo, para partir de él. */
  leerPlan?: (planId: string, signal?: AbortSignal) => Promise<PlanConPatron>
  /** Planes con sesiones sin empezar en las semanas de uno nuevo. */
  coincidencias?: (
    clienteId: string,
    semana: string,
    semanas: number,
    signal?: AbortSignal,
  ) => Promise<CoincidenciasDePlan>
  pautaSemanal?: (clienteId: string, semana: string, signal?: AbortSignal) => Promise<LecturaPauta>
  cambiarBloque: (planId: string, datos: CambiarBloque) => Promise<PlanVigente>
  progresionEjercicio?: (
    clienteId: string,
    ejercicioId: string,
    signal?: AbortSignal,
  ) => Promise<DetalleProgresion>
  actividadResultados?: (
    clienteId: string,
    limite: number,
    conAvisos: boolean,
    signal?: AbortSignal,
  ) => Promise<ActividadResultados | ListadoResultados>
  /** Las últimas sesiones enviadas, con su resultado. */
  resultados: (
    clienteId: string,
    limite?: number,
    signal?: AbortSignal,
  ) => Promise<ListadoResultados>
  comentar: (sesionId: string, datos: ComentarSesion) => Promise<ComentarioSesion>
  comentarios: (sesionId: string, signal?: AbortSignal) => Promise<ListadoComentarios>
  /** Compatibilidad histórica; el móvil ya no ofrece la revisión de sesiones. */
  revisar: (sesionId: string) => Promise<SesionEntrenador>
  novedades: (
    clienteId: string,
    desplazamiento?: number,
    signal?: AbortSignal,
  ) => Promise<ListadoNovedades>
  leerNovedades: (sesionId: string, datos: MarcarNovedadesLeidas) => Promise<NovedadesLeidas>
}

function rutaSemana(clienteId: string, semana: string) {
  return `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/sesiones?semana=${encodeURIComponent(semana)}`
}

function rutaResultados(clienteId: string, limite: number) {
  return `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/resultados?limite=${limite}`
}

const respuestaActividad = ActividadResultadosSchema.or(ListadoResultadosSchema)
export function crearApiEntrenamiento(pedir: PeticionAutenticada): ApiEntrenamiento {
  return {
    asignar: (clienteId: string, datos: AsignarPlan) =>
      pedir(`/entrenamiento/clientes/${encodeURIComponent(clienteId)}/planes`, PlanAsignadoSchema, {
        method: "POST",
        body: JSON.stringify(AsignarPlanSchema.parse(datos)),
      }),
    semana: (clienteId, semana, signal) =>
      pedir(rutaSemana(clienteId, semana), ListadoSesionesSchema, { signal }),
    semanaFicha: (clienteId, semana, signal) =>
      pedir(rutaSemana(clienteId, semana), SemanaFichaSchema, {
        signal,
        headers: { Prefer: PREFERENCIA_ACTIVIDAD },
      }),
    semanaPersonal: (clienteId, semana, signal) =>
      pedir(rutaSemana(clienteId, semana), SemanaPersonalSchema, {
        signal,
        headers: { Prefer: PREFERENCIA_INICIOS },
      }),
    leerCliente: (id, signal) =>
      pedir(`/entrenamiento/sesiones/${encodeURIComponent(id)}`, SesionClienteSchema, { signal }),
    estadoCliente: (id, signal) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}?soloEstado=1`,
        LecturaEstadoClienteSchema,
        { signal },
      ),
    leerEntrenador: (id, signal) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}?identificar=1`,
        SesionEntrenadorSchema,
        { signal },
      ),
    revision: (id, revisionVista, signal) => {
      const consulta = revisionVista === undefined ? "" : `&revisionVista=${revisionVista}`
      return pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}?identificar=1${consulta}`,
        LecturaRevisionSchema,
        { signal, headers: { Prefer: PREFERENCIA_REVISION } },
      )
    },
    guardar: async (id, datos) => {
      // La copia validada que se envía puede quedar por detrás de la edición en pantalla.
      const peticion = GuardarBorradorSchema.parse(datos)
      const respuesta = await pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}/borrador`,
        RespuestaBorradorSchema,
        {
          method: "PUT",
          headers: { Prefer: PREFERENCIA_CONFIRMACION_BORRADOR },
          body: JSON.stringify(peticion),
        },
      )
      const { revision, revisionPrescripcion, actualizadoEn } = respuesta
      if (
        revision !== peticion.revisionBorrador + 1 ||
        revisionPrescripcion !== peticion.revisionPrescripcion ||
        ("operacionId" in respuesta &&
          (respuesta.sesionId !== id || respuesta.operacionId !== peticion.operacionId))
      )
        throw new Error("No se pudo confirmar esta versión del entrenamiento.")
      if ("registro" in respuesta) return respuesta
      return { revision, revisionPrescripcion, actualizadoEn, registro: peticion.registro }
    },
    enviar: (id, datos) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}/enviar`,
        ResultadoEntrenamientoSchema,
        { method: "POST", body: JSON.stringify(EnviarEntrenamientoSchema.parse(datos)) },
      ),
    resultado: (id, signal) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}/resultado`,
        ResultadoEntrenamientoSchema,
        { signal },
      ),
    mover: (id, datos) =>
      pedir(`/agenda/sesiones/${encodeURIComponent(id)}/fecha`, SesionProgramadaSchema, {
        method: "PATCH",
        body: JSON.stringify(CambiarFechaSchema.parse(datos)),
      }),
    cambios: (id, desplazamiento = 0) =>
      pedir(
        `/agenda/sesiones/${encodeURIComponent(id)}/cambios?limite=30&desplazamiento=${desplazamiento}`,
        ListadoCambiosSchema,
      ),
    ajustar: (id, datos) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}/prescripcion`,
        SesionEntrenadorSchema,
        { method: "PATCH", body: JSON.stringify(CambiarPrescripcionSchema.parse(datos)) },
      ),
    comparacion: (id, signal) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}/comparacion`,
        ComparacionRevisionSchema,
        { signal },
      ),
    apoyo: (id, signal) =>
      pedir(`/entrenamiento/sesiones/${encodeURIComponent(id)}/apoyo`, ApoyoRegistroSchema, {
        signal,
      }),
    anteriores: (id) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(id)}/anteriores`,
        ListadoAnterioresSchema,
      ),
    avisarMolestia: (id, datos) =>
      pedir(`/entrenamiento/sesiones/${encodeURIComponent(id)}/molestias`, MolestiaSchema, {
        method: "POST",
        body: JSON.stringify(RegistrarMolestiaSchema.parse(datos)),
      }),
    molestias: async (clienteId, estado = "todas", signal) => {
      const molestias = new Map<string, Molestia>()
      let desplazamiento = 0
      for (;;) {
        const pagina = await pedir(
          `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/molestias?estado=${estado}&limite=100&desplazamiento=${desplazamiento}`,
          ListadoMolestiasSchema,
          { signal },
        )
        const previas = molestias.size
        for (const molestia of pagina.molestias) molestias.set(molestia.id, molestia)
        if (molestias.size >= pagina.total)
          return { molestias: Array.from(molestias.values()), total: pagina.total }
        desplazamiento += pagina.molestias.length
        if (molestias.size === previas || desplazamiento > 100000)
          throw new Error("No se pudieron cargar todas las molestias. Reintenta la consulta.")
      }
    },
    atenderMolestia: (id, respuesta) =>
      pedir(`/entrenamiento/molestias/${encodeURIComponent(id)}/atender`, MolestiaSchema, {
        method: "POST",
        body: JSON.stringify({ respuesta }),
      }),
    pautaSemanal: (clienteId, semana, signal) =>
      pedir(
        `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/plan?semana=${encodeURIComponent(semana)}`,
        LecturaPautaSchema,
        { signal, headers: { Prefer: PREFERENCIA_PAUTA } },
      ),
    plan: (clienteId, semana, signal) =>
      pedir(
        `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/plan?semana=${encodeURIComponent(semana)}`,
        PlanVigenteRespuestaSchema,
        { signal },
      ),
    leerPlan: (planId, signal) =>
      pedir(`/entrenamiento/planes/${encodeURIComponent(planId)}`, PlanConPatronSchema, {
        signal,
      }),
    coincidencias: (clienteId, semana, semanas, signal) =>
      pedir(
        `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/coincidencias?semana=${encodeURIComponent(semana)}&semanas=${semanas}`,
        CoincidenciasDePlanSchema,
        { signal },
      ),
    cambiarBloque: (planId, datos) =>
      pedir(`/entrenamiento/planes/${encodeURIComponent(planId)}/bloque`, PlanVigenteSchema, {
        method: "PATCH",
        body: JSON.stringify(CambiarBloqueSchema.parse(datos)),
      }),
    progresionEjercicio: (clienteId, ejercicioId, signal) =>
      pedir(
        `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/progresion/${encodeURIComponent(ejercicioId)}`,
        DetalleProgresionSchema,
        { signal },
      ),
    actividadResultados: (clienteId, limite, conAvisos, signal) =>
      pedir(rutaResultados(clienteId, limite), respuestaActividad, {
        signal,
        headers: { Prefer: conAvisos ? PREFERENCIA_ACTIVIDAD : PREFERENCIA_ENTREGAS },
      }),
    resultados: (clienteId, limite = 20, signal) =>
      pedir(rutaResultados(clienteId, limite), ListadoResultadosSchema, { signal }),
    comentar: (sesionId, datos) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(sesionId)}/comentarios`,
        ComentarioSesionSchema,
        { method: "POST", body: JSON.stringify(ComentarSesionSchema.parse(datos)) },
      ),
    comentarios: (sesionId, signal) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(sesionId)}/comentarios`,
        ListadoComentariosSchema,
        { signal },
      ),
    revisar: (sesionId) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(sesionId)}/revision`,
        SesionEntrenadorSchema,
        {
          method: "PUT",
        },
      ),
    novedades: (clienteId, desplazamiento = 0, signal) =>
      pedir(
        `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/novedades?limite=8&desplazamiento=${desplazamiento}`,
        ListadoNovedadesSchema,
        { signal },
      ),
    leerNovedades: (sesionId, datos) =>
      pedir(
        `/entrenamiento/sesiones/${encodeURIComponent(sesionId)}/novedades/leidas`,
        NovedadesLeidasSchema,
        {
          method: "POST",
          body: JSON.stringify(MarcarNovedadesLeidasSchema.parse(datos)),
        },
      ),
  }
}
