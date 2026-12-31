import { render, screen } from "@testing-library/react-native"
import { AgendaSemanal } from "./agenda-semanal"
import { fechaLegible, lunesDeSemana } from "./fechas"

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual<object>("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

it.each([
  [0, "0 sesiones"],
  [1, "1 sesión"],
  [2, "2 sesiones"],
] as const)("anuncia el día con %i sesiones como «%s»", async (cantidad, texto) => {
  const lunes = lunesDeSemana()
  await render(
    <AgendaSemanal
      semana={lunes}
      listado={{
        total: cantidad,
        sesiones: Array.from({ length: cantidad }, (_, n) => ({
          agenda: {
            id: `sesion-${n}`,
            clienteId: "cliente",
            fechaOriginal: lunes,
            fechaActual: lunes,
            estado: "abierta" as const,
            revision: 0,
          },
          nombre: `Fuerza ${n + 1}`,
          enviadoEn: null,
        })),
      }}
      cambiarSemana={jest.fn()}
      abrir={jest.fn()}
      resumenHoy
    />,
  )
  expect(screen.getByLabelText(new RegExp(`^${fechaLegible(lunes)}`)).props.accessibilityHint).toBe(
    texto,
  )
})
