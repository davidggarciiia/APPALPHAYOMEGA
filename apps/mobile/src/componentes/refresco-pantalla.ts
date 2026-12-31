import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"

type Refrescar = () => unknown
/** Apunta una función a la lista de la pantalla y devuelve cómo retirarla. */
type Apuntar = (refrescar: Refrescar) => () => void

export const RefrescoDePantalla = createContext<Apuntar | null>(null)

/** Sin respuesta, el indicador no se queda girando: la propia tarjeta ya avisa del fallo. */
const ESPERA_MAXIMA_MS = 10_000

/** Lado de la pantalla: reúne lo que apuntan sus tarjetas y lo repite todo a la vez. */
export function useListaDeRefresco(): {
  apuntar: Apuntar
  refrescando: boolean
  refrescar: () => Promise<void>
} {
  const apuntadas = useRef(new Set<Refrescar>())
  const montada = useRef(true)
  const enCurso = useRef(false)
  const [refrescando, setRefrescando] = useState(false)
  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
    }
  }, [])
  const apuntar = useCallback<Apuntar>((refrescar) => {
    const lista = apuntadas.current
    lista.add(refrescar)
    return () => lista.delete(refrescar)
  }, [])
  const refrescar = useCallback(async (): Promise<void> => {
    if (enCurso.current) return
    enCurso.current = true
    setRefrescando(true)
    let limite: ReturnType<typeof setTimeout> | undefined
    const espera = new Promise<void>((resolver) => {
      limite = setTimeout(resolver, ESPERA_MAXIMA_MS)
    })
    const todas = Promise.allSettled([...apuntadas.current].map(async (repetir) => repetir()))
    await Promise.race([todas, espera])
    clearTimeout(limite)
    enCurso.current = false
    if (montada.current) setRefrescando(false)
  }, [])
  return { apuntar, refrescando, refrescar }
}

/**
 * Lado de la tarjeta: qué repetir cuando se tira de la pantalla hacia abajo. Si devuelve
 * una promesa, el indicador espera a que termine. Fuera de una pantalla refrescable no hace nada.
 */
export function useRefrescoDePantalla(refrescar: Refrescar): void {
  const apuntar = useContext(RefrescoDePantalla)
  const vigente = useRef(refrescar)
  useEffect(() => {
    vigente.current = refrescar
  })
  useEffect(() => apuntar?.(() => vigente.current()), [apuntar])
}
