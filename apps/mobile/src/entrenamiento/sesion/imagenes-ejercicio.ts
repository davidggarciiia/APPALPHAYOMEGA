import type { ImageSourcePropType } from "react-native"
import { fotoDeEjercicio } from "./foto-de-ejercicio"
import { fotosPrincipales, miniaturas } from "./recursos-foto"

export function imagenDeEjercicio(nombre: string, mini = false): ImageSourcePropType | undefined {
  const id = fotoDeEjercicio(nombre)
  return id ? (mini ? miniaturas[id] : fotosPrincipales[id]) : undefined
}
