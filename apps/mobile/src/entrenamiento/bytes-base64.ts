/** Las copias del dispositivo conservan el formato Base64 estándar.
 * El puente Android recibe sus bytes. Un carácter fuera del alfabeto o
 * relleno en mitad de la cadena son errores, también con un lector nativo. */
const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const codigos = new Uint8Array(128)
for (let i = 0; i < alfabeto.length; i++) codigos[alfabeto.charCodeAt(i)] = i

export function bytesDeBase64(texto: string): Uint8Array {
  if (texto.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(texto))
    throw new Error("La copia local no tiene un formato Base64 válido.")

  const lector = Uint8Array as typeof Uint8Array & { fromBase64?: (s: string) => Uint8Array }
  if (typeof lector.fromBase64 === "function") return lector.fromBase64(texto)

  const relleno = texto.endsWith("==") ? 2 : texto.endsWith("=") ? 1 : 0
  const bytes = new Uint8Array((texto.length / 4) * 3 - relleno)
  let destino = 0
  for (let i = 0; i < texto.length; i += 4) {
    // El relleno ya se validó. En la tabla vale cero y no aporta bytes.
    const bloque =
      (codigos[texto.charCodeAt(i)]! << 18) |
      (codigos[texto.charCodeAt(i + 1)]! << 12) |
      (codigos[texto.charCodeAt(i + 2)]! << 6) |
      codigos[texto.charCodeAt(i + 3)]!
    bytes[destino++] = (bloque >>> 16) & 255
    if (destino < bytes.length) bytes[destino++] = (bloque >>> 8) & 255
    if (destino < bytes.length) bytes[destino++] = bloque & 255
  }
  return bytes
}
