import type { AgendaPersonal } from "../reservas/cliente"
import { AgendaSemanal } from "./agenda-semanal"
import type { ResultadoMes } from "./calendario-hoy"
import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { AppState, View } from "react-native"
import {
  ListadoSesionesSchema,
  type Bloque,
  type DeporteDelPlan,
  type ListadoSesiones,
  type PlanVigente,
  type SemanaPersonal,
  type SesionProgramada,
} from "@alpha-omega/shared"
import { almacenDispositivo } from "./almacen-dispositivo"
import type { ApiEntrenamiento } from "./api"
import { claveSesion, DocumentoSesionSchema } from "./documento-local"
import { hoyAgenda, lunesDeSemana, sumarDias } from "./fechas"
import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { faltaDe } from "../lib/errores"
import { repetirEspaciando } from "../lib/repetir-espaciando"
import { ErrorDePermiso, ErrorDeSesion, ErrorDeRed } from "../lib/http"
import { Aviso } from "../componentes/aviso"
import { useRefrescoDePantalla } from "../componentes/refresco-pantalla"
import { exigirAcceso, fechasDeInicio, iniciosSinResumen } from "./inicios-agenda"
import { precargarSesiones } from "./precargar-sesiones"
import { useRezagada } from "./use-rezagada"

async function empezadasLocales(
  clienteId: string,
  sesiones: ListadoSesiones["sesiones"],
): Promise<Record<string, string>> {
  const pendientes = sesiones.filter((sesion) => sesion.enviadoEn === null)
  const documentos = await Promise.allSettled(
    pendientes.map((sesion) =>
      almacenDispositivo.leer(clienteId, claveSesion(sesion.agenda.id), DocumentoSesionSchema),
    ),
  )
  return Object.fromEntries(
    documentos.flatMap((resultado, indice) => {
      if (resultado.status !== "fulfilled" || !resultado.value) return []
      const documento = resultado.value
      const { edicion } = documento
      if (!edicion.checkin && !edicion.inicio && !edicion.series.some((serie) => serie.hecha))
        return []
      const sesion = pendientes[indice]!
      return [
        [
          sesion.agenda.id,
          edicion.inicio ??
            documento.sesion.borrador?.actualizadoEn ??
            `${sesion.agenda.fechaActual}T00:00:00.000Z`,
        ],
      ]
    }),
  )
}

