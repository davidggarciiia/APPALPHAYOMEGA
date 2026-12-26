import { ErrorDeRed, ErrorDelServidor } from "../lib/api"

/** Ningún mensaje incorpora el enlace, la dirección o el cuerpo de la respuesta. */
export function errorDeEnvio(causa: unknown): string {
  if (causa instanceof ErrorDeRed) return "No hemos podido conectar. Revisa tu conexión."
  if (causa instanceof ErrorDelServidor && causa.codigo === 429)
    return "Demasiados intentos. Espera un momento antes de volver a intentarlo."
  return "No hemos podido completar la solicitud. Inténtalo de nuevo en un momento."
}
