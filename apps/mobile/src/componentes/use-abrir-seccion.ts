import { useCallback, useLayoutEffect, useRef, useState } from "react"
import type { Href } from "expo-router"
import { prepararSeccion } from "./preparar-seccion"

type Destino = { destino: Href; detalle: boolean }
type Lectura = Destino & {
  espera: ReturnType<typeof setTimeout>
  limite: ReturnType<typeof setTimeout>
}
type Aviso = Destino & { fallo: boolean }
type Abrir = (destino: Href) => void

/** Una única petición por navegación. Cambiar de sección, cuenta o cliente invalida
 * cualquier descarga anterior, incluso si se termina de preparar el mismo módulo. */
export function useAbrirSeccion(
  ruta: string,
  cuenta: string | null,
  reemplazar: Abrir,
  apilar: Abrir = reemplazar,
): {
  abrir: Abrir
  detalle: Abrir
  cancelar: () => void
  esDetalle: boolean
  cargando: Href | null
  reintentar: (() => void) | undefined
} {
  const pendiente = useRef<Lectura | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)

  const descartar = useCallback(() => {
    const anterior = pendiente.current
    if (!anterior) return
    clearTimeout(anterior.espera)
    clearTimeout(anterior.limite)
    pendiente.current = null
  }, [])
  const cancelar = useCallback(() => {
    descartar()
    setAviso(null)
  }, [descartar])

  useLayoutEffect(() => {
    setAviso(null)
    return descartar
  }, [ruta, cuenta, descartar])

  const ir = useCallback(
    ({ destino, detalle }: Destino) => {
      const anterior = pendiente.current
      if (
        anterior?.detalle === detalle &&
        (anterior.destino === destino ||
          JSON.stringify(anterior.destino) === JSON.stringify(destino))
      )
        return
      cancelar()
      if (!cuenta) return
      const navegar = detalle ? apilar : reemplazar
      let peticion: Promise<unknown> | undefined
      try {
        peticion = prepararSeccion(typeof destino === "string" ? destino : destino.pathname)
      } catch {
        setAviso({ destino, detalle, fallo: true })
        return
      }
      if (!peticion) {
        navegar(destino)
        return
      }
      function terminar(fallo: boolean) {
        if (pendiente.current !== lectura) return
        descartar()
        setAviso(fallo ? { destino, detalle, fallo: true } : null)
        if (!fallo) navegar(destino)
      }
      const lectura: Lectura = {
        destino,
        detalle,
        espera: setTimeout(() => {
          if (pendiente.current === lectura) setAviso({ destino, detalle, fallo: false })
        }, 160),
        limite: setTimeout(() => terminar(true), 12000),
      }
      pendiente.current = lectura
      void peticion.then(
        () => terminar(false),
        () => terminar(true),
      )
    },
    [cancelar, descartar, cuenta, apilar, reemplazar],
  )

  // Solo las pestañas dependen de la ruta que está activa. Mantener el enlace estable
  // evita invalidar los componentes de todas las fichas que quedan en la pila.
  const abrir = useCallback(
    (destino: Href) => (destino === ruta ? cancelar() : ir({ destino, detalle: false })),
    [ir, ruta, cancelar],
  )
  const detalle = useCallback((destino: Href) => ir({ destino, detalle: true }), [ir])
  return {
    abrir,
    detalle,
    cancelar,
    esDetalle: aviso?.detalle ?? false,
    cargando: aviso && !aviso.fallo ? aviso.destino : null,
    reintentar: aviso?.fallo ? () => ir(aviso) : undefined,
  }
}
