import {
  MolestiaSchema,
  SintomaDeMolestiaSchema,
  nivelDeMolestia,
  type ComentarioSesion,
  type Molestia,
} from "@alpha-omega/shared"
import type {
  ComentarioSesion as FilaComentario,
  Usuario,
  Molestia as FilaMolestia,
} from "@prisma/client"
import { z } from "zod"
import type { PrismaService } from "../prisma/prisma.service.js"
import { nombreDeAutor } from "./nombre-autor.js"

type ConAutor = FilaComentario & { autor: Pick<Usuario, "id" | "nombre" | "apellidos" | "rol"> }

export function aComentario(fila: ConAutor): ComentarioSesion {
  return {
    id: fila.id,
    sesionId: fila.sesionId,
    ejercicioPrescritoId: fila.ejercicioPrescritoId,
    ejercicio: fila.ejercicio,
    texto: fila.texto,
    autor: {
      id: fila.autor.id,
      nombre: nombreDeAutor(fila.autor),
      rol: fila.autor.rol === "entrenador" ? "entrenador" : "cliente",
    },
    creadoEn: fila.creadoEn.toISOString(),
  }
}

export const CON_AUTOR = {
  autor: { select: { id: true, nombre: true, apellidos: true, rol: true } },
} as const

export const Sintomas = z.array(SintomaDeMolestiaSchema).catch([])

export function aMolestia(fila: FilaMolestia): Molestia {
  const sintomas = Sintomas.parse(fila.sintomas)
  return MolestiaSchema.parse({
    id: fila.id,
    sesionId: fila.sesionId,
    clienteId: fila.clienteId,
    ejercicioPrescritoId: fila.ejercicioPrescritoId,
    ejercicio: fila.ejercicio,
    serie: fila.serie,
    zona: fila.zona,
    intensidad: fila.intensidad,
    sintomas,
    nivel: nivelDeMolestia(fila.intensidad, sintomas),
    nota: fila.nota,
    creadaEn: fila.creadaEn.toISOString(),
    estado: fila.estado,
    respuesta: fila.respuesta,
    atendidaEn: fila.atendidaEn?.toISOString() ?? null,
  })
}

export async function comentariosDeSesion(
  db: PrismaService,
  sesionId: string,
  clienteId: string,
): Promise<ComentarioSesion[]> {
  const filas = await db.comentarioSesion.findMany({
    where: { sesionId, clienteId },
    include: CON_AUTOR,
    orderBy: [{ creadoEn: "asc" }, { id: "asc" }],
    take: 200,
  })
  return filas.map(aComentario)
}
