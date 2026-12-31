import { AbsoluteFill, Img, staticFile } from "remotion"

import { curva, marca, mezcla, paso, RAYO } from "./marca"
import { Movil } from "./Movil"
import type { Tomas, Tramo } from "./pista"
import { QR } from "./qr"
import { Rotulo } from "./textos"
import type { Escena } from "./tiempo"

export const DIRECCION = "alphayomega.expo.app/descargar"
type Pieza = { t: number; e: Escena; cx: number; tomas: Tomas }

/** Logotipo oficial sobre negro: no se redibuja ni se le pone nada encima. */
export const Logo: React.FC<{ alto: number; x: number; y: number; opaco?: number }> = ({ alto, x, y, opaco = 1 }) => (
  <Img src={staticFile("marca/logo.svg")} style={{ position: "absolute", left: x, top: y, height: alto, width: (alto * 108.132) / 43.824, opacity: opaco }} />
)

export const TarjetaQr: React.FC<{ lado: number; cx: number; cy: number; escala?: number; opaco?: number }> = ({ lado, cx, cy, escala = 1, opaco = 1 }) => (
  <div style={{ position: "absolute", left: cx - lado / 2, top: cy - lado / 2, width: lado, height: lado, borderRadius: lado * 0.06, background: marca.marfil, scale: String(escala), opacity: opaco, padding: lado * 0.1, boxSizing: "border-box" }}>
    <svg viewBox={`0 0 ${QR.lado} ${QR.lado}`} shapeRendering="crispEdges" style={{ width: "100%", height: "100%", display: "block" }}><path d={QR.trazo} fill={marca.negro} /></svg>
  </div>
)

const tramoFijo = (id: string, quien?: string): Tramo => ({ id, de: 0, anclas: [[0, 0], [1e6, 0]], llega: undefined, quien, toques: [], primera: false })
const TRES = [
  { marca: "cliente", id: "c-hoy", rotulo: "Tu cliente" },
  { marca: "ves", id: "e-panel", rotulo: "Tú" },
  { marca: "nutri", id: "n-lista", rotulo: "Tu nutricionista" },
]

/** Apertura: el rayo cae, queda el logotipo y llegan los tres móviles con su nombre. */
export const Apertura: React.FC<Pieza> = ({ t, e, tomas }) => {
  const f = t - e.de
  const cae = paso(f, 2, 10, curva.sale), apaga = paso(f, 11, 20, curva.va), logo = paso(f, 14, 32), sube = paso(f, 42, 66, curva.va)
  const alto = mezcla(330, 118, sube)
  return (
    <AbsoluteFill>
      <svg viewBox="0 0 1018 1018" style={{ position: "absolute", width: 1500, height: 1500, left: 210, top: -190, opacity: 1 - apaga, clipPath: `inset(0 0 ${100 - cae * 100}% 0)` }}>
        <polygon points={RAYO} fill={marca.oro} />
      </svg>
      <Logo alto={alto} x={mezcla(960 - (330 * 108.132) / 43.824 / 2, 88, sube)} y={mezcla(375, 76, sube)} opaco={logo} />
      <Rotulo t={t} de={e.de + 52} a={e.a + 14} lineas={["Así funciona", "tu app"]} px={124} oro={1} x={112} y={432} />
      {TRES.map((m, i) => {
        const t0 = e.marcas[m.marca]! - 10, llega = paso(t, t0, t0 + 26), cx = 1082 + i * 304
        if (t < t0) return null
        return (
          <div key={m.id}>
            <Movil cx={cx} cy={600} z={0.72} y={400} dy={(1 - llega) * 760} giro={(1 - llega) * -14} tramo={tramoFijo(m.id)} t={t} tomas={tomas} />
            <div style={{ position: "absolute", left: cx - 152, width: 304, top: 178, textAlign: "center", fontFamily: marca.cuerpo, fontWeight: 700, fontSize: 34, color: marca.oro, opacity: paso(t, t0 + 8, t0 + 24) }}>{m.rotulo}</div>
          </div>
        )
      })}
    </AbsoluteFill>
  )
}

