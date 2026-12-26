import type { ImageSourcePropType } from "react-native"
import multipower from "../../assets/color/material-multipower.jpg"
import multipowerMini from "../../assets/color/mini/material-multipower.webp"
import polea from "../../assets/color/material-polea.jpg"
import poleaMini from "../../assets/color/mini/material-polea.webp"
import barra from "../../assets/color/material-barra.jpg"
import barraMini from "../../assets/color/mini/material-barra.webp"
import mancuernas from "../../assets/color/material-mancuernas.jpg"
import mancuernasMini from "../../assets/color/mini/material-mancuernas.webp"
import maquina from "../../assets/color/material-maquina.jpg"
import maquinaMini from "../../assets/color/mini/material-maquina.webp"
import banda from "../../assets/color/material-banda.jpg"
import bandaMini from "../../assets/color/mini/material-banda.webp"
import kettlebell from "../../assets/color/material-kettlebell.jpg"
import kettlebellMini from "../../assets/color/mini/material-kettlebell.webp"
import fitball from "../../assets/color/material-fitball.jpg"
import fitballMini from "../../assets/color/mini/material-fitball.webp"
import banco from "../../assets/color/material-banco.jpg"
import bancoMini from "../../assets/color/mini/material-banco.webp"
import suspension from "../../assets/color/material-suspension.jpg"
import suspensionMini from "../../assets/color/mini/material-suspension.webp"
import barraZ from "../../assets/color/material-barra-z.jpg"
import barraZMini from "../../assets/color/mini/material-barra-z.webp"
import disco from "../../assets/color/material-disco.jpg"
import discoMini from "../../assets/color/mini/material-disco.webp"
import { normalizar } from "../lib/busqueda"
import { materialDelEjercicio, type Material } from "./material-ejercicio"

const materiales = {
  Multipower: [multipower, multipowerMini],
  Polea: [polea, poleaMini],
  Mancuernas: [mancuernas, mancuernasMini],
  Kettlebell: [kettlebell, kettlebellMini],
  Banda: [banda, bandaMini],
  Suspensión: [suspension, suspensionMini],
  Máquina: [maquina, maquinaMini],
  Barra: [barra, barraMini],
  Balón: [fitball, fitballMini],
  Disco: [disco, discoMini],
  Banco: [banco, bancoMini],
} as const satisfies Record<Material, readonly [ImageSourcePropType, ImageSourcePropType]>

// El material identifica la familia. Nunca se usa para vincular un ejercicio, recuperar
// sus datos ni ilustrar los pasos de técnica. Ante una variante dudosa queda el mapa.
export function fotoDeMaterial(nombre: string, mini = false): ImageSourcePropType | undefined {
  const material = materialDelEjercicio(nombre)
  if (!material) return undefined
  const posicion = mini ? 1 : 0
  if (material === "Barra") {
    const texto = normalizar(nombre)
    if (/\bbarra (?:z|ez)\b/.test(texto)) return mini ? barraZMini : barraZ
    if (/\b(?:en barra|barras|hexagonal|trap bar|barra t|dominadas?)\b/.test(texto))
      return undefined
  }
  if (material === "Suspensión" && /\banillas\b/i.test(nombre)) return undefined
  if (material === "Balón" && !/\b(?:fitball|swiss ball)\b/.test(normalizar(nombre)))
    return undefined
  return materiales[material][posicion]
}
