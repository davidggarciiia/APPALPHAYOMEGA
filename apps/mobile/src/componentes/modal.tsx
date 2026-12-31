import type { ReactNode } from "react"
import { View } from "react-native"

import { PlanoCubierto } from "./plano-cubierto"

export { Modal } from "react-native"

/** El árbol que ya está hidratando la sesión no se desmonta al quitar el logo. */
export function PlanoPrincipal({
  children,
  cubierto = false,
}: {
  children: ReactNode
  cubierto?: boolean
}): React.JSX.Element {
  return (
    <View
      style={{ flex: 1 }}
      accessibilityElementsHidden={cubierto}
      importantForAccessibility={cubierto ? "no-hide-descendants" : "auto"}
      pointerEvents={cubierto ? "none" : "auto"}
    >
      <PlanoCubierto.Provider value={cubierto}>{children}</PlanoCubierto.Provider>
    </View>
  )
}
