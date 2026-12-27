import { memo, useCallback, useMemo, useRef, useState, useLayoutEffect } from "react"
import {
  FlatList,
  Keyboard,
  type ListRenderItem,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native"
import {
  compararSemanas,
  estadoDeProgresion,
  mejorSerieDeSesion,
  type ComparacionSemanal,
  type EstadoDeProgresion,
  type ListadoResultados,
  type ProgresionFuerza,
} from "@alpha-omega/shared"
import { Icono } from "../../componentes/iconos"
import { useBusqueda } from "../../catalogo-ejercicios/use-busqueda"
import { Buscador } from "../../componentes/buscador"
import { rirLegible } from "../../entrenamiento/rir"
import { miles } from "../../seguimiento/modelo"
import { BotonEnlace } from "../../componentes/formulario"
import { buscarEjercicios, normalizar } from "../../lib/busqueda"
import { MiniaturaProgresion, fotoDeProgresion } from "../../entrenamiento/miniatura-progresion"
import { Pulsable } from "../../componentes/pulsable"
import { radio, crearEstilos, useTema } from "../../tema"
import { cierreAlDesplazar } from "../../componentes/cierre-teclado"
import {
  conRirDelHistorial,
  decimal,
  indexarHistorial,
  serieLegible,
  semanasDeFuerza,
} from "./progresion-modelo"

function textoDelta(comparacion: ComparacionSemanal, estimado = false): string {
  const valor = estimado
    ? comparacion.diferencia1RM
    : comparacion.diferenciaKg || comparacion.diferenciaRepeticiones
  const unidad =
    estimado || comparacion.diferenciaKg !== 0 ? "kg" : Math.abs(valor) === 1 ? "rep" : "reps"
  return valor === 0 ? "Igual" : `${valor > 0 ? "+" : "−"}${decimal(Math.abs(valor))} ${unidad}`
}

export function EstadoProgresion({
  estado,
}: {
  estado: EstadoDeProgresion | null
}): React.JSX.Element | null {
  const s = useEstilos()
  if (!estado) return null
  return (
    <Text style={[s.estado, estado === "Progresa" && s.progresa, estado === "Baja" && s.baja]}>
      {estado}
    </Text>
  )
}

export function DeltaProgresion({
  comparacion,
  estimado = false,
}: {
  comparacion: ComparacionSemanal | null
  estimado?: boolean
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  if (!comparacion) return null
  const valor = estimado
    ? comparacion.diferencia1RM
    : comparacion.diferenciaKg || comparacion.diferenciaRepeticiones
  const texto = textoDelta(comparacion, estimado)
  const color = valor > 0 ? tema.exito : valor < 0 ? tema.aviso : tema.textoSecundario
  return (
    <View style={s.delta}>
      {valor !== 0 && (
        <View style={{ transform: [{ rotate: valor > 0 ? "-90deg" : "90deg" }] }}>
          <Icono nombre="adelante" tamano={16} color={color} />
        </View>
      )}
      <Text style={[s.cifra, { color }]}>{texto}</Text>
    </View>
  )
}

const TRAMO = 12
const orden = new Intl.Collator("es", { numeric: true })

/** Las listas de ejercicios y la última sesión pueden tener coberturas distintas.
 * Se unen por ID, sin mezclar variantes que comparten nombre. */
function indiceDeEjercicios(
  ejercicios: ProgresionFuerza["ejercicios"],
  resultados: ListadoResultados["resultados"],
) {
  const candidatos = new Map(ejercicios.map((e) => [e.ejercicioId, e]))
  const prescritos = new Set<string>()
  const principales = new Set<string>()
  for (const { resultado } of resultados) {
    const hechas = new Set(resultado.series.filter((s) => s.hecha).map((s) => s.serieId))
    for (const e of resultado.prescripcion.ejercicios) {
      const id = e.ejercicioId
      prescritos.add(id)
      if ((e.seccion ?? "principal") !== "principal") continue
      principales.add(id)
      if (!candidatos.has(id) && e.series.some((s) => hechas.has(s.id)))
        candidatos.set(id, { ejercicioId: id, nombre: e.nombre, puntos: [] })
    }
  }
  const historial = indexarHistorial(resultados, principales)
  return [...candidatos.values()]
    .filter(({ ejercicioId: id }) => !prescritos.has(id) || principales.has(id))
    .sort((a, b) => orden.compare(a.nombre, b.nombre))
    .map(({ ejercicioId: id, nombre, puntos }) => ({
      id,
      nombre,
      puntos,
      clave: normalizar(nombre),
      historial: historial.get(id) ?? [],
    }))
}

type Entrada = ReturnType<typeof indiceDeEjercicios>[number]
type Abrir = (id: string) => void
const identificar = (item: Entrada): string => item.id
function resumenDe({ puntos, historial }: Entrada) {
  const semanas = semanasDeFuerza(puntos, historial)
  const estado = estadoDeProgresion(historial)
  const mejor =
    conRirDelHistorial(semanas.at(-1), historial) ?? mejorSerieDeSesion(historial[0]?.series ?? [])
  const comparacion = compararSemanas(semanas.at(-1)?.serie ?? null, semanas.at(-2)?.serie ?? null)
  return { estado, mejor, comparacion, tendencia: semanas.slice(-6).map((p) => p.serie.pesoKg!) }
}

const FilaProgresion = memo(function FilaProgresion({
  entrada,
  abrir,
  primera,
  ultima,
  compacta,
  conFotos,
}: {
  entrada: Entrada
  abrir: Abrir
  primera: boolean
  ultima: boolean
  compacta: boolean
  conFotos: boolean
}) {
  const { tema } = useTema()
  const s = useEstilos()
  const { id, nombre } = entrada
  const { estado, mejor, comparacion, tendencia } = useMemo(() => resumenDe(entrada), [entrada])
  const resumen = mejor ? `${serieLegible(mejor)} · RIR ${rirLegible(mejor.rir)}` : "Ver sesiones"
  const cambios =
    comparacion || estado ? (
      <View style={compacta ? s.enLinea : s.derecha}>
        <DeltaProgresion comparacion={comparacion} />
        <EstadoProgresion estado={estado} />
      </View>
    ) : null
  return (
    <Pulsable
      accessibilityHint="Abre el historial de este ejercicio"
      accessibilityLabel={
        Platform.OS === "web"
          ? undefined
          : [
              nombre,
              mejor ? `${serieLegible(mejor, true)}, RIR ${rirLegible(mejor.rir, "voz")}` : resumen,
              comparacion ? textoDelta(comparacion) : null,
              estado,
            ]
              .filter(Boolean)
              .join(", ")
      }
      onPress={() => abrir(id)}
      style={[s.fila, primera ? s.primera : s.separador, ultima && s.ultima]}
    >
      {conFotos && (
        <MiniaturaProgresion
          nombre={nombre}
          foto={fotoDeProgresion(nombre)}
          tendencia={tendencia}
        />
      )}
      <View style={s.flex}>
        <Text style={s.nombre}>{nombre}</Text>
        <Text style={s.marca}>{resumen}</Text>
        {compacta && cambios}
      </View>
      {!compacta && cambios}
      <Icono nombre="adelante" color={tema.textoTenue} tamano={17} />
    </Pulsable>
  )
})

export function ListaProgresion({
  ejercicios,
  resultados,
  abrir,
  pantalla = false,
}: {
  ejercicios: ProgresionFuerza["ejercicios"]
  resultados: ListadoResultados["resultados"]
  abrir: Abrir
  pantalla?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const { width, fontScale = 1 } = useWindowDimensions()
  const compacta = width < 370 || fontScale > 1.18
  const conFotos = width >= 305 && fontScale <= 1.35
  const { texto, consulta, esperando, cambiar, confirmar } = useBusqueda(!pantalla, 120)
  const [pagina, elegir] = useState(0)
  const lista = useRef<FlatList<Entrada>>(null)
  const indice = useMemo(() => indiceDeEjercicios(ejercicios, resultados), [ejercicios, resultados])
  useLayoutEffect(() => {
    lista.current?.scrollToOffset({ offset: 0, animated: false })
  }, [consulta])
  const visibles = useMemo(() => buscarEjercicios(indice, consulta), [indice, consulta])
  const total = visibles.length
  const fila = useCallback<ListRenderItem<Entrada>>(
    ({ item, index }) => (
      <FilaProgresion
        entrada={item}
        abrir={abrir}
        primera={index === 0}
        ultima={index === total - 1}
        compacta={compacta}
        conFotos={conFotos}
      />
    ),
    [abrir, compacta, conFotos, total],
  )
  if (!indice.length && !texto)
    return <Text style={s.tenue}>Aún sin ejercicios con historial.</Text>

  const cabecera = (
    <View style={s.buscador}>
      {(indice.length > 6 || texto !== "") && (
        <Buscador
          etiqueta="Buscar ejercicio"
          placeholder="Buscar ejercicio"
          maximo={120}
          texto={texto}
          cambiar={(valor) => {
            cambiar(valor)
            elegir(0)
          }}
          actualizando={esperando}
          confirmar={() => {
            confirmar()
            Keyboard.dismiss()
          }}
        />
      )}
      <View style={s.info}>
        <Text style={s.contador} accessibilityLiveRegion="polite">
          {miles(total)} {total === 1 ? "ejercicio" : "ejercicios"}
        </Text>
        <Text style={s.leyenda}>Mejor serie · kg × reps</Text>
      </View>
    </View>
  )
  const vacio = total ? null : (
    <Text style={s.tenue} accessibilityLiveRegion="polite">
      No hay ejercicios con ese nombre.
    </Text>
  )

  if (pantalla)
    return (
      <View style={s.pantalla}>
        {cabecera}
        <View
          style={s.flexible}
          pointerEvents={esperando ? "none" : "auto"}
          aria-hidden={esperando}
          importantForAccessibility={esperando ? "no-hide-descendants" : "auto"}
          {...(Platform.OS === "web" && esperando ? { inert: true } : {})}
        >
          <FlatList
            ref={lista}
            data={visibles}
            renderItem={fila}
            keyExtractor={identificar}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={cierreAlDesplazar}
            initialNumToRender={7}
            windowSize={2}
            maxToRenderPerBatch={5}
            ListEmptyComponent={vacio ?? undefined}
            contentContainerStyle={s.lista}
          />
        </View>
      </View>
    )

  // Algunas fichas anteriores incluyen la lista dentro del formulario de medidas.
  // Evitar listas virtuales dentro de un ScrollView y mantener acotadas sus filas.
  const actual = Math.min(pagina, Math.max(0, Math.ceil(total / TRAMO) - 1))
  const tramo = visibles.slice(actual * TRAMO, (actual + 1) * TRAMO)
  return (
    <View style={s.grupo}>
      {cabecera}
      {total > TRAMO && (
        <View style={s.info}>
          <BotonEnlace
            texto="Anterior"
            deshabilitado={actual === 0}
            onPress={() => elegir(actual - 1)}
          />
          <Text style={s.contador}>
            {actual + 1} de {Math.ceil(total / TRAMO)}
          </Text>
          <BotonEnlace
            texto="Siguiente"
            deshabilitado={(actual + 1) * TRAMO >= total}
            onPress={() => elegir(actual + 1)}
          />
        </View>
      )}
      {!total && vacio}
      <View>
        {tramo.map((entrada, i) => (
          <FilaProgresion
            key={entrada.id}
            entrada={entrada}
            abrir={abrir}
            primera={i === 0}
            ultima={i === tramo.length - 1}
            compacta={compacta}
            conFotos={conFotos}
          />
        ))}
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { gap: 12 },
    flexible: { flex: 1, minHeight: 0 },
    pantalla: { flex: 1, minHeight: 0, gap: 12 },
    lista: { paddingBottom: 30 },
    info: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      justifyContent: "space-between",
      flexWrap: "wrap",
    },
    buscador: { gap: 10 },
    contador: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.texto },
    leyenda: { ...tipo.secundario, color: tema.textoTenue },
    marca: { ...tipo.secundario, ...tipo.cifras, color: tema.textoSecundario },
    enLinea: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
    primera: { borderTopLeftRadius: radio.tarjeta, borderTopRightRadius: radio.tarjeta },
    ultima: { borderBottomLeftRadius: radio.tarjeta, borderBottomRightRadius: radio.tarjeta },
    fila: {
      minHeight: 70,
      paddingHorizontal: 12,
      paddingVertical: 10,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: tema.superficie,
    },
    separador: { borderTopWidth: 1, borderTopColor: tema.borde },
    flex: { flex: 1, gap: 4 },
    nombre: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: tema.texto },
    tenue: tipo.secundario,
    derecha: { alignItems: "flex-end", gap: 4 },
    delta: { flexDirection: "row", alignItems: "center", gap: 4 },
    cifra: { ...tipo.secundario, ...tipo.cifras },
    estado: {
      ...tipo.secundario,
      color: tema.textoSecundario,
      backgroundColor: tema.superficieAlta,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radio.celda,
    },
    progresa: { color: tema.exito, backgroundColor: tema.exitoSuave },
    baja: { color: tema.aviso, backgroundColor: tema.acentoSuave },
  }),
)
