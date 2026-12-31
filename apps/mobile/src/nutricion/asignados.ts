import type { ClienteAsignado } from "@alpha-omega/shared"
import type { Href } from "expo-router"

import { diaDeAgenda } from "../entrenamiento/fechas"
import { fechaCorta } from "../entrenamiento/plan/modelo"

/** Con pocos clientes la búsqueda estorba más que ayuda. */
export const MINIMO_PARA_BUSCAR = 6

export const SECCIONES_FICHA = [
  { valor: "pauta", texto: "Pauta" },
  { valor: "seguimiento", texto: "Seguimiento" },
  { valor: "historial", texto: "Historial" },
] as const

export type SeccionFicha = (typeof SECCIONES_FICHA)[number]["valor"]
export type FiltroCuenta = "todos" | "activo" | "pendiente" | "sinDieta"

/** Sin dieta publicada. Un servidor anterior no lo dice, y entonces no se afirma nada. */
export function sinDieta({ dieta }: ClienteAsignado): boolean {
  return dieta !== undefined && dieta.publicadaEn === null
}

export function textoDeDieta({ dieta }: ClienteAsignado): string | null {
  if (!dieta) return null
  if (dieta.publicadaEn === null) return dieta.borrador ? "Borrador sin publicar" : "Sin dieta"
  const publicada = `Dieta del ${fechaCorta(diaDeAgenda(new Date(dieta.publicadaEn)))}`
  return dieta.borrador ? `${publicada} · con cambios sin publicar` : publicada
}

export function rutaFicha(cliente: ClienteAsignado, seccion: SeccionFicha = "pauta"): Href {
  return {
    pathname: "/nutricion/cliente/[id]",
    params: {
      id: cliente.id,
      nombre: nombreCompleto(cliente),
      ...(seccion !== "pauta" && { seccion }),
    },
  }
}

export function asignacionesVisibles(usuarios: ClienteAsignado[]): ClienteAsignado[] {
  const ids = new Set<string>()
  return usuarios.filter((c) => {
    if (c.rol !== "cliente" || (c.estado !== "activo" && c.estado !== "pendiente") || ids.has(c.id))
      return false
    ids.add(c.id)
    return true
  })
}

export function nombreCompleto(cliente: ClienteAsignado): string {
  return [cliente.nombre, cliente.apellidos].filter(Boolean).join(" ")
}

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

export function filtrarClientes(clientes: ClienteAsignado[], busqueda: string): ClienteAsignado[] {
  const terminos = normalizar(busqueda).split(/\s+/).filter(Boolean)
  if (!terminos.length) return clientes
  return clientes.filter((cliente) => {
    const datos = normalizar(nombreCompleto(cliente) + " " + cliente.email)
    return terminos.every((t) => datos.includes(t))
  })
}
