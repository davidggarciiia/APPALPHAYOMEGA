import * as SecureStore from "expo-secure-store"
import { Platform } from "react-native"

/**
 * Apuntes de pantalla de este dispositivo: si había avisos, cuánto ocupaba una tarjeta. Nunca datos
 * de nadie. Se leen al momento, antes del primer dibujo: un instante después ya moverían la página.
 */
const clave = (nombre: string): string => `alphaomega.${nombre}`

export function recordado(nombre: string): string | null {
  try {
    return (
      (Platform.OS === "web"
        ? globalThis.localStorage?.getItem(clave(nombre))
        : SecureStore.getItem(clave(nombre))) ?? null
    )
  } catch {
    return null
  }
}

export function recordar(nombre: string, valor: string): void {
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(clave(nombre), valor)
    else void SecureStore.setItemAsync(clave(nombre), valor).catch(() => undefined)
  } catch {
    // Sin sitio donde apuntarlo solo se pierde el hueco reservado.
  }
}
