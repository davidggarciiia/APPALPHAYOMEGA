// Hoja de contacto de vídeos ya producidos: node hojavideo.mjs salida.jpg carpeta índices [fotogramas]
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { RAIZ } from "./navegador.mjs"
const [salida, carpeta, idx, nf = 6, col = 2] = process.argv.slice(2)
const cat = JSON.parse(readFileSync(join(RAIZ, "build/animaciones-3d/catalogo.json"), "utf8")), t = mkdtempSync(join(tmpdir(), "hv-"))
const L = idx.split(",").flatMap((x) => { const [a, b = a] = x.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, k) => a + k) })
L.forEach((i, n) => {
  const f = join(carpeta, cat[i].clave + ".mp4"), d = +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f])
  const e = [], w = []
  for (let k = 0; k < nf; k++) { e.push("-ss", String((d * (k + 0.6)) / nf), "-i", f); w.push(`[${k}:v]scale=232:-1:flags=area[v${k}]`) }
  execFileSync("ffmpeg", ["-v", "error", "-y", ...e, "-filter_complex", w.join(";") + ";" + w.map((_, k) => `[v${k}]`).join("") + `hstack=${nf}`, "-frames:v", "1", join(t, String(n).padStart(3, "0") + ".png")])
})
execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", join(t, "%03d.png"), "-vf", `tile=${col}x${Math.ceil(L.length / col)}:padding=6:color=0x444444`, "-frames:v", "1", "-q:v", "3", salida])
rmSync(t, { recursive: true, force: true })
