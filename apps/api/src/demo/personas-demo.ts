import {
  VERSION_CONSENTIMIENTO,
  type CambiosDeUsuario,
  type UsuarioCreado,
} from "@alpha-omega/shared"
import type { NestExpressApplication } from "@nestjs/platform-express"

import { ServicioDeCorreo, type Correo } from "../correo/correo.service.js"
import type { PrismaService } from "../prisma/prisma.service.js"
import type { ApiDemo, Cuenta } from "./api-demo.js"
import {
  CLIENTES_ACTIVOS,
  dia,
  instante,
  type ClaveActiva,
  type ClaveCliente,
  type ContextoDemo,
} from "./contexto-demo.js"
import { DOMINIO_DEMO, LEADS_DEMO } from "./seguridad-demo.js"

/** Personas inventadas. Nombres, fechas y correos no corresponden a nadie real. */
type Persona = {
  /** Lo que va delante de la arroba. */
  cuenta: string
  nombre: string
  apellidos: string
  fechaNacimiento: string
  sexo: NonNullable<CambiosDeUsuario["sexo"]>
  /** Hace cuántos días se dio de alta, para que la ficha no parezca de hoy. */
  altaHaceDias: number
}

const persona = (
  cuenta: string,
  nombre: string,
  apellidos: string,
  fechaNacimiento: string,
  sexo: Persona["sexo"],
  altaHaceDias: number,
): Persona => ({ cuenta, nombre, apellidos, fechaNacimiento, sexo, altaHaceDias })

const NUTRICIONISTA = persona("nutricionista", "Irene", "Soler", "1990-11-03", "mujer", 100)

const CLIENTES: Record<ClaveCliente, Persona> = {
  lucia: persona("cliente", "Lucía", "Martín", "1992-03-18", "mujer", 95),
  marcos: persona("marcos.gil", "Marcos", "Gil", "1985-07-02", "hombre", 60),
  sara: persona("sara.ortega", "Sara", "Ortega", "1996-12-09", "mujer", 40),
  nerea: persona("nerea.campos", "Nerea", "Campos", "1994-09-21", "mujer", 66),
  pablo: persona("pablo.vidal", "Pablo", "Vidal", "1990-01-30", "hombre", 60),
  carmen: persona("carmen.nieto", "Carmen", "Nieto", "1957-04-22", "mujer", 53),
  hugo: persona("hugo.serrano", "Hugo", "Serrano", "2001-08-14", "hombre", 53),
  elena: persona("elena.prieto", "Elena", "Prieto", "1983-02-11", "mujer", 46),
  ruben: persona("ruben.aguilar", "Rubén", "Aguilar", "1998-06-05", "hombre", 53),
  marta: persona("marta.lozano", "Marta", "Lozano", "1989-10-27", "mujer", 2),
  javier: persona("javier.ruiz", "Javier", "Ruiz", "1979-05-27", "hombre", 1),
}

/** Clientes que ve la nutricionista, cada uno con su dieta en un punto distinto. */
const TELEFONO_DEMO = `${LEADS_DEMO.telefono.startsWith}201`
const CON_NUTRICIONISTA = ["lucia", "marcos", "sara", "elena", "ruben"] as const

/**
 * Los correos de activación no salen del proceso: se quedan en este buzón.
 * Sin esto, dar de alta a los clientes de demo por la API enviaría correos de
 * verdad a direcciones inventadas.
 */
export function interceptarCorreo(app: NestExpressApplication): Correo[] {
  const buzon: Correo[] = []
  app.get(ServicioDeCorreo).enviar = (mensaje: Correo): Promise<void> => {
    buzon.push(mensaje)
    return Promise.resolve()
  }
  return buzon
}

function tokenDeActivacion(buzon: Correo[], email: string): string {
  const token = buzon.find((m) => m.para === email)?.texto.match(/token=([^\s&]+)/)?.[1]
  if (!token) throw new Error(`No llegó el enlace de activación de ${email}`)
  return decodeURIComponent(token)
}

