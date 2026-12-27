import { useLayoutEffect, useRef } from "react"
import {
  FlatList,
  ScrollView,
  StyleSheet,
  type ScrollViewInstance,
  type ScrollViewProps,
} from "react-native"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"

type Fila = { ejercicio: { id: string } }
const idDeFila = (fila: Fila) => fila.ejercicio.id

/** Una sesión puede presentar dos veces la misma ficha. El ancla y las filas
 * pertenecen a la posición prescrita. El filtro no reinicia la lista de origen. */
export function ListaDeSesion<T extends Fila>({
  total,
  filtro,
  filas,
  dibujar,
  titulo,
  vacio,
  interior,
}: {
  total: number
  filtro: string
  filas: T[]
  dibujar: (arg: { item: T; index: number }) => React.JSX.Element
  titulo?: React.JSX.Element
  vacio: React.JSX.Element
  interior?: ScrollViewProps["contentContainerStyle"]
}): React.JSX.Element {
  const lista = useRef<FlatList<T>>(null)
  const corta = useRef<ScrollViewInstance>(null)
  const posicion = useRef(0)
  const visible = useRef(0)
  const previa = useRef(filtro)
  useLayoutEffect(() => {
    if (previa.current === filtro) return
    previa.current = filtro
    const y = filtro ? 0 : posicion.current
    if (y === visible.current) return
    visible.current = y
    lista.current?.scrollToOffset({ offset: y, animated: false })
    corta.current?.scrollTo({ y, animated: false })
  }, [filtro])
  const scroll = {
    onScroll: (e) => {
      visible.current = Math.max(0, e.nativeEvent.contentOffset.y)
      if (!filtro) posicion.current = visible.current
    },
    scrollEventThrottle: 16,
    keyboardDismissMode: cierreAlDesplazar,
    keyboardShouldPersistTaps: "handled",
    style: estilos.lista,
    contentContainerStyle: interior,
  } satisfies ScrollViewProps
  // Para sesiones breves, preparar la ventana cuesta más que dibujar la lista completa.
  if (total <= 16)
    return (
      <ScrollView {...scroll} ref={corta}>
        {titulo}
        {filas.length ? filas.map((item, index) => dibujar({ item, index })) : vacio}
      </ScrollView>
    )
  return (
    <FlatList
      {...scroll}
      ref={lista}
      data={filas}
      keyExtractor={idDeFila}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={3}
      ListHeaderComponent={titulo}
      ListEmptyComponent={vacio}
      renderItem={dibujar}
    />
  )
}
const estilos = StyleSheet.create({ lista: { flex: 1 } })
