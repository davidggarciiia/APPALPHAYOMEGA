import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from "react"
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type ViewInstance,
} from "react-native"
import type { EjercicioPrescrito } from "@alpha-omega/shared"
import { MiniaturaEjercicio } from "../catalogo-ejercicios/miniatura-ejercicio"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { FlechaDesplegable } from "../componentes/flecha-desplegable"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos } from "../tema"
import { resumenDePauta } from "./plan/resumen-de-pauta"
import type { SerieReal } from "./sesion/campos-serie"

type Datos = {
  ejercicios: EjercicioPrescrito[]
  actual: EjercicioPrescrito
  /** Posiciones de toda la sesión, incluyendo los bloques anteriores. */
  anteriores: number
  total: number
  porId: ReadonlyMap<string, SerieReal>
  elegir: (ejercicio: EjercicioPrescrito) => void
  enfocar: (ejercicio: EjercicioPrescrito) => void
  tabla: (ejercicio: EjercicioPrescrito, etiqueta: string) => ReactNode
  cabecera: ReactNode
  pie: ReactNode
}

const Resumen = memo(function Resumen({
  ejercicio,
  numero,
  hechas,
  abrir,
}: {
  ejercicio: EjercicioPrescrito
  numero: number
  hechas: number
  abrir: (ejercicio: EjercicioPrescrito) => void
}) {
  const s = useEstilos()
  const { carga, dosis } = resumenDePauta(ejercicio)
  const progreso = `${hechas} de ${ejercicio.series.length} series`
  return (
    <Pulsable
      style={s.resumen}
      accessibilityState={{ expanded: false }}
      accessibilityLabel={
        Platform.OS === "web"
          ? undefined
          : `Mostrar series del ejercicio ${numero}, ${ejercicio.nombre}. ${dosis}${carga ? ", " + carga : ""}. ${progreso}`
      }
      onPress={() => abrir(ejercicio)}
    >
      <MiniaturaEjercicio nombre={ejercicio.nombre} compacta />
      <View style={s.info}>
        <Text style={s.nombre}>
          {numero}. {ejercicio.nombre}
        </Text>
        <Text style={s.dato}>
          {dosis}
          {carga ? " · " + carga : ""}
        </Text>
        <Text style={[s.dato, hechas === ejercicio.series.length && s.hecho]}>{progreso}</Text>
      </View>
      <FlechaDesplegable abierta={false} />
    </Pulsable>
  )
})

/** La posición de entrada se aplica una sola vez. Editar o desplegar otra tabla
 * mantiene el desplazamiento del usuario, aunque cambie la carga en pantalla. */
