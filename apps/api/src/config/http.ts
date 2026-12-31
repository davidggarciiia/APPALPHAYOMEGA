import type { NestExpressApplication } from "@nestjs/platform-express"
import compression from "compression"
import { isIP } from "node:net"
import { leerVariableOpcional } from "./entorno.js"

/** Admite el patrón máximo, incluidas indicaciones UTF-8, sin cuerpos ilimitados. */
export function configurarCuerposHttp(app: NestExpressApplication): void {
  app.set("x-powered-by", false)
  app.use(
    (
      peticion: { secure: boolean },
      respuesta: { setHeader(nombre: string, valor: string): void },
      siguiente: () => void,
    ) => {
      respuesta.setHeader("X-Content-Type-Options", "nosniff")
      respuesta.setHeader("X-Frame-Options", "DENY")
      respuesta.setHeader("Referrer-Policy", "no-referrer")
      respuesta.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
      respuesta.setHeader("Cache-Control", "no-store")
      if (peticion.secure) respuesta.setHeader("Strict-Transport-Security", "max-age=31536000")
      siguiente()
    },
  )
  // Las agendas y los resúmenes son JSON muy repetitivo y, comprimidos, pesan una décima
  // parte: con la mala cobertura de un gimnasio se nota. Las fotos y los vídeos ya vienen
  // comprimidos y pasan tal cual, igual que lo que no llega a 1 kB.
  app.use(compression({ threshold: 1024 }))
  // Lo que se envía sin cuenta no necesita más: nadie de fuera puede hacer leer 8 MB a la API.
  for (const [ruta, tope] of [
    ["/auth", 16_384],
    ["/leads", 8_192],
    ["/oauth", 32_768],
    ["/mcp", 1_048_576],
  ] as const)
    app.use(
      ruta,
      (
        peticion: { method: string; headers: Record<string, string | undefined> },
        respuesta: { status(codigo: number): { end(): void } },
        siguiente: () => void,
      ) => {
        const bytes = Number(peticion.headers["content-length"] ?? Number.NaN)
        if (peticion.method === "POST" && !(bytes <= tope)) respuesta.status(413).end()
        else siguiente()
      },
    )
  // Sin descomprimir: 8 kB de gzip se convertían en 8 MB antes de saber quién los enviaba.
  app.useBodyParser("json", { limit: "8mb", inflate: false })
  const texto = leerVariableOpcional("API_PROXIES_CONFIABLES", "").trim()
  const proxies = texto === "" ? [] : texto.split(",").map((direccion) => direccion.trim())
  for (const proxy of proxies) {
    const [direccion = "", prefijo, extra] = proxy.split("/")
    const version = isIP(direccion)
    const bits = version === 4 ? 32 : 128
    if (
      version === 0 ||
      extra !== undefined ||
      (prefijo !== undefined &&
        (!/^\d+$/.test(prefijo) || Number(prefijo) < 1 || Number(prefijo) > bits))
    ) {
      throw new Error(
        "API_PROXIES_CONFIABLES debe contener solo IP o redes CIDR restringidas, separadas por comas",
      )
    }
  }
  // Nunca confiar por número de saltos o en cualquier cabecera enviada por el cliente.
  app.set("trust proxy", proxies.length === 0 ? false : proxies)
}
