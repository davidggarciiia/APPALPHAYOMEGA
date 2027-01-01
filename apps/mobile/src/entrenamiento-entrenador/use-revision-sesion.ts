import { useCallback, useRef, useState } from "react"
import { AppState } from "react-native"
import { useFocusEffect } from "expo-router"
import type {
  SesionEntrenador,
  ResultadoEntrenamiento,
  RevisionEntrenador,
} from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { faltaDe } from "../lib/errores"
import { ErrorDePermiso, ErrorDeSesion } from "../lib/http"
import { repetirEspaciando } from "../lib/repetir-espaciando"

import { leerAnotaciones, type ApoyoRevision } from "./anotaciones-sesion"

type Datos = {
  sesion?: SesionEntrenador
  resultado?: ResultadoEntrenamiento
  apoyo?: ApoyoRevision
  error: string
}
const fallo = "No se pudo actualizar el entrenamiento."
const permiso = (causa: unknown) =>
  causa instanceof ErrorDeSesion || causa instanceof ErrorDePermiso

function mismaCabecera(a: SesionEntrenador, b: SesionEntrenador): boolean {
  return (
    a.prescripcion === b.prescripcion &&
    a.revisionPrescripcion === b.revisionPrescripcion &&
    a.nombreCliente === b.nombreCliente &&
    a.permiteAjuste === b.permiteAjuste &&
    a.enviadoEn === b.enviadoEn &&
    a.revisadaEn === b.revisadaEn &&
    a.agenda.revision === b.agenda.revision &&
    a.agenda.fechaActual === b.agenda.fechaActual &&
    a.agenda.estado === b.agenda.estado
  )
}

function validarDestino(
  id: string,
  actual: SesionEntrenador | undefined,
  entrada: { agenda: SesionEntrenador["agenda"] },
): void {
  if (entrada.agenda.id !== id || (actual && actual.agenda.clienteId !== entrada.agenda.clienteId))
    throw new ErrorDePermiso()
}

function recibir(id: string, anterior: Datos, dato: RevisionEntrenador): Datos {
  validarDestino(id, anterior.sesion, dato.sesion)
  if (dato.vista === "pendiente") return { sesion: dato.sesion, error: "" }
  if (dato.vista === "vigente") {
    const previa = anterior.sesion
    if (
      !previa ||
      previa.enviadoEn ||
      previa.revisionPrescripcion !== dato.sesion.revisionPrescripcion
    )
      throw new Error("Falta la pauta vigente")
    const sesion = { ...dato.sesion, prescripcion: previa.prescripcion }
    if (!anterior.error && mismaCabecera(previa, sesion)) return anterior
    return { sesion, error: "" }
  }
  return {
    sesion: { ...dato.sesion, prescripcion: dato.resultado.prescripcion },
    resultado: dato.resultado,
    apoyo: dato,
    error: "",
  }
}

/** En el formato anterior puede llegar la cabecera sin el resultado. Se
 * conserva la parte válida y en el siguiente intento se piden en paralelo. */
async function lecturaAnterior(
  id: string,
  api: ApiEntrenamiento,
  anterior: Datos,
  primera: SesionEntrenador | undefined,
  signal: AbortSignal,
  denegar: (causa: unknown) => void,
  mostrar: (datos: Datos) => void,
): Promise<Datos> {
  let anotaciones: Promise<ApoyoRevision> | undefined
  const vigilar = async <T>(promesa: Promise<T>): Promise<T> => {
    try {
      return await promesa
    } catch (causa) {
      if (!signal.aborted && permiso(causa)) denegar(causa)
      throw causa
    }
  }
  const lectura = vigilar(
    (primera ? Promise.resolve(primera) : api.leerEntrenador(id, signal)).then((s) => {
      validarDestino(id, anterior.sesion, s)
      if (api.revision && s.enviadoEn && !signal.aborted) {
        anotaciones = leerAnotaciones(
          api,
          s.agenda.clienteId,
          id,
          s.revisionPrescripcion,
          signal,
          denegar,
        )
      }
      return s
    }),
  )
  const resultado = () =>
    vigilar(
      api.resultado(id, signal).then((r) => {
        if (r.sesionId !== id) throw new ErrorDePermiso()
        return r
      }),
    )
  const [s, r] = await Promise.allSettled([
    lectura,
    anterior.sesion?.enviadoEn
      ? resultado()
      : lectura.then((s) => (s.enviadoEn && !signal.aborted ? resultado() : undefined)),
  ])
  const sesion = s.status === "fulfilled" ? s.value : anterior.sesion
  const entrega = r.status === "fulfilled" ? r.value : anterior.resultado
  if (
    entrega &&
    sesion &&
    (!sesion.enviadoEn || sesion.revisionPrescripcion !== entrega.revisionPrescripcion)
  )
    throw new ErrorDePermiso()
  const basico: Datos = {
    sesion,
    resultado: entrega,
    error: s.status === "rejected" || r.status === "rejected" ? fallo : "",
  }
  if (!anotaciones || !entrega || signal.aborted) return basico
  // Publicar el conjunto en un solo cambio cuando las respuestas llegan juntas.
  // Si la red tarda, la tabla ya permite leer y escribir mientras tanto.
  const limite = setTimeout(() => {
    if (!signal.aborted) mostrar({ ...basico, apoyo: { esperando: true } })
  }, 80)
  try {
    return { ...basico, apoyo: await anotaciones }
  } finally {
    clearTimeout(limite)
  }
}

