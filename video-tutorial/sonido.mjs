// Música y efectos a la medida del vídeo: node sonido.mjs  (render.mjs ya lo llama cuando cambia algún tiempo)
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { AIRE, AVISOS, LADO } from "./src/escenas.ts"
import { compila } from "./src/pista.ts"
import { cuando, linea } from "./src/tiempo.ts"

const RAIZ = fileURLToPath(new URL("./", import.meta.url)), lee = (f) => JSON.parse(readFileSync(RAIZ + f, "utf8"))

export function sonido() {
  const l = linea(lee("public/voz/voz.json"), AIRE)
  const tomas = Object.fromEntries(readdirSync(RAIZ + "public/capturas").filter((x) => existsSync(`${RAIZ}public/capturas/${x}/toma.json`)).map((x) => [x, lee(`public/capturas/${x}/toma.json`)]))
  const p = compila(l, tomas), escena = (id) => l.escenas.find((e) => e.id === id)
  const lado = (t) => ({ d: 0.3, i: -0.3 })[LADO[l.escenas.findLast((e) => e.de <= t)?.cap] ?? "d"]
  const tiempos = JSON.stringify({
    total: l.total,
    capitulos: l.capitulos,
    voz: l.escenas.flatMap((e) => e.trozos.map((q) => [q.desde, q.desde + q.recorte[1] - q.recorte[0]])),
    toques: p.tramos.flatMap((s) => s.toques.map((q) => [q.t, lado(q.t)])),
    relevos: p.tramos.filter((s) => s.llega === "cambio" && !s.primera).map((s) => s.de),
    fundidos: p.tramos.filter((s) => s.llega && s.llega !== "cambio").map((s) => s.de),
    avisos: AVISOS.map(([id, en, tipo]) => [cuando(escena(id), en), tipo]),
    lema: cuando(escena("cierra"), "lema"),
  })
  const huella = createHash("sha1").update(tiempos).update(readFileSync(RAIZ + "sonido/cama.py")).digest("hex")
  const marca = RAIZ + ".cache/cama.sha1", salida = RAIZ + "public/sonido/cama.wav"
  if (existsSync(salida) && existsSync(marca) && readFileSync(marca, "utf8") === huella) return console.log("Sonido: sin cambios")
  mkdirSync(RAIZ + "public/sonido", { recursive: true }); mkdirSync(RAIZ + ".cache", { recursive: true })
  writeFileSync(RAIZ + ".cache/tiempos.json", tiempos)
  const r = spawnSync("uv", ["run", "-q", "--no-project", "--with", "numpy==2.6.0", "--with", "scipy", "--with", "soundfile==0.14.0", "python", RAIZ + "sonido/cama.py", RAIZ + ".cache/tiempos.json", salida], { stdio: "inherit" })
  if (r.status) throw Error("No se ha podido generar el sonido")
  writeFileSync(marca, huella)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) sonido()
