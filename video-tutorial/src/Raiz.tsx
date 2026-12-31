import { type CalculateMetadataFunction, Composition, staticFile, Still } from "remotion"

import { AIRE, PLANOS } from "./escenas"
import { DIBUJADAS, type DatosToma } from "./pista"
import { Portada } from "./Portada"
import { FPS, linea, type Voz } from "./tiempo"
import { Tutorial, type Datos } from "./Tutorial"

const lee = async <T,>(ruta: string): Promise<T> => {
  const r = await fetch(staticFile(ruta))
  if (!r.ok) throw new Error("No se puede leer " + ruta)
  return (await r.json()) as T
}

const TOMAS = [...new Set(["n-lista", ...Object.values(PLANOS).flatMap((p) => [...(p.tomas ?? []).map((x) => x.id), ...(p.recortes ?? []).map((x) => x.toma)])])].filter((x) => !DIBUJADAS.includes(x))

/** La duración sale de la voz: al cambiarla, todo el vídeo se recoloca solo. */
const datos: CalculateMetadataFunction<Datos> = async ({ props }) => {
  const voz = await lee<Voz>("voz/voz.json")
  const tomas = Object.fromEntries(await Promise.all(TOMAS.map(async (x) => [x, await lee<DatosToma>(`capturas/${x}/toma.json`)] as const)))
  return { durationInFrames: linea(voz, AIRE).total, props: { ...props, voz, tomas } }
}

export const Raiz: React.FC = () => (
  <>
    <Composition id="Tutorial" component={Tutorial} width={1920} height={1080} fps={FPS} durationInFrames={6000} defaultProps={{ voz: null, tomas: {} }} calculateMetadata={datos} />
    <Still id="Portada" component={Portada} width={1920} height={1080} defaultProps={{ voz: null, tomas: {} }} calculateMetadata={datos} />
  </>
)