/** Se usa en la pantalla identificada por la sesión. Al entregarse deja de
 * sondear para conservar comentarios en curso y evitar lecturas repetidas. */
export function useRevisionSesion(
  id: string,
  api: ApiEntrenamiento,
): Datos & {
  retirarAcceso: (causa: unknown) => void
  reintentar: () => void
  reintentando: boolean
} {
  const [datos, mostrar] = useState<Datos>({ error: "" })
  const actual = useRef(datos)
  const [intento, setIntento] = useState(0)
  const [reintentando, ocupar] = useState(false)
  const bloqueado = useRef(false)
  const peticion = useRef<AbortController | null>(null)
  const guardar = useCallback((nuevo: Datos) => {
    if (actual.current === nuevo) return
    actual.current = nuevo
    mostrar(nuevo)
  }, [])
  const retirarAcceso = useCallback(
    (causa: unknown) => {
      bloqueado.current = true
      peticion.current?.abort()
      peticion.current = null
      ocupar(false)
      guardar({ error: faltaDe(causa, fallo).texto })
    },
    [guardar],
  )
  const completada = !!(
    datos.sesion?.enviadoEn &&
    datos.resultado &&
    !datos.error &&
    !datos.apoyo?.esperando
  )
  useFocusEffect(
    useCallback(() => {
      if (completada || bloqueado.current) return
      let vigente = true
      let activa = AppState.currentState === null || AppState.currentState === "active"
      let clasica = !api.revision
      const cancelar = () => {
        peticion.current?.abort()
        peticion.current = null
      }
      const cargar = async () => {
        if (!vigente || !activa || bloqueado.current || peticion.current) return
        const solicitud = new AbortController()
        const { signal } = solicitud
        peticion.current = solicitud
        const anterior = actual.current
        try {
          let primera: SesionEntrenador | undefined
          if (!clasica && api.revision) {
            const version = anterior.error ? undefined : anterior.sesion?.revisionPrescripcion
            const lectura = await api.revision(id, version, signal)
            if (signal.aborted) return
            if ("vista" in lectura) {
              guardar(recibir(id, anterior, lectura))
              return
            }
            primera = lectura
            clasica = true
          }
          const nueva = await lecturaAnterior(
            id,
            api,
            anterior,
            primera,
            signal,
            retirarAcceso,
            guardar,
          )
          if (!signal.aborted) {
            if (nueva.error) solicitud.abort()
            guardar(nueva)
          }
        } catch (causa) {
          if (signal.aborted) return
          if (permiso(causa)) retirarAcceso(causa)
          else {
            solicitud.abort()
            guardar({ ...anterior, error: fallo })
          }
        } finally {
          if (peticion.current === solicitud) {
            peticion.current = null
            ocupar(false)
          }
        }
      }
      void cargar()
      const intervalo = repetirEspaciando(() => void cargar(), 5000)
      const actividad = AppState.addEventListener("change", (estado) => {
        if (!vigente) return
        activa = estado === "active"
        if (activa) {
          void cargar()
          intervalo.reiniciar()
        } else cancelar()
      })
      return () => {
        vigente = false
        cancelar()
        intervalo.parar()
        actividad.remove()
      }
    }, [id, api, completada, intento, retirarAcceso, guardar]),
  )
  const reintentar = () => {
    if (peticion.current || reintentando) return
    bloqueado.current = false
    ocupar(true)
    setIntento((n) => n + 1)
  }
  return { ...datos, retirarAcceso, reintentar, reintentando }
}
