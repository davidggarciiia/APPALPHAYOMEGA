import { Platform } from "react-native"

/**
 * Página con el APK y los pasos del iPhone. Es un fichero estático, fuera del enrutador.
 * `null` cuando ya se está en la app: instalada desde las tiendas, con el APK o desde el navegador.
 */
export function abrirInstalacion(): (() => void) | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null
  const { navigator, matchMedia, location } = window
  const instalada =
    (navigator as { standalone?: boolean } | undefined)?.standalone === true ||
    matchMedia?.("(display-mode: standalone)").matches === true
  return instalada ? null : () => location.assign("/descargar")
}
