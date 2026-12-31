import type { ReactNode } from "react"
import { Img, staticFile } from "remotion"

import { curva, marca, paso } from "./marca"
import { BARRA_WEB, cuadroEn, DIBUJADAS, type Tomas, type Tramo } from "./pista"
import { Conversacion } from "./Conversacion"

/** Se maqueta al triple y la cámara solo reduce: el texto de la app no se emborrona. */
const F = 3
const W = 390, H = 888, ESTADO = 44, MARCO = 9, RADIO = 52

export const archivo = (id: string, n: number): string => staticFile(`capturas/${id}/${String(n).padStart(4, "0")}.jpg`)

const Estado: React.FC = () => (
  <div style={{ position: "absolute", inset: "0 0 auto", height: ESTADO * F, background: marca.negro, color: "#fff", fontFamily: marca.cuerpo, fontWeight: 700, fontSize: 15.5 * F }}>
    <div style={{ position: "absolute", left: 34 * F, top: 14 * F }}>9:41</div>
    <div style={{ position: "absolute", left: "50%", top: 10 * F, width: 100 * F, height: 27 * F, marginLeft: -50 * F, borderRadius: 20 * F, background: "#000" }} />
    <svg width={64 * F} height={14 * F} viewBox="0 0 64 14" style={{ position: "absolute", right: 24 * F, top: 17 * F }}>
      {[0, 1, 2, 3].map((i) => <rect key={i} x={i * 4.6} y={9 - i * 2.4} width={3.2} height={4 + i * 2.4} rx={0.9} fill="#fff" />)}
      <path d="M22 5.2a9.5 9.5 0 0 1 13 0M24.4 8a6 6 0 0 1 8.2 0M27 10.7a2.3 2.3 0 0 1 3 0" stroke="#fff" strokeWidth="1.7" fill="none" strokeLinecap="round" />
      <rect x="40.5" y="1.5" width="19" height="10.5" rx="3.2" stroke="#fff" strokeOpacity=".5" fill="none" />
      <rect x="42.2" y="3.2" width="13" height="7.1" rx="1.9" fill="#fff" />
    </svg>
  </div>
)

const BarraWeb: React.FC<{ web: string }> = ({ web }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: ESTADO * F, height: BARRA_WEB * F, background: "#141517", borderBottom: `${F}px solid ${marca.borde}` }}>
    <div style={{ position: "absolute", inset: `${8 * F}px ${14 * F}px`, borderRadius: 20 * F, background: "#26272A", color: marca.texto, fontFamily: marca.cuerpo, fontWeight: 600, fontSize: 15.5 * F, display: "flex", alignItems: "center", justifyContent: "center" }}>
      {web}
    </div>
  </div>
)

/** Contenido de la app en un instante: la captura que toca, o la pantalla dibujada. */
const Pantalla: React.FC<{ tramo: Tramo; t: number; tomas: Tomas }> = ({ tramo, t, tomas }) => {
  if (!tramo.id) return null
  if (DIBUJADAS.includes(tramo.id)) return <Conversacion t={t - tramo.de} escala={F} />
  const d = tomas[tramo.id]!
  const n = d.mapa[cuadroEn(tramo, t, tomas)] ?? 0
  const y = tramo.web ? BARRA_WEB : 0
  return (
    <>
      {tramo.web ? <BarraWeb web={tramo.web} /> : null}
      <Img src={archivo(tramo.id, n)} style={{ position: "absolute", left: 0, top: (ESTADO + y) * F, width: W * F, height: d.alto * F }} />
    </>
  )
}

/** Yema y onda de un toque, en px CSS de la pantalla. */
const Dedo: React.FC<{ t: number; x: number; y: number }> = ({ t, x, y }) => {
  if (t < -14 || t > 18) return null
  const llega = paso(t, -14, -2), pulsa = t < 0 ? 1.3 - 0.3 * llega : 0.86 + 0.24 * paso(t, 1, 9), onda = paso(t, 0, 17)
  const dx = (1 - llega) * 34, dy = (1 - llega) * 62
  return (
    <>
      {t >= 0 ? <div style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
        <div style={{ position: "absolute", left: -62, top: -62, width: 124, height: 124, borderRadius: 62, border: `${5 * (1 - onda) + 0.5}px solid ${marca.oro}`, scale: String(0.32 + 0.68 * onda), opacity: 1 - onda }} />
      </div> : null}
      <div style={{ position: "absolute", left: x - 23 + dx, top: y - 23 + dy, width: 46, height: 46, borderRadius: 23, background: "rgba(255,255,255,.46)", border: "2px solid rgba(255,255,255,.95)", boxShadow: "0 5px 16px rgba(0,0,0,.55)", scale: String(pulsa), opacity: t < 0 ? llega : 1 - paso(t, 6, 17, curva.va) }} />
    </>
  )
}

