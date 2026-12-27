import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Solo se espera entre letras. El botón Buscar, los filtros y borrar todo son
 * acciones explícitas. El texto y la consulta coinciden en el mismo render.
 */
export function useBusqueda(
  local = false,
  esperaMs = 250,
): {
  texto: string
  consulta: string
  esperando: boolean
  cambiar: (texto: string) => void
  confirmar: () => void
} {
  const [texto, escribir] = useState("")
  const [consulta, consultar] = useState("")
  const actual = useRef("")
  const limpio = texto.trim()
  const esperando = !local && consulta !== limpio
  const cambiar = useCallback(
    (valor: string) => {
      const nuevo = valor.slice(0, 120)
      actual.current = nuevo.trim()
      escribir(nuevo)
      if (!actual.current || local) consultar(actual.current)
    },
    [local],
  )
  const confirmar = useCallback(() => consultar(actual.current), [])

  useEffect(() => {
    if (!esperando) return
    const reloj = setTimeout(() => {
      if (actual.current === limpio) consultar(limpio)
    }, esperaMs)
    return () => clearTimeout(reloj)
  }, [esperando, limpio, esperaMs])

  return { texto, consulta, esperando, cambiar, confirmar }
}
