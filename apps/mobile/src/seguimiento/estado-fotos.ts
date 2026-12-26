import { fechaCorta } from "../entrenamiento/plan/modelo"

export const fechaDeFoto = (dia: string): string => `${fechaCorta(dia)} ${dia.slice(0, 4)}`

export function plazoDeFotos(fecha: string, hoy: string): string {
  if (fecha === hoy) return "Vence hoy"
  return `${fecha < hoy ? "Venció" : "Hasta"} el ${fechaDeFoto(fecha)}`
}

/** El servidor recibe ISO. El formulario también admite el formato local tal cual. */
export function normalizarFechaFoto(texto: string): string {
  return texto.trim().replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1")
}

export function fechaLocalFoto(dia: string): string {
  return dia.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1")
}
