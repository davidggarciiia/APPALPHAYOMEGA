import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { lstat } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import type { VideoEjercicio } from "@alpha-omega/shared"

import { leerVariableOpcional } from "../config/entorno.js"

function buscarCarpeta(): string | null {
  let actual = process.cwd()
  for (;;) {
    const carpeta = join(actual, "build", "tutoriales-ao")
    if (existsSync(carpeta) || existsSync(join(actual, "packages", "shared", "package.json")))
      return carpeta
    const padre = dirname(actual)
    if (padre === actual) return null
    actual = padre
  }
}

const predeterminada = buscarCarpeta()
const huella = (texto: string) => createHash("sha256").update(texto).digest("hex").slice(0, 24)

type Tutorial = { descriptor: VideoEjercicio; video: string; poster: string }

/** No se leen los vídeos al paginar. Si cambia un archivo se renuevan ambas URL de su pareja. */
async function pareja(
  carpeta: string,
  clave: string,
  tipo: VideoEjercicio["tipo"],
): Promise<Tutorial | null> {
  const base = join(carpeta, tipo, clave)
  const video = base + ".mp4"
  const poster = base + ".jpg"
  const archivos = await Promise.all([video, poster].map((ruta) => lstat(ruta).catch(() => null)))
  if (archivos.some((a) => !a?.isFile() || !a.size)) return null
  const version = huella(
    JSON.stringify([clave, tipo, ...archivos.map((a) => [a?.size, a?.mtimeMs, a?.ctimeMs])]),
  )
  return { descriptor: { tipo, version }, video, poster }
}

/** Una guía consultada antes de incorporar la demostración sigue siendo accesible por su versión. */
export async function tutorialDe(nombre: string, version?: string): Promise<Tutorial | null> {
  const configurada = leerVariableOpcional("TUTORIALES_DIR", "")
  const carpeta = configurada ? resolve(configurada) : predeterminada
  if (!carpeta) return null
  const clave = huella(nombre.normalize("NFC").trim().toLowerCase())
  const [movimiento, guia] = await Promise.all([
    pareja(carpeta, clave, "movimiento"),
    pareja(carpeta, clave, "guia"),
  ])
  if (version !== undefined)
    return [movimiento, guia].find((t) => t?.descriptor.version === version) ?? null
  if (movimiento && guia) movimiento.descriptor.versionGuia = guia.descriptor.version
  return movimiento ?? guia
}
