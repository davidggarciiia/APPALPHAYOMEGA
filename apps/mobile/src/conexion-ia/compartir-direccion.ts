import { Platform, Share } from "react-native"

/** En el móvil no hay portapapeles sin otra versión de la app: se usa el menú del sistema. */
export const COPIA_DIRECTA = Platform.OS === "web"

export async function llevarseDireccion(direccion: string): Promise<void> {
  if (COPIA_DIRECTA) return navigator.clipboard.writeText(direccion)
  await Share.share(Platform.OS === "android" ? { message: direccion } : { url: direccion })
}
