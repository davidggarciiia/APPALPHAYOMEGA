import { Platform, Share } from "react-native"

/** Dirección del formulario público, si esta compilación sabe dónde está publicada la web. */
export function formularioPublico(): string | null {
  const web = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/+$/, "")
  return web ? `${web}/unete` : null
}

/** Abre el menú de compartir del sistema; en navegadores que no lo tienen, copia el enlace. */
export async function compartirFormulario(enlace: string): Promise<"compartido" | "copiado"> {
  if (Platform.OS === "web" && typeof navigator.share !== "function") {
    await navigator.clipboard.writeText(enlace)
    return "copiado"
  }
  try {
    await Share.share(Platform.OS === "android" ? { message: enlace } : { url: enlace })
  } catch (error) {
    // Cerrar el menú del navegador también rechaza, y no es un fallo.
    if (!(error instanceof Error && error.name === "AbortError")) throw error
  }
  return "compartido"
}
