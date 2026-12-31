import { type CSSProperties, useMemo } from "react"

import { curva, marca, paso } from "./marca"
import type { Escena, Palabra } from "./tiempo"

const ORO: CSSProperties = { backgroundImage: marca.degradado, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }

/** Titular de dos renglones que suben desde detrás de una línea. */
export const Rotulo: React.FC<{ t: number; de: number; a: number; lineas: string[]; px?: number; oro?: number; x: number; y: number; tinta?: string }> = ({ t, de, a, lineas, px = 132, oro, x, y, tinta = marca.marfil }) => {
  if (t < de || t > a + 10) return null
  return (
    <div style={{ position: "absolute", left: x, top: y, fontFamily: marca.titulo, fontWeight: 900, textTransform: "uppercase" }}>
      {lineas.map((l, i) => {
        const entra = paso(t, de + i * 4, de + i * 4 + 20), sale = paso(t, a - 2 + i * 2, a + 7 + i * 2, curva.sale)
        // La caja es más alta que la letra: las tildes de las mayúsculas no se cortan.
        return (
          <div key={l} style={{ overflow: "hidden", height: px * 1.24, marginTop: i ? -px * 0.27 : 0, paddingRight: 12 }}>
            <div style={{ fontSize: px, lineHeight: 1.24, letterSpacing: "-.01em", whiteSpace: "nowrap", width: "max-content", paddingRight: 8, translate: `0 ${(1 - entra) * 104 - sale * 104}%`, ...(i === oro ? ORO : { color: tinta }) }}>{l}</div>
          </div>
        )
      })}
    </div>
  )
}

type Grupo = { de: number; a: number; palabras: Palabra[] }
const largo = (p: Palabra[]): number => p.reduce((s, x) => s + x.v.length + 1, 0)
const MAX = 66

/** Reparte la frase en subtítulos de hasta dos renglones, cortando donde respira la voz. */
export function agrupa(e: Escena): Grupo[] {
  const clausulas: Palabra[][] = [[]]
  for (const p of e.palabras) {
    clausulas[clausulas.length - 1]!.push(p)
    if (/[.,:;?!]$/.test(p.v)) clausulas.push([])
  }
  const partes = clausulas.filter((c) => c.length).flatMap((c) => {
    if (largo(c) <= MAX) return [c]
    const m = Math.ceil(c.length / 2)
    return [c.slice(0, m), c.slice(m)]
  })
  const grupos: Palabra[][] = []
  for (const c of partes) {
    const g = grupos[grupos.length - 1], fin = g?.[g.length - 1]?.v ?? "."
    const cierra = /[.?!:]$/.test(fin)
    if (g && largo(g) + largo(c) <= MAX && (!cierra || largo(g) < 14 || largo(c) < 14)) g.push(...c)
    else grupos.push([...c])
  }
  return grupos.map((g, i) => ({ palabras: g, de: g[0]!.de - 3, a: grupos[i + 1] ? grupos[i + 1]![0]!.de - 3 : g[g.length - 1]!.a + 16 }))
}

/** Subtítulo que se enciende palabra a palabra con la voz. */
export const Subtitulos: React.FC<{ t: number; escena: Escena; x: number; ancho: number; y: number }> = ({ t, escena, x, ancho, y }) => {
  const grupos = useMemo(() => agrupa(escena), [escena])
  const g = grupos.find((k) => t >= k.de && t < k.a)
  if (!g) return null
  const entra = paso(t, g.de, g.de + 7), sale = paso(t, g.a - 4, g.a, curva.va)
  return (
    <div style={{ position: "absolute", left: x, top: y, width: ancho, fontFamily: marca.cuerpo, fontWeight: 600, fontSize: 44, lineHeight: 1.32, color: marca.texto, opacity: entra * (1 - sale), translate: `0 ${(1 - entra) * 12}px`, textWrap: "balance" }}>
      {g.palabras.map((p, i) => <span key={i} style={{ opacity: 0.36 + 0.64 * paso(t, p.de - 2, p.de + 4) }}>{p.v + (p.v.length < 3 ? "\u00a0" : " ")}</span>)}
    </div>
  )
}

/** Pasos numerados que se encienden a su tiempo. */
export const Pasos: React.FC<{ t: number; de: number; a: number; pasos: { t0: number; texto: string }[]; x: number; y: number }> = ({ t, de, a, pasos, x, y }) => {
  if (t < de || t > a + 8) return null
  const activo = pasos.reduce((s, p, i) => (t >= p.t0 ? i : s), -1), sale = paso(t, a - 2, a + 7, curva.sale)
  return (
    <div style={{ position: "absolute", left: x, top: y, fontFamily: marca.cuerpo, opacity: 1 - sale }}>
      {pasos.map((p, i) => {
        const entra = paso(t, de + 8 + i * 4, de + 26 + i * 4), luz = paso(t, p.t0 - 3, p.t0 + 6), pasado = i < activo ? 0.62 : 1
        return (
          <div key={p.texto} style={{ display: "flex", alignItems: "center", gap: 26, height: 92, opacity: entra * (0.36 + 0.64 * luz) * pasado, translate: `${(1 - entra) * -30}px 0` }}>
            <div style={{ width: 58, height: 58, borderRadius: 29, display: "grid", placeItems: "center", fontFamily: marca.titulo, fontWeight: 900, fontSize: 36, color: luz > 0.5 ? marca.negro : marca.oro, background: `rgba(240,210,125,${luz})`, boxShadow: `inset 0 0 0 2.5px ${marca.oro}` }}>{i + 1}</div>
            <div style={{ fontWeight: 700, fontSize: 46, color: marca.texto }}>{p.texto}</div>
          </div>
        )
      })}
    </div>
  )
}
