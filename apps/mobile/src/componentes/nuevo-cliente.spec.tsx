import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import NuevoCliente from "../../app/cliente/nuevo"
import { crearUsuario, ErrorDelServidor } from "../lib/api"
import { empezarAlta, tomarAltaCreada } from "../leads/alta-desde-lead"
import { useSesion } from "../sesion"

const mockReplace = jest.fn()
const mockDismissTo = jest.fn()
let mockParametros: { rol?: string; lead?: string } = {}
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({ back: jest.fn(), replace: mockReplace, dismissTo: mockDismissTo }),
}))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../lib/api", () => ({ ...jest.requireActual("../lib/api"), crearUsuario: jest.fn() }))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))

const CLIENTE = "10000000-0000-4000-8000-000000000001"

beforeEach(() => {
  mockParametros = {}
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", tokenAcceso: "token", usuario: { rol: "entrenador" } },
    pedir: jest.fn(),
  } as unknown as ReturnType<typeof useSesion>)
  jest
    .mocked(crearUsuario)
    .mockResolvedValue({ id: CLIENTE, correoEnviado: true } as Awaited<
      ReturnType<typeof crearUsuario>
    >)
})

async function darDeAlta(): Promise<void> {
  await render(<NuevoCliente />)
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Lara")
  await fireEvent.changeText(screen.getByLabelText("Apellidos"), "Demo")
  await fireEvent.changeText(screen.getByLabelText("Correo"), "lara@prueba.local")
  await fireEvent.press(screen.getByRole("button", { name: "Dar de alta" }))
}

it.each([true, false])(
  "abre directamente la valoración y conserva el estado del correo (%s)",
  async (correoEnviado) => {
    jest
      .mocked(crearUsuario)
      .mockResolvedValue({ id: CLIENTE, correoEnviado } as Awaited<ReturnType<typeof crearUsuario>>)
    await darDeAlta()
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/entrenador/cliente/[id]/valoraciones",
        params: { id: CLIENTE, valoracionInicial: "1", correoFallido: correoEnviado ? "0" : "1" },
      }),
    )
    expect(crearUsuario).toHaveBeenCalledTimes(1)
  },
)
it("el formulario no usa botones en mayúsculas escritas", async () => {
  await render(<NuevoCliente />)
  expect(screen.getByRole("button", { name: "Dar de alta" })).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Cancelar" })).toBeOnTheScreen()
})

it("el alta de nutricionista conserva su ficha y no ofrece valoración", async () => {
  mockParametros = { rol: "nutricionista" }
  await darDeAlta()
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/cliente/[id]",
      params: { id: CLIENTE, correoFallido: "0" },
    }),
  )
  expect(screen.queryByRole("button", { name: "Valoración inicial" })).toBeNull()
})

it("un alta fallida permite corregir los datos sin ofrecer valoración", async () => {
  jest.mocked(crearUsuario).mockRejectedValue(new ErrorDelServidor(409))
  await darDeAlta()
  expect(await screen.findByText("Ya existe una cuenta con ese correo.")).toBeOnTheScreen()
  expect(screen.getByDisplayValue("lara@prueba.local")).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Valoración inicial" })).toBeNull()
})

it("el teclado envía el alta al terminar el correo y mientras responde no se pueden enviar dos", async () => {
  jest.mocked(crearUsuario).mockReturnValueOnce(new Promise(() => undefined))
  await render(<NuevoCliente />)
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Ana")
  await fireEvent.changeText(screen.getByLabelText("Correo"), "ANA@PRUEBA.LOCAL")
  await fireEvent(screen.getByLabelText("Correo"), "submitEditing")
  await waitFor(() => expect(crearUsuario).toHaveBeenCalledTimes(1))
  expect(screen.getByLabelText("Nombre")).toHaveProp("editable", false)
  expect(screen.getByRole("button", { name: "Dar de alta" })).toBeDisabled()
  expect(crearUsuario).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ email: "ana@prueba.local", rol: "cliente" }),
  )
})

it("un correo duplicado deja ir a la cartera sin volver a crear una cuenta", async () => {
  jest.mocked(crearUsuario).mockRejectedValue(new ErrorDelServidor(409))
  await darDeAlta()
  await fireEvent.press(await screen.findByRole("button", { name: "Buscar en clientes" }))
  expect(mockDismissTo).toHaveBeenCalledWith("/cartera")
  expect(crearUsuario).toHaveBeenCalledTimes(1)
})

it("un perfil ajeno al entrenador no recibe el formulario ni puede enviar altas", async () => {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", tokenAcceso: "token", usuario: { id: "c", rol: "cliente" } },
    pedir: jest.fn(),
  } as unknown as ReturnType<typeof useSesion>)
  await render(<NuevoCliente />)
  expect(screen.queryByRole("button", { name: "Dar de alta" })).toBeNull()
  expect(screen.getByRole("alert")).toHaveTextContent(/permiso/)
  expect(crearUsuario).not.toHaveBeenCalled()
})

it("cambiar de perfil de alta no arrastra la información anterior", async () => {
  const vista = await render(<NuevoCliente />)
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Ana")
  mockParametros = { rol: "nutricionista" }
  await vista.rerender(<NuevoCliente />)
  expect(screen.getByText("Nuevo nutricionista")).toBeOnTheScreen()
  expect(screen.getByLabelText("Nombre").props.value).toBe("")
})

it("el teclado avanza por nombre y apellidos antes de enviar el alta", async () => {
  await render(<NuevoCliente />)
  for (const etiqueta of ["Nombre", "Apellidos"]) {
    const entrada = screen.getByLabelText(etiqueta)
    expect(entrada).toHaveProp("returnKeyType", "next")
    await fireEvent(entrada, "submitEditing")
  }
  expect(crearUsuario).not.toHaveBeenCalled()
})

it("desde un lead llega el nombre escrito y, al crear la cuenta, queda anotado", async () => {
  const lead = { id: "lead-1", nombre: "Lara Gómez Ruiz" } as Parameters<typeof empezarAlta>[0]
  empezarAlta(lead)
  mockParametros = { lead: "lead-1" }
  await render(<NuevoCliente />)
  expect(screen.getByLabelText("Nombre")).toHaveDisplayValue("Lara")
  expect(screen.getByLabelText("Apellidos")).toHaveDisplayValue("Gómez Ruiz")
  expect(screen.getByLabelText("Nombre")).toHaveProp("autoFocus", false)
  expect(tomarAltaCreada()).toBeNull()
  await fireEvent.changeText(screen.getByLabelText("Correo"), "lara@prueba.local")
  await fireEvent.press(screen.getByRole("button", { name: "Dar de alta" }))
  await waitFor(() => expect(mockReplace).toHaveBeenCalled())
  expect(tomarAltaCreada()).toBe(lead)
})

it("un alta normal no hereda el nombre de un lead que se dejó a medias", async () => {
  empezarAlta({ id: "lead-1", nombre: "Lara" } as Parameters<typeof empezarAlta>[0])
  await render(<NuevoCliente />)
  expect(screen.getByLabelText("Nombre")).toHaveDisplayValue("")
  expect(screen.getByLabelText("Nombre")).toHaveProp("autoFocus", true)
})
