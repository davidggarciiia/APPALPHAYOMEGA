import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from "react-native"
import { Buscador } from "../componentes/buscador"
import { Icono } from "../componentes/iconos"
import { useMovimientoReducido } from "../componentes/movimiento"
import { Pulsable } from "../componentes/pulsable"
import { MiniaturaProgresion, fotoDeProgresion } from "../entrenamiento/miniatura-progresion"
import { crearEstilos, useTema } from "../tema"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { buscarPorFecha } from "./buscar-fecha"
import { GraficaExplorador, useExplorador } from "./explorador-serie"
import type { Punto } from "./grafica"
import type { Apunte, Detalle, Historial, RegistroBorrable } from "./secciones-progreso"

const SIN_PUNTOS: Punto[] = []
const BUSQUEDA = "Buscar fecha en todo el historial"

const FilaDato = memo(function FilaDato({
  historial,
  indice,
  activa,
  elegir,
  borrar,
}: {
  historial: Historial
  indice: number
  activa: boolean
  elegir?: (indice: number) => void
  borrar: (registro: RegistroBorrable) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { texto, borrar: registro } = historial.linea(indice)
  const corte = texto.indexOf(": ")
  const lectura = (
    <Text style={[s.lectura, activa && s.activa]}>
      {texto.slice(0, corte + 2)}
      <Text style={[s.valor, activa && s.activa]}>{texto.slice(corte + 2)}</Text>
    </Text>
  )
  return (
    <View style={[s.fila, activa && s.seleccionada]}>
      {elegir ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${texto}. Ver en la gráfica`}
          {...(Platform.OS === "web"
            ? { "aria-pressed": activa }
            : { accessibilityState: { selected: activa } })}
          onPress={() => elegir(indice)}
          style={({ pressed }) => [s.abrir, pressed && s.presionada]}
        >
          {lectura}
        </Pressable>
      ) : (
        <View style={s.abrir}>{lectura}</View>
      )}
      {registro && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Eliminar el registro del ${texto}`}
          accessibilityHint="Se pedirá confirmación"
          style={({ pressed }) => [s.icono, pressed && s.presionada]}
          onPress={() => borrar(registro)}
        >
          <Icono nombre="eliminar" color={tema.textoTenue} tamano={19} />
        </Pressable>
      )}
    </View>
  )
})

