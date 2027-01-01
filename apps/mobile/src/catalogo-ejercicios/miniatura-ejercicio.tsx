import type { GrupoMuscular } from "@alpha-omega/shared"
import { memo } from "react"
import { StyleSheet, View } from "react-native"
import Svg, { Path } from "react-native-svg"
import { Icono } from "../componentes/iconos"
import { imagenDeEjercicio } from "../entrenamiento/sesion/imagenes-ejercicio"
import { crearEstilos, useTema } from "../tema"
import { materialDelEjercicio, type Material } from "./material-ejercicio"
import { ImagenDeEjercicio } from "./imagen-ejercicio"
import { MiniZona } from "./mini-zona"

/** Trazos propios. Un pictograma no representa la ejecución de una variante parecida. */
const TRAZO: Record<Material, string> = {
  Barra: "M3 24H45M7 16h4v16H7zM11 12h5v24h-5zM32 12h5v24h-5zM37 16h4v16h-4z",
  Mancuernas:
    "M6 17l11-11 4 4-11 11zM27 38l11-11 4 4-11 11zM10 12l-3-3 2-2 3 3M36 38l3 3 2-2-3-3M14 18l16 16M18 14l16 16M29 9l10 10M32 6l10 10M6 32l10 10M9 29l10 10",
  Kettlebell:
    "M16 20C9 10 16 6 24 6s15 4 8 14M20 17c-3-5-1-6 4-6s7 1 4 6M16 41c-14-11-6-24 8-24s22 13 8 24zM16 29q1-5 6-6",
  Polea:
    "M15 5h18M25 5v4M17 16a7 7 0 1 0 14 0 7 7 0 1 0-14 0M23 16h2M17 16v14M31 16v14M18 30H8v5h10zM8 39h10M25 39l6-9 7 9z",
  Máquina:
    "M5 41h38M9 40V7h7v34M10 14h5M10 20h5M10 26h5M10 32h5M16 9h15l8 12-5 3M22 18l3 13h11v4H23l-4-16zM29 35v6",
  Multipower:
    "M6 41h10M32 41h10M11 41V7h26v34M6 19h36M15 12h4v14h-4zM29 12h4v14h-4zM11 31h4M33 31h4",
  Banda: "M6 14c0-7 36-7 36 0s-36 7-36 0zM6 14v18c0 8 36 8 36 0V14M6 29c0-6 36-6 36 0",
  Balón: "M6 24a18 18 0 1 0 36 0 18 18 0 1 0-36 0M10 13q17 8 28 0M6 23q18 9 36 0M9 34q15 6 30 0",
  Disco:
    "M6 24a18 18 0 1 0 36 0 18 18 0 1 0-36 0M20 24a4 4 0 1 0 8 0 4 4 0 1 0-8 0M17 14q7-5 14 0M17 34q7 5 14 0",
  Banco: "M6 12l3-4 20 16-3 4zM29 25h13v5H29zM11 17v21M37 30v8M6 39h10M32 39h10M11 37l14-10",
  Suspensión: "M18 6h12M24 6L12 31M24 6l12 25M7 40l5-9 5 9zM31 40l5-9 5 9z",
}

export function IconoMaterial({
  material,
  color,
  tamano = 32,
}: {
  material: Material
  color: string
  tamano?: number
}): React.JSX.Element {
  return (
    <Svg viewBox="0 0 48 48" width={tamano} height={tamano}>
      <Path
        d={TRAZO[material]}
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

/** Reutilizable en catálogo, constructor, progreso y selector de sesión. Sin peticiones a la API. */
export const MiniaturaEjercicio = memo(function MiniaturaEjercicio({
  nombre,
  grupo,
  compacta = false,
}: {
  nombre: string
  grupo?: GrupoMuscular
  compacta?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const imagenes = imagenDeEjercicio(nombre, true)
  const material = materialDelEjercicio(nombre)
  const pictograma = material ? (
    <IconoMaterial material={material} color={tema.acento} tamano={compacta ? 28 : 34} />
  ) : grupo ? (
    <MiniZona grupo={grupo} alto={compacta ? 39 : 48} />
  ) : (
    <View style={s.ficha} testID="miniatura-instrucciones">
      <Icono nombre="ejercicios" color={tema.acento} tamano={compacta ? 25 : 31} />
    </View>
  )
  return (
    <View aria-hidden pointerEvents="none" style={[s.fondo, compacta && s.compacta]}>
      {imagenes ? <ImagenDeEjercicio imagenes={imagenes} respaldo={pictograma} /> : pictograma}
    </View>
  )
})

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    fondo: {
      width: 56,
      height: 56,
      backgroundColor: tema.superficie,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      borderRadius: 12,
    },
    compacta: { width: 44, height: 44, borderRadius: 10 },
    ficha: {
      ...StyleSheet.absoluteFill,
      backgroundColor: tema.acentoSuave,
      alignItems: "center",
      justifyContent: "center",
    },
  }),
)
