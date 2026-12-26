import { GRUPOS_MUSCULARES, type GrupoMuscular } from "@alpha-omega/shared"
import { memo } from "react"
import Svg, { Path } from "react-native-svg"
import { marca } from "../tema"
import { dorso, frente } from "./trazados-musculares"

const POSTERIOR = new Set<GrupoMuscular>([
  "espalda",
  "triceps",
  "gluteos",
  "isquiotibiales",
  "gemelos",
])

/** Solo en la cabecera activa. Las listas usan la silueta ligera de MiniZona. */
export const ZonaDestacada = memo(function ZonaDestacada({
  grupo,
}: {
  grupo: GrupoMuscular
}): React.JSX.Element {
  const posterior = POSTERIOR.has(grupo)
  const trazados = posterior ? dorso : frente
  return (
    <Svg width="100%" height="100%" viewBox={posterior ? "724 0 724 1448" : "0 0 724 1448"}>
      <Path d={trazados.base} fill="#444448" />
      {GRUPOS_MUSCULARES.map((zona) => {
        const d = trazados[zona]
        if (!d) return null
        return <Path key={zona} d={d} fill={zona === grupo ? marca.luz : "#85868B"} />
      })}
    </Svg>
  )
})
