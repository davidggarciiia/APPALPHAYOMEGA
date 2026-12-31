import { act, fireEvent, render, screen } from "@testing-library/react-native"

import { ErrorDeRed, pedirEnlaceDeRecuperacion } from "../lib/api"
import { CambiarContrasena } from "./cambiar-contrasena"

jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../lib/api", () => ({
  ...jest.requireActual<object>("../lib/api"),
  pedirEnlaceDeRecuperacion: jest.fn(),
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))

const pulsar = () => fireEvent.press(screen.getByRole("button", { name: "Cambiar la contraseña" }))

it("avisa de lo que pasará, envía un solo enlace al correo de la cuenta y permite reenviarlo", async () => {
  let responder = (): void => undefined
  jest
    .mocked(pedirEnlaceDeRecuperacion)
    .mockImplementation(() => new Promise((resolver) => (responder = resolver)))
  await render(<CambiarContrasena correo="alba@prueba.local" />)
  expect(screen.getByText(/se cierra la sesión en todos tus dispositivos/)).toBeOnTheScreen()
  await pulsar()
  await pulsar()
  expect(pedirEnlaceDeRecuperacion).toHaveBeenCalledTimes(1)
  expect(pedirEnlaceDeRecuperacion).toHaveBeenCalledWith("alba@prueba.local")
  await act(async () => responder())
  expect(screen.getByText(/Enlace enviado a alba@prueba.local/)).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: /Reenviar/ })).toBeEnabled()
})

it("si falla la red lo dice y deja volver a intentarlo", async () => {
  jest.mocked(pedirEnlaceDeRecuperacion).mockRejectedValueOnce(new ErrorDeRed())
  await render(<CambiarContrasena correo="alba@prueba.local" />)
  await pulsar()
  expect(await screen.findByText(/No hemos podido conectar/)).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Cambiar la contraseña" })).toBeEnabled()
})
