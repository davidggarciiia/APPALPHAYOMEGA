import type { Ia } from "@alpha-omega/shared"
import { z } from "zod"

import { abrirSellado, sellar } from "./firmas.js"

/**
 * Qué IA se conecta lo dice la dirección a la que vuelve, que es lo único que no puede fingir:
 * el código de acceso solo llega ahí. Una dirección que no esté aquí no se acepta.
 */
export function iaDeVuelta(direccion: string): Ia | null {
  let url: URL
  try {
    url = new URL(direccion)
  } catch {
    return null
  }
  if (url.username !== "" || url.password !== "" || url.hash !== "") return null
  if (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    return "local"
  if (url.protocol !== "https:" || url.port !== "" || url.search !== "") return null
  if (
    ["claude.ai", "claude.com"].includes(url.hostname) &&
    url.pathname === "/api/mcp/auth_callback"
  )
    return "claude"
  if (
    url.hostname === "chatgpt.com" &&
    (url.pathname === "/connector_platform_oauth_redirect" ||
      /^\/connector\/oauth\/[\w-]{1,100}$/.test(url.pathname))
  )
    return "chatgpt"
  return null
}

/** Empresa a la que llegan los datos que se le pidan. Nulo: un programa del propio ordenador. */
export const EMPRESAS: Record<Ia, { nombre: string; empresa: string }> = {
  claude: { nombre: "Claude", empresa: "Anthropic" },
  chatgpt: { nombre: "ChatGPT", empresa: "OpenAI" },
  local: { nombre: "Un programa de este ordenador", empresa: "la IA que uses en él" },
}

const RegistradoSchema = z.object({ v: z.array(z.string()) })

/** El identificador contiene las direcciones, firmadas: registrarse no escribe nada en la base. */
export const registrarCliente = (direcciones: string[]): string =>
  `ao.${sellar("cliente", { v: direcciones })}`

/**
 * ¿Puede este cliente volver a esta dirección? Los que se registran aquí, solo a las suyas. Claude
 * y ChatGPT también se presentan con la dirección de su ficha pública, que no hace falta leer:
 * basta con que sea de su dominio, porque la vuelta ya está limitada a él.
 */
export function clientePermite(clienteId: string, vuelta: string): boolean {
  const ia = iaDeVuelta(vuelta)
  if (ia === null) return false
  if (clienteId.startsWith("ao.")) {
    const registrado = RegistradoSchema.safeParse(abrirSellado("cliente", clienteId.slice(3)))
    return registrado.success && registrado.data.v.some((suya) => mismaVuelta(suya, vuelta))
  }
  const dominio = dominioDe(clienteId)
  if (ia === "chatgpt") return dominio === "chatgpt.com"
  return dominio === "claude.ai" || dominio === "claude.com"
}

/** De qué IA es un cliente que ya entró. Al renovar no manda la dirección de vuelta. */
export function iasDeCliente(clienteId: string): Ia[] {
  if (clienteId.startsWith("ao.")) {
    const registrado = RegistradoSchema.safeParse(abrirSellado("cliente", clienteId.slice(3)))
    const ias = registrado.success ? registrado.data.v.map(iaDeVuelta) : []
    return [...new Set(ias.filter((ia) => ia !== null))]
  }
  const dominio = dominioDe(clienteId)
  if (dominio === "chatgpt.com") return ["chatgpt"]
  return dominio === "claude.ai" || dominio === "claude.com" ? ["claude", "local"] : []
}

function dominioDe(clienteId: string): string | null {
  try {
    const url = new URL(clienteId)
    return url.protocol === "https:" && url.port === "" ? url.hostname : null
  } catch {
    return null
  }
}

/** Un programa local elige puerto cada vez que arranca (RFC 8252, 7.3); el resto, exacta. */
function mismaVuelta(suya: string, vuelta: string): boolean {
  if (suya === vuelta) return true
  if (iaDeVuelta(suya) !== "local" || iaDeVuelta(vuelta) !== "local") return false
  const [a, b] = [new URL(suya), new URL(vuelta)]
  return a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search
}
