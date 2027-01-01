import { useRef } from "react"
import { ScrollView, StyleSheet, Text, type ScrollViewInstance } from "react-native"
import { Pulsable } from "../componentes/pulsable"
import { fechaLegible, sumarDias } from "../entrenamiento/fechas"
import { crearEstilos } from "../tema"

const corto = new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone: "UTC" })
const mes = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" })
const pieza = (formato: Intl.DateTimeFormat, fecha: string): string =>
  formato.format(new Date(`${fecha}T00:00:00Z`)).replace(".", "")

/** Una cinta de días seguidos: elegir uno es un toque, sin abrir un calendario. */
export function ElegirDia({
  desde,
  dias,
  elegido,
  elegir,
}: {
  desde: string
  dias: number
  elegido: string | null
  elegir: (fecha: string) => void
}): React.JSX.Element {
  const s = useEstilos()
  const cinta = useRef<ScrollViewInstance>(null)
  // Al abrir con un día ya puesto, la cinta empieza en él aunque esté a varias semanas.
  const porMostrar = useRef(elegido)
  const fechas = Array.from({ length: dias }, (_, i) => sumarDias(desde, i))
  return (
    <ScrollView
      ref={cinta}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel="Día"
      contentContainerStyle={s.cinta}
    >
      {fechas.map((fecha, i) => {
        const activo = fecha === elegido
        return (
          <Pulsable
            key={fecha}
            accessibilityRole="radio"
            accessibilityLabel={fechaLegible(fecha)}
            accessibilityState={{ checked: activo }}
            aria-checked={activo}
            style={[s.dia, activo && s.activo]}
            onPress={() => elegir(fecha)}
            onLayout={({ nativeEvent: { layout } }) => {
              if (fecha !== porMostrar.current) return
              porMostrar.current = null
              // Se deja asomar el día anterior, para que se vea que hay más.
              cinta.current?.scrollTo({ x: Math.max(0, layout.x - layout.width), animated: false })
            }}
          >
            <Text style={[s.pequeno, activo && s.sobre]}>{pieza(corto, fecha)}</Text>
            <Text style={[s.numero, activo && s.sobre]}>{Number(fecha.slice(-2))}</Text>
            <Text style={[s.pequeno, activo && s.sobre]}>
              {i === 0 || fecha.endsWith("-01") || fecha === elegido ? pieza(mes, fecha) : " "}
            </Text>
          </Pulsable>
        )
      })}
    </ScrollView>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    cinta: { gap: 8 },
    dia: {
      minWidth: 52,
      minHeight: 74,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: tema.borde,
      alignItems: "center",
      justifyContent: "center",
    },
    activo: { backgroundColor: tema.boton, borderColor: tema.boton },
    sobre: { color: tema.sobreAcento },
    pequeno: { ...tipo.secundario, fontSize: 12, lineHeight: 16, color: tema.textoSecundario },
    numero: {
      ...tipo.cifras,
      color: tema.texto,
      fontFamily: tema.fuenteDeporte,
      fontSize: 23,
      lineHeight: 27,
    },
  }),
)
