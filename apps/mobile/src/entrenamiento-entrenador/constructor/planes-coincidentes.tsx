import { StyleSheet, Text, View } from "react-native"
import type { CoincidenciasDePlan } from "@alpha-omega/shared"

import { Pulsable } from "../../componentes/pulsable"
import { fechaCorta } from "../../entrenamiento/plan/modelo"
import { crearEstilos, espacio, radio } from "../../tema"

export type Coexistencia = "sustituir" | "conservar"

const OPCIONES = [
  {
    valor: "sustituir",
    texto: "Sustituir lo que falta",
    detalle: "Se retiran esas sesiones. Lo de hoy, lo empezado y lo enviado se queda.",
  },
  { valor: "conservar", texto: "Dejar los dos", detalle: "Tendrá las sesiones de ambos planes." },
] as const

/** Antes de publicar: qué hacer con las sesiones sin empezar de otros planes. */
export function PlanesCoincidentes({
  planes,
  elegida,
  elegir,
  deshabilitado,
}: {
  planes: CoincidenciasDePlan["planes"]
  elegida: Coexistencia | null
  elegir: (opcion: Coexistencia) => void
  deshabilitado: boolean
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={s.bloque}>
      <Text style={s.pregunta}>Ya tiene sesiones sin empezar</Text>
      {planes.map((plan) => (
        <Text key={plan.id} style={s.plan}>
          {plan.nombre}: {plan.sesiones} {plan.sesiones === 1 ? "sesión" : "sesiones"}, hasta el{" "}
          {fechaCorta(plan.hasta)}
        </Text>
      ))}
      <View
        style={s.opciones}
        accessibilityRole="radiogroup"
        accessibilityLabel="Qué hacer con las sesiones que ya tiene"
      >
        {OPCIONES.map(({ valor, texto, detalle }) => {
          const activa = valor === elegida
          return (
            <Pulsable
              key={valor}
              accessibilityRole="radio"
              aria-checked={activa}
              accessibilityState={{ checked: activa, disabled: deshabilitado }}
              accessibilityLabel={`${texto}. ${detalle}`}
              disabled={deshabilitado}
              onPress={() => elegir(valor)}
              style={[s.opcion, activa && s.activa]}
            >
              <View style={[s.marca, activa && s.marcada]} />
              <View style={s.textos}>
                <Text style={s.texto}>{texto}</Text>
                <Text style={s.plan}>{detalle}</Text>
              </View>
            </Pulsable>
          )
        })}
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    bloque: { gap: espacio[4] },
    pregunta: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto },
    plan: { ...tipo.secundario, color: tema.textoTenue },
    opciones: { gap: espacio[8], marginTop: espacio[8] },
    opcion: {
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      padding: espacio[12],
      borderRadius: radio.campo,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
    },
    activa: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    marca: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: tema.bordeFuerte,
    },
    marcada: { borderWidth: 6, borderColor: tema.acento },
    textos: { flex: 1, minWidth: 0, gap: 2 },
    texto: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto },
  }),
)
