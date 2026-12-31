import { useMemo } from "react"
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion"

import { AIRE, LADO, PLANOS } from "./escenas"
import { curva, marca, mezcla, paso, RAYO } from "./marca"
import { archivo, Movil } from "./Movil"
import { Apertura, Charla, Cierre, Codigo, Pega } from "./piezas"
import { camaraEn, compila, escenaEn, focoEn, tramoEn, type Pista, type Tomas } from "./pista"
import { Portadilla } from "./Portadilla"
import { Sonido } from "./Sonido"
import { Pasos, Rotulo, Subtitulos } from "./textos"
import { cuando, linea, type Linea, type Voz } from "./tiempo"

export type Datos = { voz: Voz | null; tomas: Tomas }

/** Centro del móvil y columna de texto según el lado. */
const SITIO = { d: { cx: 1452, x: 112 }, i: { cx: 468, x: 952 } } as const
const ANCHO_TEXTO = 860
/** Cuadros que tarda un móvil en dejar paso a otro. */
const RELEVO = 22

const Fondo: React.FC<{ t: number; cx: number; luz: number }> = ({ t, cx, luz }) => (
  <AbsoluteFill style={{ background: marca.negro }}>
    <AbsoluteFill style={{ background: `radial-gradient(circle 900px at ${cx}px 560px, rgba(211,174,80,${0.2 * luz}), rgba(188,142,41,${0.08 * luz}) 48%, transparent 76%)` }} />
    <svg viewBox="0 0 1018 1018" style={{ position: "absolute", width: 2100, height: 2100, left: cx - 1050 - (t % 6000) * 0.05, top: -520 }}>
      <polygon points={RAYO} fill="rgba(240,210,125,.022)" stroke={marca.oro} strokeOpacity={0.12} strokeWidth={0.9} />
    </svg>
  </AbsoluteFill>
)

const Moviles: React.FC<{ t: number; l: Linea; p: Pista; tomas: Tomas }> = ({ t, l, p, tomas }) => {
  const i = p.tramos.findLastIndex((s) => s.de <= t)
  const tramo = p.tramos[i]
  if (!tramo) return null
  const previo = p.tramos[i - 1], k = t - tramo.de, e = escenaEn(l, t)
  const cx = SITIO[LADO[e.cap] ?? "d"].cx
  const visible = tramo.id !== null, releva = tramo.llega === "cambio" || !visible
  const cam = camaraEn(p, t), piezas = []
  if (releva && previo?.id && !tramo.primera && k < RELEVO) {
    const ida = paso(k, 0, 13, curva.sale), c = camaraEn(p, tramo.de - 1), suyo = SITIO[LADO[escenaEn(l, tramo.de - 1).cap] ?? "d"].cx
    piezas.push(<Movil key="ida" cx={suyo} z={c.z} y={c.y} dy={-ida * 1300} giro={ida * 10} tramo={previo} t={t} tomas={tomas} />)
  }
  if (visible) {
    const llega = tramo.llega === "cambio" ? paso(k, tramo.primera ? 2 : 7, tramo.primera ? 28 : RELEVO + 8) : 1
    const foco = focoEn(p.focos, t)
    const funde = tramo.llega && tramo.llega !== "cambio" && previo?.id ? { tramo: previo, mezcla: paso(k, 0, tramo.llega === "funde" ? 8 : 14, curva.va) } : undefined
    piezas.push(<Movil key="aqui" cx={cx} z={cam.z} y={cam.y} dy={(1 - llega) * 1150} giro={(1 - llega) * -12} tramo={tramo} previo={funde} t={t} tomas={tomas} focos={foco ? [foco] : []} />)
  }
  return <>{piezas}</>
}

/** Alto de un titular: las líneas se apoyan siempre a la misma altura, encima del subtítulo. */
const alto = (r: { lineas: string[]; px?: number }): number => { const px = r.px ?? 132; return px * (1.24 + (r.lineas.length - 1) * 0.97) }

/** Trozo real de otra pantalla que sale al frente, en la columna de texto. */
const Recorte: React.FC<{ t: number; de: number; a: number; tomas: Tomas; r: NonNullable<(typeof PLANOS)[string]["recortes"]>[number]; x: number }> = ({ t, de, a, tomas, r, x }) => {
  if (t < de || t > a + 8) return null
  const llega = paso(t, de, de + 18), sale = paso(t, a, a + 8, curva.sale), [cx, cy, w, h] = r.caja, z = r.aumento, d = tomas[r.toma]!
  return (
    <div style={{ position: "absolute", left: x, top: 190, width: w * z, height: h * z, borderRadius: 16 * z, overflow: "hidden", opacity: llega * (1 - sale), translate: `${(1 - llega) * 180}px 0`, boxShadow: `0 0 0 3px ${marca.oro}, 0 40px 90px rgba(0,0,0,.6)` }}>
      <Img src={archivo(r.toma, d.mapa[r.cuadro]!)} style={{ position: "absolute", left: -cx * z, top: -cy * z, width: 390 * z, height: d.alto * z }} />
    </div>
  )
}

const Cabecera: React.FC<{ t: number; l: Linea; p: Pista }> = ({ t, l, p }) => {
  // Cambia mientras la hoja dorada la tapa.
  const cap = l.capitulos.findLast((c) => c.de + (c.n ? 16 : 0) <= t)!, x = SITIO[LADO[cap.id] ?? "d"].x, tramo = tramoEn(p.tramos, t)
  const con = p.tramos.findLast((s) => s.de <= t && s.quien)
  if (!cap.n) return null
  const cambio = con ? paso(t, con.de + 6, con.de + 20) : 0
  return (
    <div style={{ position: "absolute", left: x, top: 92, width: ANCHO_TEXTO, display: "flex", alignItems: "baseline", gap: 20, fontFamily: marca.cuerpo, fontSize: 34, whiteSpace: "nowrap" }}>
      <span style={{ fontWeight: 700, color: marca.oro }}>{cap.n}</span>
      <span style={{ fontWeight: 700, color: marca.texto }}>{cap.titulo}</span>
      {tramo?.id && con && con.de >= cap.de ? <span style={{ fontWeight: 600, color: marca.gris, opacity: cambio, borderLeft: `2px solid ${marca.oroSombra}`, paddingLeft: 20 }}>{con.quien}</span> : null}
    </div>
  )
}

