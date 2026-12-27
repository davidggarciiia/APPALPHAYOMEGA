import { memo, useMemo, useState } from "react"
import { Platform, StyleSheet, Text, View } from "react-native"
import type { EjercicioPrescrito, GrupoMuscular, Prescripcion } from "@alpha-omega/shared"
import { MiniaturaEjercicio } from "../../catalogo-ejercicios/miniatura-ejercicio"
import { Aparicion } from "../../componentes/aparicion"
import { Buscador } from "../../componentes/buscador"
import { Icono } from "../../componentes/iconos"
import { Pestanas } from "../../componentes/piezas"
import { Pulsable } from "../../componentes/pulsable"
import { crearEstilos, radio, useTema } from "../../tema"
import { buscarEnSesion } from "../buscar-en-sesion"
import { ListaDeSesion } from "../lista-de-sesion"
import type { SerieReal } from "./campos-serie"
import { filasDeSesion, type FilaDeSesion } from "./selector-sesion"

export const MIN_PARA_BUSCAR = 7

export type DatosDeEjercicios = {
  orden: EjercicioPrescrito[]
  indice: number
  circuito: Prescripcion["circuito"]
  zonas: ReadonlyMap<string, GrupoMuscular>
  series: readonly SerieReal[]
  elegir: (ejercicio: EjercicioPrescrito) => void
}

const OpcionDeSesion = memo(function OpcionDeSesion({
  fila,
  actual,
  elegir,
}: {
  fila: FilaDeSesion
  actual: boolean
  elegir: DatosDeEjercicios["elegir"]
}) {
  const s = useEstilos()
  const { tema } = useTema()
  const { ejercicio: e, numero, grupo, pauta, completa, resumen } = fila
  return (
    <Pulsable
      accessibilityState={{ selected: actual }}
      accessibilityLabel={
        Platform.OS === "web"
          ? undefined
          : `${numero}. ${e.nombre}, ${pauta ? "primera serie " + pauta + ", " : ""}${resumen}${actual ? ", en pantalla" : ""}`
      }
      onPress={() => elegir(e)}
      style={[s.item, actual && s.elegido]}
    >
      <MiniaturaEjercicio nombre={e.nombre} grupo={grupo} />
      <View style={s.info}>
        <Text style={s.nombre}>
          {numero}. {e.nombre}
        </Text>
        {!!pauta && <Text style={s.pauta}>1.ª serie · {pauta}</Text>}
        <Text style={[s.resumen, completa && s.completa]}>
          {actual && <Text style={s.pauta}>Actual · </Text>}
          {resumen}
        </Text>
      </View>
      <Icono
        nombre={completa ? "hecho" : "adelante"}
        color={completa ? tema.exito : actual ? tema.acento : tema.textoTenue}
        tamano={19}
      />
    </Pulsable>
  )
})

type Modo = "todos" | "pendientes"

const Filtros = memo(function Filtros({
  total,
  pendientes,
  modo,
  cambiar,
}: {
  total: number
  pendientes: number
  modo: Modo
  cambiar: (filtro: Modo) => void
}) {
  return (
    <Pestanas
      opciones={[
        { valor: "todos", texto: `Todos (${total})` },
        { valor: "pendientes", texto: `Pendientes (${pendientes})` },
      ]}
      activa={modo}
      cambiar={cambiar}
      variante="pil"
      compactas
    />
  )
})

type Opciones = {
  visibles: FilaDeSesion[]
  total: number
  indice: number
  elegir: DatosDeEjercicios["elegir"]
  soloPendientes: boolean
  buscando: boolean
}

/** Al pasar de «banc» a «banca», por ejemplo, el resultado suele ser el mismo.
 * Comparar las referencias conserva los cambios de marca y de carga. */