/** El código de la web de descarga, con el encuadre de la cámara y la dirección debajo. */
export const Codigo: React.FC<Pieza> = ({ t, e, cx }) => {
  const llega = paso(t, e.de, e.de + 24), enfoca = paso(t, e.marcas.qr! - 6, e.marcas.qr! + 16), web = paso(t, e.marcas.web! - 4, e.marcas.web! + 14), sale = paso(t, e.a - 12, e.a, curva.sale)
  const l = mezcla(780, 660, enfoca), cy = 440
  return (
    <AbsoluteFill style={{ opacity: 1 - sale, translate: `0 ${-sale * 120}px` }}>
      <TarjetaQr lado={540} cx={cx} cy={cy + (1 - llega) * 260} escala={0.9 + 0.1 * llega} />
      <svg style={{ position: "absolute", left: cx - l / 2, top: cy - l / 2, opacity: enfoca }} width={l} height={l} viewBox="0 0 100 100">
        {[0, 90, 180, 270].map((a) => <path key={a} d="M1 15V5.500A4.500 4.500 0 0 1 5.500 1H15" transform={`rotate(${a} 50 50)`} fill="none" stroke={marca.oro} strokeWidth="1.100" strokeLinecap="round" />)}
      </svg>
      <div style={{ position: "absolute", left: cx - 410, width: 820, top: 826, textAlign: "center", fontFamily: marca.cuerpo, fontWeight: 700, fontSize: 44, letterSpacing: "-.01em", color: marca.oro, opacity: web, translate: `0 ${(1 - web) * 26}px` }}>{DIRECCION}</div>
    </AbsoluteFill>
  )
}

const DIR_IA = "https://alphayomega-api.onrender.com/mcp"
/** Pegar la dirección en Claude: un campo dibujado por nosotros, sin copiar la pantalla de nadie. */
export const Pega: React.FC<Pieza> = ({ t, e, cx }) => {
  const fin = e.marcas.entra! - 14
  if (t > fin + 12) return null
  const llega = paso(t, e.de + 13, e.de + 30), pega = paso(t, e.marcas.pega! + 8, e.marcas.pega! + 26, curva.va), hecho = paso(t, e.marcas.pega! + 24, e.marcas.pega! + 33), sale = paso(t, fin - 8, fin + 6, curva.sale)
  return (
    <AbsoluteFill style={{ opacity: llega * (1 - sale), translate: `0 ${(1 - llega) * 90 - sale * 120}px`, fontFamily: marca.cuerpo }}>
      <div style={{ position: "absolute", left: cx - 400, top: 330, width: 800, height: 430, borderRadius: 34, background: marca.tarjeta, boxShadow: `inset 0 0 0 2px ${marca.borde}` }}>
        <div style={{ position: "absolute", left: 44, top: 38, fontWeight: 700, fontSize: 46, color: marca.texto }}>En Claude</div>
        <div style={{ position: "absolute", left: 44, top: 118, fontWeight: 600, fontSize: 34, color: marca.gris }}>La dirección que has copiado</div>
        <div style={{ position: "absolute", left: 40, right: 40, top: 178, height: 96, borderRadius: 20, background: marca.negro, boxShadow: `inset 0 0 0 ${2 + hecho}px ${hecho > 0.5 ? marca.oro : marca.borde}` }} />
        <div style={{ position: "absolute", left: 40, right: 40, top: 304, height: 86, borderRadius: 43, background: marca.oro, opacity: 0.35 + 0.65 * hecho, display: "grid", placeItems: "center", fontWeight: 700, fontSize: 38, color: marca.negro }}>Conectar</div>
      </div>
      <div style={{ position: "absolute", left: cx - 338, top: mezcla(196, 534, pega), height: 44, fontWeight: 700, fontSize: 32, lineHeight: "44px", whiteSpace: "nowrap", color: marca.texto }}>
        <div style={{ position: "absolute", inset: "-20px -26px", borderRadius: 20, background: "#2F281A", boxShadow: `inset 0 0 0 2px ${marca.oroMedio}`, opacity: 1 - hecho }} />
        <span style={{ position: "relative" }}>{DIR_IA}</span>
      </div>
    </AbsoluteFill>
  )
}

