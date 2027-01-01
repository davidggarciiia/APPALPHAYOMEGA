/**
 * Se ejecuta al construir la API en el servidor: baja del almacén privado las figuras y las
 * demostraciones de los ejercicios, que no pueden estar en el repositorio, y las deja en
 * MEDIOS_DIR. El disco del plan gratuito no se conserva, pero lo construido sí.
 */
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { instalarMovimientos, manifiesto, partesDelArchivo } from "./movimientos.mjs"
import { spawn } from "node:child_process"
import { mkdirSync } from "node:fs"
import { pipeline } from "node:stream/promises"

const { MEDIOS_DIR, S3_BUCKET_MEDIOS: Bucket, S3_REGION, S3_ENDPOINT } = process.env
if (!MEDIOS_DIR || !Bucket) {
  console.log("Sin S3_BUCKET_MEDIOS: la API se publica sin vídeos de ejercicios")
  process.exit(0)
}
const cliente = new S3Client({
  region: S3_REGION,
  endpoint: S3_ENDPOINT,
  forcePathStyle: process.env.S3_FORZAR_RUTA === "true",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  },
  responseChecksumValidation: "WHEN_REQUIRED",
})
const partes = await partesDelArchivo(cliente, Bucket)
if (partes.length === 0) {
  throw Error("Falta el paquete original de medios en el almacén configurado.")
}
mkdirSync(MEDIOS_DIR, { recursive: true })
const tar = spawn("tar", ["xf", "-", "-C", MEDIOS_DIR], { stdio: ["pipe", "inherit", "inherit"] })
const fin = new Promise((resolver, rechazar) => {
  tar.on("error", rechazar)
  tar.on("exit", (codigo) => (codigo === 0 ? resolver() : rechazar(new Error(`tar: ${codigo}`))))
})
const copiar = pipeline(async function* () {
  for (const Key of partes) {
    const { Body } = await cliente.send(new GetObjectCommand({ Bucket, Key }))
    yield* Body
  }
}, tar.stdin)
await Promise.all([copiar, fin])
const archivos = await manifiesto()
await instalarMovimientos(cliente, Bucket, MEDIOS_DIR, archivos)
console.log(
  `Medios listos: ${partes.length} partes y ${archivos.length / 2} movimientos adicionales`,
)