const Resultados = memo(
  function Resultados({ visibles, total, indice, elegir, soloPendientes, buscando }: Opciones) {
    const s = useEstilos()
    const dibujar = ({ item, index }: { item: FilaDeSesion; index: number }) => {
      const primera = item.seccion !== visibles[index - 1]?.seccion
      return (
        <View key={item.ejercicio.id} style={s.fila}>
          {primera && (
            <Text style={s.subtitulo} accessibilityRole="header">
              {item.titulo}
            </Text>
          )}
          <OpcionDeSesion fila={item} actual={item.posicion === indice} elegir={elegir} />
        </View>
      )
    }
    if (total < MIN_PARA_BUSCAR)
      return (
        <View style={s.interior}>{visibles.map((item, index) => dibujar({ item, index }))}</View>
      )

    const filtro = buscando || soloPendientes ? "f:" + visibles.map((f) => f.numero).join(",") : ""
    return (
      <ListaDeSesion
        total={total}
        filas={visibles}
        filtro={filtro}
        dibujar={dibujar}
        interior={s.interior}
        vacio={
          <Aparicion style={s.sinDatos}>
            <Text style={s.nombre} accessibilityLiveRegion="polite">
              Ningún ejercicio coincide con tu búsqueda.
            </Text>
            <Text style={s.resumen}>
              {soloPendientes
                ? "Prueba en Todos para incluir los que ya has terminado."
                : "Prueba con su número o una palabra del nombre."}
            </Text>
          </Aparicion>
        }
      />
    )
  },
  (a, b) =>
    a.total === b.total &&
    a.indice === b.indice &&
    a.elegir === b.elegir &&
    a.soloPendientes === b.soloPendientes &&
    a.buscando === b.buscando &&
    a.visibles.length === b.visibles.length &&
    a.visibles.every((fila, i) => fila === b.visibles[i]),
)

export function EjerciciosDeSesion({
  orden,
  indice,
  circuito,
  zonas,
  series,
  elegir,
}: DatosDeEjercicios): React.JSX.Element {
  const s = useEstilos()
  const [buscar, cambiar] = useState("")
  const [filtro, filtrar] = useState<Modo>("todos")
  const filas = useMemo(
    () => filasDeSesion(orden, zonas, series, circuito),
    [orden, zonas, series, circuito],
  )
  const pendientes = useMemo(() => filas.filter((f) => f.pendiente), [filas])
  const ofrecer = pendientes.length > 0 && pendientes.length < filas.length
  const soloPendientes = ofrecer && filtro === "pendientes"
  const visibles = buscarEnSesion(soloPendientes ? pendientes : filas, buscar)
  const opciones = (
    <Resultados
      total={filas.length}
      visibles={visibles}
      indice={indice}
      elegir={elegir}
      soloPendientes={soloPendientes}
      buscando={!!buscar.trim()}
    />
  )
  if (orden.length < MIN_PARA_BUSCAR) return opciones
  return (
    <View style={s.hoja}>
      <Buscador
        etiqueta="Buscar en esta sesión"
        placeholder="Ejercicio, músculo o número"
        texto={buscar}
        cambiar={cambiar}
        maximo={120}
      />

      {ofrecer && (
        <Filtros
          total={filas.length}
          pendientes={pendientes.length}
          modo={filtro}
          cambiar={filtrar}
        />
      )}
      {opciones}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    hoja: { flex: 1, gap: 10 },
    interior: { paddingBottom: 12 },
    fila: { paddingVertical: 4 },
    subtitulo: { ...tipo.micro, color: tema.textoTenue, marginTop: 6, marginBottom: 10 },
    item: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 8,
      borderRadius: radio.tarjetaInterna,
      borderColor: "transparent",
      borderWidth: 1,
    },
    elegido: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    info: { flex: 1, gap: 3 },
    nombre: { fontFamily: tema.fuenteBoton, color: tema.texto, fontSize: 15, lineHeight: 20 },
    pauta: { fontSize: 13, lineHeight: 18, fontFamily: tema.fuenteSemi, color: tema.acento },
    resumen: {
      fontFamily: tema.fuenteTexto,
      color: tema.textoSecundario,
      fontSize: 13,
      lineHeight: 18,
    },
    completa: { color: tema.exito },
    sinDatos: { gap: 8, paddingTop: 20, paddingHorizontal: 8 },
  }),
)
