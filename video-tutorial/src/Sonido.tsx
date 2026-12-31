import { Audio } from "@remotion/media"
import { interpolate, Sequence, staticFile } from "remotion"

import type { Pista } from "./pista"
import type { Linea } from "./tiempo"

const F = 2

/** Voz por trozos: las pausas caen en los silencios que ya había entre palabra y palabra. */
export const Sonido: React.FC<{ l: Linea; p: Pista }> = ({ l }) => (
  <>
    <Audio src={staticFile("sonido/cama.wav")} volume={0.5} />
    {l.escenas.flatMap((e) => e.trozos.map((q, i) => {
      const dura = q.recorte[1] - q.recorte[0]
      return (
        <Sequence key={e.id + i} from={q.desde} durationInFrames={dura} layout="none" name={"voz " + e.id}>
          <Audio src={staticFile(`voz/${e.id}.wav`)} trimBefore={q.recorte[0]} trimAfter={q.recorte[1]} volume={(f) => interpolate(f, [0, F, dura - F, dura], [q.recorte[0] ? 0 : 1, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
        </Sequence>
      )
    }))}
  </>
)
