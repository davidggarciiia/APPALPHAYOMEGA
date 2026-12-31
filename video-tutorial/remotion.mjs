// Lo que comparten render.mjs y foto.mjs: empaquetar, abrir el navegador y calcular la línea de tiempo.
import { bundle } from "@remotion/bundler"
import { ensureBrowser, openBrowser, selectComposition } from "@remotion/renderer"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { cuando, linea } from "./src/tiempo.ts"
import { AIRE } from "./src/escenas.ts"

export const RAIZ = fileURLToPath(new URL("./", import.meta.url))
export const tiempos = () => linea(JSON.parse(readFileSync(RAIZ + "public/voz/voz.json", "utf8")), AIRE)
export { cuando }
export async function prepara(id) {
  await ensureBrowser()
  // symlinkPublicDir: las capturas pesan; se sirven desde su sitio en vez de copiarlas.
  const serveUrl = await bundle({ entryPoint: RAIZ + "src/index.ts", symlinkPublicDir: true, onProgress: () => {} })
  const puppeteerInstance = await openBrowser("chrome", { chromiumOptions: { gl: "angle" } })
  const composition = await selectComposition({ serveUrl, id, puppeteerInstance })
  return { serveUrl, puppeteerInstance, composition }
}
