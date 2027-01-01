import { render, screen } from "@testing-library/react-native"
import { MiniaturaProgresion, trazoSemanal } from "./miniatura-progresion"

it("sin dos semanas no dibuja una tendencia", () => {
  expect(trazoSemanal([])).toBeNull()
  expect(trazoSemanal([45])).toBeNull()
})
it("las semanas iguales generan una línea horizontal y el punto representa el último peso", () => {
  const linea = trazoSemanal([45, 45, 45])
  expect(linea?.puntos).toBe("3,16 22,16 41,16")
  expect(linea?.ultimo).toBe(16)
  const sube = trazoSemanal([45, 50, 55])!
  expect(sube.ultimo).toBeLessThan(16)
  expect(sube.puntos.endsWith(`41,${sube.ultimo}`)).toBe(true)
})
it("solo usa las seis últimas semanas y respeta la foto si está disponible", async () => {
  const datos = [10000, 40, 50, 45, 50, 60, 55]
  expect(trazoSemanal(datos)).toEqual(trazoSemanal(datos.slice(-6)))
  await render(<MiniaturaProgresion nombre="Zancada" tendencia={datos} />)
  expect(screen.getByTestId("tendencia-semanal", { includeHiddenElements: true })).toBeOnTheScreen()
  await screen.rerender(
    <MiniaturaProgresion
      nombre="Zancada"
      tendencia={datos}
      foto={[{ uri: "file:///ejemplo.webp" }]}
    />,
  )
  expect(screen.queryByTestId("tendencia-semanal", { includeHiddenElements: true })).toBeNull()
})
