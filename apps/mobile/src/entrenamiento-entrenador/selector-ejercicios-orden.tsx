import type { GrupoMuscular } from "@alpha-omega/shared"
import Animated from "react-native-reanimated"
import { MiniaturaEjercicio } from "../catalogo-ejercicios/miniatura-ejercicio"
import { useOrdenAnimado } from "../componentes/orden-animado"
import { ScrollView, StyleSheet, Text, View } from "react-native"

import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio } from "../tema"

/** id pertenece a la prescripción. Dos copias del mismo ejercicio tienen ids distintos. */
type Prescrito = { id: string; ejercicioId: string; nombre: string; grupoPrincipal?: GrupoMuscular }

export type EdicionSeleccion = {
  destino?: string
  mapa?: { visible: boolean; mostrar: (visible: boolean) => void }
  ejercicios: readonly Prescrito[]
  quitar: (id: string) => void
  mover: (id: string, direccion: -1 | 1) => void
}

export function OrdenAnadidos({
  seleccion,
  destino,
  quitar,
  mover,
}: {
  destino?: string
  seleccion: readonly Prescrito[]
  quitar: EdicionSeleccion["quitar"]
  mover: EdicionSeleccion["mover"]
}): React.JSX.Element {
  const s = useEstilos()
  const orden = useOrdenAnimado()
  return (
    <ScrollView style={s.lista} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" aria-level={2} style={s.titulo}>
        Revisar orden
      </Text>
      <Text style={s.ayuda}>
        {destino ? "Nuevos en " + destino : "Ejercicios que acabas de añadir"}
      </Text>
      {seleccion.map(({ id, nombre, grupoPrincipal }, i) => (
        <Animated.View key={id} style={[s.fila, orden.frente(id)]} layout={orden.transicion}>
          <View style={s.identidad}>
            <MiniaturaEjercicio nombre={nombre} grupo={grupoPrincipal} compacta />
            <Text style={s.nombre}>
              {i + 1} · {nombre}
            </Text>
          </View>
          <View style={s.acciones}>
            {([-1, 1] as const).map((direccion) => {
              const desactivado = i + direccion < 0 || i + direccion >= seleccion.length
              return (
                <Pulsable
                  key={direccion}
                  style={s.boton}
                  disabled={desactivado}
                  accessibilityLabel={`${direccion === -1 ? "Subir" : "Bajar"} ${nombre}, posición ${i + 1}`}
                  onPress={() => {
                    orden.destacar(id)
                    mover(id, direccion)
                  }}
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
        </Animated.View>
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
    identidad: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flexGrow: 1,
      flexBasis: 172,
      minWidth: 0,
      maxWidth: "100%",
    },
    acciones: {
      flexDirection: "row",
      marginLeft: "auto",
      alignItems: "center",
      gap: 6,
      flexWrap: "wrap",
    },
    nombre: {
      ...tipo.fila,
      color: tema.texto,
      flex: 1,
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
