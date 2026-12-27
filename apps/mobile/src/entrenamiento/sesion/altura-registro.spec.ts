import { alturaRegistro } from "./altura-registro"

describe("disposición de la serie en teléfonos bajos", () => {
  it.each([
    [320, 568, 1, "minima"],
    [375, 659, 1.1, "minima"],
    [320, 660, 1, "baja"],
    [390, 740, 1, "baja"],
    [390, 741, 1, "normal"],
    [640, 450, 1, "normal"],
    [844, 390, 1, "normal"],
  ] as const)("adapta %i por %i con escala %p a %s", (width, height, fontScale, modo) => {
    expect(alturaRegistro({ width, height, fontScale })).toBe(modo)
  })

  it("deja espacio para textos ampliados y conserva el tamaño si la escala no está disponible", () => {
    const telefono = { width: 320, height: 568 }
    expect(alturaRegistro(telefono)).toBe("minima")
    expect(alturaRegistro({ ...telefono, fontScale: 1.25 })).toBe("baja")
    expect(alturaRegistro({ ...telefono, fontScale: 1.26 })).toBe("normal")
    expect(alturaRegistro({ ...telefono, fontScale: 2 })).toBe("normal")
  })
})
