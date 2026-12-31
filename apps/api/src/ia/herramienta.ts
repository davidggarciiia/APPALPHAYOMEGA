import type { Rol } from "@alpha-omega/shared"
import { z } from "zod"

type Metodo = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

/** Mensaje para la IA: qué ha fallado y qué puede hacer. Nunca lleva detalles internos. */
export class ErrorDeHerramienta extends Error {}

/** La API ha rechazado la petición. `codigo` es el de los contratos, si lo hay. */
export class ErrorDeLaApi extends ErrorDeHerramienta {
  constructor(
    readonly estado: number,
    readonly codigo: string | null,
    mensaje: string,
  ) {
    super(mensaje)
  }
}

export type ContextoIa = {
  usuario: { id: string; rol: Extract<Rol, "entrenador" | "nutricionista"> }
  /** Hoy en Europe/Madrid, `AAAA-MM-DD`. */
  hoy: string
  /**
   * Llama a la propia API como la persona conectada: pasa por los mismos guards, permisos y
   * validaciones que la app. Es la única vía de una herramienta a los datos.
   */
  pedir<T>(metodo: Metodo, ruta: string, cuerpo?: unknown): Promise<T>
}

/**
 * - `lectura`: no cambia nada.
 * - `escritura`: añade o corrige algo que se puede volver a cambiar.
 * - `delicada`: le llega a otra persona o cuesta deshacerlo. La IA debe pedir confirmación.
 */
export type TipoDeHerramienta = "lectura" | "escritura" | "delicada"

export type Herramienta = {
  /** Verbo y objeto en snake_case, sin tildes: `crear_cliente`. */
  nombre: string
  titulo: string
  /** Para la IA: qué hace, cuándo usarla y qué necesita antes. */
  descripcion: string
  tipo: TipoDeHerramienta
  roles: readonly ContextoIa["usuario"]["rol"][]
  entrada: z.ZodObject
  hacer(contexto: ContextoIa, entrada: never): Promise<unknown>
}

/** Declara una herramienta con la entrada ya tipada en `hacer`. */
export function herramienta<E extends z.ZodObject>(
  definicion: Omit<Herramienta, "entrada" | "hacer"> & {
    entrada: E
    hacer(contexto: ContextoIa, entrada: z.output<E>): Promise<unknown>
  },
): Herramienta {
  return definicion as Herramienta
}

/** Valida con el contrato de la API antes de llamarla y dice qué campo falla y por qué. */
export function validar<T>(esquema: z.ZodType<T>, datos: unknown): T {
  const resultado = esquema.safeParse(datos)
  if (resultado.success) return resultado.data
  const fallos = resultado.error.issues
    .slice(0, 8)
    .map(({ path, message }) => `${path.join(".") || "datos"}: ${message}`)
  throw new ErrorDeHerramienta(`Hay datos que no valen. ${fallos.join("; ")}`)
}
