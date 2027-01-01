/** Admite 0930, 9:30 o 09:30 y devuelve siempre HH:MM. */
export function horaValida(valor: string): string | null {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(valor.trim())
  if (!match || Number(match[1]) >= 24 || Number(match[2]) >= 60) return null
  return match[1]!.padStart(2, "0") + ":" + match[2]
}
