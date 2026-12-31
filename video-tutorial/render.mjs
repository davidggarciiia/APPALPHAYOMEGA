// Vídeo y portada: node render.mjs [--borrador] [--portada] [--de=cuadro --a=cuadro]
// Hace lo que falte (sonido), renderiza y deja el volumen a -16 LUFS. Para cambiar la voz: npm run todo
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer"
import { spawnSync } from "node:child_process"
import { mkdirSync, rmSync, statSync } from "node:fs"
import { prepara, RAIZ } from "./remotion.mjs"
import { sonido } from "./sonido.mjs"

const quiere = (x) => process.argv.includes("--" + x), valor = (x) => { const v = process.argv.find((y) => y.startsWith(`--${x}=`)); return v && Number(v.split("=")[1]) }
const borrador = quiere("borrador"), de = valor("de"), a = valor("a")
const crudo = RAIZ + ".cache/crudo.mp4", salida = `${RAIZ}salida/${borrador ? "borrador" : "tutorial-alpha-omega"}.mp4`
mkdirSync(RAIZ + "salida", { recursive: true })
sonido()
const { serveUrl, puppeteerInstance, composition } = await prepara("Tutorial")
if (!quiere("portada")) {
  const t0 = Date.now(); let ultimo = -1
  await renderMedia({
    serveUrl, puppeteerInstance, composition, inputProps: composition.props, codec: "h264", outputLocation: crudo,
    concurrency: 3, imageFormat: "jpeg", jpegQuality: borrador ? 80 : 94, crf: borrador ? 24 : 17, x264Preset: borrador ? "veryfast" : "fast", pixelFormat: "yuv420p", colorSpace: "bt709",
    scale: borrador ? 0.5 : 1, audioCodec: "aac", audioBitrate: "320k", enforceAudioTrack: true, timeoutInMilliseconds: 120000,
    frameRange: de === undefined ? null : [de, a ?? composition.durationInFrames - 1],
    onProgress: ({ progress }) => { const p = Math.floor(progress * 20); if (p !== ultimo) { ultimo = p; console.log(`${p * 5} % · ${Math.round((Date.now() - t0) / 1000)} s`) } },
  })
  // Volumen: se mide, se sube lo que falte y un limitador cuida los picos.
  const mide = (f) => Number(/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(spawnSync("ffmpeg", ["-hide_banner", "-i", f, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr)[1])
  const medido = mide(crudo); let sube = -16 - medido
  for (let v = 0; v < 2; v++) {
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", crudo, "-c:v", "copy", "-af", `volume=${sube.toFixed(2)}dB,aresample=192000,alimiter=limit=0.82:attack=4:release=60:level=false,aresample=48000`, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", salida], { stdio: "inherit" })
    if (r.status) throw Error("No se ha podido ajustar el volumen")
    sube += -16 - mide(salida)
  }
  rmSync(crudo)
  console.log(`${salida} · ${(statSync(salida).size / 1e6).toFixed(1)} MB · ${mide(salida)} LUFS`)
}
if (!borrador) {
  await renderStill({ serveUrl, puppeteerInstance, composition: await selectComposition({ serveUrl, id: "Portada", puppeteerInstance }), inputProps: composition.props, output: RAIZ + "salida/portada.png", imageFormat: "png" })
  console.log(RAIZ + "salida/portada.png")
}
await puppeteerInstance.close({ silent: true })
