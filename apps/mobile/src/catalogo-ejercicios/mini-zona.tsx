import { memo } from "react"
import { View } from "react-native"
import Svg, { Path } from "react-native-svg"
import type { GrupoMuscular } from "@alpha-omega/shared"
import { useTema } from "../tema"

// Silueta simplificada para la lista virtual. El mapa detallado solo se dibuja al abrirlo.
const CUERPO =
  "M22 1q5 0 5 5l-1 5-2 2v2l10 3 3 3 1 11 3 6 2 12-2 2-3-7-3-6-2-6-3-6-1 9 2 10 1 8-2 12 1 8-3 13 3 4H24l-1-18 1-7-2-15-2 15 1 7-1 18h-7l3-4-3-13 1-8-2-12 1-8 2-10-1-9-3 6-2 6-3 6-3 7-2-2 2-12 3-6 1-11 3-3 10-3v-2l-2-2-1-5q0-5 5-5Z"
const ZONA: Record<GrupoMuscular, string> = {
  pecho: "M14 20L21 19V28H16L13 25ZM30 20L23 19V28H28L31 25Z",
  espalda: "M12 19L22 15L32 19L29 31L22 39L15 31Z",
  hombros: "M7 25L8 20L12 18L15 18L11 24ZM37 25L36 20L32 18L29 18L33 24Z",
  biceps: "M8 26L12 24L12 30L8 35L6 32ZM36 26L32 24L32 30L36 35L38 32Z",
  triceps: "M7 24L12 23L10 32L6 34ZM37 24L32 23L34 32L38 34Z",
  antebrazos: "M6 33L9 35L4 47L2 47L3 38ZM38 33L35 35L40 47L42 47L41 38Z",
  abdomen: "M16 29H28L27 40L22 44L17 40Z",
  gluteos: "M14 40L21 39V48L18 51L12 49ZM30 40L23 39V48L26 51L32 49Z",
  cuadriceps: "M13 44L21 51L19 64L15 62L12 54ZM31 44L23 51L25 64L29 62L32 54Z",
  isquiotibiales: "M12 50L21 52L19 66L15 63ZM32 50L23 52L25 66L29 63Z",
  gemelos: "M14 67L19 68V79L15 81L13 73ZM30 67L25 68V79L29 81L31 73Z",
}

export const MiniZona = memo(function MiniZona({
  grupo,
  alto = 57,
}: {
  grupo: GrupoMuscular
  alto?: number
}): React.JSX.Element {
  const { tema } = useTema()
  return (
    <View aria-hidden>
      <Svg width={Math.round(alto * 0.51)} height={alto} viewBox="0 0 44 92">
        <Path d={CUERPO} fill={tema.textoTenue} opacity={0.45} />
        <Path d={ZONA[grupo]} fill={tema.acento} stroke={tema.acento} strokeWidth={0.75} />
      </Svg>
    </View>
  )
})
