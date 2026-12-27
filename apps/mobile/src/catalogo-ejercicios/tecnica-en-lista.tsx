import type { Ejercicio } from "@alpha-omega/shared"
import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { type FlatList, Text, View } from "react-native"
import { Aparicion } from "../componentes/aparicion"
import { useMovimientoReducido } from "../componentes/movimiento"

import { BotonEnlace } from "../componentes/formulario"
import { faltaDe, type Falta } from "../lib/errores"
import { useTema } from "../tema"
import type { ApiDeCatalogo, EntradaCatalogo } from "./api"
import { TecnicaEjercicio } from "./tecnica-ejercicio"

/**
 * La última fila puede crecer por debajo del borde. Alinea su cabecera una sola
 * vez, cuando ya hay pasos que mostrar. Un gesto del usuario tiene prioridad.
 */
export function useFilaTecnica(): {
  abierta: string | null
  alternar: (id: string, indice: number) => void
  cerrarTecnica: () => void
  alMedir: (id: string) => void
  listaTecnica: {
    ref: RefObject<FlatList<EntradaCatalogo> | null>
    onScrollBeginDrag: () => void
    onScrollToIndexFailed: () => void
  }
} {
  const ref = useRef<FlatList<EntradaCatalogo>>(null)
  const [abierta, abrir] = useState<string | null>(null)
  const destino = useRef<{ id: string; indice: number } | null>(null)
  const reducido = useMovimientoReducido()
  const cancelar = useCallback(() => {
    destino.current = null
  }, [])
  const cerrarTecnica = useCallback(() => {
    cancelar()
    abrir(null)
  }, [cancelar])

  const alternar = useCallback(
    (id: string, indice: number) => {
      if (abierta === id) return cerrarTecnica()
      destino.current = { id, indice }
      abrir(id)
    },
    [abierta, cerrarTecnica],
  )

  const alMedir = useCallback(
    (id: string) => {
      const fila = destino.current
      if (!fila || fila.id !== id) return
      // FlatList actualiza los tamaños de las celdas al terminar este layout.
      requestAnimationFrame(() => {
        if (destino.current !== fila || !ref.current) return
        cancelar()
        ref.current.scrollToIndex({ index: fila.indice, animated: !reducido })
      })
    },
    [cancelar, reducido],
  )
  return {
    abierta,
    alternar,
    cerrarTecnica,
    alMedir,
    listaTecnica: { ref, onScrollBeginDrag: cancelar, onScrollToIndexFailed: cancelar },
  }
}

type Props = {
  ejercicio: Pick<EntradaCatalogo, "id"> | Ejercicio
  leer: ApiDeCatalogo["leer"]
  alMedir?: (id: string) => void
}

export function TecnicaEnLista({ ejercicio, leer, alMedir }: Props): React.JSX.Element {
  if ("instrucciones" in ejercicio) {
    return (
      <View onLayout={() => alMedir?.(ejercicio.id)}>
        <Aparicion>
          <TecnicaEjercicio ejercicio={ejercicio} />
        </Aparicion>
      </View>
    )
  }
  return <FichaBajoDemanda key={ejercicio.id} id={ejercicio.id} leer={leer} alMedir={alMedir} />
}

/** Se monta al desplegar una fila. Una respuesta tardía nunca rellena la de otro movimiento. */
function FichaBajoDemanda({
  id,
  leer,
  alMedir,
}: Omit<Props, "ejercicio"> & { id: string }): React.JSX.Element {
  const { tema } = useTema()
  const [ficha, mostrar] = useState<Ejercicio | null>(null)
  const [fallo, fallar] = useState<Falta | null>(null)
  const [intento, repetir] = useState(0)

  useEffect(() => {
    const control = new AbortController()
    void leer(id, control.signal)
      .then((datos) => {
        if (control.signal.aborted) return
        if (datos.id !== id) throw new Error("Ficha ajena a la selección")
        mostrar(datos)
      })
      .catch((error: unknown) => {
        if (!control.signal.aborted) fallar(faltaDe(error, "No se pudo cargar la técnica."))
      })
    return () => control.abort()
  }, [id, leer, intento])

  if (ficha)
    return (
      <View key="ficha" onLayout={() => alMedir?.(id)}>
        <Aparicion>
          <TecnicaEjercicio ejercicio={ficha} />
        </Aparicion>
      </View>
    )
  return (
    <View key={fallo ? "fallo" : "cargando"} onLayout={fallo ? () => alMedir?.(id) : undefined}>
      <Text
        style={{ color: tema.textoSecundario, fontFamily: tema.fuenteTexto }}
        accessibilityLiveRegion="polite"
      >
        {fallo?.texto ?? "Cargando técnica…"}
      </Text>
      {fallo?.reintentable && (
        <BotonEnlace
          texto="Reintentar técnica"
          onPress={() => {
            fallar(null)
            repetir((n) => n + 1)
          }}
        />
      )}
    </View>
  )
}
