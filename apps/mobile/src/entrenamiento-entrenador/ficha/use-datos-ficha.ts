import { useCallback, useLayoutEffect, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { AppState } from "react-native"
import type {
  EstadoConsentimiento,
  FichaDeUsuario,
  LecturaDietaVigente,
  ResumenMedidas,
  ListadoResultados,
  ListadoSesiones,
  Molestia,
  PlanVigente,
} from "@alpha-omega/shared"

import { LIMITE_FICHA } from "@alpha-omega/shared"
import { cambiosDeFicha, cambiosDeResultados } from "./actividad-ficha"
import type { ApiEntrenamiento } from "../../entrenamiento/api"
import { lunesDeSemana, sumarDias } from "../../entrenamiento/fechas"
import { semanaDelBloque } from "../../entrenamiento/plan/modelo"
import { faltaDe } from "../../lib/errores"
import { ErrorDePermiso, ErrorDeSesion } from "../../lib/http"
import { repetirEspaciando } from "../../lib/repetir-espaciando"
import type { ApiNutricion } from "../../nutricion/api"
import { leerResumenMedidas } from "../../seguimiento/resumen-medidas"
import type { ApiSeguimiento } from "../../seguimiento/api"
import type { ApiValoraciones } from "../../seguimiento/valoraciones-api"

export type FuentesFicha = {
  clienteId: string
  leerFicha: (signal?: AbortSignal) => Promise<FichaDeUsuario>
  api: ApiEntrenamiento
  seguimiento: ApiSeguimiento
  valoraciones: ApiValoraciones
  nutricion: ApiNutricion
}

export type DatosFicha = {
  ficha: FichaDeUsuario
  /** Sin comprobar, sin plan o con el plan conocido, respectivamente. */
  plan: undefined | null | PlanVigente
  /** El de la semana que viene; solo se consulta si no hay plan o si acaba esta semana. */
  siguiente: PlanVigente | null | undefined
  semana: ListadoSesiones | null
  resultados: ListadoResultados["resultados"]
  molestias: Molestia[]
  dieta: undefined | null | LecturaDietaVigente
  medidas: ResumenMedidas | null
  consentimiento: EstadoConsentimiento | null
  totalValoraciones: number | null
  ultimaValoracion: string | null
}

type ControlFicha = {
  datos: DatosFicha | null
  error: string
  copia: string
  denegada: boolean
  reintentando: boolean
  lunes: string
  actualizarFicha: (ficha: FichaDeUsuario) => void
  responder: (molestia: Molestia, texto: string) => Promise<void>
  sinAcceso: (causa: unknown) => void
  reintentar: () => void
}

type DestinoFicha = "sesiones" | "molestias" | "valoraciones" | "progreso" | "fotos" | "seguimiento"

function esDelCliente(clienteId: string, filas: { agenda: { clienteId: string } }[]): boolean {
  return filas.every(({ agenda }) => agenda.clienteId === clienteId)
}

function apartadosPendientes(consultas: Record<string, PromiseSettledResult<unknown>>): string[] {
  return Object.keys(consultas).filter((apartado) => consultas[apartado]?.status === "rejected")
}

function avisoPendientes(pendientes: string[]): string {
  const [primero, segundo] = pendientes
  const detalle =
    pendientes.length > 2
      ? `${pendientes.length} apartados`
      : segundo
        ? `${primero} y ${segundo.toLocaleLowerCase("es")}`
        : primero
  return `Sin actualizar · ${detalle}`
}

const relojCopia = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" })

export function useDatosFicha(
  { clienteId, leerFicha, api, seguimiento, valoraciones, nutricion }: FuentesFicha,
  destino?: DestinoFicha,
): ControlFicha {
  const [datos, setDatos] = useState<DatosFicha | null>(null)
  const visibles = useRef<DatosFicha | null>(null)
  useLayoutEffect(() => {
    visibles.current = datos
  }, [datos])
  const [error, setError] = useState("")
  const [copia, setCopia] = useState("")
  const [intento, setIntento] = useState(0)
  const [reintentando, setReintentando] = useState(false)
  const versionFicha = useRef(0)
  const versionMolestias = useRef(0)
  const permisoRevocado = useRef(false)
  const [denegada, setDenegada] = useState(false)
  const lectura = useRef<AbortController | null>(null)
  const lunes = lunesDeSemana()
  const sinAcceso = useCallback((causa: unknown) => {
    permisoRevocado.current = true
    lectura.current?.abort()
    visibles.current = null
    setDatos(null)
    setCopia("")
    setDenegada(true)
    setReintentando(false)
    setError(faltaDe(causa, "No se pudo cargar la ficha").texto)
  }, [])

  useFocusEffect(
    useCallback(() => {
      permisoRevocado.current = false
      let vigente = true
      let cargando = false
      let ultimaLenta: number | null = null
      let pendientesLentas: string[] = []
      let admiteResumen = true
      let revisarTodo = true
      let interrumpida = false
      const sincronizada = (): void => {
        setDenegada(false)
        setError("")
        setCopia(relojCopia.format(new Date()))
      }
      const cargar = async (): Promise<void> => {
        if (
          cargando ||
          permisoRevocado.current ||
          (AppState.currentState !== null && AppState.currentState !== "active")
        )
          return
        cargando = true
        interrumpida = false
        const peticion = new AbortController()
        lectura.current = peticion
        const { signal } = peticion
        // Una respuesta denegada invalida la copia completa, aunque otra lectura tarde en terminar.
        const vigilar = async <T>(
          pendiente: Promise<T> | T,
          pertenece?: (valor: T) => boolean,
        ): Promise<T> => {
          try {
            const valor = await pendiente
            if (pertenece && !pertenece(valor)) throw new ErrorDePermiso()
            return valor
          } catch (causa) {
            if (
              vigente &&
              !signal.aborted &&
              (causa instanceof ErrorDePermiso || causa instanceof ErrorDeSesion)
            )
              sinAcceso(causa)
            throw causa
          }
        }
        const lenta = ultimaLenta === null || Date.now() - ultimaLenta >= 60000
        if (lenta) ultimaLenta = Date.now()
        const completa = destino === undefined
        const versionDelPerfil = versionFicha.current
        const versionDeMolestias = versionMolestias.current
        try {
          let semanaBreve: ListadoSesiones | undefined
          let resultadosPrevios: ListadoResultados | undefined
          let leerResultados = completa || destino === "sesiones" || destino === "progreso"
          let leerMolestias = completa || destino === "sesiones" || destino === "molestias"
          const anterior = visibles.current
          if (anterior && admiteResumen && !revisarTodo) {
            let igual = false
            if (completa && api.semanaFicha) {
              const breve = await api.semanaFicha(clienteId, lunes, signal)
              if (!vigente || signal.aborted || permisoRevocado.current) return
              admiteResumen = breve.actividad !== undefined
              const cambios = cambiosDeFicha(anterior, breve)
              semanaBreve = cambios.semana
              leerResultados = cambios.resultados
              leerMolestias = cambios.molestias
              igual = cambios.igual
            } else if (!completa && leerResultados && api.actividadResultados) {
              const breve = await api.actividadResultados(
                clienteId,
                LIMITE_FICHA,
                leerMolestias,
                signal,
              )
              if (!vigente || signal.aborted || permisoRevocado.current) return
              if ("resultados" in breve) {
                resultadosPrevios = breve
                admiteResumen = false
              } else {
                const cambios = cambiosDeResultados(anterior, breve, leerMolestias)
                leerResultados = cambios.resultados
                leerMolestias = cambios.molestias
                igual = cambios.igual
              }
            }
            if (igual && !lenta) {
              if (!pendientesLentas.length) sincronizada()
              return
            }
          }
          const [
            semana,
            resultados,
            molestias,
            ficha,
            plan,
            dieta,
            medidas,
            consentimiento,
            visitas,
          ] = await Promise.allSettled([
            completa
              ? vigilar(semanaBreve ?? api.semana(clienteId, lunes, signal), ({ sesiones }) =>
                  esDelCliente(clienteId, sesiones),
                )
              : undefined,
            leerResultados
              ? vigilar(
                  resultadosPrevios ?? api.resultados(clienteId, LIMITE_FICHA, signal),
                  ({ resultados }) => esDelCliente(clienteId, resultados),
                )
              : undefined,
            leerMolestias ? vigilar(api.molestias(clienteId, "todas", signal)) : undefined,
            lenta ? vigilar(leerFicha(signal), (ficha) => ficha.id === clienteId) : undefined,
            completa && lenta ? vigilar(api.plan(clienteId, lunes, signal)) : undefined,
            completa && lenta ? vigilar(nutricion.vigente(clienteId, signal)) : undefined,
            completa && lenta
              ? vigilar(leerResumenMedidas(seguimiento, clienteId, signal))
              : undefined,
            completa && lenta ? vigilar(seguimiento.consentimiento(clienteId, signal)) : undefined,
            completa && lenta ? vigilar(valoraciones.listar(clienteId, 1, 0, signal)) : undefined,
          ])
          if (!vigente || signal.aborted || permisoRevocado.current) return
          let siguiente: PlanVigente | null | undefined
          let falloSiguiente: unknown
          if (
            plan.status === "fulfilled" &&
            plan.value &&
            (!plan.value.plan ||
              semanaDelBloque(plan.value.plan, lunes) === plan.value.plan.semanas)
          ) {
            try {
              siguiente = (await api.plan(clienteId, sumarDias(lunes, 7), signal)).plan
            } catch (causa) {
              if (causa instanceof ErrorDePermiso || causa instanceof ErrorDeSesion) {
                if (vigente && !signal.aborted) sinAcceso(causa)
                return
              }
              falloSiguiente = causa
            }
          }
          if (!vigente || signal.aborted || permisoRevocado.current) return
          setDatos((actual) => {
            const perfil =
              ficha.status === "fulfilled" &&
              ficha.value &&
              versionDelPerfil === versionFicha.current
                ? ficha.value
                : actual?.ficha
            if (!perfil) return null
            const nuevasMedidas =
              medidas.status === "fulfilled" && medidas.value ? medidas.value : actual?.medidas
            const proximosDatos: DatosFicha = {
              ficha: perfil,
              plan: plan.status === "fulfilled" && plan.value ? plan.value.plan : actual?.plan,
              siguiente: lenta ? siguiente : actual?.siguiente,
              semana:
                semana.status === "fulfilled" && semana.value
                  ? semana.value
                  : (actual?.semana ?? null),
              resultados:
                resultados.status === "fulfilled" && resultados.value
                  ? resultados.value.resultados
                  : (actual?.resultados ?? []),
              molestias:
                molestias.status === "fulfilled" &&
                molestias.value &&
                versionDeMolestias === versionMolestias.current
                  ? molestias.value.molestias
                  : (actual?.molestias ?? []),
              dieta:
                dieta.status === "fulfilled" && dieta.value !== undefined
                  ? dieta.value
                  : actual?.dieta,
              medidas: nuevasMedidas ?? null,
              consentimiento:
                consentimiento.status === "fulfilled" && consentimiento.value !== undefined
                  ? consentimiento.value
                  : (actual?.consentimiento ?? null),
              totalValoraciones:
                visitas.status === "fulfilled" && visitas.value
                  ? visitas.value.total
                  : (actual?.totalValoraciones ?? null),
              ultimaValoracion:
                visitas.status === "fulfilled" && visitas.value
                  ? (visitas.value.valoraciones[0]?.fechaToma ?? null)
                  : (actual?.ultimaValoracion ?? null),
            }
            return JSON.stringify(actual) === JSON.stringify(proximosDatos) ? actual : proximosDatos
          })
          if (lenta) {
            pendientesLentas = apartadosPendientes({
              Perfil: ficha,
              Plan: plan,
              Nutrición: dieta,
              Medidas: medidas,
              Consentimiento: consentimiento,
              Valoraciones: visitas,
            })
            if (falloSiguiente && plan.status === "fulfilled") pendientesLentas.push("Próximo plan")
            if (ficha.status === "rejected" && !anterior) ultimaLenta = null
          }
          const pendientes = [
            ...apartadosPendientes({ Semana: semana, Sesiones: resultados, Molestias: molestias }),
            ...pendientesLentas,
          ]
          revisarTodo = pendientes.length > 0
          if (!pendientes.length) sincronizada()
          else if (!anterior && ficha.status === "rejected") setError("No se pudo cargar la ficha")
          else setError(avisoPendientes(pendientes))
        } catch (causa) {
          if (!vigente || signal.aborted || permisoRevocado.current) return
          if (causa instanceof ErrorDeSesion || causa instanceof ErrorDePermiso)
            return sinAcceso(causa)
          revisarTodo = true
          if (lenta) ultimaLenta = null
          setError("No se pudo cargar la ficha")
        } finally {
          cargando = false
          if (vigente && !signal.aborted && intento > 0) setReintentando(false)
          if (lectura.current === peticion) lectura.current = null
          if (vigente && interrumpida && AppState.currentState === "active") void cargar()
        }
      }
      void cargar()
      const reloj = repetirEspaciando(
        () => void cargar(),
        destino === "valoraciones" || destino === "fotos" || destino === "seguimiento"
          ? 60000
          : 10000,
      )
      const actividad = AppState.addEventListener("change", (estado) => {
        if (estado === "active") {
          if (!cargando) void cargar()
          reloj.reiniciar()
        } else {
          interrumpida = cargando
          ultimaLenta = null
          lectura.current?.abort()
        }
      })
      return () => {
        vigente = false
        lectura.current?.abort()
        lectura.current = null
        actividad.remove()
        reloj.parar()
      }
    }, [
      clienteId,
      leerFicha,
      api,
      seguimiento,
      valoraciones,
      nutricion,
      lunes,
      intento,
      sinAcceso,
      destino,
    ]),
  )

  const actualizarFicha = (ficha: FichaDeUsuario): void => {
    if (ficha.id !== clienteId) return sinAcceso(new ErrorDePermiso())
    versionFicha.current += 1
    setDatos((actual) =>
      actual
        ? {
            ...actual,
            ficha,
          }
        : actual,
    )
  }
  const responder = async (molestia: Molestia, texto: string): Promise<void> => {
    try {
      const atendida = await api.atenderMolestia(molestia.id, texto)
      versionMolestias.current += 1
      setDatos((actual) =>
        actual
          ? {
              ...actual,
              molestias: actual.molestias.map((m) => (m.id === atendida.id ? atendida : m)),
            }
          : actual,
      )
    } catch (causa) {
      if (causa instanceof ErrorDePermiso || causa instanceof ErrorDeSesion) sinAcceso(causa)
      throw causa
    }
  }
  return {
    datos,
    error,
    copia,
    denegada,
    lunes,
    actualizarFicha,
    responder,
    sinAcceso,
    reintentando,
    reintentar: () => {
      if (permisoRevocado.current || reintentando) return
      if (!datos) setError("")
      setReintentando(true)
      setIntento((n) => n + 1)
    },
  }
}
