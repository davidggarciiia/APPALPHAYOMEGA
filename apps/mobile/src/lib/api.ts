import { z } from "zod"
import {
  AsignacionesDeNutricionistaSchema,
  EstadoSaludSchema,
  FichaDeUsuarioSchema,
  ListadoAsignadosSchema,
  ListadoUsuariosSchema,
  PerfilPropioSchema,
  ResultadoDeEnvioSchema,
  SesionSchema,
  UsuarioCreadoSchema,
  type AsignacionesDeNutricionista,
  type CambiosDePerfil,
  type CambiosDeUsuario,
  type CrearUsuario,
  type Credenciales,
  type EstadoSalud,
  type FichaDeUsuario,
  type FiltrosDeListado,
  type ListadoAsignados,
  type ListadoUsuarios,
  type PerfilPropio,
  type ResultadoDeEnvio,
  type Sesion,
  type UsuarioCreado,
} from "@alpha-omega/shared"

import { ESPERA_ARRANQUE_MS, ESPERA_CORREO_MS, pedir } from "./http"
import type { PeticionAutenticada } from "./peticion-autenticada"

export { ErrorDeSesion, ErrorDePermiso, ErrorDeRed, ErrorDelServidor } from "./http"

const SinContenidoSchema = z.unknown().transform(() => undefined)

/** Toda respuesta se valida con su contrato antes de llegar a una pantalla. */
export async function consultarSalud(): Promise<EstadoSalud> {
  return EstadoSaludSchema.parse(await pedir("/salud"))
}

/** Avisa al servidor de que hay alguien y dice si ha llegado a contestar. */
export const despertarApi = (): Promise<boolean> =>
  pedir("/salud", {}, ESPERA_ARRANQUE_MS).then(
    () => true,
    () => false,
  )

export async function iniciarSesion(credenciales: Credenciales): Promise<Sesion> {
  return SesionSchema.parse(
    await pedir(
      "/auth/login",
      { method: "POST", body: JSON.stringify(credenciales) },
      ESPERA_ARRANQUE_MS,
    ),
  )
}

export async function refrescarSesion(tokenRefresco: string): Promise<Sesion> {
  const respuesta = pedir("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ tokenRefresco }),
  })
  // En la web los contratos se construyen al usar el primero, y en un móvil lento se nota. Con la
  // petición ya en camino se aprovecha la espera: después retrasaría los datos de la pantalla.
  SesionSchema.safeParse(null)
  return SesionSchema.parse(await respuesta)
}

export async function cerrarSesionEnServidor(tokenRefresco: string): Promise<void> {
  await pedir("/auth/logout", { method: "POST", body: JSON.stringify({ tokenRefresco }) })
}

export async function activarCuenta(token: string, contrasena: string): Promise<void> {
  await pedir("/auth/activar", { method: "POST", body: JSON.stringify({ token, contrasena }) })
}

export async function leerPerfil(
  peticion: PeticionAutenticada,
  signal?: AbortSignal,
): Promise<PerfilPropio> {
  return peticion("/perfil", PerfilPropioSchema, { signal })
}

export async function guardarPerfil(
  peticion: PeticionAutenticada,
  cambios: CambiosDePerfil,
): Promise<PerfilPropio> {
  return peticion("/perfil", PerfilPropioSchema, {
    method: "PATCH",
    body: JSON.stringify(cambios),
  })
}

/**
 * La cartera que ve el entrenador.
 *
 * Los filtros vacios no se envian. Mandar `buscar=` o `rol=` sin valor haria que
 * el servidor rechazara la peticion entera por no tener la forma esperada.
 */
export async function listarUsuarios(
  peticion: PeticionAutenticada,
  filtros: FiltrosDeListado,
  signal?: AbortSignal,
): Promise<ListadoUsuarios> {
  const consulta = new URLSearchParams()

  if (filtros.buscar !== undefined && filtros.buscar !== "") consulta.set("buscar", filtros.buscar)
  if (filtros.rol !== undefined) consulta.set("rol", filtros.rol)
  if (filtros.estado !== undefined) consulta.set("estado", filtros.estado)
  consulta.set("limite", String(filtros.limite))
  consulta.set("desde", String(filtros.desde))

  return peticion(
    `/usuarios?${consulta.toString()}`,
    ListadoUsuariosSchema,
    signal ? { signal } : {},
  )
}

/** Alta directa con envío del correo de activación. */
export async function crearUsuario(
  peticion: PeticionAutenticada,
  datos: CrearUsuario,
): Promise<UsuarioCreado> {
  return peticion(
    "/usuarios",
    UsuarioCreadoSchema,
    { method: "POST", body: JSON.stringify(datos) },
    ESPERA_CORREO_MS,
  )
}

