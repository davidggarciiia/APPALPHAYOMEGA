/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- módulo JavaScript del despliegue, ejecutado directamente por Node */
import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { URL } from "node:url"
import { join } from "node:path"
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3"

const huella = (datos) => createHash("sha256").update(datos).digest("hex")
const parte = /^parte-\d{3}$/
const extensiones = ["mp4", "jpg"]
const huellaValida = /^[0-9a-f]{64}$/

// El tar original y los vídeos nuevos comparten almacén. No concatenar otros objetos al tar.
export async function partesDelArchivo(cliente, Bucket) {
  const partes = []
  let ContinuationToken
  do {
    const r = await cliente.send(
      new ListObjectsV2Command({ Bucket, Prefix: "parte-", ContinuationToken }),
    )
    for (const objeto of r.Contents ?? []) if (parte.test(objeto.Key)) partes.push(objeto.Key)
    if (
      r.IsTruncated &&
      (!r.NextContinuationToken || r.NextContinuationToken === ContinuationToken)
    )
      throw Error("Respuesta incompleta al enumerar los medios.")
    ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined
  } while (ContinuationToken)
  partes.sort()
  if (partes.some((nombre, i) => nombre !== "parte-" + String(i).padStart(3, "0")))
    throw Error("Faltan partes del paquete original de medios.")
  return partes
}

export function archivosRevisados(parejas) {
  if (!Array.isArray(parejas) || new Set(parejas.map((p) => p.clave)).size !== parejas.length)
    throw Error("Manifiesto de vídeos inválido o con duplicados.")
  return parejas.flatMap(({ clave, nombre, mp4, jpg }) => {
    if (
      typeof nombre !== "string" ||
      !nombre.trim() ||
      huella(nombre.normalize("NFC").trim().toLowerCase()).slice(0, 24) !== clave ||
      typeof mp4 !== "string" ||
      typeof jpg !== "string" ||
      !huellaValida.test(mp4) ||
      !huellaValida.test(jpg)
    )
      throw Error("Falta la pareja revisada o el nombre del movimiento no corresponde.")
    return extensiones.map((ext) => {
      const sha = ext === "mp4" ? mp4 : jpg
      return {
        nombre: clave + "." + ext,
        sha,
        Key: "tutoriales/" + sha + "." + ext,
        ContentType: ext === "mp4" ? "video/mp4" : "image/jpeg",
      }
    })
  })
}

export async function manifiesto() {
  return archivosRevisados(
    JSON.parse(await readFile(new URL("./movimientos.json", import.meta.url), "utf8")),
  )
}
function comprobar(datos, a) {
  if (!datos?.length || datos.length > 45 * 1024 * 1024 || huella(datos) !== a.sha)
    throw Error("El archivo no coincide con la versión revisada de " + a.nombre)
  return datos
}
async function obtener(cliente, Bucket, a) {
  const { Body, ContentLength } = await cliente.send(new GetObjectCommand({ Bucket, Key: a.Key }))
  if (!Body || ContentLength > 45 * 1024 * 1024) throw Error("Objeto de medios inválido.")
  return comprobar(await Body.transformToByteArray(), a)
}

async function porLotes(archivos, tarea) {
  for (let i = 0; i < archivos.length; i += 4)
    await Promise.all(archivos.slice(i, i + 4).map(tarea))
}

/** Solo lee las parejas aprobadas. Ante un archivo alterado se detiene antes de la primera escritura. */
export async function publicarMovimientos(
  cliente,
  Bucket,
  carpeta,
  archivos,
  { simular = false } = {},
) {
  const local = async (a) => comprobar(await readFile(join(carpeta, a.nombre)), a)
  await porLotes(archivos, local)
  if (simular) return
  await porLotes(archivos, async (a) => {
    try {
      await obtener(cliente, Bucket, a)
      return
    } catch (e) {
      if (e?.$metadata?.httpStatusCode !== 404 && e.name !== "NoSuchKey") throw e
    }
    await cliente.send(
      new PutObjectCommand({
        Bucket,
        Key: a.Key,
        Body: await local(a),
        ContentType: a.ContentType,
      }),
    )
    await obtener(cliente, Bucket, a)
  })
}

export async function instalarMovimientos(cliente, Bucket, raiz, archivos) {
  const carpeta = join(raiz, "tutoriales", "movimiento")
  await mkdir(carpeta, { recursive: true })
  await porLotes(archivos, async (a) => {
    const ruta = join(carpeta, a.nombre)
    // Si el paquete original ya contiene el movimiento, comprobar que sea exactamente el aprobado.
    try {
      comprobar(await readFile(ruta), a)
      return
    } catch (e) {
      if (e.code !== "ENOENT") throw e
    }
    await writeFile(ruta, await obtener(cliente, Bucket, a), { flag: "wx" })
  })
}
