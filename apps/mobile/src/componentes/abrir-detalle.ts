import { createContext, useCallback, useContext } from "react"
import { useRouter, type Href } from "expo-router"

type Abrir = (destino: Href) => void
export const EnlacesDetalle = createContext<Abrir | null>(null)

/** También funciona en pantallas sueltas que se muestran sin el armazón. */
export function useAbrirDetalle(): Abrir {
  const abrir = useContext(EnlacesDetalle)
  const router = useRouter()
  const inmediato = useCallback((destino: Href) => router.push(destino), [router])
  return abrir ?? inmediato
}
