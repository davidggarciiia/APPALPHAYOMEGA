import type { Foto, Tematica } from "./seleccion-fotos"
import portada from "../../../assets/guia-portada.jpg"
import sesion1 from "../../../assets/guia-sesion-1.jpg"
import sesion2 from "../../../assets/guia-sesion-2.jpg"
import sesion3 from "../../../assets/guia-sesion-3.jpg"
import sesion4 from "../../../assets/guia-sesion-4.jpg"
import sesion5 from "../../../assets/guia-sesion-5.jpg"
import bike from "../../../assets/guia-bike.jpg"
import band from "../../../assets/guia-band.jpg"
import plank from "../../../assets/guia-plank.jpg"
import curl from "../../../assets/guia-curl.jpg"
import deadlift from "../../../assets/guia-deadlift.jpg"
import triceps from "../../../assets/guia-triceps.jpg"
import bug from "../../../assets/guia-bug.jpg"
import side from "../../../assets/guia-side.jpg"
import banca from "../../../assets/guia-banca.jpg"
import remo from "../../../assets/guia-remo.jpg"
import boxing from "../../../assets/guia-boxing.jpg"
import tread from "../../../assets/guia-tread.jpg"
import bomberos1 from "../../../assets/guia-bomberos-1.jpg"
import bomberos2 from "../../../assets/guia-bomberos-2.jpg"
import policia1 from "../../../assets/guia-policia-1.jpg"
import policia2 from "../../../assets/guia-policia-2.jpg"

export const RECURSO_FOTO = {
  portada: portada,
  "sesion-1": sesion1,
  "sesion-2": sesion2,
  "sesion-3": sesion3,
  "sesion-4": sesion4,
  "sesion-5": sesion5,
  bike: bike,
  band: band,
  plank: plank,
  curl: curl,
  deadlift: deadlift,
  triceps: triceps,
  bug: bug,
  side: side,
  banca: banca,
  remo: remo,
  boxing: boxing,
  tread: tread,
  "bomberos-1": bomberos1,
  "bomberos-2": bomberos2,
  "policia-1": policia1,
  "policia-2": policia2,
} as const satisfies Record<Foto, typeof portada>

export type { Tematica }
export const TEMATICAS: Tematica[] = ["Gimnasio", "Bomberos", "Policía"]
