import type { DocumentoDieta } from "@alpha-omega/shared"

function dias(numero: number): string {
  return numero === 1 ? "1 día" : numero + " días"
}

/** Compara lo que leerá el cliente, sin contar como cambios los nuevos
 * identificadores internos de las comidas que se han duplicado. */
export function resumenPublicacion(actual: DocumentoDieta | null, nueva: DocumentoDieta): string[] {
  const cambios: string[] = []
  const tipos = (doc: DocumentoDieta) =>
    doc.semana.map((id) => doc.tiposDeDia.find((t) => t.id === id)!)
  const plan = tipos(nueva)
  if (!actual) {
    const menus = plan.filter((t) => t.comidas.length).length
    const objetivos = plan.filter((t) => t.objetivo).length
    if (menus) cambios.push("Menú en " + dias(menus))
    if (objetivos) cambios.push("Objetivo en " + dias(objetivos))
    cambios.push(
      nueva.registroComidas === false ? "Comidas solo para consulta" : "Registro de comidas activo",
    )
    return cambios
  }
  const anterior = tipos(actual)
  const contenido = (dato: unknown) =>
    JSON.stringify(dato, (clave: string, valor: unknown) => (clave === "id" ? undefined : valor))
  const semana = plan.filter((t, i) => t.nombre !== anterior[i]!.nombre).length
  const objetivos = plan.filter((t, i) => {
    const antes = anterior[i]!
    return (
      contenido(antes.objetivo) !== contenido(t.objetivo) ||
      (antes.margenKcal ?? 0) !== (t.margenKcal ?? 0)
    )
  }).length
  const comidas = plan.filter(
    (t, i) => contenido(t.comidas) !== contenido(anterior[i]!.comidas),
  ).length
  if (nueva.nombre !== actual.nombre) cambios.push("Cambia el nombre del plan")
  if (semana) cambios.push("Otro tipo de día en " + dias(semana))
  if (objetivos) cambios.push("Objetivos distintos en " + dias(objetivos))
  if (comidas) cambios.push("Comidas distintas en " + dias(comidas))
  if ((nueva.registroComidas ?? true) !== (actual.registroComidas ?? true))
    cambios.push(
      nueva.registroComidas === false
        ? "Se desactiva el registro de comidas"
        : "Se activa el registro de comidas",
    )
  if (contenido(nueva.suplementos ?? []) !== contenido(actual.suplementos ?? []))
    cambios.push("Cambian los suplementos")
  if (
    contenido(nueva.indicaciones) !== contenido(actual.indicaciones) ||
    (nueva.nota ?? "") !== (actual.nota ?? "")
  )
    cambios.push("Cambian las indicaciones o la nota")
  return cambios.length ? cambios : ["El contenido visible del plan se mantiene"]
}
