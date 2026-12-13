import { CalculateMetadataFunction, Composition } from "remotion";
import datos from "./anclas.json";
import { PressBanca } from "./PressBanca";
import { PropsTutorial, Tutorial } from "./Tutorial";

// La duración del tutorial la marcan las props (salida/<slug>/props.json).
const metadatos: CalculateMetadataFunction<PropsTutorial> = ({ props }) => ({
  durationInFrames: props.total,
  fps: props.fps,
});

const VACIO: PropsTutorial = {
  slug: "press_banca",
  fps: 24,
  total: 240,
  planos: [],
  anclas: {},
  textos: { titulo: "", grupo: "", planos: {} },
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Tutorial corto horizontal: npx remotion render Tutorial salida.mp4 --props=../salida/<slug>/props.json */}
      <Composition
        id="Tutorial"
        component={Tutorial}
        durationInFrames={240}
        fps={24}
        width={1920}
        height={1080}
        defaultProps={VACIO}
        calculateMetadata={metadatos}
      />
      {/* Versión vertical larga del press banca (reel). Sus fotogramas están en ../frames_press. */}
      <Composition id="PressBanca" component={PressBanca} durationInFrames={datos.total} fps={datos.fps} width={1080} height={1920} />
    </>
  );
};
