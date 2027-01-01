import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"

import { cargarEntornoLocal } from "../config/entorno.js"
import { urlDeConexion } from "../config/postgres.js"
import { crearAlmacen } from "../medios/almacen-configurado.js"
import { claveTemporalFoto, type AlmacenObjetos } from "../medios/almacen-objetos.js"
import {
  APERTURAS_DEMO,
  CUENTAS_DEMO,
  destinoDemo,
  LEADS_DEMO,
  motivoParaNoEscribir,
  RUTINAS_DEMO,
} from "./seguridad-demo.js"

export type Limpieza = { cuentas: number; leads: number; fotos: number }

/** Clientes que no son de demostración: solo se cuentan para decir que no se tocan. */
export function contarClientesReales(prisma: PrismaClient): Promise<number> {
  return prisma.usuario.count({ where: { rol: "cliente", NOT: CUENTAS_DEMO } })
}

/** Quita también lo que depende de otras filas de la misma tabla, de fuera hacia dentro. */
async function hastaVaciar(borrar: () => Promise<{ count: number }>): Promise<void> {
  while ((await borrar()).count > 0);
}

/**
 * Borra las cuentas de demostración, sus leads, las rutinas de ejemplo y todo lo que cuelga de ellas, en el orden que
 * imponen las claves ajenas (casi todas RESTRICT, por auditoría). Se puede repetir: si algo falla
 * a medias, la siguiente vez termina. Las fotos se borran antes del almacén que de la base.
 *
 * Todo se filtra por las cuentas de demostración. Si alguna ha escrito en la ficha de un cliente
 * real, se detiene sin borrar nada: esos datos no son suyos.
 */
