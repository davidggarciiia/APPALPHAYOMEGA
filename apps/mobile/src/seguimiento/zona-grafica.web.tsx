import type { PointerEvent } from "react"
import { useGestoGrafica } from "./use-gesto-grafica"
import type { Coordenada, SeleccionGrafica } from "./trazado"

/** Un clic de ratón web trae clientX/Y. No trae el locationX/Y de un toque nativo. */
function punto(e: PointerEvent<HTMLDivElement>): Coordenada {
  const caja = e.currentTarget.getBoundingClientRect()
  return {
    x: ((e.clientX - caja.left) * e.currentTarget.offsetWidth) / caja.width,
    y: ((e.clientY - caja.top) * e.currentTarget.offsetHeight) / caja.height,
  }
}

export function ZonaGrafica(props: SeleccionGrafica): React.JSX.Element {
  const gesto = useGestoGrafica(props)
  return (
    <div
      data-testid="elegir-punto"
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        touchAction: "pan-y pinch-zoom",
        userSelect: "none",
        cursor: "crosshair",
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary) {
          gesto.cancelar()
          return
        }
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        gesto.iniciar(punto(e))
      }}
      onPointerMove={(e) => {
        if (e.isPrimary && e.currentTarget.hasPointerCapture(e.pointerId)) gesto.mover(punto(e))
      }}
      onPointerUp={(e) => {
        if (e.isPrimary && e.currentTarget.hasPointerCapture(e.pointerId)) gesto.terminar(punto(e))
      }}
      onPointerCancel={gesto.cancelar}
      onLostPointerCapture={gesto.cancelar}
    />
  )
}
