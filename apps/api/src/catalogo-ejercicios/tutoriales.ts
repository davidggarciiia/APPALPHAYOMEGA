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
const normalizar = (nombre: string) => nombre.normalize("NFC").trim().toLowerCase()

// Solo parejas de vídeo y póster revisadas por postura, material y rótulos.
// No se importan guías, fichas ni permisos del ejercicio que prestó el movimiento.
// Los sinónimos de búsqueda nunca intervienen en la selección de medios.
const movimientosRevisados = new Map([
  ["sentadilla con peso corporal", "sentadilla en cuclillas (potty squat)"],
  ["puente de glúteos con minibanda", "elevación de cadera con banda elástica"],
])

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
  const normalizado = normalizar(nombre)
  const clave = huella(normalizado)
  const [propio, guia] = await Promise.all([
    pareja(carpeta, clave, "movimiento"),
    pareja(carpeta, clave, "guia"),
  ])
  // Respeta también los enlaces anteriores si ya se incorporó el vídeo propio.
  if (version !== undefined) {
    if (propio?.descriptor.version === version) return propio
    if (guia?.descriptor.version === version) return guia
  }
  const origen = movimientosRevisados.get(normalizado)
  const compartido =
    origen && (!propio || version !== undefined)
      ? await pareja(carpeta, huella(origen), "movimiento")
      : null
  if (version !== undefined) return compartido?.descriptor.version === version ? compartido : null
  const movimiento = propio ?? compartido
  if (movimiento && guia) movimiento.descriptor.versionGuia = guia.descriptor.version
  return movimiento ?? guia
}
