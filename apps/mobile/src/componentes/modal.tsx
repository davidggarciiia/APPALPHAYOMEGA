import type { ReactNode } from "react"
import { View } from "react-native"

export { Modal } from "react-native"

export function PlanoPrincipal({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <View role="main" style={{ flex: 1 }}>
      {children}
    </View>
  )
}
