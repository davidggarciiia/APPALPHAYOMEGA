import { useCallback, useState } from "react"
import { AppState } from "react-native"
import { useFocusEffect } from "expo-router"
import { hoyAgenda } from "../entrenamiento/fechas"

type Reloj = { hoy: string; minuto: number; revision: number }

/**
 * La pantalla puede seguir abierta al cambiar el día en Madrid o al llegar la hora
 * de una comida. Solo se vuelve a consultar la API al cambiar de día o recuperar
 * la actividad. El cambio de minuto solo actualiza «Ahora» en la vista diaria.
 */
export function useRelojDieta(precision: "dia" | "minuto" = "dia"): Reloj {
  const leer = useCallback(
    () => ({
      hoy: hoyAgenda(),
      minuto: precision === "minuto" ? Math.floor(Date.now() / 60000) : 0,
    }),
    [precision],
  )
  const [reloj, cambiar] = useState(() => ({ ...leer(), revision: 0 }))

  useFocusEffect(
    useCallback(() => {
      let espera: ReturnType<typeof setTimeout>
      const actualizar = (reactivada = false): void => {
        clearTimeout(espera)
        const ahora = leer()
        cambiar((antes) =>
          !reactivada && antes.hoy === ahora.hoy && antes.minuto === ahora.minuto
            ? antes
            : { ...ahora, revision: antes.revision + (reactivada ? 1 : 0) },
        )
        espera = setTimeout(actualizar, 60000 - (Date.now() % 60000))
      }
      actualizar()
      const actividad = AppState.addEventListener("change", (estado) => {
        if (estado === "active") actualizar(true)
        else clearTimeout(espera)
      })
      return () => {
        clearTimeout(espera)
        actividad.remove()
      }
    }, [leer]),
  )
  return reloj
}
