import { createHmac, timingSafeEqual } from "node:crypto"

import { leerSecretoJwt } from "../../config/entorno.js"

/**
 * Cada uso firma con una clave distinta salida del secreto de la API: lo firmado para una cosa
 * (el acceso de una IA) no vale para otra (el acceso a la app), aunque se parezcan.
 */
type Uso = "acceso" | "cliente" | "solicitud"

export function claveDe(uso: Uso): string {
  return createHmac("sha256", leerSecretoJwt()).update(`alpha-omega:ia:${uso}`).digest("base64url")
}

/** Datos legibles pero no modificables, para no guardar nada antes de que alguien entre. */
export function sellar(uso: Uso, datos: unknown): string {
  const cuerpo = Buffer.from(JSON.stringify(datos)).toString("base64url")
  return `${cuerpo}.${selloDe(uso, cuerpo)}`
}

export function abrirSellado(uso: Uso, sellado: string): unknown {
  const [cuerpo = "", sello = "", ...resto] = sellado.split(".")
  const esperado = Buffer.from(selloDe(uso, cuerpo))
  const recibido = Buffer.from(sello)
  if (
    resto.length > 0 ||
    esperado.length !== recibido.length ||
    !timingSafeEqual(esperado, recibido)
  )
    return null
  return JSON.parse(Buffer.from(cuerpo, "base64url").toString("utf8")) as unknown
}

const selloDe = (uso: Uso, cuerpo: string): string =>
  createHmac("sha256", claveDe(uso)).update(cuerpo).digest("base64url")
