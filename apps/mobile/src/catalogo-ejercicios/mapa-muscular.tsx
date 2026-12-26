import { useState } from "react"
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import Svg, { Path } from "react-native-svg"
import { GRUPOS_MUSCULARES, type GrupoMuscular } from "@alpha-omega/shared"

import { Pulsable } from "../componentes/pulsable"
import { alto, crearEstilos, radio, useTema } from "../tema"
import { ETIQUETA_DE_GRUPO } from "./grupos"
import { dorso, frente, LICENCIA_MAPA } from "./trazados-musculares"

/** Los botones ofrecen la misma selección sin depender de precisión táctil o del color. */
function Figura({
  vista,
  elegido,
  elegir,
  secundarios,
  altura,
}: {
  vista: "frente" | "dorso"
  elegido: GrupoMuscular | null
  elegir?: (grupo: GrupoMuscular) => void
  secundarios?: readonly GrupoMuscular[]
  altura: number
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const trazados = vista === "frente" ? frente : dorso
  const etiqueta = vista === "frente" ? "Frente" : "Espalda"
  return (
    <View style={s.figura} aria-hidden>
      <Svg
        height={altura}
        width="100%"
        viewBox={vista === "frente" ? "0 0 724 1448" : "724 0 724 1448"}
      >
        <Path d={trazados.base} fill={tema.textoTenue} opacity={0.28} />
        {GRUPOS_MUSCULARES.map((grupo) => {
          const trazado = trazados[grupo]
          if (!trazado) return null
          const activo = elegido === grupo
          const secundario = secundarios?.includes(grupo)
          return (
            <Path
              key={grupo}
              testID={`mapa-${vista}-${grupo}`}
              d={trazado}
              fill={activo ? tema.boton : secundario ? tema.texto : tema.textoSecundario}
              fillOpacity={
                activo || secundario ? 1 : !elegir ? 0.26 : elegido === null ? 0.86 : 0.66
              }
              stroke={activo ? tema.acento : tema.superficie}
              strokeWidth={activo ? 4 : 2}
              {...(elegir && { onPress: () => elegir(grupo) })}
            />
          )
        })}
      </Svg>
      <Text style={s.lado}>{etiqueta}</Text>
    </View>
  )
}

export function MapaMuscular({
  inicial,
  aplicar,
}: {
  inicial: GrupoMuscular | null
  aplicar: (grupo: GrupoMuscular) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { width, height } = useWindowDimensions()
  const altura = Math.max(150, Math.min(width - 74, height * 0.34, 298))
  const [elegido, elegir] = useState(inicial)
  const nombre = elegido && ETIQUETA_DE_GRUPO[elegido]
  return (
    <View style={s.panel}>
      <Text style={s.ayuda}>Toca una zona o elige el músculo principal en la lista.</Text>
      <View style={s.figuras}>
        <Figura vista="frente" elegido={elegido} elegir={elegir} altura={altura} />
        <Figura vista="dorso" elegido={elegido} elegir={elegir} altura={altura} />
      </View>
      <Pulsable
        accessibilityLabel={nombre ? "Ver ejercicios de " + nombre : "Ver ejercicios"}
        disabled={elegido === null}
        onPress={() => elegido && aplicar(elegido)}
        style={[s.aplicar, !nombre && s.aplicarInactivo]}
      >
        <Text style={[s.accion, !nombre && s.accionInactiva]} accessibilityLiveRegion="polite">
          {nombre ? "Ver ejercicios de " + nombre : "Ver ejercicios"}
        </Text>
      </Pulsable>
      <View style={s.botones}>
        {GRUPOS_MUSCULARES.map((grupo) => {
          const activo = grupo === elegido
          return (
            <Pressable
              key={grupo}
              accessibilityLabel={"Elegir " + ETIQUETA_DE_GRUPO[grupo]}
              accessibilityRole="button"
              accessibilityState={{ selected: activo }}
              {...(Platform.OS === "web" && { "aria-pressed": activo })}
              style={({ pressed }) => [s.zona, activo && s.elegida, pressed && s.presionada]}
              onPress={() => elegir(grupo)}
            >
              <Text style={[s.nombre, activo && s.nombreElegido]}>
                {activo ? "✓ " : ""}
                {ETIQUETA_DE_GRUPO[grupo]}
              </Text>
            </Pressable>
          )
        })}
      </View>
      <LicenciaMapa />
    </View>
  )
}

/** Alternativa informativa cuando no hay un recurso de movimiento autorizado. */
export function ZonasEjercicio({
  principal,
  secundarios,
}: {
  principal: GrupoMuscular
  secundarios: readonly GrupoMuscular[]
}): React.JSX.Element {
  const { height, width } = useWindowDimensions()
  const s = useEstilos()
  const altura = Math.max(142, Math.min(width - 74, height * 0.285, 246))
  return (
    <View style={s.anatomia}>
      <View style={s.figuras}>
        <Figura vista="frente" elegido={principal} secundarios={secundarios} altura={altura} />
        <Figura vista="dorso" elegido={principal} secundarios={secundarios} altura={altura} />
      </View>
      <View style={s.leyenda}>
        <View aria-hidden style={[s.punto, s.primario]} />
        <Text style={s.descripcion}>{`Principal · ${ETIQUETA_DE_GRUPO[principal]}`}</Text>
      </View>
      {secundarios.length > 0 && (
        <View style={s.leyenda}>
          <View aria-hidden style={s.punto} />
          <Text style={s.descripcion}>
            {(secundarios.length === 1 ? "Secundario · " : "Secundarios · ") +
              secundarios.map((g) => ETIQUETA_DE_GRUPO[g]).join(", ")}
          </Text>
        </View>
      )}
    </View>
  )
}

export function LicenciaMapa(): React.JSX.Element {
  const s = useEstilos()
  const [licencia, mostrarLicencia] = useState(false)
  return (
    <View>
      <Pulsable
        style={s.licencia}
        onPress={() => mostrarLicencia(!licencia)}
        accessibilityState={{ expanded: licencia }}
        aria-expanded={licencia}
        accessibilityLabel={licencia ? "Ocultar licencia del mapa" : "Licencia del mapa"}
      >
        <Text style={s.ayuda}>{licencia ? "Ocultar licencia" : "Licencia del mapa"}</Text>
      </Pulsable>
      {licencia && (
        <Text selectable style={s.avisoLegal}>
          {LICENCIA_MAPA}
        </Text>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    anatomia: {
      gap: 10,
      backgroundColor: tema.hundido,
      borderRadius: radio.tarjeta,
      paddingBottom: 16,
    },
    leyenda: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 10 },
    punto: { width: 10, height: 10, borderRadius: 5, backgroundColor: tema.texto },
    primario: { backgroundColor: tema.boton },
    descripcion: { ...tipo.secundario, color: tema.textoSecundario, flex: 1 },
    panel: { gap: 14, maxWidth: 540, width: "100%", alignSelf: "center" },
    ayuda: { ...tipo.secundario, textAlign: "center" },
    figuras: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.hundido,
      borderRadius: radio.tarjeta,
      padding: 12,
    },
    figura: { flex: 1, minWidth: 0, gap: 5, alignItems: "center" },
    lado: {
      fontFamily: tema.fuenteSemi,
      fontSize: 11,
      color: tema.textoTenue,
      textTransform: "uppercase",
      letterSpacing: 1.6,
    },
    botones: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 },
    zona: {
      minHeight: alto.tactil,
      paddingHorizontal: 13,
      borderRadius: radio.pastilla,
      borderWidth: 1,
      borderColor: tema.borde,
      justifyContent: "center",
      maxWidth: "100%",
    },
    elegida: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    nombre: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.textoSecundario },
    nombreElegido: { color: tema.acento },
    aplicar: {
      backgroundColor: tema.boton,
      borderRadius: radio.pastilla,
      justifyContent: "center",
      alignItems: "center",
      minHeight: 52,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    aplicarInactivo: { backgroundColor: tema.superficieAlta },
    accion: {
      fontFamily: tema.fuenteBoton,
      fontSize: 16,
      color: tema.sobreAcento,
      textAlign: "center",
    },
    accionInactiva: { color: tema.textoTenue },
    presionada: { opacity: 0.72 },
    licencia: { alignSelf: "center", justifyContent: "center", paddingHorizontal: 6 },
    avisoLegal: { ...tipo.secundario, paddingHorizontal: 8 },
  }),
)
