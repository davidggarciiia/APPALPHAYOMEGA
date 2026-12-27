import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { AppState } from "react-native"
import { BandejaFotosSchema, type BandejaFotos } from "@alpha-omega/shared"
import { ErrorDePermiso, ErrorDelServidor } from "../lib/http"
import { BandejaFotosEntrenador } from "./bandeja-fotos"

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import("react")>("react")
    useEffect(efecto, [efecto])
  },
}))

const cliente = {
  clienteId: "cliente-1",
  nombre: "Ana",
  apellidos: "Ruiz",
  recibidas: 0,
  pendientes: 0,
  fechaLimite: null,
  ultimaToma: null,
}
const fotos: BandejaFotos = {
  clientes: [
    cliente,
    {
      ...cliente,
      clienteId: "cliente-2",
      nombre: "Julián",
      apellidos: "Martín",
      pendientes: 1,
      fechaLimite: "2025-01-02",
    },
    {
      ...cliente,
      clienteId: "cliente-3",
      nombre: "Zoe",
      recibidas: 2,
      pendientes: 1,
      ultimaToma: "2026-12-01",
    },
  ],
}
const pedir = jest.fn()
const abrir = jest.fn()
const volver = jest.fn()
const vista = () => <BandejaFotosEntrenador pedir={pedir} abrir={abrir} volver={volver} />

beforeEach(() => {
  AppState.currentState = "active"
  pedir.mockReset().mockResolvedValue(fotos)
})
afterEach(() => jest.restoreAllMocks())

it("da prioridad a lo recibido, busca por apellidos y abre al cliente correcto sin pedir imágenes", async () => {
  await render(vista())
  expect(await screen.findByText("Zoe Ruiz")).toBeOnTheScreen()
  expect(
    screen
      .getAllByRole("button", { name: /^Fotos de / })
      .map((b) => b.props.accessibilityLabel.split(".")[0]),
  ).toEqual(["Fotos de Zoe Ruiz", "Fotos de Julián Martín", "Fotos de Ana Ruiz"])
  expect(screen.getByText(/Venció/)).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: /Por revisar/ }))
  expect(screen.queryByText("Julián Martín")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: /En espera/ }))
  expect(screen.getAllByRole("button", { name: /^Fotos de / })).toHaveLength(2)
  await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "martin julian")
  expect(screen.queryByText("Zoe Ruiz")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: /^Fotos de Julián/ }))
  expect(abrir).toHaveBeenCalledWith({
    pathname: "/entrenador/cliente/[id]/fotos",
    params: { id: "cliente-2" },
  })
  expect(pedir).toHaveBeenCalledTimes(1)
  expect(pedir).toHaveBeenCalledWith(
    "/seguimiento/bandeja-fotos",
    BandejaFotosSchema,
    expect.objectContaining({ signal: expect.anything() }),
  )
})

it("recupera un nombre fuera del filtro sin perder la búsqueda ni solicitar más datos", async () => {
  await render(vista())
  await fireEvent.press(await screen.findByRole("button", { name: /Por revisar/ }))
  const campo = screen.getByLabelText("Buscar cliente")
  await fireEvent.changeText(campo, "martin julian")
  expect(screen.queryByText("Julián Martín")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Ver en Todos" }))
  expect(campo).toHaveDisplayValue("martin julian")
  expect(screen.getByText("Julián Martín")).toBeOnTheScreen()
  expect(screen.queryByText("Zoe Ruiz")).toBeNull()
  expect(pedir).toHaveBeenCalledTimes(1)
})

it("limpia filtros sin pedir otra página y permite empezar con una cartera vacía", async () => {
  const inicio = await render(vista())
  await screen.findByText("Ana Ruiz")
  await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "sin coincidencia")
  await fireEvent.press(screen.getByRole("button", { name: "Mostrar todos" }))
  expect(screen.getByText("Ana Ruiz")).toBeOnTheScreen()
  await inicio.unmount()
  pedir.mockResolvedValue({ clientes: [] })
  await render(vista())
  await fireEvent.press(await screen.findByRole("button", { name: "Dar de alta a un cliente" }))
  expect(abrir).toHaveBeenCalledWith("/cliente/nuevo")
})

it("conserva una alternativa con una API anterior y retira los datos al perder permiso", async () => {
  pedir.mockRejectedValueOnce(new ErrorDelServidor(404))
  await render(vista())
  await fireEvent.press(await screen.findByRole("button", { name: "Abrir clientes" }))
  expect(abrir).toHaveBeenCalledWith("/cartera")
  await fireEvent.press(screen.getByRole("button", { name: "Actualizar fotos" }))
  await screen.findByText("Zoe Ruiz")
  pedir.mockRejectedValueOnce(new ErrorDePermiso())
  await fireEvent.press(screen.getByRole("button", { name: "Actualizar fotos" }))
  expect(await screen.findByText(/No tienes permiso/)).toBeOnTheScreen()
  expect(screen.queryByText("Zoe Ruiz")).toBeNull()
})

it("cancela al salir y no restaura la cartera anterior si termina después", async () => {
  let actividad: (estado: "background" | "active") => void = () => undefined
  jest.spyOn(AppState, "addEventListener").mockImplementation((tipo, listener) => {
    if (tipo === "change") actividad = listener
    return { remove: jest.fn() }
  })
  let completar!: (datos: BandejaFotos) => void
  pedir.mockReturnValueOnce(
    new Promise<BandejaFotos>((resolve) => {
      completar = resolve
    }),
  )
  await render(vista())
  await waitFor(() => expect(pedir).toHaveBeenCalledTimes(1))
  await act(() => actividad("background"))
  expect(pedir.mock.calls[0]![2].signal.aborted).toBe(true)
  pedir.mockResolvedValueOnce({ clientes: [] })
  await act(() => actividad("active"))
  await act(() => completar(fotos))
  expect(screen.queryByText("Ana Ruiz")).toBeNull()
})

it("incluye en Por revisar las fotos aportadas sin solicitud y conserva las dos cuentas", async () => {
  pedir.mockResolvedValueOnce({
    clientes: [
      { ...cliente, directas: 1 },
      { ...fotos.clientes[2], directas: 2 },
      fotos.clientes[1],
    ],
  })
  await render(vista())
  await screen.findByText("Ana Ruiz")
  await fireEvent.press(screen.getByRole("button", { name: /Por revisar/ }))
  expect(screen.getByText("1 foto del cliente")).toBeOnTheScreen()
  expect(
    screen.getByText("2 fotos del cliente · 2 vistas por revisar · Falta 1 vista"),
  ).toBeOnTheScreen()
  expect(screen.queryByText("Julián Martín")).toBeNull()
  expect(pedir).toHaveBeenCalledTimes(1)
})
