/**
 * Los iconos de la app: el emblema en oro sobre negro, desde el vector de la marca.
 *
 *   node tools/publicar/iconos.mjs
 *
 * El del móvil va dentro del APK: para cambiarlo hay que compilar otro. Los de la web basta con
 * publicarla.
 */
import { Buffer } from "node:buffer"
import { readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const AQUI = dirname(fileURLToPath(import.meta.url))
const MOVIL = resolve(AQUI, "../../apps/mobile")
const NEGRO = "#08090a"
const ORO = { luz: "#f0d27d", medio: "#d3ae50", sombra: "#bc8e29" }

const svg = readFileSync(join(AQUI, "emblema.svg"), "utf8")
const trazado = / d="([^"]+)"/.exec(svg)[1]
const [x0, y0, x1, y1] = /data-ink="([^"]+)"/.exec(svg)[1].split(" ").map(Number)

/** `alto` es lo que ocupa el emblema, de 0 a 1. Sin `fondo`, queda transparente. */
function dibujar(lado, alto, fondo) {
  const vista = (y1 - y0) / alto
  const origen = [(x0 + x1 - vista) / 2, (y0 + y1 - vista) / 2]
  const lienzo = `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="${origen.join(" ")} ${vista} ${vista}">
    <linearGradient id="oro" gradientUnits="userSpaceOnUse" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}">
      <stop offset=".1" stop-color="${ORO.luz}"/><stop offset=".55" stop-color="${ORO.medio}"/>
      <stop offset=".75" stop-color="${ORO.luz}"/><stop offset="1" stop-color="${ORO.sombra}"/>
    </linearGradient><path fill="url(#oro)" d="${trazado}"/></svg>`
  const imagen = sharp(Buffer.from(lienzo))
  return (fondo ? imagen.flatten({ background: fondo }) : imagen).png({ compressionLevel: 9 })
}

const ICONOS = [
  ["assets/icono-app.png", 1024, 0.68, NEGRO],
  // Android recorta este por su cuenta: solo se ven sus dos tercios centrales.
  ["assets/icono-android.png", 1024, 0.5],
  ["public/iconos/app-512.png", 512, 0.68, NEGRO],
  ["public/iconos/app-192.png", 192, 0.68, NEGRO],
  ["public/iconos/app-180.png", 180, 0.68, NEGRO],
  ["public/iconos/app-48.png", 48, 0.9, NEGRO],
]
for (const [ruta, lado, alto, fondo] of ICONOS) {
  await dibujar(lado, alto, fondo).toFile(join(MOVIL, ruta))
  console.log(`${ruta}  ${lado} px`)
}
