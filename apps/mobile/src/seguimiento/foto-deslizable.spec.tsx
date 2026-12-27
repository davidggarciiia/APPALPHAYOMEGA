import { direccionDeFoto } from "./foto-deslizable"

it("solo cambia la foto con un gesto horizontal inequívoco", () => {
  expect(direccionDeFoto(5, 0)).toBeNull()
  expect(direccionDeFoto(-39, 1)).toBeNull()
  expect(direccionDeFoto(45, 50)).toBeNull()
  expect(direccionDeFoto(-100, 78)).toBeNull()
  expect(direccionDeFoto(-90, 32)).toBe(1)
  expect(direccionDeFoto(42, 0)).toBe(-1)
})
