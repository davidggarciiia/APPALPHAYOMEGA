// Ejecutar con node apps/mobile/scripts/indice-fotos.mjs [--check].
// Metro necesita rutas literales para poder empaquetar cada imagen también sin conexión.
import { readFile, writeFile } from "node:fs/promises"
import { fileURLToPath, URL } from "node:url"
import { format, resolveConfig } from "prettier"

const ruta = (nombre) => fileURLToPath(new URL("../" + nombre, import.meta.url))
const carpeta = "src/entrenamiento/sesion/"
const archivo = ruta(carpeta + "recursos-foto.ts")
const nombres = JSON.parse(await readFile(ruta(carpeta + "nombres-foto.json"), "utf8"))
const ids = Object.keys(nombres)
const importaciones = []
const principales = []
const miniaturas = []
const equivalencias = new Map()
let bytesJpg = 0
let bytesWebp = 0
for (const id of ids) {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id))
    throw Error("Identificador de foto incorrecto " + id)
  if (!Array.isArray(nombres[id]) || !nombres[id].length) throw Error("Falta el nombre de " + id)
  for (const nombre of nombres[id]) {
    const clave = nombre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
    if (!clave) throw Error("Nombre vacío para " + id)
    const otro = equivalencias.get(clave)
    if (otro && otro !== id)
      throw Error("El nombre «" + nombre + "» se asignó a " + otro + " y a " + id)
    equivalencias.set(clave, id)
  }
  const jpg = "assets/color/" + id + ".jpg"
  const webp = "assets/color/mini/" + id + ".webp"
  const foto = await readFile(ruta(jpg))
  const mini = await readFile(ruta(webp))
  if (foto[0] !== 255 || foto[1] !== 216 || foto[2] !== 255)
    throw Error("Se necesita un JPEG para el PDF en " + jpg)
  if (mini.toString("ascii", 0, 4) !== "RIFF" || mini.toString("ascii", 8, 12) !== "WEBP")
    throw Error("Se necesita un WebP en " + webp)
  bytesJpg += foto.byteLength
  bytesWebp += mini.byteLength
  const ref = "foto_" + id.replaceAll("-", "_")
  importaciones.push(
    "import " + ref + ' from "../../../' + jpg + '"',
    "import " + ref + 'Mini from "../../../' + webp + '"',
  )
  principales.push(JSON.stringify(id) + ": " + ref)
  miniaturas.push(JSON.stringify(id) + ": " + ref + "Mini")
}

const tabla = (variable, elementos) =>
  "export const " +
  variable +
  " = {" +
  elementos.join(",\n") +
  "} as const satisfies Record<FotoActividad, ImageSourcePropType>"
const contenido = [
  "// Generado con node apps/mobile/scripts/indice-fotos.mjs a partir de nombres-foto.json.",
  'import type { ImageSourcePropType } from "react-native"',
  ...importaciones,
  'import type { FotoActividad } from "./foto-de-ejercicio"',
  "",
  tabla("fotosPrincipales", principales),
  "",
  tabla("miniaturas", miniaturas),
].join("\n")
const nuevo = await format(contenido, { ...(await resolveConfig(archivo)), filepath: archivo })
if (process.argv.includes("--check")) {
  const actual = await readFile(archivo, "utf8")
  if (actual.replace(/\r\n/g, "\n") !== nuevo.replace(/\r\n/g, "\n"))
    throw Error("Actualiza el índice con node apps/mobile/scripts/indice-fotos.mjs")
} else {
  await writeFile(archivo, nuevo)
}
console.log(
  ids.length +
    " fotos y " +
    equivalencias.size +
    " nombres. " +
    bytesJpg +
    " bytes en JPEG y " +
    bytesWebp +
    " en miniaturas.",
)
