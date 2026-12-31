import { useCallback, useRef, useState } from "react"
import { AppState } from "react-native"
import { useFocusEffect } from "expo-router"
import type { ActualizarLead, EstadoLead, Lead, ListadoLeads } from "@alpha-omega/shared"

import { faltaDe, type Falta } from "../lib/errores"
import type { ApiLeads } from "./api"
import { cursor, incorporar, poner, quitar, SIN_LEADS, type DatosLeads } from "./modelo"

/** `entrada` es la lectura al abrir o volver; `gesto`, tirar de la lista; `mas`, otra página. */
type Lectura = "entrada" | "gesto" | "mas"

export type EstadoLeads = DatosLeads & {
  leyendo: Lectura | null
  falta: (Falta & { de: Lectura }) | null
  leer: (lectura: Lectura) => Promise<void>
  /** Se ve al momento. Si el servidor lo rechaza, vuelve a como estaba y la promesa falla. */
  cambiar: (lead: Lead, cambio: ActualizarLead) => Promise<void>
  borrar: (id: string) => Promise<void>
}

export function useLeads(api: ApiLeads, estado: EstadoLead): EstadoLeads {
  const [datos, fijarDatos] = useState(SIN_LEADS)
  const actual = useRef(datos)
  const aplicar = useCallback((cambio: (previos: DatosLeads) => DatosLeads): void => {
    actual.current = cambio(actual.current)
    fijarDatos(actual.current)
  }, [])
  const [leyendo, fijarLeyendo] = useState<Lectura | null>(null)
  const [falta, fijarFalta] = useState<EstadoLeads["falta"]>(null)
  const enCurso = useRef<AbortController | null>(null)

  // Los cambios salen de uno en uno: «Deshacer» no puede adelantar a lo que deshace.
  const cola = useRef<Promise<unknown>>(Promise.resolve())
  const cambios = useRef(0)
  /** Lo último que confirmó el servidor de los leads cambiados desde la última lectura. */
  const confirmados = useRef(new Map<string, Lead>())
  const encolar = useCallback(<T>(peticion: () => Promise<T>): Promise<T> => {
    cambios.current += 1
    const turno = cola.current.then(peticion)
    cola.current = turno.catch(() => undefined)
    return turno
  }, [])

  const leer = useCallback(
    async (lectura: Lectura): Promise<void> => {
      if (lectura === "mas" && enCurso.current) return
      enCurso.current?.abort()
      const control = new AbortController()
      enCurso.current = control
      fijarLeyendo(lectura)
      fijarFalta(null)
      try {
        let version: number
        let desde: Lead | undefined
        let pagina: ListadoLeads
        // Una lista leída a la vez que un cambio puede traer el estado anterior: se repite.
        do {
          version = cambios.current
          await cola.current
          desde = lectura === "mas" ? cursor(actual.current, estado) : undefined
          pagina = await api.listar({ estado, despuesDe: desde?.id }, control.signal)
          if (control.signal.aborted) return
        } while (version !== cambios.current)
        confirmados.current.clear()
        aplicar((previos) => incorporar(previos, estado, pagina, desde))
      } catch (causa) {
        if (control.signal.aborted) return
        const nueva = faltaDe(causa, "No hemos podido cargar los leads.")
        // Sin permiso o sin sesión no se dejan a la vista datos de contacto.
        if (!nueva.reintentable) aplicar(() => SIN_LEADS)
        fijarFalta({ ...nueva, de: lectura })
      } finally {
        if (enCurso.current === control) {
          enCurso.current = null
          fijarLeyendo(null)
        }
      }
    },
    [api, estado, aplicar],
  )

  useFocusEffect(
    useCallback(() => {
      void leer("entrada")
      const actividad = AppState.addEventListener("change", (fase) => {
        if (fase === "active") void leer("entrada")
        else if (fase === "background") enCurso.current?.abort()
      })
      return () => {
        actividad.remove()
        enCurso.current?.abort()
      }
    }, [leer]),
  )

  const cambiar = useCallback(
    async (lead: Lead, cambio: ActualizarLead): Promise<void> => {
      const vigente = (): Lead => actual.current.leads.find(({ id }) => id === lead.id) ?? lead
      if (!confirmados.current.has(lead.id)) confirmados.current.set(lead.id, vigente())
      aplicar((previos) => poner(previos, { ...vigente(), ...cambio }))
      try {
        const guardado = await encolar(() => api.actualizar(lead.id, cambio))
        confirmados.current.set(lead.id, guardado)
      } catch (causa) {
        const { estado: suEstado, nota } = confirmados.current.get(lead.id) ?? lead
        const visto = vigente()
        // Solo se revierte lo que sigue como lo dejó este cambio: otro posterior manda.
        aplicar((previos) =>
          poner(previos, {
            ...visto,
            ...(cambio.estado === visto.estado && { estado: suEstado }),
            ...(cambio.nota === visto.nota && { nota }),
          }),
        )
        throw causa
      }
    },
    [api, aplicar, encolar],
  )

  const borrar = useCallback(
    async (id: string): Promise<void> => {
      await encolar(() => api.borrar(id))
      aplicar((previos) => quitar(previos, id))
    },
    [api, aplicar, encolar],
  )

  return { ...datos, leyendo, falta, leer, cambiar, borrar }
}