const Burbuja: React.FC<{ t: number; de: number; mia?: boolean; children: React.ReactNode }> = ({ t, de, mia, children }) => {
  if (t < de) return null
  const llega = paso(t, de, de + 14)
  return (
    <div style={{ alignSelf: mia ? "flex-end" : "flex-start", maxWidth: 690, padding: "26px 34px", borderRadius: 34, [mia ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 8, background: mia ? marca.oro : marca.tarjeta, color: mia ? marca.negro : marca.texto, boxShadow: mia ? undefined : `inset 0 0 0 2px ${marca.borde}`, fontWeight: 600, fontSize: 38, lineHeight: 1.3, opacity: llega, translate: `0 ${(1 - llega) * 40}px` }}>{children}</div>
  )
}
const DIAS = [["Lunes", "Empuje"], ["Miércoles", "Tirón"], ["Viernes", "Pierna"]] as const

/** La charla con la IA, con burbujas propias. El resumen es el que devuelve la app para ese plan. */
export const Charla: React.FC<Pieza> = ({ t, e, cx }) => {
  const m = e.marcas, fin = e.a - 66
  if (t > fin + 12) return null
  const sale = paso(t, fin - 8, fin + 6, curva.sale), i0 = e.palabras.findIndex((p) => p.de >= m.pide!), i1 = e.palabras.findIndex((p) => p.de >= m.resumen!)
  return (
    <AbsoluteFill style={{ opacity: 1 - sale, translate: `0 ${-sale * 120}px`, fontFamily: marca.cuerpo }}>
      <div style={{ position: "absolute", left: cx - 390, top: 84, width: 780, fontWeight: 600, fontSize: 32, color: marca.gris, opacity: paso(t, e.de + 15, e.de + 30) }}>Ejemplo de charla con Claude</div>
      <div style={{ position: "absolute", left: cx - 390, top: 146, width: 780, display: "flex", flexDirection: "column", gap: 22 }}>
        <Burbuja t={t} de={m.pide! - 4} mia>
          {e.palabras.slice(i0, i1).map((p, i) => <span key={i} style={{ opacity: paso(t, p.de - 2, p.de + 3) }}>{(i === 0 ? p.v[0]!.toUpperCase() + p.v.slice(1) : p.v) + " "}</span>)}
        </Burbuja>
        <Burbuja t={t} de={m.resumen! - 4}>
          <div style={{ fontWeight: 700, fontSize: 44 }}>Fuerza · 3 días, para Marta</div>
          <div style={{ color: marca.gris, fontSize: 34, marginTop: 4 }}>Del 4 ene al 14 feb · 18 sesiones</div>
          <div style={{ marginTop: 18 }}>
            {DIAS.map(([d, s], i) => <div key={d} style={{ display: "flex", opacity: paso(t, m.resumen! + 6 + i * 6, m.resumen! + 20 + i * 6) }}><span style={{ width: 220, color: marca.gris }}>{d}</span><b style={{ fontWeight: 700 }}>{s}</b></div>)}
          </div>
        </Burbuja>
        <Burbuja t={t} de={m.pregunta! - 4}>¿Lo publico para Marta?</Burbuja>
        <Burbuja t={t} de={m.tu! + 14} mia>Sí, publícalo.</Burbuja>
      </div>
    </AbsoluteFill>
  )
}

/** Cierre: dónde se descarga, el lema y los créditos. */
export const Cierre: React.FC<Pieza & { credito: string; fin: number }> = ({ t, e, cx, credito, fin }) => {
  const llega = paso(t, e.de + 13, e.de + 36), web = paso(t, e.marcas.web! - 6, e.marcas.web! + 14), pie = paso(t, e.marcas.lema! + 10, e.marcas.lema! + 34), negro = paso(t, fin - 16, fin - 2, curva.va)
  return (
    <AbsoluteFill>
      <Logo alto={150} x={82} y={74} opaco={llega} />
      <Rotulo t={t} de={e.de + 14} a={e.marcas.lema! - 10} lineas={["Descárgala", "y pruébala"]} px={140} x={112} y={397} />
      <Rotulo t={t} de={e.marcas.lema! - 4} a={fin + 60} lineas={["Tu plan,", "semana a semana"]} px={106} oro={1} x={112} y={472} />
      <TarjetaQr lado={500} cx={cx} cy={400 + (1 - llega) * 220} escala={0.92 + 0.08 * llega} opaco={Math.min(1, llega * 2)} />
      <div style={{ position: "absolute", left: cx - 410, width: 820, top: 700, textAlign: "center", fontFamily: marca.cuerpo, fontWeight: 700, fontSize: 44, letterSpacing: "-.01em", color: marca.oro, opacity: web, translate: `0 ${(1 - web) * 26}px` }}>{DIRECCION}</div>
      <div style={{ position: "absolute", left: 112, right: 112, top: 958, paddingTop: 22, borderTop: `2px solid ${marca.borde}`, display: "flex", justifyContent: "space-between", fontFamily: marca.cuerpo, fontWeight: 600, fontSize: 32, color: marca.gris, opacity: pie }}>
        <span>{credito}</span>
        <span>Clientes y datos de ejemplo</span>
      </div>
      <AbsoluteFill style={{ background: marca.negro, opacity: negro }} />
    </AbsoluteFill>
  )
}
