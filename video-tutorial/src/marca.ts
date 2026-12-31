import { loadFont } from "@remotion/fonts"
import { staticFile } from "remotion"

export { curva, mezcla, paso } from "./curvas.ts"

/** Marca «Filo de oro» (marca/alpha-omega-training/kit/A del repositorio principal). */
export const marca = {
  negro: "#08090A",
  oro: "#F0D27D",
  oroMedio: "#D3AE50",
  oroSombra: "#BC8E29",
  marfil: "#F1ECE0",
  papel: "#F7F6F1",
  texto: "#F3F3F3",
  gris: "#A9A9A6",
  tarjeta: "#17181A",
  borde: "#2C2D30",
  /** El oro que brilla: una sola pieza por escena. El resto del oro va liso. */
  degradado: "linear-gradient(96deg, #BC8E29 0%, #F0D27D 26%, #FDE9BB 36%, #F0D27D 48%, #D3AE50 84%, #BC8E29 100%)",
  titulo: "Archivo Condensada",
  cuerpo: "Archivo",
} as const

loadFont({ family: marca.titulo, url: staticFile("marca/ArchivoCondensedBlack.ttf"), weight: "900" })
loadFont({ family: marca.cuerpo, url: staticFile("marca/Archivo-SemiBold.ttf"), weight: "600" })
loadFont({ family: marca.cuerpo, url: staticFile("marca/Archivo-Bold.ttf"), weight: "700" })

/** Rayo del emblema, calcado de la marca (lienzo de 1018×1018). */
export const RAYO = "605,62 473,353 573,353 417,613 515,614 311,923 452,659 362,659 496,380 423,380"
