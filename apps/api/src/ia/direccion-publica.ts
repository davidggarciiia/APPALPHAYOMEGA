import { leerVariableOpcional } from "../config/entorno.js"

/**
 * Dirección con la que se llega a la API desde fuera, sin barra final. Render la da en
 * `RENDER_EXTERNAL_URL`; `API_URL_PUBLICA` manda sobre ella (dominio propio, túnel).
 */
export function direccionPublica(): string {
  const url = new URL(
    leerVariableOpcional(
      "API_URL_PUBLICA",
      leerVariableOpcional(
        "RENDER_EXTERNAL_URL",
        `http://localhost:${leerVariableOpcional("API_PORT", "3000")}`,
      ),
    ),
  )
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1"
  if (url.protocol !== "https:" && !local)
    throw new Error("La dirección pública de la API tiene que empezar por https://")
  return url.origin
}

/** Lo que se pega en la IA. Es también el destinatario de sus tokens. */
export const direccionMcp = (): string => `${direccionPublica()}/mcp`
