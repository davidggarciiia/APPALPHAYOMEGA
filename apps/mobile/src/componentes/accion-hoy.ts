import { createContext, useContext, useEffect } from "react"

export type AccionSesion = { id: string; nombre: string; etiqueta: string }
export const AccionHoy = createContext<(accion: AccionSesion | null) => void>(() => undefined)

// Solo la tarjeta de hoy conoce la sesión prioritaria, incluidos los borradores locales.
export function useAccionHoy(id: string | undefined, nombre: string, etiqueta = "Entrenar"): void {
  const publicar = useContext(AccionHoy)
  useEffect(() => {
    if (!id) return
    publicar({ id, nombre, etiqueta })
    return () => publicar(null)
  }, [id, nombre, etiqueta, publicar])
}
