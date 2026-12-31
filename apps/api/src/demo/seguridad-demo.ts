import { leerVariable, leerVariableOpcional } from "../config/entorno.js"

/**
 * Límites de los datos de demostración. El sembrado puede lanzarse contra la base de
 * producción, así que solo escribe si se le dice dos veces a cuál, y solo crea, cambia o borra
 * las cuentas de su dominio reservado, lo que cuelga de ellas y sus leads.
 */

/** Dominio reservado (RFC 2606): ningún correo real acaba así. */
export const DOMINIO_DEMO = "demo.alphaomega.test"

/** Filtro de las cuentas de demostración. Un entrenador nunca lo es, aunque use el dominio. */
export const CUENTAS_DEMO = {
  email: { endsWith: `@${DOMINIO_DEMO}` },
  rol: { in: ["cliente", "nutricionista"] },
} satisfies { email: { endsWith: string }; rol: { in: ("cliente" | "nutricionista")[] } }

/**
 * Los leads no tienen correo. En España no hay números que empiecen por 4 y el formulario los
 * rechaza (`normalizarTelefono`): con este prefijo y esta campaña no puede haber uno real.
 */
export const LEADS_DEMO = { telefono: { startsWith: "+34400000" }, campana: "demo" }

export function esCorreoDemo(email: string): boolean {
  return email.trim().toLowerCase().endsWith(`@${DOMINIO_DEMO}`)
}

/** `servidor/base` a los que se conectaría este proceso. */
export function destinoDemo(): string {
  return `${leerVariableOpcional("POSTGRES_HOST", "localhost")}/${leerVariable("POSTGRES_DB")}`
}

/** `null` si se puede escribir en `destino`; si no, qué falta. */
export function motivoParaNoEscribir(
  destino: string,
  argumentos: readonly string[],
  demoBase: string | undefined,
): string | null {
  if (!argumentos.includes("--confirmar"))
    return `Simulación: no se escribe nada. Para escribir, añade --confirmar y DEMO_BASE=${destino}`
  if (demoBase !== destino)
    return `DEMO_BASE ${demoBase ? `es «${demoBase}» y` : "está sin definir y"} el destino es «${destino}»: no se escribe nada.`
  return null
}
