/** Ajustes de altura para teléfonos en vertical. Con tipografía grande se mantiene
 * el texto completo y el desplazamiento del contenido. */
export function alturaRegistro({
  width,
  height,
  fontScale = 1,
}: {
  width: number
  height: number
  fontScale?: number
}): "minima" | "baja" | "normal" {
  if (width >= 640 || height >= 741 || fontScale > 1.25) return "normal"
  return height < 660 && fontScale <= 1.1 ? "minima" : "baja"
}
