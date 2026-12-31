// Fotos sueltas para revisar: node foto.mjs salida escena:instante … (o cuadros sueltos, o «cada:120»)
import { renderStill } from "@remotion/renderer"
import { mkdirSync, rmSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { cuando, prepara, RAIZ, tiempos } from "./remotion.mjs"

const [salida, ...pide] = process.argv.slice(2), l = tiempos(), dir = RAIZ + "pruebas/" + salida + "/"
const cuadros = pide.flatMap((x) => {
  if (/^\d+$/.test(x)) return [Number(x)]
  const [a, b] = x.split(":")
  if (a === "cada") return Array.from({ length: Math.ceil(l.total / b) }, (_, i) => i * b)
  const e = l.escenas.find((y) => y.id === a) ?? l.capitulos.find((c) => c.id === a)
  if (!e) throw Error("No hay escena «" + a + "»")
  return [b === undefined ? Math.round((e.de + e.a) / 2) : /^\d+$/.test(b) ? e.de + Number(b) : cuando(e, b)]
})
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const { serveUrl, puppeteerInstance, composition } = await prepara("Tutorial")
console.log("total", composition.durationInFrames, (composition.durationInFrames / 30).toFixed(1) + " s")
let i = 0
for (const frame of cuadros) await renderStill({ serveUrl, puppeteerInstance, composition, inputProps: { ...composition.props, mudo: true }, frame: Math.min(frame, composition.durationInFrames - 1), output: dir + String(i++).padStart(3, "0") + ".jpg", imageFormat: "jpeg", jpegQuality: 88 })
await puppeteerInstance.close({ silent: true })
const col = cuadros.length > 6 ? 3 : 2, ancho = cuadros.length > 6 ? 660 : 960, filas = Math.ceil(cuadros.length / col)
spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", dir + "%03d.jpg", "-vf", `scale=${ancho}:-1,tile=${col}x${filas}:padding=6:color=gray`, "-frames:v", "1", RAIZ + "pruebas/" + salida + ".jpg"], { stdio: "inherit" })
console.log(cuadros.join(" "))
