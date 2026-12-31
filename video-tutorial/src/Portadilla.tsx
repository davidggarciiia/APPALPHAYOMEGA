import { AbsoluteFill } from "remotion"

import { curva, marca, mezcla, paso, RAYO } from "./marca"
import { CARTA } from "./tiempo"

/** Canto con el quiebro del rayo, a `x` del borde izquierdo. */
const canto = (x: number): [number, number][] => [[x + 210, 0], [x + 40, 560], [x + 190, 560], [x - 60, 1080]]
const px = (p: [number, number][]): string => p.map(([x, y]) => `${x}px ${y}px`).join(", ")

/** Portadilla de capítulo: una hoja dorada que cruza la pantalla con el canto del rayo. */
export const Portadilla: React.FC<{ t: number; n: string; titulo: string }> = ({ t, n, titulo }) => {
  if (t < 0 || t > CARTA) return null
  const tapa = paso(t, 0, 13, curva.va), abre = paso(t, CARTA - 14, CARTA, curva.va)
  const delante = mezcla(-320, 2060, tapa), detras = mezcla(-320, 2060, abre)
  const entra = paso(t, 7, 26), sale = paso(t, CARTA - 17, CARTA - 5, curva.sale)
  const palabras = titulo.split(", ")
  const lineas = palabras.length > 1 ? [palabras[0] + ",", palabras[1]!] : titulo.split(" ").length > 1 ? [titulo.split(" ")[0]!, titulo.split(" ").slice(1).join(" ")] : [titulo]
  return (
    <AbsoluteFill style={{ background: marca.oro, clipPath: `polygon(${px(canto(detras))}, ${px([...canto(delante)].reverse())})` }}>
      <svg viewBox="0 0 1018 1018" style={{ position: "absolute", width: 2100, height: 2100, left: 420 + t * 1.6, top: -560 }}>
        <polygon points={RAYO} fill={marca.oroMedio} opacity={0.5} />
      </svg>
      <div style={{ position: "absolute", left: 112, right: 112, top: 84, borderTop: `4px solid ${marca.negro}`, paddingTop: 22, display: "flex", justifyContent: "space-between", fontFamily: marca.cuerpo, fontWeight: 700, fontSize: 34, color: marca.negro, opacity: entra }}>
        <span>Alpha & Omega Training</span>
        <span>{n} de 6</span>
      </div>
      <div style={{ position: "absolute", left: 104, bottom: 96, fontFamily: marca.titulo, fontWeight: 900, textTransform: "uppercase", color: marca.negro }}>
        {lineas.map((l, i) => (
          <div key={l} style={{ overflow: "hidden", height: 230 * 1.2, marginTop: i ? -230 * 0.25 : 0 }}>
            <div style={{ fontSize: 230, lineHeight: 1.2, letterSpacing: "-.015em", whiteSpace: "nowrap", translate: `${sale * 160}px ${(1 - paso(t, 8 + i * 3, 27 + i * 3)) * 104}%` }}>{l}</div>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", right: 100, top: 130, fontFamily: marca.titulo, fontWeight: 900, fontSize: 560, lineHeight: 1, letterSpacing: "-.03em", color: marca.negro, opacity: entra, translate: `${(1 - entra) * 140 + sale * 220}px 0` }}>{n}</div>
    </AbsoluteFill>
  )
}
