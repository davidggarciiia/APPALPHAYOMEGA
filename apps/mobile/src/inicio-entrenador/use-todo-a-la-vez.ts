import { useCallback, useEffect, useState } from "react"

import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { habiaPendientes } from "./memoria-pendientes"

/** Con el resumen ya en la mano no se espera más que esto a lo demás. */
export const PACIENCIA_MS = 700
/** Los dos avisos del Inicio, por el icono que los identifica. */
const AVISOS = ["plan", "leads"]

/**
 * El Inicio junta cuatro respuestas. Pintar cada una al llegar empujaba hacia abajo, hasta tres
 * veces seguidas, lo que ya se estaba leyendo. Se piden a la vez y se enseñan a la vez.
 *
 * Los avisos solo se esperan la primera vez en cada dispositivo: mientras, `aLaEspera` deja solo
 * la cabecera. Después ya se sabe si hay que guardarles el sitio.
 */
export function useTodoALaVez(
  pedir: PeticionAutenticada,
  resumenSabido: boolean,
  altasSabidas: boolean,
): { aLaEspera: boolean; listo: boolean; avisoSabido: (aviso: string) => void } {
  const [porSaber, fijarPorSaber] = useState(() =>
    AVISOS.filter((aviso) => habiaPendientes(aviso) === null),
  )
  const [primeraVez] = useState(porSaber.length > 0)
  const [abierto, abrir] = useState<{ pedir: PeticionAutenticada } | null>(null)
  const avisoSabido = useCallback(
    (aviso: string) => fijarPorSaber((previos) => previos.filter((otro) => otro !== aviso)),
    [],
  )
  const faltan = porSaber.length > 0 || !altasSabidas
  // Una vez enseñado no se vuelve a esconder, aunque se reintente o se actualice.
  const yaEnsenado = abierto?.pedir === pedir
  useEffect(() => {
    if (yaEnsenado || !resumenSabido) return
    const limite = setTimeout(() => abrir({ pedir }), faltan ? PACIENCIA_MS : 0)
    return () => clearTimeout(limite)
  }, [yaEnsenado, faltan, resumenSabido, pedir])
  const listo = yaEnsenado || (resumenSabido && !faltan)
  return { aLaEspera: primeraVez && !listo, listo, avisoSabido }
}
