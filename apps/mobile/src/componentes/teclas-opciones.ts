import { Platform } from "react-native"

const flechas = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]
const noDisponible = '[aria-disabled="true"], [aria-hidden="true"], [inert], [disabled]'

/**
 * React Native Web emula Intro para Pressable, pero solo trata Espacio como pulsación
 * en botones. Delegar en el contenido evita listeners por fila y respeta los inputs nativos.
 */
function tecla({ nativeEvent: e }: { nativeEvent: unknown }): void {
  if (!(e instanceof KeyboardEvent)) return
  const t = e.target
  if (
    e.defaultPrevented ||
    e.metaKey ||
    e.altKey ||
    e.ctrlKey ||
    e.shiftKey ||
    !(t instanceof HTMLElement) ||
    t.tagName !== "DIV"
  )
    return
  const rol = t.getAttribute("role")
  if (rol !== "radio" && rol !== "checkbox" && rol !== "switch") return
  if (t.closest(noDisponible)) return
  if (e.key === " " || e.key === "Spacebar") {
    e.preventDefault()
    if (!e.repeat) t.click()
    return
  }
  if (rol !== "radio" || !flechas.includes(e.key)) return
  const grupo = t.closest<HTMLElement>('[role="radiogroup"]')
  if (!grupo) return
  const opciones = Array.from(grupo.querySelectorAll<HTMLElement>('div[role="radio"]')).filter(
    (n) =>
      n.closest('[role="radiogroup"]') === grupo &&
      !n.closest(noDisponible) &&
      n.getClientRects().length > 0,
  )
  const i = opciones.indexOf(t)
  if (i < 0) return
  e.preventDefault()
  const salto = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1
  const j =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? opciones.length - 1
        : (i + salto + opciones.length) % opciones.length
  const destino = opciones[j]
  if (!destino || destino === t) return
  destino.focus()
  // Si al elegir se cierra la lista, se confirma expresamente con Intro o Espacio.
  if (grupo.dataset.confirmacion !== "manual" && destino.getAttribute("aria-checked") !== "true")
    destino.click()
}

export const teclasOpciones = Platform.OS === "web" ? { onKeyDown: tecla } : {}