export function SemanaEntrenamiento({
  clienteId,
  api,
  abrir,
  copiaLocal = false,
  agendaCliente,
  resumenHoy = false,
  detectarEmpezadas = false,
  precargar = false,
  recuperar = false,
  mostrarSelector = true,
  recibirBloque,
  deportes,
  semanaElegida,
  elegirSemana,
}: {
  clienteId: string
  api: ApiEntrenamiento
  abrir: (id: string) => void
  copiaLocal?: boolean
  agendaCliente?: AgendaPersonal
  resumenHoy?: boolean
  detectarEmpezadas?: boolean
  /** Deja en el dispositivo las próximas sesiones para abrirlas al momento y sin cobertura. */
  precargar?: boolean
  /** Ofrece también lo que quedó pendiente la semana pasada. */
  recuperar?: boolean
  mostrarSelector?: boolean
  recibirBloque?: (bloque: Bloque | null) => void
  deportes?: DeporteDelPlan[]
  /** Si la pantalla que lo contiene guarda la semana, para compartirla con otras vistas. */
  semanaElegida?: string
  elegirSemana?: (lunes: string) => void
}): React.JSX.Element {
  const [semanaInterna, setSemanaInterna] = useState(lunesDeSemana)
  const semana = semanaElegida ?? semanaInterna
  const setSemana = useCallback(
    (lunes: string): void => {
      setSemanaInterna(lunes)
      elegirSemana?.(lunes)
    },
    [elegirSemana],
  )
  const [, actualizarDia] = useState(hoyAgenda)
  const semanaActual = useRef(lunesDeSemana())
  const clave = `${clienteId}:${semana}`
  const [cargado, setCargado] = useState<{
    clave: string
    datos: ListadoSesiones
    contenido: string
  } | null>(null)
  const listado = cargado?.clave === clave ? cargado.datos : null
  const ultimaCopia = useRef<{ clave: string; contenido: string } | null>(null)
  const agendasVigentes = useRef(new Map<string, SesionProgramada>())
  const [empezadas, setEmpezadas] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const [sinConexion, setSinConexion] = useState(false)
  const [reintentable, setReintentable] = useState(true)
  const [intento, setIntento] = useState(0)
  const [tienePlan, setTienePlan] = useState<boolean | undefined>(undefined)
  const [proximoPlan, setProximoPlan] = useState<PlanVigente | null>(null)
  const verInicios = resumenHoy || detectarEmpezadas
  const consultarSemana = useCallback(
    (lunes: string, signal?: AbortSignal): Promise<SemanaPersonal> => {
      if (verInicios && api.semanaPersonal) return api.semanaPersonal(clienteId, lunes, signal)
      return api.semana(clienteId, lunes, signal)
    },
    [api, clienteId, verInicios],
  )
  const rezagada = useRezagada(consultarSemana, recuperar && semana === lunesDeSemana())
  const presentar = useCallback(
    (datos: ListadoSesiones): void => {
      const contenido = JSON.stringify(datos)
      setCargado((anterior) =>
        anterior?.clave === clave && anterior.contenido === contenido
          ? anterior
          : { clave, datos, contenido },
      )
    },
    [clave],
  )
  const actualizarEmpezadas = useCallback((nuevas: Record<string, string>): void => {
    setEmpezadas((anteriores) =>
      Object.keys(anteriores).length === Object.keys(nuevas).length &&
      Object.entries(nuevas).every(([id, inicio]) => anteriores[id] === inicio)
        ? anteriores
        : nuevas,
    )
  }, [])
  const conservarRevisiones = useCallback(
    (datos: ListadoSesiones): ListadoSesiones => ({
      ...datos,
      sesiones: datos.sesiones.map((sesion) => {
        const clave = `${clienteId}:${sesion.agenda.id}`
        const vigente = agendasVigentes.current.get(clave)
        if (vigente && vigente.revision > sesion.agenda.revision)
          return { ...sesion, agenda: vigente }
        agendasVigentes.current.set(clave, sesion.agenda)
        return sesion
      }),
    }),
    [clienteId],
  )
  const guardarCopia = useCallback(
    async (datos: ListadoSesiones): Promise<void> => {
      if (!copiaLocal) return
      const contenido = JSON.stringify(datos)
      if (ultimaCopia.current?.clave === clave && ultimaCopia.current.contenido === contenido)
        return
      await almacenDispositivo
        .guardar(clienteId, `semana-${semana}`, datos)
        .then(() => {
          ultimaCopia.current = { clave, contenido }
        })
        .catch(() => undefined)
    },
    [clienteId, semana, clave, copiaLocal],
  )
  useFocusEffect(
    useCallback(() => {
      let vigente = true
      let enCurso = false
      let ultimaConsultaDetalles = 0
      let idsPendientes = ""
      let remotas: Record<string, string> = {}
      let locales: Record<string, string> = {}
      let contenidoLocal: string | null = null
      let copiaLeida = false
      let accesoRechazado = false
      let precargando = false
      const cancelacion = new AbortController()
      setError("")
      setReintentable(true)
      const cargar = async (): Promise<void> => {
        if (
          enCurso ||
          accesoRechazado ||
          (AppState.currentState !== null && AppState.currentState !== "active")
        )
          return
        // Hoy debe cambiar a medianoche aunque el servidor conserve la misma agenda.
        actualizarDia(hoyAgenda())
        const actual = lunesDeSemana()
        if (resumenHoy && semanaActual.current !== actual) {
          const anterior = semanaActual.current
          semanaActual.current = actual
          if (semana === anterior) {
            setSemana(actual)
            return
          }
        }
        enCurso = true
        try {
          if (copiaLocal && !copiaLeida) {
            copiaLeida = true
            const copia = await almacenDispositivo
              .leer(clienteId, `semana-${semana}`, ListadoSesionesSchema)
              .catch(() => null)
            if (!vigente) return
            if (copia) {
              const datos = conservarRevisiones(copia)
              const contenido = JSON.stringify(copia)
              ultimaCopia.current = { clave, contenido }
              setCargado((anterior) =>
                anterior?.clave === clave ? anterior : { clave, datos, contenido },
              )
              if ((resumenHoy && semana === actual) || detectarEmpezadas) {
                locales = await empezadasLocales(clienteId, datos.sesiones)
                contenidoLocal = contenido
                if (vigente) actualizarEmpezadas(locales)
              }
            }
          }
          if (!vigente) return
          const { inicios, ...respuesta } = await consultarSemana(semana, cancelacion.signal)
          if (!vigente) return
          const datos = conservarRevisiones(respuesta)
          const buscarInicios = (resumenHoy && semana === actual) || detectarEmpezadas
          if (buscarInicios && inicios !== undefined) {
            remotas = fechasDeInicio(inicios, "semana")
            idsPendientes = ""
            actualizarEmpezadas({ ...remotas, ...locales })
          }
          presentar(datos)
          setError("")
          setSinConexion(false)
          await guardarCopia(datos)
          if (!vigente) return
          if (buscarInicios) {
            if (inicios === undefined) {
              const pendientes = datos.sesiones.filter((sesion) => sesion.enviadoEn === null)
              const clavePendientes = pendientes.map((s) => s.agenda.id).join(",")
              if (pendientes.length === 0) {
                remotas = {}
                idsPendientes = ""
              } else if (
                clavePendientes !== idsPendientes ||
                Date.now() - ultimaConsultaDetalles >= 60_000
              ) {
                idsPendientes = clavePendientes
                ultimaConsultaDetalles = Date.now()
                remotas = await iniciosSinResumen(
                  api,
                  pendientes,
                  "semana",
                  cancelacion.signal,
                  remotas,
                )
                if (!vigente) return
              }
            }
            const contenido = JSON.stringify(datos)
            if (copiaLocal && contenidoLocal !== contenido) {
              locales = await empezadasLocales(clienteId, datos.sesiones)
              contenidoLocal = contenido
            }
            if (vigente) actualizarEmpezadas({ ...remotas, ...locales })
          }
          if (precargar && semana === actual && vigente && !precargando) {
            precargando = true
            // Es una comodidad: si falla, abrir la sesión la pedirá como siempre.
            void precargarSesiones(clienteId, api, datos.sesiones, cancelacion.signal)
              .catch(() => undefined)
              .finally(() => {
                precargando = false
              })
          }
        } catch (error) {
          if (!vigente) return
          if (error instanceof ErrorDeSesion || error instanceof ErrorDePermiso) {
            accesoRechazado = true
            setCargado(null)
            actualizarEmpezadas({})
          }
          const falta = faltaDe(
            error,
            "No se pudo actualizar la semana. Revisa la conexión y vuelve a intentarlo.",
          )
          setError(falta.texto)
          setSinConexion(error instanceof ErrorDeRed)
          setReintentable(falta.reintentable)
        } finally {
          enCurso = false
        }
      }
      void cargar()
      const reloj = repetirEspaciando(() => void cargar(), copiaLocal ? 15_000 : 5000)
      const actividad = AppState.addEventListener("change", (estado) => {
        if (estado !== "active") return
        void cargar()
        reloj.reiniciar()
      })
      return () => {
        vigente = false
        cancelacion.abort()
        reloj.parar()
        actividad.remove()
      }
    }, [
      api,
      clienteId,
      semana,
      clave,
      intento,
      copiaLocal,
      resumenHoy,
      detectarEmpezadas,
      precargar,
      consultarSemana,
      guardarCopia,
      conservarRevisiones,
      presentar,
      actualizarEmpezadas,
      setSemana,
    ]),
  )
  // En Inicio la misma lectura aporta deportes, pasos y la distinción entre
  // descanso y ausencia de plan. Sin sesiones esta semana, la pestaña Plan del cliente
  // también pregunta: puede tener uno que empieza el lunes.
  const consultarPlan = resumenHoy
    ? recibirBloque !== undefined || listado?.total === 0
    : detectarEmpezadas && semana === lunesDeSemana() && listado?.total === 0
  const planLeido = useRef<string | null>(null)
  const [refresco, setRefresco] = useState(0)
  useFocusEffect(
    useCallback(() => {
      if (!consultarPlan) return
      // Al volver a Inicio se conserva lo ya leído de esta semana: borrarlo quitaba y
      // volvía a poner los deportes y el objetivo de pasos, y la pantalla daba un salto.
      if (planLeido.current !== clave) {
        setTienePlan(undefined)
        setProximoPlan(null)
        recibirBloque?.(null)
      }
      let vigente = true
      const consultar = async (): Promise<void> => {
        try {
          const { plan } = await api.plan(clienteId, semana)
          if (!vigente) return
          recibirBloque?.(plan?.bloque ?? null)
          // Un plan recién publicado suele empezar el lunes que viene.
          const siguiente = plan ? null : (await api.plan(clienteId, sumarDias(semana, 7))).plan
          if (!vigente) return
          planLeido.current = clave
          setTienePlan(plan !== null)
          setProximoPlan(siguiente)
        } catch {
          // Sin respuesta no se afirma nada: la tarjeta no dice «sin plan».
        }
      }
      void consultar()
      return () => {
        vigente = false
      }
    }, [api, clienteId, semana, clave, consultarPlan, recibirBloque, intento, refresco]),
  )
  const actualizar = async (agenda?: SesionProgramada): Promise<void> => {
    if (agenda && listado) {
      const datos = conservarRevisiones({
        ...listado,
        sesiones: listado.sesiones.map((sesion) =>
          sesion.agenda.id === agenda.id ? { ...sesion, agenda } : sesion,
        ),
      })
      presentar(datos)
      await guardarCopia(datos)
    }
    const { inicios, ...respuesta } = await consultarSemana(semana)
    const datos = conservarRevisiones(respuesta)
    if (inicios !== undefined) {
      const locales = copiaLocal ? await empezadasLocales(clienteId, datos.sesiones) : {}
      actualizarEmpezadas({ ...fechasDeInicio(inicios, "semana"), ...locales })
    }
    presentar(datos)
    await guardarCopia(datos)
  }
  useRefrescoDePantalla(async () => {
    setRefresco((n) => n + 1)
    try {
      await actualizar()
      setError("")
      setSinConexion(false)
    } catch {
      // La carga normal clasifica el fallo y pinta su aviso.
      setIntento((n) => n + 1)
    }
  })
  const cargarMes = useCallback(
    async (mes: string, signal?: AbortSignal): Promise<ResultadoMes> => {
      const inicio = `${mes}-01`
      const siguiente = new Date(`${inicio}T00:00:00Z`)
      siguiente.setUTCMonth(siguiente.getUTCMonth() + 1)
      const fin = siguiente.toISOString().slice(0, 10)
      const semanas: string[] = []
      for (let lunes = lunesDeSemana(inicio); lunes < fin; lunes = sumarDias(lunes, 7))
        semanas.push(lunes)
      const respuestas = await Promise.allSettled(
        semanas.map((lunes) => consultarSemana(lunes, signal)),
      )
      if (signal?.aborted) throw new Error("Mes cancelado")
      exigirAcceso(respuestas)
      const determinadas = new Set<string>()
      const remotas: Record<string, string> = {}
      const listados: ListadoSesiones[] = []
      const sinDatos: string[] = []
      let deCopia = false
      await Promise.all(
        respuestas.map(async (respuesta, n) => {
          const lunes = semanas[n]!
          if (respuesta.status === "fulfilled") {
            const { inicios, ...datos } = respuesta.value
            listados.push(datos)
            if (inicios !== undefined) {
              for (const sesion of datos.sesiones) determinadas.add(sesion.agenda.id)
              Object.assign(remotas, fechasDeInicio(inicios, "mes"))
            }
            if (copiaLocal && lunes !== semana)
              await almacenDispositivo
                .guardar(clienteId, `semana-${lunes}`, datos)
                .catch(() => undefined)
            return
          }
          const copia = copiaLocal
            ? await almacenDispositivo
                .leer(clienteId, `semana-${lunes}`, ListadoSesionesSchema)
                .catch(() => null)
            : null
          if (copia) {
            listados.push(copia)
            deCopia = true
          } else sinDatos.push(lunes)
        }),
      )
      if (signal?.aborted) throw new Error("Mes cancelado")
      // Si no llegó nada, es un fallo del mes entero y se cuenta como tal.
      if (sinDatos.length === semanas.length)
        throw (respuestas.find((r) => r.status === "rejected") as PromiseRejectedResult).reason
      const sesiones = [
        ...new Map(
          listados
            .flatMap((datos) => conservarRevisiones(datos).sesiones)
            .map((sesion) => [sesion.agenda.id, sesion]),
        ).values(),
      ].filter((s) => s.agenda.fechaActual >= inicio && s.agenda.fechaActual < fin)
      const locales = copiaLocal ? await empezadasLocales(clienteId, sesiones) : {}
      if (signal?.aborted) throw new Error("Mes cancelado")
      const pendientes = sesiones.filter(
        (s) => !s.enviadoEn && !locales[s.agenda.id] && !determinadas.has(s.agenda.id),
      )
      if (pendientes.length)
        Object.assign(remotas, await iniciosSinResumen(api, pendientes, "mes", signal))
      return {
        sesiones: sesiones.map((s) => ({
          ...s,
          empezadaEn: locales[s.agenda.id] ?? remotas[s.agenda.id],
        })),
        sinDatos,
        deCopia,
      }
    },
    [api, clienteId, conservarRevisiones, copiaLocal, semana, consultarSemana],
  )
  return (
    <View style={{ gap: 14 }}>
      {error !== "" && (
        <>
          {listado && sinConexion ? (
            <Aviso
              mensaje={`Sin conexión · copia de la semana del ${semana.slice(8, 10)}/${semana.slice(5, 7)}`}
              tipo="conexion"
            />
          ) : (
            <AvisoDeError mensaje={error} />
          )}
          {reintentable && (
            <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
          )}
        </>
      )}
      <AgendaSemanal
        key={semana}
        semana={semana}
        listado={listado}
        cargando={listado === null && error === ""}
        tienePlan={tienePlan}
        proximoPlan={proximoPlan}
        verProximaSemana={() => setSemana(sumarDias(semana, 7))}
        abrir={abrir}
        agendaCliente={agendaCliente}
        resumenHoy={resumenHoy}
        cargarMes={cargarMes}
        deportes={deportes}
        empezadas={empezadas}
        api={api}
        actualizado={actualizar}
        rezagada={rezagada}
        cambiarSemana={mostrarSelector ? (dias) => setSemana(sumarDias(semana, dias)) : undefined}
      />
    </View>
  )
}
