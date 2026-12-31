import { hoyEnMadrid } from "../agenda/fechas.js"
import { ErrorDeHerramienta, ErrorDeLaApi, type ContextoIa } from "./herramienta.js"

/** Lo que dice la API cuando rechaza algo, sin repetir lo enviado. */
function leerFallo(estado: number, texto: string): ErrorDeLaApi {
  let codigo: string | null = null
  let mensaje = ""
  try {
    const cuerpo = JSON.parse(texto) as Record<string, unknown>
    const dicho = cuerpo.mensaje ?? cuerpo.message
    if (typeof cuerpo.codigo === "string") codigo = cuerpo.codigo
    if (typeof dicho === "string") mensaje = dicho
    if (Array.isArray(cuerpo.campos)) mensaje += ` (${cuerpo.campos.join(", ")})`
  } catch {
    /* Un cuerpo que no es JSON no aporta nada útil. */
  }
  if (estado >= 500) mensaje = "La app ha fallado al hacerlo. Prueba otra vez en un momento."
  else if (estado === 404) mensaje ||= "No existe o no tienes acceso."
  else if (estado === 403) mensaje = "Tu cuenta no tiene permiso para esto."
  return new ErrorDeLaApi(estado, codigo, mensaje || `La app ha respondido ${estado}.`)
}

/** `token` es de acceso a la API, de vida corta. No sale de este proceso. */
export function crearContextoIa(
  base: string,
  token: string,
  usuario: ContextoIa["usuario"],
): ContextoIa {
  return {
    usuario,
    hoy: hoyEnMadrid(),
    async pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
      // Un identificador inventado por la IA («../usuarios») no puede llevar a otra ruta.
      const url = new URL(`${base}${ruta}`)
      if (url.origin !== base || url.pathname !== ruta.split("?")[0])
        throw new ErrorDeHerramienta("Ese identificador no es válido.")
      const respuesta = await fetch(url, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(cuerpo !== undefined && { "Content-Type": "application/json" }),
        },
        ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
        signal: AbortSignal.timeout(30_000),
      })
      const texto = await respuesta.text()
      if (!respuesta.ok) throw leerFallo(respuesta.status, texto)
      return (texto === "" ? null : JSON.parse(texto)) as T
    },
  }
}
