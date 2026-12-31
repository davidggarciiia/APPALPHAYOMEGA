import { useEffect, useState } from "react"
import { AppState } from "react-native"

/** El tic solo repinta a quien lo usa. Con `hasta` se alinea con ese final y se detiene en él. */
export function useAhora(activo: boolean, hasta?: string): number {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    if (!activo) return
    let tic: ReturnType<typeof setTimeout> | undefined
    const fin = hasta ? Date.parse(hasta) : undefined
    const actualizar = (): void => {
      const instante = Date.now()
      setAhora(instante)
      if (fin !== undefined && instante >= fin) return
      // Mantener los cambios de segundo alineados con el final real del descanso.
      const demora = fin === undefined ? 1000 : ((fin - instante - 1) % 1000) + 1
      tic = setTimeout(actualizar, demora)
    }
    actualizar()
    const actividad = AppState.addEventListener("change", (estado) => {
      clearTimeout(tic)
      if (estado === "active") actualizar()
    })
    return () => {
      clearTimeout(tic)
      actividad.remove()
    }
  }, [activo, hasta])
  return ahora
}
