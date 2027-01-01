import { memo, useId } from "react"
import { Image, StyleSheet, View } from "react-native"
import Svg, { Defs, LinearGradient, Path, Rect, Stop, G } from "react-native-svg"
import emblema from "../../assets/emblema.webp"
import { crearEstilos, marca, useTema } from "../tema"

/** Una sola superficie de color, con las luces y sombras del anillo del vídeo. */
export const OroDeMarca = memo(function OroDeMarca() {
  const id = useId()
  return (
    <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="45%" x2="100%" y2="55%">
            <Stop offset="0%" stopColor={marca.sombra} />
            <Stop offset="26%" stopColor={marca.luz} />
            <Stop offset="36%" stopColor={marca.reflejo} />
            <Stop offset="48%" stopColor={marca.luz} />
            <Stop offset="84%" stopColor={marca.oro} />
            <Stop offset="100%" stopColor={marca.sombra} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  )
})

/** El rayo diagonal conserva los dos quiebros del monograma. */
export const LuzDeMarca = memo(function LuzDeMarca({ foto = false }: { foto?: boolean }) {
  const id = useId()
  const s = useEstilos()
  const { claro } = useTema()
  const luz = claro && !foto ? marca.sombra : marca.reflejo
  return (
    <View pointerEvents="none" aria-hidden style={[s.luz, foto && s.foto]}>
      <Svg
        height="100%"
        width="100%"
        viewBox="0 0 360 200"
        preserveAspectRatio={foto ? "none" : "xMaxYMid slice"}
      >
        <Defs>
          {foto && (
            <LinearGradient id={id + "-sombra"} x1="35%" y1="100%" x2="60%" y2="0%">
              <Stop offset="0%" stopColor="#030405" stopOpacity={0.78} />
              <Stop offset="57%" stopColor="#030405" stopOpacity={0.36} />
              <Stop offset="89%" stopColor="#030405" stopOpacity={0.02} />
            </LinearGradient>
          )}
          <LinearGradient id={id} x1="0%" y1="100%" x2="95%" y2="0%">
            <Stop offset="0%" stopColor={marca.sombra} stopOpacity={0} />
            <Stop offset="64%" stopColor={marca.oro} stopOpacity={foto ? 0.18 : 0.06} />
            <Stop offset="100%" stopColor={luz} stopOpacity={foto ? 0.32 : 0.12} />
          </LinearGradient>
        </Defs>
        {foto && <Rect x="0" y="0" width="360" height="200" fill={`url(#${id}-sombra)`} />}
        <G transform={foto ? "translate(88 0)" : undefined}>
          <Path
            d="M296 -24 221 66H260L197 148H230L169 230 265 133H233L297 52H258L316 -24Z"
            fill={`url(#${id})`}
          />
          <Path
            d="M296 -24 221 66H260L197 148H230L169 230"
            fill="none"
            stroke={luz}
            strokeOpacity={foto ? 0.55 : 0.22}
            strokeWidth={0.85}
          />
          <Path
            d="M315 -20 246 58H281L215 142H249L173 226H380V-20Z"
            fill={`url(#${id})`}
            opacity={0.36}
          />
        </G>
      </Svg>
      {!foto && <Image source={emblema} resizeMode="contain" accessible={false} style={s.sello} />}
    </View>
  )
})

const useEstilos = crearEstilos(({ claro }) =>
  StyleSheet.create({
    foto: { borderRadius: 16 },
    luz: { ...StyleSheet.absoluteFill, overflow: "hidden", borderRadius: 20 },
    sello: {
      position: "absolute",
      right: -10,
      width: 116,
      height: 172,
      top: -24,
      opacity: claro ? 0.16 : 0.11,
      tintColor: claro ? marca.sombra : marca.luz,
    },
  }),
)
