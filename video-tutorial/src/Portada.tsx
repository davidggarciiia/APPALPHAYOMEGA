import { AbsoluteFill } from "remotion"

import { marca, RAYO } from "./marca"
import { Movil } from "./Movil"
import { Logo } from "./piezas"
import { Rotulo } from "./textos"
import type { Datos } from "./Tutorial"

export const Portada: React.FC<Datos> = ({ tomas }) => {
  if (!tomas["c-hoy"]) return null
  const fijo = (id: string) => ({ id, de: 0, anclas: [[0, 0], [9, 0]] as [number, number][], llega: undefined, toques: [], primera: false })
  return (
    <AbsoluteFill style={{ background: marca.negro }}>
      <AbsoluteFill style={{ background: marca.oro, clipPath: "polygon(1360px 0, 1920px 0, 1920px 1080px, 1090px 1080px, 1230px 560px, 1080px 560px)" }}>
        <svg viewBox="0 0 1018 1018" style={{ position: "absolute", width: 1900, height: 1900, left: 640, top: -420 }}><polygon points={RAYO} fill={marca.oroMedio} opacity={0.55} /></svg>
      </AbsoluteFill>
      <Movil cx={1660} cy={600} z={1.02} y={400} tramo={fijo("e-panel")} t={0} tomas={tomas} />
      <Movil cx={1300} cy={560} z={1.12} y={400} tramo={fijo("c-hoy")} t={0} tomas={tomas} />
      <Logo alto={170} x={76} y={84} />
      <Rotulo t={99} de={0} a={999} lineas={["Así", "funciona", "tu app"]} px={190} oro={2} x={106} y={318} />
      <div style={{ position: "absolute", left: 112, top: 930, fontFamily: marca.cuerpo, fontWeight: 700, fontSize: 46, color: marca.texto }}>Tutorial completo, paso a paso</div>
    </AbsoluteFill>
  )
}
