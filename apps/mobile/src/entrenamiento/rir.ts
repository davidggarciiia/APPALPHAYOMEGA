/** El límite superior registrado representa cinco repeticiones en reserva o más. */
export function rirLegible(
  rir: number | null | undefined,
  modo: "pantalla" | "voz" = "pantalla",
): string {
  if (rir == null) return modo === "voz" ? "sin registrar" : "—"
  if (rir === 5) return modo === "voz" ? "5 o más" : "5+"
  return String(rir)
}
