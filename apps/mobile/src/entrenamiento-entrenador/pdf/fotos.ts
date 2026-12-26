import type { Foto, Tematica } from "./seleccion-fotos"
import { fotosPrincipales } from "../../entrenamiento/sesion/recursos-foto"
import portada from "../../../assets/color/preparacion.jpg"
import bomberos1 from "../../../assets/guia-bomberos-1.jpg"
import bomberos2 from "../../../assets/guia-bomberos-2.jpg"
import policia1 from "../../../assets/guia-policia-1.jpg"
import policia2 from "../../../assets/guia-policia-2.jpg"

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