/** La ficha completa de una persona de la cartera. */
export async function leerUsuario(
  peticion: PeticionAutenticada,
  id: string,
): Promise<FichaDeUsuario> {
  return peticion(`/usuarios/${id}`, FichaDeUsuarioSchema)
}

/** Corrige los datos de contacto. El rol, el estado y el correo no viajan aqui. */
export async function guardarUsuario(
  peticion: PeticionAutenticada,
  id: string,
  cambios: CambiosDeUsuario,
): Promise<FichaDeUsuario> {
  return peticion(`/usuarios/${id}`, FichaDeUsuarioSchema, {
    method: "PATCH",
    body: JSON.stringify(cambios),
  })
}

/** Corrige un correo mal tecleado. Solo mientras esa persona siga pendiente. */
export async function corregirCorreo(
  peticion: PeticionAutenticada,
  id: string,
  email: string,
): Promise<FichaDeUsuario> {
  return peticion(`/usuarios/${id}/correo`, FichaDeUsuarioSchema, {
    method: "PATCH",
    body: JSON.stringify({ email }),
  })
}

/** La dirección confirmada en pantalla debe seguir siendo la de este cliente. */
export async function prepararWhatsApp(
  peticion: PeticionAutenticada,
  id: string,
  email: string,
): Promise<{ enlace: string }> {
  return peticion(
    `/usuarios/${id}/activacion-whatsapp`,
    z.object({
      enlace: z
        .string()
        .url()
        .regex(/^https:\/\/[^@/?#\s]+(?:\/[^?#\s]*)?\?token=[0-9a-f-]{36}\.[a-zA-Z0-9_-]{43}$/),
    }),
    { method: "POST", body: JSON.stringify({ email }) },
  )
}

/** Solo se sustituye el enlace anterior si se confirma el envío. */
export async function reenviarActivacion(
  peticion: PeticionAutenticada,
  id: string,
  email?: string,
): Promise<ResultadoDeEnvio> {
  return peticion(
    `/usuarios/${id}/reenviar-activacion`,
    ResultadoDeEnvioSchema,
    { method: "POST", ...(email !== undefined && { body: JSON.stringify({ email }) }) },
    ESPERA_CORREO_MS,
  )
}

/** Da de baja. No borra: el historico se conserva entero. */
export async function desactivarUsuario(
  peticion: PeticionAutenticada,
  id: string,
): Promise<FichaDeUsuario> {
  return peticion(`/usuarios/${id}/desactivar`, FichaDeUsuarioSchema, {
    method: "POST",
  })
}

/** Deshace una baja. Quien nunca activo vuelve a pendiente, no a activo. */
export async function reactivarUsuario(
  peticion: PeticionAutenticada,
  id: string,
): Promise<FichaDeUsuario> {
  return peticion(`/usuarios/${id}/reactivar`, FichaDeUsuarioSchema, {
    method: "POST",
  })
}

/** A quien ve un nutricionista. Solo identificadores. */
export async function leerAsignaciones(
  peticion: PeticionAutenticada,
  nutricionistaId: string,
): Promise<AsignacionesDeNutricionista> {
  return peticion(
    `/nutricionistas/${nutricionistaId}/clientes`,
    AsignacionesDeNutricionistaSchema,
    {},
  )
}

/** Da acceso a un cliente. Asignar dos veces no crea dos filas. */
export async function asignarCliente(
  peticion: PeticionAutenticada,
  nutricionistaId: string,
  clienteId: string,
): Promise<void> {
  await peticion(`/nutricionistas/${nutricionistaId}/clientes/${clienteId}`, SinContenidoSchema, {
    method: "PUT",
  })
}

/** Retira el acceso. Surte efecto en la peticion siguiente. */
export async function retirarCliente(
  peticion: PeticionAutenticada,
  nutricionistaId: string,
  clienteId: string,
): Promise<void> {
  await peticion(`/nutricionistas/${nutricionistaId}/clientes/${clienteId}`, SinContenidoSchema, {
    method: "DELETE",
  })
}

/** La lista del propio nutricionista. Sale del token, no de la ruta. */
export async function listarMisClientes(peticion: PeticionAutenticada): Promise<ListadoAsignados> {
  return peticion("/mis-clientes", ListadoAsignadosSchema)
}

/**
 * Pide un enlace para volver a entrar.
 *
 * No devuelve nada y nunca falla por el correo: el servidor responde igual
 * exista o no la cuenta, y la app no puede convertirse en el oraculo que el
 * servidor evita ser.
 */
export async function pedirEnlaceDeRecuperacion(email: string): Promise<void> {
  await pedir("/auth/recuperar", { method: "POST", body: JSON.stringify({ email }) })
}

/** Fija la contrasena nueva con el enlace del correo. Cierra las demas sesiones. */
export async function restablecerContrasena(token: string, contrasena: string): Promise<void> {
  await pedir("/auth/restablecer", {
    method: "POST",
    body: JSON.stringify({ token, contrasena }),
  })
}
