import { useCallback, useState } from "react"
import { useFocusEffect } from "expo-router"
import { useBusqueda } from "../catalogo-ejercicios/use-busqueda"
import { faltaDe, type Falta } from "../lib/errores"
import type { ApiRutinas, PaginaRutinas } from "./api-rutinas"

export const POR_PAGINA = 10
type Respuesta = { api: ApiRutinas; consulta: string; pagina: number; datos: PaginaRutinas }

export function useBiblioteca(api: ApiRutinas): {
  texto: string
  cambiar: (t: string) => void
  confirmar: () => void
  pagina: number
  ir: (n: number) => void
  refrescar: () => void
  actualizando: boolean
  fallo: Falta | null
  datos: PaginaRutinas | null
} {
  const { texto, cambiar, consulta, esperando, confirmar } = useBusqueda()
  const [pagina, ir] = useState(0)
  const [intento, reintentar] = useState(0)
  const [respuesta, recibir] = useState<Respuesta | null>(null)
  const [cargando, ocupar] = useState(true)
  const [fallo, avisar] = useState<Falta | null>(null)

  useFocusEffect(
    useCallback(() => {
      avisar(null)
      ocupar(true)
      if (esperando) return
      const controlador = new AbortController()
      const { signal } = controlador
      api
        .listar(consulta, pagina * POR_PAGINA, signal)
        .then((datos) => {
          if (signal.aborted) return
          if (pagina > 0 && datos.rutinas.length === 0) {
            ir(Math.max(0, Math.ceil(datos.total / POR_PAGINA) - 1))
            return
          }
          recibir({ api, consulta, pagina, datos })
          ocupar(false)
        })
        .catch((causa) => {
          if (signal.aborted) return
          const falta = faltaDe(causa, "No se pudieron cargar las rutinas.")
          recibir((anterior) =>
            falta.reintentable &&
            anterior?.api === api &&
            anterior.pagina === pagina &&
            anterior.consulta === consulta
              ? anterior
              : null,
          )
          avisar(falta)
          ocupar(false)
        })
      return () => controlador.abort()
    }, [api, consulta, esperando, pagina, intento]),
  )
  const refrescar = useCallback(() => reintentar((n) => n + 1), [])
  return {
    texto,
    cambiar: (t) => {
      ir(0)
      cambiar(t)
    },
    confirmar,
    pagina,
    ir,
    refrescar,
    actualizando: esperando || cargando,
    fallo,
    datos: respuesta?.api === api ? respuesta.datos : null,
  }
}
