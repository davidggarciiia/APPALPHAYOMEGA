import { useMemo, useState } from "react"
import { StyleSheet, Text, View, useWindowDimensions } from "react-native"
import Animated from "react-native-reanimated"
import { compararSemanas } from "@alpha-omega/shared"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { useCambioNumerico } from "../../componentes/transiciones"
import { fechaCorta } from "../../entrenamiento/plan/modelo"
import { rirLegible } from "../../entrenamiento/rir"
import { Grafica } from "../../seguimiento/grafica"
import { crearEstilos, radio, useTema } from "../../tema"
import { DeltaProgresion } from "./lista-progresion"
import {
  conRirDelHistorial,
  decimal,
  serieLegible,
  type SemanaDeFuerza,
  type SesionDelEjercicio,
} from "./progresion-modelo"

const fechaLarga = (fecha: string) => fechaCorta(fecha) + " " + fecha.slice(0, 4)
const SIN_TENDENCIA: never[] = []

/** La semana consultada es local al gráfico. Volver de una sesión conserva la fecha,
 * incluso si se recibieron más semanas. La pauta vigente se muestra por separado. */
export function MarcaSemanal({
  nombre,
  semanas,
  historial,
}: {
  nombre: string
  semanas: SemanaDeFuerza[]
  historial: SesionDelEjercicio[]
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const { width, fontScale = 1 } = useWindowDimensions()
  const [elegida, elegir] = useState<string | null>(null)
  const total = semanas.length
  const posicion = elegida ? semanas.findIndex((p) => p.semana === elegida) : -1
  const indice = posicion < 0 ? total - 1 : posicion
  const ultima = indice === total - 1
  const actual = semanas[indice]
  const anterior = semanas[indice - 1]
  const animacion = useCambioNumerico(indice)
  const series = useMemo(
    () => ({
      cargas: semanas.map((p) => ({ fecha: p.semana, valor: p.serie.pesoKg! })),
      estimados: semanas.map((p) => ({ fecha: p.semana, valor: p.estimado })),
    }),
    [semanas],
  )
  if (!actual) return null
  const cambiar = (i: number) => {
    const destino = semanas[i]
    if (destino && i !== indice) elegir(i === total - 1 ? null : destino.semana)
  }
  const comparacion = compararSemanas(actual.serie, anterior?.serie ?? null)
  const marca = serieLegible(actual.serie, true)
  const actualRir = conRirDelHistorial(actual, historial)?.rir
  const fecha = fechaLarga(actual.fecha)
  const cifraCompacta = width < 360 || fontScale > 1.12 || marca.length > 13
  const flecha = (paso: 1 | -1) => {
    const destino = semanas[indice + paso]
    return (
      <Pulsable
        accessibilityLabel={paso === 1 ? "Semana siguiente con datos" : "Semana anterior con datos"}
        accessibilityHint={destino ? fechaLarga(destino.fecha) : undefined}
        disabled={!destino}
        style={[s.flecha, !destino && s.inactiva]}
        onPress={() => cambiar(indice + paso)}
      >
        <Icono
          nombre={paso === 1 ? "adelante" : "atras"}
          tamano={19}
          color={destino ? tema.texto : tema.textoTenue}
        />
      </Pulsable>
    )
  }
  const lectura = `${fecha}, ${marca}, RIR ${rirLegible(actualRir, "voz")}`
  return (
    <View style={s.tarjeta}>
      <View style={s.titulo}>
        <Text style={s.micro}>Mejor serie semanal</Text>
        {total > 1 && (
          <Pulsable
            accessibilityLabel="Volver a la última semana"
            disabled={ultima}
            style={s.ultima}
            onPress={() => elegir(null)}
          >
            <Text style={[s.enlace, ultima && s.tenue]}>Última</Text>
            <Icono nombre="adelante" tamano={15} color={ultima ? tema.textoTenue : tema.acento} />
          </Pulsable>
        )}
      </View>
      <View style={s.navegacion}>
        {total > 1 && flecha(-1)}
        <View style={s.centro}>
          <Text style={s.fecha}>{fecha}</Text>
          {total > 1 && (
            <Text style={s.contador}>
              {indice + 1} de {total}
            </Text>
          )}
        </View>
        {total > 1 && flecha(1)}
      </View>
      <View
        style={s.marca}
        accessible
        accessibilityLabel={lectura}
        accessibilityLiveRegion="polite"
      >
        <Animated.Text style={[s.mejor, cifraCompacta && s.compacta, animacion]}>
          {marca}
        </Animated.Text>
        <Text style={s.rir}>RIR {rirLegible(actualRir)}</Text>
      </View>
      {total > 1 && (
        <>
          <Grafica
            puntos={series.cargas}
            tendencia={SIN_TENDENCIA}
            comparacion={series.estimados}
            descripcion={`${nombre}: mejor serie semanal y 1RM estimado en kg. ${total} semanas con datos. ${lectura}. 1RM ${decimal(actual.estimado)} kg.`}
            izquierda={semanas[0]!.semana}
            derecha={semanas[total - 1]!.semana}
            animar
            seleccion={{ indice, elegir: cambiar }}
          />
          <View style={s.leyenda}>
            <Text style={s.oro}>━ Carga · kg</Text>
            <Text style={s.tenue}>┄ 1RM · kg</Text>
          </View>
        </>
      )}
      <View style={s.fila}>
        <Text style={s.tenue}>1RM estimado</Text>
        <View style={s.dato}>
          <Text style={s.cifra}>{actual.estimado.toFixed(1).replace(".", ",")} kg</Text>
          <DeltaProgresion comparacion={comparacion} estimado />
        </View>
      </View>
      <View style={s.fila}>
        {anterior ? (
          <>
            <View style={s.dato}>
              <Text style={s.tenue}>Anterior · {fechaCorta(anterior.fecha)}</Text>
              <Text style={s.cifra}>
                {serieLegible(anterior.serie)} · RIR{" "}
                {rirLegible(conRirDelHistorial(anterior, historial)?.rir)}
              </Text>
            </View>
            <DeltaProgresion comparacion={comparacion} />
          </>
        ) : (
          <Text style={s.tenue}>Sin semana anterior</Text>
        )}
      </View>
    </View>
  )
}
const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    tarjeta: {
      gap: 10,
      paddingHorizontal: 16,
      paddingTop: 6,
      paddingBottom: 14,
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      borderColor: tema.bordeDestacado,
      borderWidth: 1,
    },
    titulo: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
    },
    micro: { ...tipo.micro, color: tema.textoTenue, flexShrink: 1 },
    ultima: { flexDirection: "row", alignItems: "center", gap: 2, paddingLeft: 4 },
    enlace: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
    navegacion: { flexDirection: "row", alignItems: "center", gap: 8 },
    flecha: {
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.superficieAlta,
    },
    inactiva: { opacity: 0.45 },
    centro: { flex: 1, minWidth: 0, gap: 2, alignItems: "center" },
    fecha: {
      ...tipo.cuerpo,
      fontFamily: tema.fuenteBoton,
      ...tipo.cifras,
      color: tema.texto,
      textAlign: "center",
    },
    contador: { ...tipo.secundario, ...tipo.cifras, color: tema.textoTenue },
    marca: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
      minHeight: 52,
    },
    mejor: {
      ...tipo.heroCompacto,
      fontSize: 40,
      lineHeight: 48,
      ...tipo.cifras,
      textAlign: "center",
    },
    compacta: { fontSize: 32, lineHeight: 40 },
    rir: {
      fontFamily: tema.fuenteBoton,
      color: tema.texto,
      fontSize: 14,
      ...tipo.cifras,
      backgroundColor: tema.superficieAlta,
      borderRadius: radio.celda,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    oro: { ...tipo.secundario, color: tema.acento },
    tenue: { ...tipo.secundario, color: tema.textoTenue },
    leyenda: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
    },
    fila: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      alignItems: "center",
      borderTopColor: tema.borde,
      borderTopWidth: 1,
      paddingTop: 10,
      gap: 6,
      minHeight: 40,
    },
    dato: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 7 },
    cifra: { ...tipo.secundario, color: tema.texto, fontFamily: tema.fuenteBoton, ...tipo.cifras },
  }),
)
