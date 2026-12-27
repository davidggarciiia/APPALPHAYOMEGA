import { Buffer } from "node:buffer"
import { bytesDeBase64 } from "./bytes-base64"

it.each(["", "YQ==", "YWI=", "YWJj", "AAECAwQF", "+/8=", "////"])(
  "conserva los bytes de %s",
  (texto) => {
    expect(bytesDeBase64(texto)).toEqual(new Uint8Array(Buffer.from(texto, "base64")))
  },
)

it.each([
  "aa",
  "xyz",
  "===",
  "a===",
  "  AA",
  "A A=",
  "YWJj\n===",
  "éééé",
  "AAB-",
  "_w==",
  "AB==CD==",
  "AA\0B",
  "💪==",
])("rechaza longitud, alfabeto o relleno incorrectos en %s", (texto) => {
  expect(() => bytesDeBase64(texto)).toThrow("formato Base64")
})

it("la lectura sin conversor nativo conserva todos los valores de byte y las tres longitudes finales", () => {
  const original = Object.getOwnPropertyDescriptor(Uint8Array, "fromBase64")
  try {
    Object.defineProperty(Uint8Array, "fromBase64", { configurable: true, value: undefined })
    for (const largo of [256, 257, 258, 456358]) {
      const bytes = Buffer.alloc(largo)
      for (let i = 0; i < bytes.length; i++) bytes[i] = i % 256
      expect(Buffer.from(bytesDeBase64(bytes.toString("base64"))).equals(bytes)).toBe(true)
    }
  } finally {
    if (original) Object.defineProperty(Uint8Array, "fromBase64", original)
    else Reflect.deleteProperty(Uint8Array, "fromBase64")
  }
})

it("aplica también la validación antes de llamar a un lector incorporado tolerante", () => {
  const original = Object.getOwnPropertyDescriptor(Uint8Array, "fromBase64")
  const leer = jest.fn((texto: string) => new Uint8Array(Buffer.from(texto, "base64")))
  try {
    Object.defineProperty(Uint8Array, "fromBase64", { configurable: true, value: leer })
    expect(() => bytesDeBase64(" YWJ")).toThrow("formato Base64")
    expect(leer).not.toHaveBeenCalled()
    expect(bytesDeBase64("YWI=")).toEqual(new Uint8Array([97, 98]))
    expect(leer).toHaveBeenCalledTimes(1)
  } finally {
    if (original) Object.defineProperty(Uint8Array, "fromBase64", original)
    else Reflect.deleteProperty(Uint8Array, "fromBase64")
  }
})
