import { memo, useState } from "react"
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import Svg, { Circle, Path } from "react-native-svg"
import { GRUPOS_MUSCULARES, type GrupoMuscular } from "@alpha-omega/shared"

import { Aparicion } from "../componentes/aparicion"
import { Hoja } from "../componentes/hoja"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, useTema } from "../tema"
import { ETIQUETA_DE_GRUPO } from "./grupos"
import { MapaMuscular } from "./mapa-muscular"

export type FiltroMuscular =
  | { grupo: GrupoMuscular; grupoPrincipal?: never }
  | { grupoPrincipal: GrupoMuscular; grupo?: never }
  | null

/**
 * Los once grupos musculares y «Todos» en una fila que se desliza. Lo comparten la
 * pantalla Ejercicios y el selector del constructor. Con más de mil ejercicios, buscar
 * por nombre no basta.
 */
export const FiltroDeGrupo = memo(function FiltroDeGrupo({
  filtro,
  cambiar,
  abrirMapa,
  frecuentes,
  margenHorizontal = 0,
}: {
  filtro: FiltroMuscular
  cambiar: (filtro: FiltroMuscular) => void
  /** Reutiliza la hoja del constructor en lugar de abrir un segundo modal. */
  abrirMapa?: () => void
  /** Aire a los lados de la fila, para pantallas que no lo ponen ya en su contenedor. */
  frecuentes?: { activo: boolean; mostrar: () => void }
  margenHorizontal?: number
}): React.JSX.Element {
  const estilos = useEstilos()
  const { tema } = useTema()
  const [mostrar, abrir] = useState<boolean | null>(null)
  const principal = filtro?.grupoPrincipal
  const grupo = principal ?? filtro?.grupo ?? null
  const alcance = principal ? "Incluir secundarios" : "Solo principal"
  return (
    <View>
      <View style={[estilos.fila, { paddingLeft: margenHorizontal }]}>
        <Pulsable
          style={[estilos.filtro, estilos.mapa, principal && estilos.mapaActivo]}
          accessibilityLabel="Abrir mapa muscular"
          accessibilityState={{ expanded: !!mostrar }}
          aria-expanded={!!mostrar}
          onPress={() => {
            Keyboard.dismiss()
            if (abrirMapa) abrirMapa()
            else abrir(true)
          }}
        >
          <View aria-hidden>
            <Svg width={20} height={22} viewBox="0 0 20 24">
              <Circle cx={10} cy={3} r={2.5} fill={tema.acento} />
              <Path
                d="M1 7L7 6H13L19 7M7 6L8 13L5 22M13 6L12 13L15 22M8 13H12"
                fill="none"
                stroke={tema.acento}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
          <Text style={estilos.textoMapa}>Mapa</Text>
        </Pulsable>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[estilos.filtros, { paddingRight: margenHorizontal }]}
          keyboardShouldPersistTaps="handled"
        >
          <Ficha
            texto="Todos"
            nombre="Quitar el filtro de grupo"
            puesto={grupo === null && !frecuentes?.activo}
            onPress={() => {
              cambiar(null)
            }}
          />
          {frecuentes && (
            <Ficha
              texto="Frecuentes"
              nombre="Frecuentes en mis planes y rutinas"
              puesto={frecuentes.activo}
              onPress={frecuentes.mostrar}
            />
          )}
          {GRUPOS_MUSCULARES.map((opcion) => (
            <Ficha
              key={opcion}
              texto={ETIQUETA_DE_GRUPO[opcion]}
              nombre={`Filtrar por ${ETIQUETA_DE_GRUPO[opcion]}`}
              puesto={opcion === grupo}
              onPress={() => {
                cambiar({ grupo: opcion })
              }}
            />
          ))}
        </ScrollView>
      </View>
      {grupo && (
        <Aparicion style={[estilos.nivel, { paddingHorizontal: margenHorizontal }]}>
          <Pulsable
            style={estilos.quitar}
            accessibilityLabel={"Quitar filtro de " + ETIQUETA_DE_GRUPO[grupo]}
            onPress={() => cambiar(null)}
          >
            <Text style={estilos.textoFiltro}>
              {ETIQUETA_DE_GRUPO[grupo]}
              {principal ? " · principal" : ""}
            </Text>
            <View aria-hidden>
              <Svg width={15} height={15} viewBox="0 0 16 16">
                <Path
                  d="M4 4l8 8m-8 0 8-8"
                  stroke={tema.textoTenue}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          </Pulsable>
          <Pulsable
            style={estilos.incluir}
            accessibilityLabel={alcance + " de " + ETIQUETA_DE_GRUPO[grupo]}
            onPress={() => cambiar(principal ? { grupo } : { grupoPrincipal: grupo })}
          >
            <Text style={estilos.textoMapa}>{alcance}</Text>
          </Pulsable>
        </Aparicion>
      )}
      {mostrar !== null && (
        <Hoja visible={mostrar} titulo="Mapa muscular" alCerrar={() => abrir(false)}>
          {mostrar && (
            <MapaMuscular
              inicial={grupo}
              aplicar={(elegido) => {
                cambiar({ grupoPrincipal: elegido })
                abrir(false)
              }}
            />
          )}
        </Hoja>
      )}
    </View>
  )
})

function Ficha({
  texto,
  nombre,
  puesto,
  onPress,
}: {
  texto: string
  nombre: string
  puesto: boolean
  onPress: () => void
}): React.JSX.Element {
  const estilos = useEstilos()
  return (
    <Pressable
      style={[estilos.filtro, puesto && estilos.filtroPuesto]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={Platform.OS === "web" ? undefined : nombre}
      accessibilityState={{ selected: puesto }}
      {...(Platform.OS === "web" && { "aria-pressed": puesto })}
      hitSlop={6}
    >
      <Text style={[estilos.textoFiltro, puesto && estilos.textoFiltroPuesto]}>{texto}</Text>
    </Pressable>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    fila: { flexDirection: "row", alignItems: "center", paddingTop: 10, paddingBottom: 4, gap: 8 },
    filtros: { gap: 8 },
    mapa: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12 },
    mapaActivo: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    textoMapa: { fontFamily: tema.fuenteBoton, fontSize: 13, color: tema.acento },
    quitar: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
    incluir: { justifyContent: "center" },
    nivel: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      alignItems: "center",
      columnGap: 6,
    },

    filtro: {
      borderColor: tema.borde,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 12,
      minHeight: 44,
      justifyContent: "center",
    },
    filtroPuesto: { backgroundColor: tema.boton, borderColor: "transparent" },
    textoFiltro: {
      fontFamily: tema.fuenteSemi,
      color: tema.textoTenue,
      fontSize: 13,
    },
    textoFiltroPuesto: { color: tema.sobreAcento },
  }),
)
