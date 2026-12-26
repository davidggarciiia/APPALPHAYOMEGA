import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos } from "../tema"
import {
  nuevaAlternativa,
  nuevaComida,
  type ComidaEditable,
  type GeneradorDeIds,
} from "./editor-modelo"

const DISTRIBUCIONES = {
  2: ["Comida", "Cena"],
  3: ["Desayuno", "Comida", "Cena"],
  4: ["Desayuno", "Comida", "Merienda", "Cena"],
  5: ["Desayuno", "Media mañana", "Comida", "Merienda", "Cena"],
  6: ["Desayuno", "Media mañana", "Comida", "Merienda", "Cena", "Recena"],
} as const
const FORMATOS = {
  alternativas: ["Platos", "Un plato completo por comida. Después podrás añadir opciones."],
  opciones: ["A elegir", "Dos platos por comida. El cliente elige uno."],
  intercambio: ["Intercambio", "El cliente combina alimentos por grupos."],
  mixta: ["Mixto", "Intercambios en comida y cena. Platos en el resto."],
} as const

/** Solo se monta en días vacíos. Crear la estructura nunca fija cantidades ni objetivos. */
export function EstructuraComidas({
  ids,
  crear,
}: {
  ids: GeneradorDeIds
  crear: (comidas: ComidaEditable[]) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [numero, setNumero] = useState<keyof typeof DISTRIBUCIONES>(3)
  const [formato, setFormato] = useState<keyof typeof FORMATOS>("mixta")
  const [abierto, setAbierto] = useState(false)
  const nombres = DISTRIBUCIONES[numero]
  return (
    <View style={s.panel}>
      <Pulsable
        style={s.linea}
        accessibilityState={{ expanded: abierto }}
        onPress={() => setAbierto(!abierto)}
      >
        <Text style={s.titulo}>Organizar comidas</Text>
        <Text style={s.acento}>{abierto ? "Cerrar" : "2 a 6"}</Text>
      </Pulsable>
      {abierto && (
        <>
          <View
            style={s.opciones}
            accessibilityRole="radiogroup"
            accessibilityLabel="Comidas por día"
          >
            {([2, 3, 4, 5, 6] as const).map((n) => (
              <Pulsable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={n + " comidas"}
                aria-checked={n === numero}
                accessibilityState={{ checked: n === numero }}
                onPress={() => setNumero(n)}
                style={[s.opcion, n === numero && s.activa]}
              >
                <Text style={n === numero ? s.seleccion : s.titulo}>{n}</Text>
              </Pulsable>
            ))}
          </View>
          <Text style={s.detalle} accessibilityLiveRegion="polite">
            {nombres.join(" · ")}
          </Text>
          <View
            style={s.opciones}
            accessibilityRole="radiogroup"
            accessibilityLabel="Formato de las comidas"
          >
            {(["alternativas", "opciones", "intercambio", "mixta"] as const).map((f) => (
              <Pulsable
                key={f}
                accessibilityRole="radio"
                aria-checked={f === formato}
                accessibilityState={{ checked: f === formato }}
                onPress={() => setFormato(f)}
                style={[s.opcion, f === formato && s.activa]}
              >
                <Text style={f === formato ? s.seleccion : s.titulo}>{FORMATOS[f][0]}</Text>
              </Pulsable>
            ))}
          </View>
          <Text style={s.detalle} accessibilityLiveRegion="polite">
            {FORMATOS[formato][1]}
          </Text>
          <Pulsable
            style={s.crear}
            onPress={() =>
              crear(
                nombres.map((nombre) => {
                  const forma =
                    formato === "mixta"
                      ? nombre === "Comida" || nombre === "Cena"
                        ? "intercambio"
                        : "alternativas"
                      : formato === "opciones"
                        ? "alternativas"
                        : formato
                  const comida = nuevaComida(ids, forma, nombre)
                  if (formato === "opciones")
                    comida.grupos[0]!.alternativas.push(nuevaAlternativa(ids))
                  return comida
                }),
              )
            }
          >
            <Text style={s.seleccion}>Añadir {numero} comidas</Text>
          </Pulsable>
        </>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    panel: { gap: 10 },
    linea: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 46,
      flexWrap: "wrap",
      gap: 6,
    },
    titulo: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.texto },
    acento: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.acento },
    detalle: { fontFamily: tema.fuenteTexto, fontSize: 14, lineHeight: 20, color: tema.textoTenue },
    opciones: { flexDirection: "row", gap: 4, flexWrap: "wrap" },
    opcion: {
      flexGrow: 1,
      borderRadius: 12,
      paddingHorizontal: 8,
      minHeight: 44,
      backgroundColor: tema.suave,
      alignItems: "center",
      justifyContent: "center",
    },
    activa: { backgroundColor: tema.boton },
    seleccion: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.sobreAcento },
    crear: {
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 24,
      backgroundColor: tema.boton,
    },
  }),
)
