import * as SecureStore from "expo-secure-store"
import { Platform } from "react-native"

/**
 * Si la última vez había algo pendiente, para guardarle el sitio mientras llega la respuesta.
 * Solo se apunta sí o no: ni cuántos ni de quién. Se lee al momento, antes del primer dibujo:
 * un instante después el hueco ya empujaría lo de debajo.
 */
const clave = (aviso: string): string => `alphaomega.pendientes.${aviso}`

/** `null` si en este dispositivo aún no se ha preguntado nunca. */
export function habiaPendientes(aviso: string): boolean | null {
  try {
    const valor =
      Platform.OS === "web"
        ? globalThis.localStorage?.getItem(clave(aviso))
        : SecureStore.getItem(clave(aviso))
    return valor ? valor === "1" : null
  } catch {
    return null
  }
}

export function recordarPendientes(aviso: string, hay: boolean): void {
  const valor = hay ? "1" : "0"
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(clave(aviso), valor)
    else void SecureStore.setItemAsync(clave(aviso), valor).catch(() => undefined)
  } catch {
    // Sin sitio donde apuntarlo solo se pierde el hueco reservado.
  }
}
