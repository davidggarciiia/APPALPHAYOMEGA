import "reflect-metadata"

import type { AddressInfo } from "node:net"

import { ContrasenaNuevaSchema } from "@alpha-omega/shared"
import { NestFactory } from "@nestjs/core"
import type { NestExpressApplication } from "@nestjs/platform-express"

import { hoyEnMadrid } from "../agenda/fechas.js"
import { AppModule } from "../app.module.js"
import { normalizarNombre } from "../catalogo-ejercicios/catalogo-ejercicios.service.js"
import { cargarEntornoLocal, leerVariable } from "../config/entorno.js"
import { configurarCuerposHttp } from "../config/http.js"
import { ALMACEN_OBJETOS, type AlmacenObjetos } from "../medios/almacen-objetos.js"
import { PrismaService } from "../prisma/prisma.service.js"
import { ApiDemo } from "./api-demo.js"
import { Azar } from "./azar.js"
import { sembrarCitas } from "./citas-demo.js"
import type { ContextoDemo } from "./contexto-demo.js"
import { ejerciciosNecesarios, sembrarEntrenamiento } from "./entrenamiento-demo.js"
import { sembrarLeads } from "./leads-demo.js"
import { contarClientesReales, describirLimpieza, limpiarDemo } from "./limpiar-demo.js"
import { sembrarNutricion } from "./nutricion-demo.js"
import { crearCuentas, fecharCuentas, interceptarCorreo } from "./personas-demo.js"
import { destinoDemo, motivoParaNoEscribir } from "./seguridad-demo.js"
import { sembrarSeguimiento } from "./seguimiento-demo.js"

/**
 * Datos de demostración: `node dist/demo/sembrar-demo.js --confirmar`. Ver docs/DEMO.md.
 *
 * Crea una nutricionista y once clientes inventados del entrenador que ya existe, con doce semanas
 * de historia calculadas desde hoy (Europe/Madrid). Antes borra la demostración anterior:
 * ejecutarlo dos veces deja lo mismo. Solo toca lo que describe `seguridad-demo.ts`.
 *
 * Arranca la API en este proceso, sin abrirla fuera, y escribe por ella lo que permite; con Prisma,
 * solo lo que no deja fechar en el pasado. Los correos de activación no salen del proceso.
 */

/** Los ejercicios publicados por nombre; falla si falta alguno de los que usan los planes. */
async function leerCatalogo(prisma: PrismaService, hoy: string): Promise<Map<string, string>> {
  const publicados = await prisma.ejercicio.findMany({
    where: { estado: "publicado" },
    select: { id: true, nombreNormalizado: true },
  })
  const ejercicios = new Map(publicados.map((e) => [e.nombreNormalizado, e.id]))
  const faltan = ejerciciosNecesarios(hoy).filter((n) => !ejercicios.has(normalizarNombre(n)))
  if (faltan.length > 0)
    throw new Error(
      `Faltan ${faltan.length} ejercicios en el catálogo (${faltan.slice(0, 5).join(", ")}…). ` +
        "Carga antes la biblioteca, en este orden y con --confirmar:\n" +
        ["preparar-catalogo", "preparar-ampliacion", "preparar-dataset"]
          .map((nombre) => `  node apps/api/dist/catalogo-ejercicios/${nombre}.js --confirmar`)
          .join("\n"),
    )
  return ejercicios
}

/** El entrenador real de la instalación. Firma los planes; su cuenta no se modifica. */
async function buscarEntrenador(prisma: PrismaService): Promise<string> {
  const email = leerVariable("SEED_ENTRENADOR_EMAIL").trim().toLowerCase()
  const entrenador = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true, rol: true, estado: true },
  })
  if (entrenador?.rol !== "entrenador" || entrenador.estado !== "activo")
    throw new Error(
      "SEED_ENTRENADOR_EMAIL no es un entrenador activo de esta base. " +
        "Créalo antes con: node apps/api/dist/seed.js",
    )
  return entrenador.id
}

async function sembrar(app: NestExpressApplication, base: string, clave: string): Promise<void> {
  const prisma = app.get(PrismaService)
  const hoy = hoyEnMadrid()
  // Todo lo que puede faltar se comprueba antes de borrar la demostración anterior.
  const entrenadorId = await buscarEntrenador(prisma)
  const ejercicios = await leerCatalogo(prisma, hoy)
  const reales = await contarClientesReales(prisma)
  if (reales > 0) console.log(`Hay ${reales} clientes reales: no se tocan.`)

  const limpieza = await limpiarDemo(prisma, app.get<AlmacenObjetos>(ALMACEN_OBJETOS))
  console.log(`Demostración anterior: ${describirLimpieza(limpieza)}.`)

  const buzon = interceptarCorreo(app)
  const api = new ApiDemo(app, base)
  const cuentas = await crearCuentas(
    api,
    buzon,
    await api.actuarComo(entrenadorId, "entrenador"),
    clave,
  )
  // Con la misma semilla, dos ejecuciones el mismo día dejan las mismas cifras.
  const ctx: ContextoDemo = { api, prisma, azar: new Azar(20260926), hoy, ejercicios, ...cuentas }
  console.log(`Cuentas: 1 nutricionista y ${Object.keys(cuentas.ids).length} clientes.`)
  console.log(`Entrenamiento: ${await sembrarEntrenamiento(ctx)} sesiones enviadas.`)
  await sembrarNutricion(ctx)
  await sembrarSeguimiento(ctx)
  console.log("Nutrición, seguimiento y fotos: hecho.")
  console.log(`Citas: ${await sembrarCitas(ctx)}.`)
  console.log(`Leads: ${await sembrarLeads(ctx)}.`)
  await fecharCuentas(prisma, cuentas, hoy)
  console.log(`Listo, con fecha de hoy ${hoy}. Las cuentas están en docs/DEMO.md.`)
}

async function principal(): Promise<void> {
  cargarEntornoLocal()
  const destino = destinoDemo()
  console.log(`Base de datos destino: ${destino}`)
  const motivo = motivoParaNoEscribir(destino, process.argv, process.env.DEMO_BASE)
  if (motivo !== null) throw new Error(motivo)
  const clave = ContrasenaNuevaSchema.safeParse(process.env.DEMO_CONTRASENA)
  if (!clave.success)
    throw new Error(`DEMO_CONTRASENA no sirve: ${clave.error.issues[0]?.message ?? "revísala"}`)

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ["error", "warn"],
  })
  try {
    configurarCuerposHttp(app)
    await app.listen(0, "127.0.0.1")
    const { port } = app.getHttpServer().address() as AddressInfo
    await sembrar(app, `http://127.0.0.1:${port}`, clave.data)
  } finally {
    await app.close()
  }
}

principal().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "No se ha podido sembrar la demo")
  process.exitCode = 1
})
