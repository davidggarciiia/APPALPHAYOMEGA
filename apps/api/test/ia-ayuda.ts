import type { AddressInfo } from "node:net"

import { crearContextoIa } from "../src/ia/contexto-ia.js"
import type { ContextoIa, Herramienta } from "../src/ia/herramienta.js"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

type Rol = ContextoIa["usuario"]["rol"]
type EntornoIa = Awaited<ReturnType<typeof entornoEntrenamiento>> & {
  contexto: (rol?: Rol) => ContextoIa
  usar: <T = unknown>(cual: string, entrada?: Record<string, unknown>, rol?: Rol) => Promise<T>
}

/** La API escuchando de verdad y las herramientas usadas como lo haría el servidor MCP. */
export async function entornoIa(
  nombre: string,
  herramientas: readonly Herramienta[],
  limpiar?: Parameters<typeof entornoEntrenamiento>[1],
): Promise<EntornoIa> {
  const entorno = await entornoEntrenamiento(`ia-${nombre}`, limpiar)
  await entorno.app.listen(0, "127.0.0.1")
  const { port } = entorno.app.getHttpServer().address() as AddressInfo

  const contexto = (rol: Rol = "entrenador"): ContextoIa =>
    crearContextoIa(
      `http://127.0.0.1:${port}`,
      entorno.como(rol).Authorization.replace("Bearer ", ""),
      { id: entorno.ids[rol]!, rol },
    )

  async function usar<T = unknown>(
    cual: string,
    entrada: Record<string, unknown> = {},
    rol: Rol = "entrenador",
  ): Promise<T> {
    const elegida = herramientas.find((h) => h.nombre === cual && h.roles.includes(rol))
    if (!elegida) throw new Error(`No hay herramienta ${cual} para ${rol}`)
    return (await elegida.hacer(contexto(rol), elegida.entrada.parse(entrada) as never)) as T
  }

  return { ...entorno, contexto, usar }
}
