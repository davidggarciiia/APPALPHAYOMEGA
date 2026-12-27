import type { Foto, Tematica } from "./seleccion-fotos"
import { fotosPrincipales } from "../../entrenamiento/sesion/recursos-foto"
import portada from "../../../assets/color/preparacion.jpg"
import bomberos1 from "../../../assets/color/bomberos-1.jpg"
import bomberos2 from "../../../assets/color/bomberos-2.jpg"
import policia1 from "../../../assets/color/policia-1.jpg"
import policia2 from "../../../assets/color/policia-2.jpg"

import miniGimnasio from "../../../assets/color/mini/preparacion.webp"
import miniBomberos from "../../../assets/color/mini/bomberos-1.webp"
import miniPolicia from "../../../assets/color/mini/policia-1.webp"

// La previsualización no debe abrir los JPEG del documento.
export const MINIATURA_TEMA = {
  Gimnasio: miniGimnasio,
  Bomberos: miniBomberos,
  Policía: miniPolicia,
} satisfies Record<Tematica, typeof miniGimnasio>

export const RECURSO_FOTO = {
  ...fotosPrincipales,
  portada,
  "bomberos-1": bomberos1,
  "bomberos-2": bomberos2,
  "policia-1": policia1,
  "policia-2": policia2,
} as const satisfies Record<Foto, typeof portada>

export type { Tematica }
export const TEMATICAS: Tematica[] = ["Gimnasio", "Bomberos", "Policía"]
