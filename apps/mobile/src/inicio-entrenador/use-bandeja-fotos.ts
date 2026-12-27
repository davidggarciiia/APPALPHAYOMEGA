import { useCallback, useState } from "react"
import { AppState } from "react-native"
import { useFocusEffect } from "expo-router"
import { BandejaFotosSchema, type BandejaFotos } from "@alpha-omega/shared"
import { faltaDe, type Falta } from "../lib/errores"
import { ErrorDelServidor } from "../lib/http"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

export function useBandejaFotos(pedir: PeticionAutenticada): {
  clientes: BandejaFotos["clientes"] | null
  falta: Falta | null
  cargando: boolean
  actualizar: () => void
} {
  const [lectura, guardar] = useState<{
    pedir: PeticionAutenticada
    clientes: BandejaFotos["clientes"]
  } | null>(null)
  const clientes = lectura?.pedir === pedir ? lectura.clientes : null
  const [falta, informar] = useState<Falta | null>(null)
  const [cargando, ocupar] = useState(true)
  const [intento, cambiar] = useState(0)

  useFocusEffect(
    useCallback(() => {
      let consulta: AbortController | null = null
      const cancelar = () => {
        consulta?.abort()
        consulta = null
      }
      const cargar = async () => {
        if (consulta) return
        const actual = new AbortController()
        consulta = actual
        ocupar(true)
        informar(null)
        try {
          const datos = await pedir("/seguimiento/bandeja-fotos", BandejaFotosSchema, {
            signal: actual.signal,
          })
          if (!actual.signal.aborted) guardar({ pedir, clientes: datos.clientes })
        } catch (causa) {
          if (actual.signal.aborted) return
          guardar(null)
          informar(
            causa instanceof ErrorDelServidor && causa.codigo === 404
              ? {
                  texto:
                    "La bandeja aún no está disponible. Puedes abrir las fotos desde cada ficha.",
                  reintentable: false,
                  sesionCaducada: false,
                }
              : faltaDe(causa, "No se pudo actualizar la bandeja de fotos."),
          )
        } finally {
          if (consulta === actual) {
            consulta = null
            ocupar(false)
          }
        }
      }
      if (AppState.currentState === "active" || AppState.currentState === null) void cargar()
      const actividad = AppState.addEventListener("change", (estado) => {
        if (estado === "active") void cargar()
        else {
          cancelar()
          guardar(null)
          ocupar(true)
        }
      })
      return () => {
        cancelar()
        actividad.remove()
      }
    }, [pedir, intento]),
  )
  return { clientes, falta, cargando, actualizar: () => cambiar((n) => n + 1) }
}
