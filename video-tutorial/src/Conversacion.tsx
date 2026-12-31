import { marca, paso } from "./marca"
import saludo from "./saludo.json"

/** Conversación genérica con el saludo que la app deja escrito (texto real de la app). No imita a ninguna aplicación. */
export const Conversacion: React.FC<{ t: number; escala: number }> = ({ t, escala }) => {
  const sube = paso(t, 2, 20)
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: 390, height: 888, transformOrigin: "0 0", scale: String(escala), background: "#0E0F11", fontFamily: marca.cuerpo, color: marca.texto }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 44, height: 68, background: "#17181A", borderBottom: `1px solid ${marca.borde}` }}>
        <svg width="12" height="20" viewBox="0 0 12 20" style={{ position: "absolute", left: 18, top: 24 }}><path d="M10 2 2 10l8 8" stroke={marca.texto} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <div style={{ position: "absolute", left: 46, top: 12, width: 44, height: 44, borderRadius: 22, background: "#3A3223", color: marca.oro, fontWeight: 700, fontSize: 16, display: "grid", placeItems: "center" }}>CR</div>
        <div style={{ position: "absolute", left: 102, top: 13, fontWeight: 700, fontSize: 18 }}>Carla Ríos</div>
        <div style={{ position: "absolute", left: 102, top: 37, fontWeight: 600, fontSize: 14, color: marca.gris }}>612 345 678</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 316, background: "#17181A" }}>
        {[10, 10, 8].map((n, f) => <div key={f} style={{ position: "absolute", left: 6, right: 6, top: 14 + f * 58, height: 46, display: "flex", justifyContent: "center", gap: 6 }}>{Array.from({ length: n }, (_, i) => <div key={i} style={{ width: 32, borderRadius: 7, background: "#292A2E" }} />)}</div>)}
        <div style={{ position: "absolute", left: 96, right: 96, top: 188, height: 46, borderRadius: 7, background: "#292A2E" }} />
      </div>
      <div style={{ position: "absolute", left: 14, right: 14, bottom: 332, opacity: sube, translate: `0 ${(1 - sube) * 60}px` }}>
        <div style={{ marginRight: 62, background: "#232427", border: `1.5px solid ${marca.oroMedio}`, borderRadius: 24, padding: "16px 18px", fontWeight: 600, fontSize: 17, lineHeight: 1.38, whiteSpace: "pre-line" }}>
          {saludo.saludo}
        </div>
        <div style={{ position: "absolute", right: 0, bottom: 0, width: 50, height: 50, borderRadius: 25, background: marca.oro, display: "grid", placeItems: "center" }}>
          <svg width="22" height="22" viewBox="0 0 22 22"><path d="M11 19V4M4.5 10 11 3.500 17.500 10" stroke={marca.negro} strokeWidth="2.800" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
      </div>
    </div>
  )
}
