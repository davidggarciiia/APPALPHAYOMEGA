import { useMemo, useState } from "react"
import { StyleSheet, Text, View } from "react-native"

import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { sumarDias } from "../entrenamiento/fechas"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { crearEstilos, useTema } from "../tema"
import { Grafica, type Punto } from "./grafica"

const PERIODOS = [30, 90, 0] as const
const fechaLarga = (fecha: string) => `${fechaCorta(fecha)} ${fecha.slice(0, 4)}`
const numero = (n: number) => String(Number(n.toPrecision(12))).replace(".", ",")
const variacion = (n: number, unidad: string) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${numero(Math.abs(n))} ${unidad}`

/** Una serie ordenada, con una única procedencia. El periodo termina en la última toma real. */
export function ExploradorSerie({
  puntos,
  unidad,
  descripcion,
}: {
  puntos: Punto[]
  unidad: string
  descripcion: string
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number]>(0)
  const [elegido, setElegido] = useState<{ indice: number; fecha: string; valor: number } | null>(
    null,
  )
  const inicio = puntos[0]?.fecha
  const fin = puntos.at(-1)?.fecha
  const ventanas = inicio && fin && inicio < sumarDias(fin, -29)
  const dias = ventanas ? periodo : 0
  const desde = dias && fin ? sumarDias(fin, 1 - dias) : null
  const visibles = useMemo(
    () => (desde ? puntos.filter((p) => p.fecha >= desde) : puntos),
    [desde, puntos],
  )
  const primero = visibles[0]
  const ultimo = visibles.at(-1)
  if (!primero || !ultimo) return null
  const total = visibles.length
  const indice =
    elegido &&
    visibles[elegido.indice]?.fecha === elegido.fecha &&
    visibles[elegido.indice]?.valor === elegido.valor
      ? elegido.indice
      : total - 1
  const punto = visibles[indice]!
  const elegir = (i: number) => {
    const dato = visibles[i]
    if (dato) setElegido({ indice: i, fecha: dato.fecha, valor: dato.valor })
  }
  const valor = (p: Punto) => `${numero(p.valor)} ${unidad}`
  const lectura = (p: Punto) => `${valor(p)} el ${fechaLarga(p.fecha)}`
  const cambio = variacion(ultimo.valor - primero.valor, unidad)
  const resumen = `${descripcion}. Primero: ${lectura(primero)}. Último: ${lectura(ultimo)}. Cambio: ${cambio}.`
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
              onPress={() => {
                setPeriodo(n)
                setElegido(null)
              }}
              style={[s.periodo, n === dias && s.activo]}
            >
              <Text style={[s.rotulo, n === dias && s.elegido]}>{n ? `${n} días` : "Todo"}</Text>
            </Pulsable>
          ))}
        </View>
      )}
      {desde && (
        <Text style={s.intervalo}>
          {fechaLarga(desde)} – {fechaLarga(ultimo.fecha)}
        </Text>
      )}
      <View style={s.lectura}>
        {total > 1 && flecha(-1)}
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={`Dato ${indice + 1} de ${total}, ${fechaLarga(punto.fecha)}, ${valor(punto)}`}
          style={s.dato}
        >
          <Text style={s.cifra}>
            {numero(punto.valor)} <Text style={s.unidad}>{unidad}</Text>
          </Text>
          <Text style={s.fecha}>{fechaLarga(punto.fecha)}</Text>
          {total > 1 && (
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
          <View style={s.resumen}>
            <Text style={s.inicio}>Del primer al último dato</Text>
            <Text style={s.delta}>{cambio}</Text>
          </View>
        </>
      ) : (
        <Text style={s.intervalo}>
          {desde
            ? "Solo hay una toma en este periodo. Amplía el intervalo para comparar."
            : "Solo hay una toma. Podrás comparar cuando haya otra."}
        </Text>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: 16, paddingVertical: 8 },
    periodos: {
      flexDirection: "row",
      flexWrap: "wrap",
      padding: 3,
      borderRadius: 26,
      backgroundColor: tema.superficieAlta,
    },
    periodo: {
      flexGrow: 1,
      flexBasis: 72,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 24,
      paddingHorizontal: 6,
    },
    activo: { backgroundColor: tema.texto },
    rotulo: {
      fontSize: 14,
      fontFamily: tema.fuenteSemi,
      color: tema.textoSecundario,
      textAlign: "center",
    },
    elegido: { color: tema.fondo },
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