export function TablaDelBloque({
  ejercicios,
  actual,
  anteriores,
  total,
  porId,
  elegir,
  enfocar,
  tabla,
  cabecera,
  pie,
}: Datos): React.JSX.Element {
  const s = useEstilos()
  const { height } = useWindowDimensions()
  const [indiceInicial] = useState(() =>
    Math.max(
      0,
      ejercicios.findIndex((e) => e.id === actual.id),
    ),
  )
  const [abiertos, cambiar] = useState(() => new Set([actual.id]))
  const [alto, medir] = useState(height)
  const referencia = useRef<ScrollViewInstance>(null)
  const botonInicial = useRef<ViewInstance>(null)
  const alineado = useRef(false)
  const compacta = ejercicios.length > 6 || ejercicios.reduce((n, e) => n + e.series.length, 0) > 24
  const repetidos = useMemo(() => {
    const vistos = new Set<string>()
    const nombres = new Set<string>()
    for (const { nombre } of ejercicios) {
      if (vistos.has(nombre)) nombres.add(nombre)
      vistos.add(nombre)
    }
    return nombres
  }, [ejercicios])
  const abrir = useCallback(
    (ejercicio: EjercicioPrescrito) => {
      cambiar((prev) => new Set(prev).add(ejercicio.id))
      elegir(ejercicio)
    },
    [elegir],
  )
  const cerrar = (ejercicio: EjercicioPrescrito) =>
    cambiar((prev) => {
      const nuevos = new Set(prev)
      nuevos.delete(ejercicio.id)
      return nuevos
    })
  const posicionar = (y: number) => {
    if (alineado.current || !referencia.current) return
    alineado.current = true
    if (indiceInicial > 0) referencia.current.scrollTo({ y: Math.max(0, y - 6), animated: false })
    if (Platform.OS === "web") botonInicial.current?.focus()
  }
  const fila = (ejercicio: EjercicioPrescrito, indice: number) => {
    const activa = ejercicio.id === actual.id
    const numero = anteriores + indice + 1
    if (compacta && !abiertos.has(ejercicio.id)) {
      const hechas = ejercicio.series.filter((f) => porId.get(f.id)?.hecha).length
      return (
        <Resumen
          key={ejercicio.id}
          ejercicio={ejercicio}
          numero={numero}
          hechas={hechas}
          abrir={abrir}
        />
      )
    }
    const etiqueta = repetidos.has(ejercicio.nombre)
      ? `${ejercicio.nombre}, ejercicio ${numero}`
      : ejercicio.nombre
    const rotulo = (
      <>
        <MiniaturaEjercicio nombre={ejercicio.nombre} compacta />
        <Text style={[s.numero, activa && s.acento]}>{`EJERCICIO ${numero} / ${total}`}</Text>
        {compacta && <FlechaDesplegable abierta />}
      </>
    )
    return (
      <View testID="series-del-ejercicio" key={ejercicio.id} style={s.detalle}>
        <View style={s.cabecera}>
          {compacta ? (
            <Pulsable
              style={s.posicion}
              accessibilityLabel={`EJERCICIO ${numero} / ${total}. Ocultar series de ${ejercicio.nombre}`}
              accessibilityState={{ expanded: true }}
              onPress={() => cerrar(ejercicio)}
            >
              {rotulo}
            </Pulsable>
          ) : (
            <View style={s.posicion}>{rotulo}</View>
          )}
          <Pulsable
            ref={indice === indiceInicial ? botonInicial : undefined}
            style={s.accion}
            accessibilityLabel={"Enfocar " + etiqueta}
            onPress={() => enfocar(ejercicio)}
          >
            <Text style={s.enfocar}>Enfocar</Text>
          </Pulsable>
        </View>
        {tabla(ejercicio, etiqueta)}
      </View>
    )
  }
  return (
    <ScrollView
      ref={referencia}
      testID="lista-sesion"
      style={s.lista}
      contentContainerStyle={s.interior}
      onLayout={(e) => medir(e.nativeEvent.layout.height)}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={cierreAlDesplazar}
      automaticallyAdjustKeyboardInsets
    >
      {cabecera}
      {ejercicios.slice(0, indiceInicial).map(fila)}
      {/* Reserva el alto visible al final para que también el último ejercicio pueda ir primero. */}
      <View
        style={indiceInicial > 0 && { minHeight: alto }}
        onLayout={(e) => posicionar(e.nativeEvent.layout.y)}
      >
        {ejercicios.slice(indiceInicial).map((ejercicio, n) => fila(ejercicio, n + indiceInicial))}
        {pie}
      </View>
    </ScrollView>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    lista: { flex: 1 },
    interior: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
    detalle: { paddingBottom: 18 },
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: tema.borde,
    },
    posicion: { flexDirection: "row", alignItems: "center", flex: 1, gap: 10, minHeight: 44 },
    accion: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, borderRadius: 12 },
    enfocar: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.acento },
    numero: { ...tipo.micro, flexShrink: 1, color: tema.textoTenue },
    acento: { color: tema.acento },
    resumen: {
      flexDirection: "row",
      gap: 12,
      alignItems: "center",
      paddingVertical: 12,
      borderTopColor: tema.borde,
      borderTopWidth: 1,
    },
    info: { flex: 1, gap: 2 },
    nombre: { fontFamily: tema.fuenteBoton, fontSize: 15, lineHeight: 20, color: tema.texto },
    dato: {
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      lineHeight: 18,
      color: tema.textoSecundario,
    },
    hecho: { color: tema.exito },
  }),
)
