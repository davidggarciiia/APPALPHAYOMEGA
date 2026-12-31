import { useCallback, useState } from "react"
import { AppState } from "react-native"
import { useFocusEffect } from "expo-router"
import type { ClienteAsignado } from "@alpha-omega/shared"
import { listarMisClientes } from "../lib/api"
import { faltaDe, type Falta } from "../lib/errores"
import { useSesion } from "../sesion"
import { asignacionesVisibles } from "./asignados"

type Resultado = {
  cuenta: string
  clientes: ClienteAsignado[] | null
  falta: Falta | null
}

/** Una sola consulta por foco. La API obtiene la identidad del token, nunca de la ruta. */
export function useAsignados(): {
  cuenta: string | null
  clientes: ClienteAsignado[] | null
  falta: Falta | null
  actualizar: () => void
} {
  const { pedir, estado } = useSesion()
  const cuenta =
    estado.fase === "dentro" && estado.usuario.rol === "nutricionista" ? estado.usuario.id : null
  const [resultado, cambiar] = useState<Resultado | null>(null)
  const [intento, reintentar] = useState(0)

  useFocusEffect(
    useCallback(() => {
      if (!cuenta) return
      let enCurso: AbortController | undefined
      const limpiar = (): void => {
        enCurso?.abort()
        cambiar(null)
      }
      function cargar(id: string): void {
        limpiar()
        enCurso = new AbortController()
        const { signal } = enCurso
        listarMisClientes((ruta, esquema, opciones) =>
          pedir(ruta, esquema, { ...opciones, signal }),
        )
          .then(({ usuarios }) => {
            if (!signal.aborted)
              cambiar({ cuenta: id, clientes: asignacionesVisibles(usuarios), falta: null })
          })
          .catch((error: unknown) => {
            if (!signal.aborted)
              cambiar({
                cuenta: id,
                clientes: null,
                falta: faltaDe(error, "No hemos podido cargar tus clientes."),
              })
          })
      }
      cargar(cuenta)
      const suscripcion = AppState.addEventListener("change", (estado) => {
        if (estado === "active") cargar(cuenta)
        else limpiar()
      })
      return () => {
        suscripcion.remove()
        limpiar()
      }
    }, [cuenta, pedir, intento]),
  )

  // Si cambia la cuenta, el render previo al efecto ya debe ocultar las identidades.
  const vigente = resultado?.cuenta === cuenta ? resultado : null
  return {
    cuenta,
    clientes: vigente?.clientes ?? null,
    falta: vigente?.falta ?? null,
    actualizar: () => reintentar((actual) => actual + 1),
  }
}
