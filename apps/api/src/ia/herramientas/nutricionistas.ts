import type {
  AsignacionesDeNutricionista,
  FichaDeUsuario,
  ListadoAsignados,
} from "@alpha-omega/shared"
import { z } from "zod"

import { ErrorDeHerramienta, herramienta, type Herramienta } from "../herramienta.js"
import {
  IdCliente,
  SoloComprobar,
  diaDe,
  igualar,
  leerCliente,
  leerPersonas,
  persona,
  recortar,
  sinVacios,
} from "./ayuda-seguimiento.js"
import { siguientePaso } from "./textos-seguimiento.js"

const misClientes = herramienta({
  nombre: "mis_clientes",
  titulo: "Ver mis clientes",
  descripcion:
    "Los clientes que el entrenador ha asignado a este nutricionista, con su id y cómo está su dieta: desde cuándo la tienen publicada y si hay un borrador a medias. Es el punto de partida: de aquí sale el cliente_id que piden las demás herramientas.",
  tipo: "lectura",
  roles: ["nutricionista"],
  entrada: z.strictObject({
    buscar: z.string().optional().describe("Parte del nombre o del correo"),
    dieta: z
      .enum(["todas", "sin_publicar", "con_borrador"])
      .default("todas")
      .describe("Para quedarse solo con quien no tiene dieta publicada o la tiene a medias"),
  }),
  async hacer(contexto, { buscar, dieta }) {
    const { usuarios } = await contexto.pedir<ListadoAsignados>("GET", "/mis-clientes")
    const texto = igualar(buscar ?? "")
    const elegidos = usuarios.filter(
      (u) =>
        igualar(`${persona(u).nombre} ${u.email}`).includes(texto) &&
        (dieta !== "sin_publicar" || !u.dieta?.publicadaEn) &&
        (dieta !== "con_borrador" || u.dieta?.borrador),
    )
    const { visibles, aviso } = recortar(elegidos, 100)
    return sinVacios({
      total_asignados: usuarios.length,
      clientes: visibles.length
        ? visibles.map((usuario) => ({
            cliente_id: usuario.id,
            nombre: persona(usuario).nombre,
            dieta: usuario.dieta?.publicadaEn
              ? `publicada el ${diaDe(usuario.dieta.publicadaEn)}`
              : "sin publicar",
            ...(usuario.dieta?.borrador && { borrador: "hay cambios sin publicar" }),
            ...(usuario.estado === "pendiente" && { cuenta: "aún no la ha activado" }),
          }))
        : usuarios.length
          ? "Ninguno coincide con lo que pides."
          : "Todavía no tienes clientes asignados: los asigna el entrenador.",
      aviso,
    })
  },
})

const listarNutricionistas = herramienta({
  nombre: "listar_nutricionistas",
  titulo: "Ver nutricionistas y sus clientes",
  descripcion:
    "Los nutricionistas que trabajan con el entrenador y qué clientes puede ver cada uno. Úsala antes de asignar_nutricionista para tener su id.",
  tipo: "lectura",
  roles: ["entrenador"],
  entrada: z.strictObject({}),
  async hacer(contexto) {
    const [nutricionistas, clientes] = await Promise.all([
      leerPersonas(contexto, "nutricionista"),
      leerPersonas(contexto, "cliente"),
    ])
    if (nutricionistas.size === 0)
      return { nutricionistas: "No hay ninguno. Se dan de alta como cualquier otra cuenta." }
    return {
      nutricionistas: await Promise.all(
        [...nutricionistas.values()].map(async ({ id, nombre, estado }) => {
          const { clienteIds } = await contexto.pedir<AsignacionesDeNutricionista>(
            "GET",
            `/nutricionistas/${id}/clientes`,
          )
          // Quien está de baja conserva la asignación, pero el nutricionista ya no lo ve.
          const suyos = clienteIds.flatMap((clienteId) => {
            const cliente = clientes.get(clienteId)
            return cliente && cliente.estado !== "desactivado" ? [cliente] : []
          })
          const { visibles, aviso } = recortar(suyos, 40)
          return {
            nutricionista_id: id,
            nombre,
            ...(estado !== "activo" && { cuenta: estado }),
            clientes: visibles.map((c) => ({ cliente_id: c.id, nombre: c.nombre })),
            ...(aviso && { aviso }),
          }
        }),
      ),
    }
  },
})

const asignarNutricionista = herramienta({
  nombre: "asignar_nutricionista",
  titulo: "Dar o quitar un cliente a un nutricionista",
  descripcion:
    "Da a un nutricionista acceso a un cliente, o se lo quita. Con acceso puede ver su peso, sus medidas y su dieta, y escribirla y publicarla; al quitarlo deja de verlo al momento. Son datos de salud: por defecto solo comprueba; con el visto bueno, repite con solo_comprobar false.",
  tipo: "delicada",
  roles: ["entrenador"],
  entrada: z.strictObject({
    cliente_id: IdCliente,
    nutricionista_id: z.uuid().describe("De listar_nutricionistas"),
    accion: z.enum(["asignar", "quitar"]),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { cliente_id, nutricionista_id, accion, solo_comprobar }) {
    const cliente = await leerCliente(contexto, cliente_id)
    const ficha = await contexto.pedir<FichaDeUsuario>("GET", `/usuarios/${nutricionista_id}`)
    const { nombre } = persona(ficha)
    if (ficha.rol !== "nutricionista")
      throw new ErrorDeHerramienta(`${nombre} no es nutricionista (es ${ficha.rol}).`)
    const asignar = accion === "asignar"
    if (asignar && (ficha.estado === "desactivado" || cliente.estado === "desactivado"))
      throw new ErrorDeHerramienta(
        `${ficha.estado === "desactivado" ? nombre : cliente.nombre} está de baja: reactiva antes su cuenta en la app.`,
      )
    const ruta = `/nutricionistas/${nutricionista_id}/clientes`
    const { clienteIds } = await contexto.pedir<AsignacionesDeNutricionista>("GET", ruta)
    const tenia = clienteIds.includes(cliente_id)
    const cambia = tenia !== asignar
    if (cambia && !solo_comprobar)
      await contexto.pedir(asignar ? "PUT" : "DELETE", `${ruta}/${cliente_id}`)
    const efecto = asignar
      ? `${nombre} puede ver y llevar la dieta de ${cliente.nombre}`
      : `${nombre} deja de ver a ${cliente.nombre}`
    return {
      hecho: cambia && !solo_comprobar,
      cliente: cliente.nombre,
      nutricionista: nombre,
      resultado: !cambia
        ? `No hay nada que cambiar: ${tenia ? "ya lo tenía asignado" : "no lo tenía asignado"}.`
        : solo_comprobar
          ? `Si se confirma: ${efecto}.`
          : `${efecto}.`,
      ...(cambia && solo_comprobar && { siguiente_paso: siguientePaso() }),
    }
  },
})

export const HERRAMIENTAS_DE_NUTRICIONISTAS: Herramienta[] = [
  misClientes,
  listarNutricionistas,
  asignarNutricionista,
]
