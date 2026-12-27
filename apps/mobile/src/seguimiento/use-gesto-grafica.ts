import { useRef } from "react"
import { masCercano, type Coordenada, type SeleccionGrafica } from "./trazado"

type Eje = "horizontal" | "vertical" | null
type Gesto = { origen: Coordenada; eje: Eje }

export function useGestoGrafica({ linea, seleccion }: SeleccionGrafica): {
  iniciar: (p: Coordenada) => void
  mover: (p: Coordenada) => void
  terminar: (p: Coordenada) => void
  cancelar: () => void
  tocar: (p: Coordenada) => void
} {
  const gesto = useRef<Gesto | null>(null)
  const tocar = ({ x, y }: Coordenada) => {
    const indice = masCercano(linea, x, y)
    if (indice !== -1 && indice !== seleccion.indice) seleccion.elegir(indice)
  }
  const iniciar = (origen: Coordenada) => {
    gesto.current = { origen, eje: null }
  }
  const cancelar = () => {
    gesto.current = null
  }
  const mover = (p: Coordenada) => {
    const actual = gesto.current
    if (!actual) return
    if (!actual.eje) {
      const x = Math.abs(p.x - actual.origen.x),
        y = Math.abs(p.y - actual.origen.y)
      if (Math.max(x, y) < 5) return
      actual.eje = x > y * 1.25 ? "horizontal" : "vertical"
    }
    if (actual.eje === "horizontal") tocar(p)
  }
  const terminar = (p: Coordenada) => {
    if (gesto.current && gesto.current.eje !== "vertical") tocar(p)
    cancelar()
  }
  return { iniciar, mover, terminar, cancelar, tocar }
}
