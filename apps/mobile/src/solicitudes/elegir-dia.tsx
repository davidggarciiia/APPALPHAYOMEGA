import { ScrollView, StyleSheet, Text } from "react-native"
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
  const fechas = Array.from({ length: dias }, (_, i) => sumarDias(desde, i))
  // El día de una cita o de una solicitud puede caer fuera de la cinta.
  if (elegido && elegido > fechas.at(-1)!) fechas.push(elegido)
  return (
    <ScrollView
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
