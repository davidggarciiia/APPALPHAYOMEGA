/** Coincide con los datos personales, incluso sin apellidos o con nombre compuesto. */
export function inicialesDe({
  nombre,
  apellidos,
}: {
  nombre: string
  apellidos?: string | null
}): string {
  const [primero, segundo] = nombre.trim().split(/\s+/, 2)
  const otro = apellidos?.trim() || segundo || ""
  return (([...(primero ?? "")][0] ?? "") + ([...otro][0] ?? "")).toUpperCase()
}