/** Por dónde entra la pantalla nueva: [horizontal, vertical]. */
const HACIA: Record<string, [number, number] | undefined> = { empuja: [1, 0], vuelve: [-1, 0], sube: [0, 1], baja: [0, -1] }

export type FocoVisto = { x: number; y: number; w: number; h: number; r: number; o: number }

/** Móvil con una pantalla de verdad dentro. `cx`, `cy` = punto del lienzo donde queda (195, y) de la app. */
export const Movil: React.FC<{
  cx: number
  cy?: number
  z: number
  y: number
  dy?: number
  giro?: number
  opaco?: number
  tramo: Tramo
  previo?: { tramo: Tramo; mezcla: number }
  t: number
  tomas: Tomas
  focos?: FocoVisto[]
  children?: ReactNode
}> = ({ cx, cy = 540, z, y, dy = 0, giro = 0, opaco = 1, tramo, previo, t, tomas, focos = [], children }) => {
  const e = z / F, caja = { position: "absolute", left: -MARCO * F, top: -MARCO * F, width: (W + MARCO * 2) * F, height: (H + MARCO * 2) * F, borderRadius: (RADIO + MARCO) * F } as const
  const oy = ESTADO + (tramo.web ? BARRA_WEB : 0), va = previo && HACIA[tramo.llega ?? ""], m = previo ? previo.mezcla : 1
  return (
    <div style={{ position: "absolute", inset: 0, opacity: opaco, perspective: 2400, perspectiveOrigin: `${cx}px 540px` }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: W * F, height: H * F, transformOrigin: `${(W / 2) * F}px ${(y + ESTADO) * F}px`, transform: `translate(${cx - (W / 2) * F}px, ${cy + dy - (y + ESTADO) * F}px) rotateX(${giro}deg) scale(${e})` }}>
        <div style={{ ...caja, boxShadow: "0 90px 180px 20px rgba(0,0,0,.75)", background: "#17150F" }} />
        <div style={{ ...caja, background: "linear-gradient(160deg,#5D4D28,#1E1B13 22%,#14130F 70%,#4A3E21)" }} />
        <div style={{ ...caja, left: -7 * F, top: -7 * F, width: (W + 14) * F, height: (H + 14) * F, borderRadius: (RADIO + 7) * F, background: "#030303" }} />
        <div style={{ position: "absolute", inset: 0, borderRadius: RADIO * F, overflow: "hidden", background: marca.negro }}>
          {previo && previo.mezcla < 1 ? <div style={{ position: "absolute", inset: 0, translate: va ? `${-va[0] * 30 * m}% ${-va[1] * 100 * m}%` : undefined, opacity: va?.[0] ? 1 - 0.7 * m : 1 }}><Pantalla tramo={previo.tramo} t={t} tomas={tomas} /></div> : null}
          <div style={{ position: "absolute", inset: 0, opacity: va ? 1 : m, translate: va ? `${va[0] * 100 * (1 - m)}% ${va[1] * 100 * (1 - m)}%` : undefined, background: marca.negro }}>
            <Pantalla tramo={tramo} t={t} tomas={tomas} />
          </div>
          <Estado />
          <div style={{ position: "absolute", left: 0, top: oy * F, width: W, height: H, transformOrigin: "0 0", scale: String(F) }}>
            {focos.map((f, i) => (
              <div key={i} style={{ position: "absolute", left: f.x, top: f.y, width: f.w, height: f.h, borderRadius: f.r, opacity: f.o, boxShadow: `0 0 0 2.2px ${marca.oro}, 0 0 0 1200px rgba(4,5,6,.5)` }} />
            ))}
            <div style={{ position: "absolute", inset: 0, translate: va ? `${va[0] * 100 * (1 - m)}% ${va[1] * 100 * (1 - m)}%` : undefined }}>
              {tramo.toques.map((q, i) => <Dedo key={i} t={t - q.t} x={q.x} y={q.y} />)}
            </div>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}
