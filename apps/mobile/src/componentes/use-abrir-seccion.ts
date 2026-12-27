import { useLayoutEffect, useRef, useState } from "react"
import type { Href } from "expo-router"
import { prepararSeccion } from "./preparar-seccion"

type Lectura = {
  destino: Href
  espera: ReturnType<typeof setTimeout>
  limite: ReturnType<typeof setTimeout>
}
type Aviso = { destino: Href; fallo: boolean }

/** Se conserva la pantalla en uso mientras se prepara la siguiente.
 * El último toque decide la ruta. Una descarga tardía no navega después de cambiar de cuenta. */
export function useAbrirSeccion(
  ruta: string,
  cuenta: string | null,
  reemplazar: (destino: Href) => void,
): { abrir: (destino: Href) => void; cargando: Href | null; reintentar: (() => void) | undefined } {
  const pendiente = useRef<Lectura | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)

  function cancelar() {
    const anterior = pendiente.current
    if (!anterior) return
    clearTimeout(anterior.espera)
    clearTimeout(anterior.limite)
    pendiente.current = null
  }

  useLayoutEffect(() => {
    setAviso(null)
    return cancelar
  }, [ruta, cuenta])

  function abrir(destino: Href) {
    if (pendiente.current?.destino === destino) return
    cancelar()
    setAviso(null)
    if (destino === ruta || !cuenta) return

    let peticion: Promise<unknown> | undefined
    try {
      peticion = prepararSeccion(String(destino))
    } catch {
      setAviso({ destino, fallo: true })
      return
    }
    if (!peticion) {
      reemplazar(destino)
      return
    }
    function terminar(fallo: boolean) {
      if (pendiente.current !== lectura) return
      cancelar()
      setAviso(fallo ? { destino, fallo: true } : null)
      if (!fallo) reemplazar(destino)
    }
    const lectura: Lectura = {
      destino,
      espera: setTimeout(() => {
        if (pendiente.current === lectura) setAviso({ destino, fallo: false })
      }, 160),
      limite: setTimeout(() => terminar(true), 12000),
    }
    pendiente.current = lectura
    void peticion.then(
      () => terminar(false),
      () => terminar(true),
    )
  }
  return {
    abrir,
    cargando: aviso && !aviso.fallo ? aviso.destino : null,
    reintentar: aviso?.fallo ? () => abrir(aviso.destino) : undefined,
  }
}