/** El gráfico y la lista comparten un índice original, incluso con dos tomas el mismo día. */
export function DetalleHistorial({
  detalle,
  historial,
  desdeMarcas = false,
  volver,
  borrar,
  registrarAtras,
  confirmacion,
}: {
  detalle: Detalle
  historial: Historial
  desdeMarcas?: boolean
  volver: () => void
  borrar: (registro: RegistroBorrable) => void
  registrarAtras: (fn: (() => boolean) | null) => void
  confirmacion?: ReactNode
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const reducido = useMovimientoReducido()
  const lista = useRef<FlatList<Apunte>>(null)
  const lupa = useRef<(() => void) | null>(null)
  const serie = useExplorador(detalle.puntos ?? SIN_PUNTOS)
  const { original, desde, irAlDato } = serie
  const [buscar, setBuscar] = useState(false)
  const [texto, cambiar] = useState("")
  const filas = useMemo(() => {
    const todas = historial.recientes
    if (buscar) return buscarPorFecha(todas, texto, (f) => f.fecha)
    return desde ? todas.filter((f) => f.fecha >= desde) : todas
  }, [historial, buscar, texto, desde])
  const salirDeBusqueda = useCallback(() => {
    setBuscar(false)
    cambiar("")
  }, [])
  useEffect(() => {
    if (!buscar) return
    registrarAtras(() => {
      salirDeBusqueda()
      return true
    })
    return () => {
      registrarAtras(null)
      if (Platform.OS === "web") requestAnimationFrame(() => lupa.current?.())
    }
  }, [buscar, registrarAtras, salirDeBusqueda])
  const seleccionar = useCallback(
    (indice: number) => {
      irAlDato(indice)
      if (buscar) salirDeBusqueda()
      else lista.current?.scrollToOffset({ offset: 0, animated: !reducido })
    },
    [irAlDato, buscar, salirDeBusqueda, reducido],
  )
  const enGrafica = !!detalle.puntos && !!detalle.unidad
  const conBuscador = historial.recientes.length > 12
  const rotulo = buscar ? "Resultados" : desde ? "Registros del periodo" : "Historial completo"
  return (
    <View style={s.panel}>
      <View style={s.cabecera}>
        <Pulsable
          accessibilityLabel={
            buscar
              ? "Volver a la gráfica"
              : desdeMarcas
                ? "Volver a mis marcas"
                : "Volver a progreso"
          }
          style={s.icono}
          onPress={buscar ? salirDeBusqueda : volver}
        >
          <Icono nombre="atras" color={tema.texto} tamano={20} />
        </Pulsable>
        {detalle.fuerza && !buscar && (
          <MiniaturaProgresion nombre={detalle.titulo} foto={fotoDeProgresion(detalle.titulo)} />
        )}
        <Text accessibilityRole="header" style={s.titulo}>
          {detalle.titulo}
        </Text>
        {conBuscador && !buscar && (
          <Pressable
            ref={(boton) => {
              lupa.current = boton ? () => boton.focus() : null
            }}
            accessibilityRole="button"
            style={({ pressed }) => [s.icono, pressed && s.presionada]}
            accessibilityLabel={BUSQUEDA}
            onPress={() => setBuscar(true)}
          >
            <Icono nombre="buscar" color={tema.texto} tamano={21} />
          </Pressable>
        )}
      </View>
      {confirmacion}
      {buscar && (
        <View style={s.busqueda}>
          <Buscador
            texto={texto}
            cambiar={(v) => {
              cambiar(v)
              lista.current?.scrollToOffset({ offset: 0, animated: false })
            }}
            etiqueta={BUSQUEDA}
            placeholder="Fecha o mes de cualquier año"
            maximo={42}
            enfocarAlAbrir
          />
        </View>
      )}
      <FlatList
        key={buscar ? "resultados" : "historial"}
        ref={lista}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={cierreAlDesplazar}
        contentContainerStyle={s.lista}
        data={filas}
        keyExtractor={(fila) => fila.fecha + "-" + fila.indice}
        initialNumToRender={8}
        windowSize={3}
        maxToRenderPerBatch={8}
        ListHeaderComponent={
          <View>
            {!buscar && enGrafica && (
              <GraficaExplorador
                serie={serie}
                fuerza={detalle.fuerza}
                unidad={detalle.unidad!}
                descripcion={detalle.descripcionGrafica ?? `Evolución de ${detalle.titulo}`}
              />
            )}
            <View style={s.filaTitulo}>
              <Text style={s.subtitulo} accessibilityRole="header">
                {rotulo}
              </Text>
              <Text style={s.cuenta} accessibilityLiveRegion="polite">
                {filas.length} {filas.length === 1 ? "dato" : "datos"}
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={<Text style={s.vacio}>No hay registros con esa fecha.</Text>}
        renderItem={({ item }) => (
          <FilaDato
            indice={item.indice}
            historial={historial}
            activa={enGrafica && original === item.indice}
            elegir={enGrafica ? seleccionar : undefined}
            borrar={borrar}
          />
        )}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    panel: { flex: 1, width: "100%", maxWidth: 680, alignSelf: "center" },
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 6,
      paddingVertical: 6,
      gap: 4,
    },
    titulo: { ...tipo.titulo, color: tema.texto, flex: 1, paddingVertical: 4 },
    icono: { alignItems: "center", justifyContent: "center", minWidth: 46, minHeight: 46 },
    busqueda: { paddingHorizontal: 16, paddingTop: 6 },
    lista: { paddingHorizontal: 18, paddingBottom: 28 },
    filaTitulo: {
      flexDirection: "row",
      alignItems: "baseline",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 6,
      paddingVertical: 12,
    },
    subtitulo: { ...tipo.fila, color: tema.texto },
    cuenta: { ...tipo.secundario, color: tema.textoTenue, fontVariant: ["tabular-nums"] },
    vacio: { ...tipo.cuerpo, color: tema.textoSecundario, paddingVertical: 16 },
    fila: {
      flexDirection: "row",
      minHeight: 50,
      alignItems: "center",
      borderRadius: 12,
      marginBottom: 2,
    },
    seleccionada: { backgroundColor: tema.acentoSuave },
    abrir: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 12,
      minHeight: 48,
      justifyContent: "center",
    },
    lectura: { ...tipo.secundario, color: tema.textoSecundario, fontVariant: ["tabular-nums"] },
    valor: { ...tipo.cuerpo, color: tema.texto, fontFamily: tema.fuenteSemi },
    activa: { color: tema.acento },
    presionada: { opacity: 0.64 },
  }),
)