export async function limpiarDemo(
  prisma: PrismaClient,
  almacen: AlmacenObjetos,
): Promise<Limpieza> {
  const usuarios = await prisma.usuario.findMany({ where: CUENTAS_DEMO, select: { id: true } })
  const ids = usuarios.map((u) => u.id)
  const deDemo = { in: ids }
  const clienteId = deDemo
  const deOtros = { clienteId: { notIn: ids } }

  const ajenas =
    (await prisma.dieta.count({
      where: { ...deOtros, OR: [{ creadaPorId: deDemo }, { publicadaPorId: deDemo }] },
    })) +
    (await prisma.medidaCorporal.count({ where: { ...deOtros, autorId: deDemo } })) +
    (await prisma.pruebaFisica.count({ where: { ...deOtros, autorId: deDemo } }))
  if (ajenas > 0)
    throw new Error(
      `La nutricionista de demostración ha escrito ${ajenas} dietas o medidas de clientes reales. ` +
        "No se borra nada: revisa antes esas fichas.",
    )

  const leads = await prisma.lead.deleteMany({ where: LEADS_DEMO })
  await prisma.rutinaGuardada.deleteMany({ where: { id: { in: RUTINAS_DEMO } } })

  // Fotos: primero los objetos del almacén, luego sus filas.
  const medios = await prisma.medioFoto.findMany({
    where: { clienteId },
    select: { id: true, clave: true, clienteId: true },
  })
  const intentos = await prisma.intentoFoto.findMany({
    where: {
      OR: [
        { medioId: { in: medios.map((m) => m.id) } },
        ...ids.map((id) => ({ clave: { startsWith: `clientes/${id}/` } })),
      ],
    },
    select: { clave: true },
  })
  const claves = new Set([
    ...medios.flatMap((m) => [m.clave, claveTemporalFoto(m.clienteId, m.id)]),
    ...intentos.map((i) => i.clave),
  ])
  for (const clave of claves) await almacen.borrar(clave)
  await prisma.intentoFoto.deleteMany({ where: { clave: { in: intentos.map((i) => i.clave) } } })

  // Valoraciones, solicitudes de fotos y avisos. Hay avisos de publicaciones, solicitudes y dietas.
  const valoracion = { clienteId }
  const [publicaciones, solicitudes, dietas] = await Promise.all([
    prisma.publicacionValoracion.findMany({ where: { valoracion }, select: { id: true } }),
    prisma.solicitudFotos.findMany({ where: { clienteId }, select: { id: true } }),
    prisma.dieta.findMany({ where: { clienteId }, select: { id: true } }),
  ])
  const avisoId = { in: [...publicaciones, ...solicitudes, ...dietas].map((fila) => fila.id) }
  await prisma.$transaction([
    prisma.lecturaAvisoSeguimiento.deleteMany({
      where: { OR: [{ usuarioId: deDemo }, { avisoId }] },
    }),
    prisma.medioFoto.deleteMany({ where: { clienteId } }),
    prisma.solicitudFotos.deleteMany({ where: { clienteId } }),
    prisma.operacionValoracion.deleteMany({ where: { valoracion } }),
    prisma.proximaRevisionValoracion.deleteMany({ where: { clienteId } }),
    prisma.plantillaValoracion.deleteMany({ where: { clienteId } }),
    prisma.borradorValoracion.updateMany({
      where: { valoracion },
      data: { corrigePublicacionId: null },
    }),
  ])
  await hastaVaciar(() =>
    prisma.publicacionValoracion.deleteMany({ where: { valoracion, sustituidaPor: null } }),
  )
  await prisma.borradorValoracion.deleteMany({ where: { valoracion } })
  await hastaVaciar(() =>
    prisma.valoracion.deleteMany({ where: { clienteId, siguientes: { none: {} } } }),
  )

  // Reservas y bonos. Los huecos que abrió el entrenador se quedan, otra vez libres.
  const reserva = { clienteId }
  const reservadas = await prisma.reserva.findMany({
    where: { ...reserva, estado: "confirmada" },
    select: { huecoId: true },
  })
  // Entrenamiento, nutrición, seguimiento, consentimiento y, por último, las cuentas. Los tokens y
  // las asignaciones de nutricionista se van con ellas (CASCADE).
  const sesion = { clienteId }
  const deSusCitas = ids.map((id) => ({ peticion: { path: ["paraCliente"], equals: id } }))
  await prisma.$transaction([
    prisma.solicitudEntreno.deleteMany({ where: { clienteId } }),
    prisma.avisoReserva.deleteMany({ where: { reserva } }),
    prisma.reserva.deleteMany({ where: reserva }),
    prisma.huecoDisponibilidad.updateMany({
      where: { id: { in: reservadas.map((r) => r.huecoId) }, estado: "reservado" },
      data: { estado: "libre" },
    }),
    // Un hueco de la demostración que él haya dado a un cliente real ya es suyo.
    prisma.huecoDisponibilidad.deleteMany({
      where: { apertura: { operacionId: { in: [...APERTURAS_DEMO] } }, reservas: { none: {} } },
    }),
    // Los que nacieron con una cita suya: al aceptarla o al cambiarla de hora.
    prisma.huecoDisponibilidad.deleteMany({
      where: { apertura: { OR: deSusCitas }, reservas: { none: {} } },
    }),
    prisma.aperturaDisponibilidad.deleteMany({
      where: {
        OR: [{ operacionId: { in: [...APERTURAS_DEMO] } }, ...deSusCitas],
        huecos: { none: {} },
      },
    }),
    prisma.movimientoBono.deleteMany({ where: { clienteId } }),
    prisma.seguimientoBonos.deleteMany({ where: { clienteId } }),
    prisma.lecturaNovedad.deleteMany({
      where: { OR: [{ novedad: { clienteId } }, { usuarioId: deDemo }] },
    }),
    prisma.novedadEntrenamiento.deleteMany({ where: { clienteId } }),
    prisma.comentarioSesion.deleteMany({ where: { clienteId } }),
    prisma.molestia.deleteMany({ where: { clienteId } }),
    prisma.operacionEntrenamiento.deleteMany({ where: { sesion } }),
    prisma.referenciaEjercicio.deleteMany({ where: { sesion } }),
    prisma.cambioDeFecha.deleteMany({ where: { sesion } }),
    prisma.sesionEntrenamiento.deleteMany({ where: { clienteId } }),
    prisma.sesionProgramada.deleteMany({ where: { clienteId } }),
    prisma.planEntrenamiento.deleteMany({ where: { clienteId } }),
    prisma.comidaRegistrada.deleteMany({ where: { clienteId } }),
    prisma.dieta.deleteMany({ where: { clienteId } }),
    prisma.diaSeguimiento.deleteMany({ where: { clienteId } }),
    prisma.configuracionSeguimiento.deleteMany({ where: { clienteId } }),
    prisma.medidaCorporal.deleteMany({ where: { clienteId } }),
    prisma.pruebaFisica.deleteMany({ where: { clienteId } }),
    prisma.consentimientoSalud.deleteMany({ where: { usuarioId: deDemo } }),
    prisma.usuario.deleteMany({ where: { ...CUENTAS_DEMO, id: deDemo } }),
  ])
  return { cuentas: ids.length, leads: leads.count, fotos: medios.length }
}

export const describirLimpieza = ({ cuentas, leads, fotos }: Limpieza): string =>
  `${cuentas} cuentas de demostración con todo lo suyo, ${fotos} fotos y ${leads} leads`

/** `node dist/demo/limpiar-demo.js --confirmar`, con el destino en `DEMO_BASE`. */
async function principal(): Promise<void> {
  cargarEntornoLocal()
  const destino = destinoDemo()
  console.log(`Base de datos destino: ${destino}`)
  const motivo = motivoParaNoEscribir(destino, process.argv, process.env.DEMO_BASE)
  if (motivo !== null) {
    console.error(motivo)
    process.exitCode = 1
    return
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg(urlDeConexion()) })
  try {
    const limpieza = await limpiarDemo(prisma, crearAlmacen())
    console.log(`Borrado: ${describirLimpieza(limpieza)}.`)
    console.log(`Clientes reales, sin tocar: ${await contarClientesReales(prisma)}`)
  } finally {
    await prisma.$disconnect()
  }
}

const script = process.argv[1]
if (script && realpathSync(script) === realpathSync(fileURLToPath(import.meta.url)))
  principal().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "No se ha podido limpiar la demo")
    process.exitCode = 1
  })
