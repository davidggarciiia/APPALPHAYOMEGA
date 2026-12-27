import { useCallback, useRef, useState } from "react"
import { AppState } from "react-native"
import { useFocusEffect } from "expo-router"
import type { AgendaPersonal, CitaBreve } from "../reservas/cliente"
import { faltaDe, type Falta } from "../lib/errores"
import type { CargarMes, ResultadoMes } from "./calendario-hoy"

type Calendario = Required<ResultadoMes> & { mes: string }
type Citas = { mes: string; filas: CitaBreve[]; fallo: boolean }

/** Al volver atrás durante la misma consulta. Nunca se persiste ni se reutiliza una respuesta parcial. */
function recientes<T>() {
  const datos = new Map<string, { hasta: number; valor: T }>()
  return {
    leer(mes: string) {
      const hallado = datos.get(mes)
      if (!hallado || Date.now() >= hallado.hasta) return null
      return hallado.valor
    },
    guardar(mes: string, valor: T) {
      datos.delete(mes)
      datos.set(mes, { hasta: Date.now() + 12_000, valor })
      if (datos.size > 3) datos.delete(datos.keys().next().value!)
    },
    vaciar: () => datos.clear(),
  }
}

export function useCalendarioMensual(
  expandido: boolean,
  mes: string,
  intento: number,
  cargarMes?: CargarMes,
  leerCitas?: AgendaPersonal["leerMes"],
): { cargado: Calendario | null; delCalendario: Citas | null; error: Falta | null } {
  const [cargado, setCargado] = useState<Calendario | null>(null)
  const [delCalendario, guardarCitas] = useState<Citas | null>(null)
  const [error, setError] = useState<Falta | null>(null)
  const [activa, actualizarActividad] = useState(true)
  const [semanas] = useState(() => recientes<Calendario>())
  const [citas] = useState(() => recientes<Citas>())
  const vigente = useRef(false)

  useFocusEffect(
    useCallback(() => {
      if (!expandido) return
      const dejar = () => {
        vigente.current = false
        setCargado(null)
        guardarCitas(null)
        setError(null)
        semanas.vaciar()
        citas.vaciar()
      }
      const actividad = (estado: string | null | undefined) => {
        // Antes del primer evento algunas plataformas aún no conocen el estado.
        const visible = estado !== "background" && estado !== "inactive" && estado !== "extension"
        if (!visible) dejar()
        else vigente.current = true
        actualizarActividad(visible)
      }
      actividad(AppState.currentState)
      const observador = AppState.addEventListener("change", actividad)
      return () => {
        dejar()
        observador.remove()
      }
    }, [expandido, cargarMes, leerCitas, intento, semanas, citas]),
  )

  useFocusEffect(
    useCallback(() => {
      if (!expandido || !activa || !vigente.current || !cargarMes) return
      setError(null)
      const reciente = semanas.leer(mes)
      setCargado(reciente)
      if (reciente) return
      const peticion = new AbortController()
      const acepta = () => vigente.current && !peticion.signal.aborted
      cargarMes(mes, peticion.signal).then(
        (resultado) => {
          if (!acepta()) return
          const completo = Array.isArray(resultado) ? { sesiones: resultado } : resultado
          const datos = {
            mes,
            sesiones: completo.sesiones,
            sinDatos: completo.sinDatos ?? [],
            deCopia: completo.deCopia ?? false,
          }
          if (!datos.deCopia && datos.sinDatos.length === 0) semanas.guardar(mes, datos)
          setCargado(datos)
        },
        (motivo) => {
          if (!acepta()) return
          semanas.vaciar()
          citas.vaciar()
          setError(faltaDe(motivo, "No se pudo cargar el mes."))
        },
      )
      return () => peticion.abort()
    }, [expandido, activa, mes, cargarMes, leerCitas, intento, semanas, citas]),
  )

  useFocusEffect(
    useCallback(() => {
      if (!expandido || !activa || !vigente.current || !leerCitas) return
      const reciente = citas.leer(mes)
      guardarCitas(reciente)
      if (reciente) return
      const peticion = new AbortController()
      const acepta = () => vigente.current && !peticion.signal.aborted
      void leerCitas(mes, peticion.signal).then(
        (filas) => {
          if (!acepta()) return
          const datos = { mes, filas, fallo: false }
          citas.guardar(mes, datos)
          guardarCitas(datos)
        },
        () => {
          if (!acepta()) return
          citas.vaciar()
          guardarCitas({ mes, filas: [], fallo: true })
        },
      )
      return () => peticion.abort()
    }, [expandido, activa, mes, leerCitas, cargarMes, intento, citas]),
  )
  return { cargado, delCalendario, error }
}
