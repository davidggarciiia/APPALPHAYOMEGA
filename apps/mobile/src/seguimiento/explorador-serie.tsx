import { useCallback, useMemo, useState } from "react"
import { Platform, StyleSheet, Text, View } from "react-native"

import Animated from "react-native-reanimated"
import { useSubrayado } from "../componentes/subrayado"
import { useCambioNumerico } from "../componentes/transiciones"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { sumarDias } from "../entrenamiento/fechas"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { crearEstilos, useTema } from "../tema"
import { rirAnotado, type Fuerza } from "./secciones-progreso"
import { Grafica, type Punto } from "./grafica"

const PERIODOS = [30, 90, 0] as const
const fechaLarga = (fecha: string) => `${fechaCorta(fecha)} ${fecha.slice(0, 4)}`
const numero = (n: number) => String(Number(n.toPrecision(12))).replace(".", ",")
const variacion = (n: number, unidad: string) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${numero(Math.abs(n))} ${unidad}`

type PropiedadesExplorador = { puntos: Punto[]; unidad: string; descripcion: string }
type EstadoExplorador = {
  ventanas: boolean
  dias: number
  desde: string | null
  visibles: Punto[]
  indice: number
  original: number
  cambiar: (n: (typeof PERIODOS)[number]) => void
  elegir: (i: number) => void
  irAlDato: (i: number) => void
}

/** Una serie ordenada, con una única procedencia. El periodo termina en la última toma real. */
export function useExplorador(puntos: Punto[]): EstadoExplorador {
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number]>(0)
  const [elegido, setElegido] = useState<{ indice: number; fecha: string; valor: number } | null>(
    null,
  )
  const inicio = puntos[0]?.fecha
  const fin = puntos.at(-1)?.fecha
  const ventanas = !!inicio && !!fin && inicio < sumarDias(fin, -29)
  const dias = ventanas ? periodo : 0
  const desde = dias && fin ? sumarDias(fin, 1 - dias) : null
  const visibles = useMemo(
    () => (desde ? puntos.filter((p) => p.fecha >= desde) : puntos),
    [desde, puntos],
  )
  const base = puntos.length - visibles.length
  const original =
    elegido &&
    elegido.indice >= base &&
    puntos[elegido.indice]?.fecha === elegido.fecha &&
    puntos[elegido.indice]?.valor === elegido.valor
      ? elegido.indice
      : puntos.length - 1
  const irAlDato = useCallback(
    (i: number) => {
      const p = puntos[i]
      if (!p) return
      if (i < base) setPeriodo(0)
      setElegido({ indice: i, fecha: p.fecha, valor: p.valor })
    },
    [base, puntos],
  )
  return {
    ventanas,
    dias,
    desde,
    visibles,
    indice: original - base,
    original,
    irAlDato,
    cambiar: (n) => {
      setPeriodo(n)
      setElegido(null)
    },
    elegir: (i) => {
      if (visibles[i]) irAlDato(base + i)
    },
  }
}

export function ExploradorSerie({
  puntos,
  unidad,
  descripcion,
}: PropiedadesExplorador): React.JSX.Element | null {
  const serie = useExplorador(puntos)
  return <GraficaExplorador serie={serie} unidad={unidad} descripcion={descripcion} />
}

export function GraficaExplorador({
  serie,
  fuerza,
  unidad,
  descripcion,
}: Omit<PropiedadesExplorador, "puntos"> & {
  serie: EstadoExplorador
  fuerza?: Fuerza
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const { ventanas, dias, desde, visibles, indice, elegir, cambiar } = serie
  const primero = visibles[0]
  const ultimo = visibles.at(-1)
  const punto = visibles[indice]
  const subrayado = useSubrayado(ventanas ? String(dias) : null)
  const movimiento = useCambioNumerico(punto?.valor ?? null)
  if (!primero || !ultimo || !punto) return null
  const total = visibles.length
  const valor = (p: Punto) => `${numero(p.valor)} ${unidad}`
  const lectura = (p: Punto) => `${valor(p)} el ${fechaLarga(p.fecha)}`
  const cambio = variacion(ultimo.valor - primero.valor, unidad)
  const resumen = `${descripcion}. Primero: ${lectura(primero)}. Último: ${lectura(ultimo)}. Cambio: ${cambio}.`
  const marca = fuerza?.puntos[serie.original]
  const ultima = indice === total - 1
  const mejor = fuerza?.mejor === serie.original
  const record = fuerza?.puntos[fuerza.mejor]
  const igualada =
    !!marca &&
    !!record &&
    !mejor &&
    marca.pesoKg === record.pesoKg &&
    marca.repeticiones === record.repeticiones
  const rotulo =
    fuerza?.puntos.length === 1
      ? "Primera sesión"
      : mejor
        ? ultima
          ? "Última y mejor marca"
          : "Mejor marca"
        : igualada
          ? ultima
            ? "Última · Marca igualada"
            : "Marca igualada"
          : ultima
            ? "Última sesión"
            : "Sesión"
  const esfuerzo = marca
    ? `${marca.repeticiones} ${marca.repeticiones === 1 ? "repetición" : "repeticiones"}${rirAnotado(marca.rir)}`
    : ""
  const etiqueta = mejor
    ? ultima
      ? "Primera sesión"
      : "Última sesión"
    : igualada
      ? "Primera vez"
      : "Mejor marca"
  const salto = fuerza ? (mejor ? (ultima ? 0 : fuerza.puntos.length - 1) : fuerza.mejor) : -1
  const destino = fuerza?.puntos[salto]
  const textoSalto =
    destino &&
    (igualada
      ? fechaLarga(destino.fecha)
      : `${numero(destino.pesoKg)} kg × ${destino.repeticiones}`)
  const flecha = (paso: -1 | 1) => {
    const disponible = !!visibles[indice + paso]
    return (
      <Pulsable
        style={s.flecha}
        disabled={!disponible}
        accessibilityLabel={paso < 0 ? "Dato anterior" : "Dato siguiente"}
        onPress={() => elegir(indice + paso)}
      >
        <Icono
          nombre={paso < 0 ? "atras" : "adelante"}
          color={disponible ? tema.texto : tema.bordeFuerte}
          tamano={20}
        />
      </Pulsable>
    )
  }
  return (
    <View style={s.grupo}>
      {ventanas && (
        <View style={s.periodos}>
          {PERIODOS.map((n) => (
            <Pulsable
              key={n}
              accessibilityState={{ selected: n === dias }}
              accessibilityHint={
                n ? "Hasta la última toma registrada" : "Muestra todos los registros disponibles"
              }
              onPress={() => cambiar(n)}
              onLayout={(e) => subrayado.medir(String(n), e)}
              style={[s.periodo, n === dias && subrayado.estatico && s.activo]}
            >
              <Text style={[s.rotulo, n === dias && s.elegido]}>{n ? `${n} días` : "Todo"}</Text>
            </Pulsable>
          ))}
          {subrayado.linea}
        </View>
      )}
      {ventanas && (
        <Text style={s.intervalo}>
          {fechaLarga(desde ?? primero.fecha)} – {fechaLarga(ultimo.fecha)}
        </Text>
      )}
      <View style={s.lectura}>
        {total > 1 && flecha(-1)}
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={`Dato ${indice + 1} de ${total}, ${fechaLarga(punto.fecha)}, ${valor(punto)}${marca ? `, ${esfuerzo}, ${rotulo}` : ""}`}
          style={s.dato}
        >
          {marca && <Text style={[s.marca, mejor && s.elegido]}>{rotulo}</Text>}
          <Animated.Text style={[s.cifra, movimiento]}>
            {numero(punto.valor)} <Text style={s.unidad}>{unidad}</Text>
          </Animated.Text>
          {marca && <Text style={s.esfuerzo}>{esfuerzo}</Text>}
          <Text style={s.fecha}>
            {fechaLarga(punto.fecha)}
            {marca && total > 1 ? (
              <Text style={s.contador}>{`  ·  ${indice + 1}/${total}`}</Text>
            ) : null}
          </Text>
          {!marca && total > 1 && (
            <Text style={s.contador}>
              {indice + 1} / {total}
            </Text>
          )}
        </View>
        {total > 1 && flecha(1)}
      </View>
      {total > 1 ? (
        <>
          <Grafica
            puntos={visibles}
            tendencia={visibles}
            unidad={unidad}
            descripcion={resumen}
            izquierda={fechaLarga(primero.fecha)}
            derecha={fechaLarga(ultimo.fecha)}
            seleccion={{ indice, elegir }}
            animar
          />
          {!marca && (
            <View style={s.resumen}>
              <Text style={s.inicio}>
                {dias ? `Cambio en ${dias} días` : "Del primer al último dato"}
              </Text>
              <Text style={s.delta}>{cambio}</Text>
            </View>
          )}
        </>
      ) : (
        <Text style={s.intervalo}>
          {desde
            ? "Solo hay una toma en este periodo. Amplía el intervalo para comparar."
            : "Solo hay una toma. Podrás comparar cuando haya otra."}
        </Text>
      )}
      {destino && salto !== serie.original && (
        <Pulsable
          style={s.salto}
          onPress={() => serie.irAlDato(salto)}
          accessibilityLabel={
            Platform.OS === "web"
              ? undefined
              : `${etiqueta} ${textoSalto}${igualada ? "" : ", " + fechaLarga(destino.fecha)}`
          }
          accessibilityHint={
            desde && destino.fecha < desde
              ? `Muestra el historial completo y selecciona la sesión del ${fechaLarga(destino.fecha)}`
              : Platform.OS === "web" && !igualada
                ? fechaLarga(destino.fecha)
                : undefined
          }
        >
          <Text style={s.destino}>{etiqueta}</Text>
          <View style={s.fin}>
            <Text style={s.valorSalto}>{textoSalto}</Text>
            <Icono nombre="adelante" color={tema.acento} tamano={16} />
          </View>
        </Pulsable>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: 11, paddingBottom: 8 },
    periodos: {
      flexDirection: "row",
      flexWrap: "wrap",
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: tema.borde,
    },
    periodo: {
      flexGrow: 1,
      flexBasis: 72,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 6,
      borderBottomWidth: 2,
      borderBottomColor: "transparent",
    },
    activo: { borderBottomColor: tema.acento },
    rotulo: {
      fontSize: 14,
      fontFamily: tema.fuenteSemi,
      color: tema.textoSecundario,
      textAlign: "center",
    },
    elegido: { color: tema.acento },
    intervalo: {
      fontSize: 14,
      fontFamily: tema.fuenteTexto,
      color: tema.textoTenue,
      textAlign: "center",
    },
    lectura: { flexDirection: "row", alignItems: "center", gap: 6 },
    flecha: {
      borderRadius: 24,
      borderWidth: 1,
      borderColor: tema.borde,
      alignItems: "center",
      justifyContent: "center",
    },
    dato: { alignItems: "center", flex: 1, gap: 3 },
    cifra: {
      fontFamily: tema.fuentePortada,
      fontSize: 43,
      color: tema.texto,
      textAlign: "center",
      fontVariant: ["tabular-nums"],
    },
    unidad: { fontFamily: tema.fuenteDeporte, fontSize: 23, color: tema.textoTenue },
    fecha: { fontSize: 15, fontFamily: tema.fuenteSemi, color: tema.texto, textAlign: "center" },
    contador: {
      fontSize: 13,
      fontVariant: ["tabular-nums"],
      fontFamily: tema.fuenteTexto,
      color: tema.textoTenue,
    },
    marca: {
      fontFamily: tema.fuenteSemi,
      color: tema.textoSecundario,
      fontSize: 14,
      textAlign: "center",
    },
    esfuerzo: {
      fontFamily: tema.fuenteSemi,
      color: tema.texto,
      fontSize: 16,
      textAlign: "center",
      fontVariant: ["tabular-nums"],
    },
    salto: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: 8,
      rowGap: 4,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: tema.superficie,
      borderRadius: 12,
    },
    destino: { fontFamily: tema.fuenteSemi, color: tema.textoSecundario, fontSize: 14 },
    fin: { flexDirection: "row", alignItems: "center", gap: 6 },
    valorSalto: {
      fontFamily: tema.fuenteBoton,
      color: tema.acento,
      fontSize: 16,
      fontVariant: ["tabular-nums"],
    },
    resumen: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: tema.borde,
      paddingTop: 14,
    },
    inicio: { color: tema.textoSecundario, fontFamily: tema.fuenteTexto, fontSize: 14 },
    delta: { fontFamily: tema.fuenteBoton, fontSize: 18, color: tema.texto },
  }),
)
