import type { EjercicioPrescrito } from "@alpha-omega/shared"
import { StyleSheet, Text, View } from "react-native"

import { vibrar } from "../../componentes/botones"
import { ChipsRir } from "../../componentes/chips-rir"
import { Hoja } from "../../componentes/hoja"
import { Pulsable } from "../../componentes/pulsable"
import { crearEstilos } from "../../tema"
import { textoRir } from "./modelo"

/** La serie ya está guardada y el descanso corre: aquí solo falta un toque con el RIR. */
export function PreguntaRir({
  numero,
  ejercicio,
  elegir,
  cerrar,
}: {
  /** Serie recién apuntada sin RIR; `null` mantiene la hoja cerrada. */
  numero: number | null
  ejercicio?: Pick<EjercicioPrescrito, "nombre" | "rir">
  elegir: (rir: number) => void
  cerrar: () => void
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <Hoja
      visible={numero !== null}
      titulo={numero === null ? undefined : `RIR de la serie ${numero}`}
      anchoMaximo={530}
      alCerrar={cerrar}
    >
      <View style={s.hoja}>
        <Text style={s.pregunta}>¿Cuántas repeticiones más podías hacer?</Text>
        <ChipsRir
          registro
          valor={null}
          objetivo={ejercicio?.rir?.min}
          objetivoMaximo={ejercicio?.rir?.max}
          etiqueta={`RIR de la serie ${numero ?? ""}`}
          cambiar={(rir) => {
            vibrar("suave")
            elegir(rir)
          }}
        />
        <Text style={s.ayuda}>
          {ejercicio?.rir ? `Tu objetivo es ${textoRir(ejercicio.rir)}. ` : ""}
          Con este dato se calcula cuándo subir de peso.
        </Text>
        <Pulsable accessibilityRole="button" style={s.saltar} onPress={cerrar}>
          <Text style={s.textoSaltar}>Ahora no</Text>
        </Pulsable>
      </View>
    </Hoja>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    hoja: { gap: 14, width: "100%", maxWidth: 530, alignSelf: "center" },
    pregunta: { fontFamily: tema.fuenteBoton, fontSize: 18, lineHeight: 25, color: tema.texto },
    ayuda: { ...tipo.secundario, color: tema.textoSecundario },
    saltar: { minHeight: 48, alignItems: "center", justifyContent: "center" },
    textoSaltar: { fontFamily: tema.fuenteSemi, fontSize: 16, color: tema.textoSecundario },
  }),
)
