/**
 * Las mismas fuentes para el navegador: comprimidas y con el latín europeo y los signos que usa
 * la app (111 kB en vez de 290). Lo que falte, como el cirílico, sale con la letra del sistema.
 */
import anton from "../assets/fonts/Anton-Regular.woff2"
import deporte from "../assets/fonts/ArchivoCondensedBlack.woff2"
import regular from "../assets/fonts/Inter400.woff2"
import semi from "../assets/fonts/Inter600.woff2"
import negrita from "../assets/fonts/Inter700.woff2"

export const FUENTES = {
  Anton: anton,
  ArchivoCondensedBlack: deporte,
  Inter400: regular,
  Inter600: semi,
  Inter700: negrita,
}
