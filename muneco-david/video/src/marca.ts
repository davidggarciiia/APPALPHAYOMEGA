import { loadFont } from "@remotion/fonts";
import { Easing, interpolate, staticFile } from "remotion";

// Mismos valores que apps/mobile/src/tema.ts
export const marca = {
  fondo: "#0E0D0B",
  superficie: "#1A1916",
  oro: "#FFC34C",
  oroClaro: "#FFD978",
  texto: "#F2EDE1",
  tenue: "#A39C8F",
  degradadoOro: "linear-gradient(135deg, #FFF09A 0%, #FFCF52 38%, #FFB53C 72%, #E99A1F 100%)",
  titulo: "Anton",
  cuerpo: "Archivo",
} as const;

loadFont({ family: "Anton", url: staticFile("Anton-Regular.ttf") });
loadFont({ family: "Archivo", url: staticFile("Archivo-SemiBold.ttf"), weight: "600" });
loadFont({ family: "Archivo", url: staticFile("Archivo-Bold.ttf"), weight: "700" });

const salida = Easing.bezier(0.16, 1, 0.3, 1);

/** Progreso 0→1 entre dos fotogramas, con la curva de entrada de la marca. */
export const progreso = (frame: number, desde: number, hasta: number) =>
  interpolate(frame, [desde, hasta], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: salida,
  });
