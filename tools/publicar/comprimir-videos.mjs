/**
 * Prepara las demostraciones de los ejercicios para el servidor: de 6,4 GB a unos 750 MB.
 * Uso: node tools/publicar/comprimir-videos.mjs <carpeta tutoriales-ao> <salida>
 * Necesita ffmpeg en el PATH y una gráfica Intel. Omite lo ya hecho, así que se puede cortar y retomar.
 */
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs"
import { join } from "node:path"

const [origen, destino] = process.argv.slice(2)
if (!origen || !destino) throw new Error("Indica la carpeta de tutoriales y la de salida")

/** Movimientos aproximados que el entrenador tiene que revisar antes de enseñarlos. */
const SIN_REVISAR = [
  "Curl femoral boca abajo asistido",
  "Curl de bíceps alterno con barra",
  "Dominadas en banco",
  "Jalón con curl de bíceps en polea",
  "Remo con extensión en banco inclinado en polea con cuerda",
  "Curl femoral tumbado con mancuerna",
  "Step-up con zancada con mancuernas",
  "Step-up con sentadilla dividida con mancuernas",
  "Peso muerto en máquina",
  "Curl femoral tumbado en máquina (sube con dos piernas, baja con una)",
  "Lanzamiento de pecho con salida en carrera con balón medicinal",
  "Volteo de neumático",
  "Pájaros boca arriba en polea",
  "Tirón con giro en polea",
  "Giro de columna",
]
const clave = (nombre) =>
  createHash("sha256")
    .update(nombre.normalize("NFC").trim().toLowerCase())
    .digest("hex")
    .slice(0, 24)

const entrada = join(origen, "movimiento")
const salida = join(destino, "movimiento")
mkdirSync(salida, { recursive: true })

const excluidos = new Set(SIN_REVISAR.map(clave))
for (const nombre of SIN_REVISAR)
  if (!existsSync(join(entrada, clave(nombre) + ".mp4"))) console.log(`Sin vídeo: ${nombre}`)

const convertir = (argumentos, archivo) =>
  new Promise((resolver, rechazar) => {
    const temporal = join(salida, "_" + archivo)
    const proceso = spawn(
      "ffmpeg",
      ["-y", "-hide_banner", "-loglevel", "error", ...argumentos, temporal],
      {
        stdio: ["ignore", "inherit", "inherit"],
      },
    )
    proceso.on("error", rechazar)
    proceso.on("exit", (codigo) => {
      if (codigo !== 0) return rechazar(new Error(`${archivo}: ffmpeg terminó con ${codigo}`))
      renameSync(temporal, join(salida, archivo))
      resolver()
    })
  })

const claves = readdirSync(entrada)
  .filter((archivo) => archivo.endsWith(".mp4"))
  .map((archivo) => archivo.slice(0, -4))
  .filter((c) => !excluidos.has(c))
let hechos = 0
async function preparar(c) {
  if (!existsSync(join(salida, c + ".mp4")))
    await convertir(
      // La tarjeta gráfica tarda un tercio que el procesador con la misma calidad y tamaño.
      // prettier-ignore
      ["-hwaccel", "d3d11va", "-i", join(entrada, c + ".mp4"),
       "-vf", "fps=24,scale=480:-2:flags=bicubic,format=nv12", "-c:v", "h264_qsv", "-preset", "veryslow",
       "-global_quality", "44", "-look_ahead", "1", "-look_ahead_depth", "40", "-bf", "3", "-g", "240",
       "-an", "-movflags", "+faststart"],
      c + ".mp4",
    )
  if (!existsSync(join(salida, c + ".jpg")))
    await convertir(
      ["-i", join(entrada, c + ".jpg"), "-vf", "scale=480:-2:flags=lanczos", "-q:v", "6"],
      c + ".jpg",
    )
  if (++hechos % 50 === 0) console.log(`${hechos} de ${claves.length}`)
}
const cola = [...claves]
await Promise.all(
  Array.from({ length: 2 }, async () => {
    for (let c = cola.shift(); c; c = cola.shift()) await preparar(c)
  }),
)
console.log(`Terminado: ${hechos} demostraciones, ${excluidos.size} pendientes de revisión`)
