import { ScrollView, StyleSheet, Text, View } from "react-native"

import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio } from "../tema"

/** id pertenece a la prescripción. Dos copias del mismo ejercicio tienen ids distintos. */
type Prescrito = { id: string; ejercicioId: string; nombre: string }

export type EdicionSeleccion = {
  destino?: string
  mapa?: { visible: boolean; mostrar: (visible: boolean) => void }
  ejercicios: readonly Prescrito[]
  quitar: (id: string) => void
  mover: (id: string, direccion: -1 | 1) => void
}

export function OrdenAnadidos({
  seleccion,
  quitar,
  mover,
}: {
  seleccion: readonly Prescrito[]
  quitar: EdicionSeleccion["quitar"]
  mover: EdicionSeleccion["mover"]
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <ScrollView style={s.lista} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={s.titulo}>
        Revisar orden
      </Text>
      <Text style={s.ayuda}>Solo puedes cambiar los ejercicios que acabas de añadir.</Text>
      {seleccion.map(({ id, nombre }, i) => (
        <View key={id} style={s.fila}>
          <Text style={s.nombre}>
            {i + 1} · {nombre}
          </Text>
          <View style={s.acciones}>
            {([-1, 1] as const).map((direccion) => {
              const desactivado = i + direccion < 0 || i + direccion >= seleccion.length
              return (
                <Pulsable
                  key={direccion}
                  style={s.boton}
                  disabled={desactivado}
                  accessibilityLabel={`${direccion === -1 ? "Subir" : "Bajar"} ${nombre}, posición ${i + 1}`}
                  onPress={() => mover(id, direccion)}
                >
                  <Text aria-hidden style={[s.flecha, desactivado && s.inactiva]}>
                    {direccion === -1 ? "↑" : "↓"}
                  </Text>
                </Pulsable>
              )
            })}
            <Pulsable
              style={s.boton}
              accessibilityLabel={`Quitar ${nombre}, posición ${i + 1}`}
              onPress={() => quitar(id)}
            >
              <Text style={s.quitar}>Quitar</Text>
            </Pulsable>
          </View>
        </View>
      ))}
    </ScrollView>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    lista: { flex: 1 },
    titulo: { ...tipo.seccion, color: tema.texto },
    ayuda: { ...tipo.secundario, marginTop: 6, marginBottom: 10 },
    fila: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: tema.borde,
    },
    acciones: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
    nombre: {
      ...tipo.fila,
      color: tema.texto,
      flexGrow: 1,
      flexBasis: 120,
      minWidth: 0,
      maxWidth: "100%",
    },
    boton: {
      borderRadius: radio.pastilla,
      paddingHorizontal: 10,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: tema.superficieAlta,
    },
    flecha: { color: tema.texto, fontSize: 21 },
    inactiva: { opacity: 0.36 },
    quitar: { fontSize: 13, fontFamily: tema.fuenteSemi, color: tema.error },
  }),
)
