import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from "react"
import { FlatList, Platform, StyleSheet, Text, View, type ListRenderItem } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { Aparicion } from "../componentes/aparicion"
import { Buscador } from "../componentes/buscador"
import { Icono } from "../componentes/iconos"
import { Modal } from "../componentes/modal"
import { Pulsable } from "../componentes/pulsable"
import { normalizar } from "../lib/busqueda"
import { crearEstilos, useTema } from "../tema"
import { miles } from "./modelo"
import { filaDeMarca, type Marca } from "./secciones-progreso"
import { FilaComparativa } from "./tarjetas-progreso"

const ENCABEZADO = "Marcas de fuerza"
type Entrada = { marca: Marca; nombre: string }
type Elegir = (id: string) => void
const identificar = ({ marca }: Entrada) => marca.ejercicioId

const Fila = memo(function Fila({
  marca,
  abrir,
  primera,
  ultima,
}: {
  marca: Marca
  abrir: Elegir
  primera: boolean
  ultima: boolean
}) {
  const fila = filaDeMarca(marca)
  return (
    <FilaComparativa
      fila={{ ...fila.comparativa!, alPulsar: () => abrir(fila.clave) }}
      posicion={primera ? (ultima ? "unica" : "primera") : ultima ? "ultima" : "intermedia"}
    />
  )
})

/** Se monta al pedir todas las marcas. El detalle se abre por encima de esta
 * lista para conservar tanto la consulta como la posición de lectura. */
export function MarcasFuerza({
  marcas,
  abrir,
  volver,
  children,
}: {
  marcas: Marca[]
  abrir: Elegir
  volver: () => void
  children?: ReactNode
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const [texto, cambiar] = useState("")
  const lista = useRef<FlatList<Entrada>>(null)
  const indice = useMemo(
    () => marcas.map((marca) => ({ marca, nombre: normalizar(marca.nombre) })),
    [marcas],
  )
  const resultados = useMemo(() => {
    const palabras = normalizar(texto).trim().split(/\s+/).filter(Boolean)
    return palabras.length
      ? indice.filter((e) => palabras.every((p) => e.nombre.includes(p)))
      : indice
  }, [indice, texto])
  const total = resultados.length
  const renderizar = useCallback<ListRenderItem<Entrada>>(
    ({ item, index }) => (
      <Fila marca={item.marca} abrir={abrir} primera={index === 0} ultima={index === total - 1} />
    ),
    [abrir, total],
  )
  return (
    <Modal
      visible
      animationType="none"
      onRequestClose={volver}
      {...(Platform.OS === "web" ? { "aria-label": ENCABEZADO } : {})}
    >
      <SafeAreaView style={s.fondo}>
        <Aparicion style={s.panel}>
          <View style={s.encabezado}>
            <Pulsable accessibilityLabel="Volver a progreso" onPress={volver} style={s.atras}>
              <Icono nombre="atras" color={tema.texto} tamano={20} />
            </Pulsable>
            <Text accessibilityRole="header" style={s.titulo}>
              {ENCABEZADO}
            </Text>
          </View>
          <View style={s.busqueda}>
            <Buscador
              etiqueta="Buscar ejercicio de fuerza"
              placeholder="Buscar ejercicio"
              texto={texto}
              cambiar={(v) => {
                cambiar(v)
                lista.current?.scrollToOffset({ offset: 0, animated: false })
              }}
              maximo={120}
            />
            <View style={s.cabecera}>
              <Text accessibilityLiveRegion="polite" style={s.numero}>
                {miles(total)} {total === 1 ? "ejercicio" : "ejercicios"}
              </Text>
              {total > 0 && <Text style={s.leyenda}>Primera → Mejor</Text>}
            </View>
          </View>
          <FlatList
            ref={lista}
            data={resultados}
            renderItem={renderizar}
            keyExtractor={identificar}
            contentContainerStyle={s.lista}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={8}
            windowSize={3}
            maxToRenderPerBatch={8}
            ListEmptyComponent={<Text style={s.vacio}>No hay ejercicios con ese nombre.</Text>}
          />
        </Aparicion>
        {children}
      </SafeAreaView>
    </Modal>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    fondo: { flex: 1, backgroundColor: tema.fondo },
    panel: { flex: 1, width: "100%", alignSelf: "center", maxWidth: 680 },
    encabezado: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 6,
      paddingVertical: 6,
      gap: 4,
    },
    atras: { justifyContent: "center", alignItems: "center", minWidth: 46, minHeight: 46 },
    titulo: { flex: 1, ...tipo.titulo, color: tema.texto },
    busqueda: { paddingHorizontal: 18, paddingTop: 6 },
    cabecera: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 6,
      paddingVertical: 14,
    },
    numero: {
      ...tipo.secundario,
      fontFamily: tema.fuenteSemi,
      color: tema.texto,
      fontVariant: ["tabular-nums"],
    },
    leyenda: { ...tipo.secundario, color: tema.textoTenue },
    lista: { paddingHorizontal: 18, paddingBottom: 28 },
    vacio: { ...tipo.cuerpo, color: tema.textoSecundario, paddingVertical: 14 },
  }),
)
