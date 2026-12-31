import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react"

type Subir = () => void
type Apuntar = (subir: Subir) => () => void

const pestanas = new Set<Subir>()
const Pestana = createContext<Apuntar | null>(null)

/** Tocar la pestaña en la que ya se está sube al principio, como en el resto de apps del móvil. */
export function subirPestanaActiva(): void {
  for (const subir of pestanas) subir()
}

/** Envuelve cada pestaña: siguen todas montadas y solo responde la que se ve. */
export function PestanaSubible({
  activa,
  children,
}: {
  activa: () => boolean
  children: ReactNode
}): React.JSX.Element {
  const [listas] = useState(() => new Set<Subir>())
  const estaActiva = useRef(activa)
  useEffect(() => {
    estaActiva.current = activa
  })
  useEffect(() => {
    const subir = (): void => {
      if (estaActiva.current()) for (const lista of listas) lista()
    }
    pestanas.add(subir)
    return () => {
      pestanas.delete(subir)
    }
  }, [listas])
  const [apuntar] = useState<Apuntar>(() => (subir: Subir) => {
    listas.add(subir)
    return () => listas.delete(subir)
  })
  return <Pestana.Provider value={apuntar}>{children}</Pestana.Provider>
}

/** Lado de la lista: cómo volver arriba. Fuera de una pestaña no hace nada. */
export function useSubirPestana(subir: Subir): void {
  const apuntar = useContext(Pestana)
  const vigente = useRef(subir)
  useEffect(() => {
    vigente.current = subir
  })
  useEffect(() => apuntar?.(() => vigente.current()), [apuntar])
}