export type Cuentas = Pick<ContextoDemo, "entrenador" | "nutricionista" | "clientes" | "ids">

/**
 * Crea las cuentas por el alta real del entrenador y el enlace de activación, salvo Javier, que
 * se queda pendiente y sin contraseña. Al entrenador no se le toca nada.
 */
export async function crearCuentas(
  api: ApiDemo,
  buzon: Correo[],
  entrenador: Cuenta,
  contrasena: string,
): Promise<Cuentas> {
  async function alta(datos: Persona, rol: "cliente" | "nutricionista"): Promise<Cuenta> {
    const email = `${datos.cuenta}@${DOMINIO_DEMO}`
    const { nombre, apellidos, fechaNacimiento, sexo } = datos
    const { id } = await api.pedir<UsuarioCreado>(entrenador, "POST", "/usuarios", {
      email,
      nombre,
      apellidos,
      rol,
    })
    // Un prefijo sin asignar, como el de los leads: el botón de WhatsApp sale y no llama a nadie.
    const telefono = [CLIENTES.marcos, CLIENTES.sara, CLIENTES.carmen].includes(datos)
      ? TELEFONO_DEMO
      : undefined
    await api.pedir(entrenador, "PATCH", `/usuarios/${id}`, { fechaNacimiento, sexo, telefono })
    if (datos !== CLIENTES.javier)
      await api.pedir(null, "POST", "/auth/activar", {
        token: tokenDeActivacion(buzon, email),
        contrasena,
      })
    return api.actuarComo(id, rol)
  }

  const nutricionista = await alta(NUTRICIONISTA, "nutricionista")
  const clientes = {} as Record<ClaveActiva, Cuenta>
  for (const clave of CLIENTES_ACTIVOS) {
    clientes[clave] = await alta(CLIENTES[clave], "cliente")
    // El consentimiento de datos de salud lo da el propio cliente, como en la app.
    await api.pedir(clientes[clave], "POST", "/consentimiento", {
      version: VERSION_CONSENTIMIENTO,
      acepto: true,
    })
  }
  const javier = await alta(CLIENTES.javier, "cliente")
  for (const clave of CON_NUTRICIONISTA)
    await api.pedir(
      entrenador,
      "PUT",
      `/nutricionistas/${nutricionista.id}/clientes/${clientes[clave].id}`,
    )

  const ids = Object.fromEntries(
    [...Object.entries(clientes), ["javier", javier] as const].map(([clave, { id }]) => [
      clave,
      id,
    ]),
  ) as Record<ClaveCliente, string>
  return { entrenador, nutricionista, clientes, ids }
}

/**
 * Altas, consentimientos y asignaciones con la fecha en que habrían ocurrido.
 * La API no deja fechar en pasado: solo se mueven marcas de tiempo.
 */
export async function fecharCuentas(
  prisma: PrismaService,
  cuentas: Cuentas,
  hoy: string,
): Promise<void> {
  const personas: [string, Persona][] = [
    [cuentas.nutricionista.id, NUTRICIONISTA],
    ...(Object.entries(cuentas.ids) as [ClaveCliente, string][]).map(
      ([clave, id]): [string, Persona] => [id, CLIENTES[clave]],
    ),
  ]
  for (const [id, { altaHaceDias }] of personas) {
    const alta = instante(dia({ hoy }, -altaHaceDias), 10, 15)
    const activada = new Date(alta.getTime() + 3_000_000)
    await prisma.usuario.update({ where: { id }, data: { creadoEn: alta } })
    await prisma.consentimientoSalud.updateMany({
      where: { usuarioId: id },
      data: { aceptadoEn: activada },
    })
    // El enlace de Javier sigue vivo: solo se fecha el de quien ya lo usó.
    await prisma.tokenActivacion.updateMany({
      where: { usuarioId: id, usadoEn: { not: null } },
      data: { creadoEn: alta, usadoEn: activada },
    })
    await prisma.asignacionNutricionista.updateMany({
      where: { clienteId: id, nutricionistaId: cuentas.nutricionista.id },
      data: { desde: activada },
    })
  }
}
