import { useCallback, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react"
import { Modal as Ventana, View, type ModalProps } from "react-native"

import { PlanoCubierto } from "./plano-cubierto"

// React Native Web lleva el foco al último diálogo, pero también expone el fondo
// al lector. Cada ventana ocupa un portal hermano, por lo que podemos aislar
// las cubiertas sin ocultar la hoja que se acaba de abrir dentro de otra.
type VentanaAbierta = { origen: HTMLElement | null }
const abiertas: VentanaAbierta[] = []
const oyentes = new Set<() => void>()
function suscribir(actualizar: () => void): () => void {
  oyentes.add(actualizar)
  return () => {
    oyentes.delete(actualizar)
  }
}

function cambiar(id: VentanaAbierta, visible: boolean): void {
  const indice = abiertas.indexOf(id)
  if (visible === (indice !== -1)) return
  if (visible) {
    id.origen =
      typeof document !== "undefined" &&
      typeof HTMLElement !== "undefined" &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    abiertas.push(id)
  } else {
    const { origen } = id
    id.origen = null
    abiertas.splice(indice, 1)
    if (indice === abiertas.length && origen && origen !== document.body) {
      // La restauración automática ocurre antes de retirar inert. Esperamos al
      // siguiente fotograma y desistimos si ya se abrió otra ventana o ruta.
      const destino = abiertas.at(-1)
      requestAnimationFrame(() => {
        if (
          abiertas.at(-1) !== destino ||
          !origen.isConnected ||
          origen.closest('[inert], [aria-hidden="true"], [disabled]')
        )
          return
        origen.focus({ preventScroll: true })
      })
    }
  }
  oyentes.forEach((actualizar) => actualizar())
}

const sinCubrir = () => false
function useAislamiento(id?: VentanaAbierta) {
  const bajoOtra = useSyncExternalStore(
    suscribir,
    () =>
      id === undefined ? abiertas.length > 0 : abiertas.includes(id) && abiertas.at(-1) !== id,
    sinCubrir,
  )
  return bajoOtra ? { inert: true, "aria-hidden": true } : {}
}

export function PlanoPrincipal({
  children,
  cubierto = false,
}: {
  children: ReactNode
  cubierto?: boolean
}): React.JSX.Element {
  const aislamiento = useAislamiento()
  return (
    <View style={{ flex: 1 }} {...(cubierto ? { inert: true, "aria-hidden": true } : aislamiento)}>
      <PlanoCubierto.Provider value={cubierto}>{children}</PlanoCubierto.Provider>
    </View>
  )
}

export function Modal({ onShow, onDismiss, ...props }: ModalProps): React.JSX.Element {
  const id = useRef<VentanaAbierta>({ origen: null }).current
  const aislamiento = useAislamiento(id)
  const abrir = useCallback<NonNullable<ModalProps["onShow"]>>(
    (e) => {
      cambiar(id, true)
      onShow?.(e)
    },
    [id, onShow],
  )
  const cerrar = useCallback(() => {
    cambiar(id, false)
    onDismiss?.()
  }, [id, onDismiss])
  // Una ruta puede desmontarse estando abierta, sin esperar a onDismiss.
  useLayoutEffect(() => () => cambiar(id, false), [id])
  return <Ventana {...props} {...aislamiento} onShow={abrir} onDismiss={cerrar} />
}
