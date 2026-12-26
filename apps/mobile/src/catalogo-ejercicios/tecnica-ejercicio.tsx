import { StyleSheet, Text, View } from "react-native"
import type { Ejercicio } from "@alpha-omega/shared"
import { crearEstilos, radio } from "../tema"
import { TutorialDeCatalogo } from "./medio-tecnica"

/** Muchas fichas importadas traen los mismos pasos unidos en un párrafo. */
const textoPlano = (texto: string) => texto.trim().replace(/\s+/g, " ")

export function TecnicaEjercicio({
  ejercicio,
  mostrarVideo = true,
}: {
  ejercicio: Ejercicio
  mostrarVideo?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const { instrucciones, pasos, evita, consejos } = ejercicio
  const repetidas = textoPlano(instrucciones) === textoPlano(pasos.join(" "))
  return (
    <View style={s.tecnica}>
      {mostrarVideo && ejercicio.video && (
        <TutorialDeCatalogo key={ejercicio.id} ejercicio={ejercicio} />
      )}
      {!repetidas && <Text style={s.cuerpo}>{instrucciones}</Text>}
      {pasos.map((paso, i) => (
        <View
          key={i}
          style={s.paso}
          accessible
          accessibilityLabel={`Paso ${i + 1} de ${pasos.length}. ${paso}`}
        >
          <Text style={s.numero}>{String(i + 1).padStart(2, "0")}</Text>
          <Text style={[s.cuerpo, s.flexible]}>{paso}</Text>
        </View>
      ))}
      {!!evita && (
        <View style={s.aviso}>
          <Text style={s.etiqueta}>Evita</Text>
          <Text style={s.cuerpo}>{evita}</Text>
        </View>
      )}
      {consejos.map(({ titulo, texto }, n) => (
        <View key={n} style={s.consejo}>
          <Text style={s.etiqueta}>{titulo}</Text>
          <Text style={s.cuerpo}>{texto}</Text>
        </View>
      ))}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    tecnica: { gap: 14 },
    cuerpo: { ...tipo.cuerpo, color: tema.texto },
    paso: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
    numero: {
      fontFamily: tema.fuenteDeporte,
      color: tema.acento,
      fontSize: 21,
      lineHeight: 22,
      minWidth: 22,
    },
    flexible: { flex: 1, minWidth: 0 },
    aviso: { padding: 12, borderRadius: radio.celda, backgroundColor: tema.acentoSuave, gap: 3 },
    consejo: { gap: 3 },
    etiqueta: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.acento },
  }),
)