/** Línea fina con los seis capítulos: cuánto va y cuánto queda. */
const Avance: React.FC<{ t: number; l: Linea; x: number }> = ({ t, l, x: izquierda }) => {
  const caps = l.capitulos.filter((c) => c.n), ini = caps[0]!, fin = caps[caps.length - 1]!
  const o = paso(t, ini.de + 40, ini.de + 56) * (1 - paso(t, fin.a - 6, fin.a + 6)), hueco = 12, ancho = ANCHO_TEXTO, util = ancho - hueco * (caps.length - 1), total = fin.a - ini.de
  let x = izquierda
  return (
    <div style={{ opacity: o }}>
      {caps.map((c) => {
        const w = ((c.a - c.de) / total) * util, izq = x
        x += w + hueco
        return (
          <div key={c.id} style={{ position: "absolute", left: izq, top: 982, width: w, height: 5, borderRadius: 3, background: "#2B2C2E", overflow: "hidden" }}>
            <div style={{ width: `${paso(t, c.de, c.a, (u) => u) * 100}%`, height: "100%", background: marca.oro }} />
          </div>
        )
      })}
    </div>
  )
}

export const Tutorial: React.FC<Datos & { mudo?: boolean }> = ({ voz, tomas, mudo }) => {
  const t = useCurrentFrame()
  const l = useMemo(() => (voz ? linea(voz, AIRE) : null), [voz])
  const p = useMemo(() => (l ? compila(l, tomas) : null), [l, tomas])
  if (!voz || !l || !p) return null
  const e = escenaEn(l, t), i = l.escenas.indexOf(e), siguiente = l.escenas[i + 1]
  // En el cambio de capítulo lo anterior aguanta quieto hasta que la hoja dorada lo tapa.
  const carta = (id: string | undefined) => !!l.capitulos.find((c) => c.id === id)?.n
  const tapada = siguiente && siguiente.cap !== e.cap && carta(siguiente.cap)
  const { cx, x } = SITIO[LADO[e.cap] ?? "d"], plano = PLANOS[e.id]!
  const comun = { t, e, cx, tomas }
  const caps = l.capitulos.map((c) => paso(t, c.de + 12, c.de + 40, curva.va))
  return (
    <AbsoluteFill style={{ background: marca.negro }}>
      <Fondo t={t} cx={cx} luz={mezcla(0.4, 1, caps[1] ?? 1)} />
      {plano.pieza === "apertura" ? <Apertura {...comun} /> : null}
      <Moviles t={t} l={l} p={p} tomas={tomas} />
      {plano.pieza === "qr" ? <Codigo {...comun} /> : null}
      {plano.pieza === "pega" ? <Pega {...comun} /> : null}
      {plano.pieza === "charla" ? <Charla {...comun} /> : null}
      {plano.pieza === "cierre" ? <Cierre {...comun} credito={voz.credito} fin={l.total} /> : null}
      <Cabecera t={t} l={l} p={p} />
      {l.escenas.filter((s) => t >= s.de - 2 && t < s.a + 70).flatMap((s) => {
        const pl = PLANOS[s.id]!, sx = SITIO[LADO[s.cap] ?? "d"].x, luego = l.escenas[l.escenas.indexOf(s) + 1]?.cap, ult = s.cap !== luego && carta(luego), a = ult ? s.a + 40 : s.a - 4
        if (s.cap !== e.cap && carta(e.cap)) return []
        return [
          ...pl.titulos.map((r, k) => {
            const de = r.en === undefined ? s.de + (i === 0 || l.escenas[l.escenas.indexOf(s) - 1]?.cap !== s.cap ? 4 : 2) : cuando(s, r.en), sig = pl.titulos[k + 1]
            return <Rotulo key={s.id + k} t={t} de={de} a={sig?.en !== undefined ? cuando(s, sig.en) - 6 : a} lineas={r.lineas} px={r.px} oro={r.oro} x={sx} y={pl.pasos ? 236 : 706 - alto(r)} />
          }),
          pl.pasos ? <Pasos key={s.id + "pasos"} t={t} de={s.de} a={a} pasos={pl.pasos.map((q) => ({ t0: cuando(s, q.en), texto: q.t }))} x={sx} y={436} /> : null,
          ...(pl.recortes ?? []).map((r, k) => <Recorte key={s.id + "r" + k} t={t} de={cuando(s, r.en)} a={cuando(s, r.a)} tomas={tomas} r={r} x={sx} />),
        ]
      })}
      {!tapada || t < e.a ? <Subtitulos t={t} escena={e} x={x} ancho={ANCHO_TEXTO} y={784} /> : null}
      <Avance t={t} l={l} x={x} />
      {l.capitulos.filter((c) => c.n).map((c) => <Portadilla key={c.id} t={t - c.de} n={c.n} titulo={c.titulo} />)}
      <Img src={staticFile("marca/grano.png")} style={{ display: "none" }} />
      <AbsoluteFill style={{ backgroundImage: `url(${staticFile("marca/grano.png")})`, opacity: 0.07, mixBlendMode: "overlay" }} />
      {mudo ? null : <Sonido l={l} p={p} />}
    </AbsoluteFill>
  )
}

