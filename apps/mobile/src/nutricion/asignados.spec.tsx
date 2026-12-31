import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { AppState } from "react-native"
import type { ListadoUsuarios } from "@alpha-omega/shared"
import MisClientes from "../../app/(secciones)/mis-clientes"
import { ErrorDePermiso, ErrorDeRed } from "../lib/http"
import { ClientesInicio } from "./clientes-inicio"

const mockPush = jest.fn()
const mockPedir = jest.fn()
const mockCuenta = { id: "nutri", rol: "nutricionista" }
let mockFiltro: Record<string, string> = {}
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockFiltro,
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual<typeof import("react-native")>("react-native").View,
}))
jest.mock("../sesion", () => ({
  useSesion: () => ({
    estado: { fase: "dentro", usuario: mockCuenta, tokenAcceso: "sintético" },
    pedir: mockPedir,
  }),
}))
const datos: ListadoUsuarios = {
  total: 7,
  usuarios: ["Paula", "Marcos", "Esther", "Isaac", "Eva", "Ángel", "Noa"].map((nombre, i) => ({
    id: "id-" + i,
    nombre,
    apellidos: "Soler",
    rol: "cliente",
    estado: i === 1 ? "pendiente" : "activo",
    email: "cliente" + i + "@ejemplo.test",
  })),
}
beforeEach(() => {
  mockCuenta.rol = "nutricionista"
  mockCuenta.id = "nutri"
  mockPedir.mockReset().mockResolvedValue(datos)
  mockPush.mockClear()
  mockFiltro = {}
})
it("el inicio busca en todas las asignaciones y abre la sección elegida sin solicitar la dieta", async () => {
  await render(<ClientesInicio />)
  await screen.findByText("7 clientes asignados")
  expect(screen.queryByText("Ángel Soler")).toBeNull()
  await fireEvent.press(screen.getByRole("tab", { name: "Seguimiento" }))
  await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "soler angel")
  await fireEvent.press(screen.getByText("Ángel Soler"))
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/nutricion/cliente/[id]",
    params: { id: "id-5", nombre: "Ángel Soler", seccion: "seguimiento" },
  })
  expect(mockPedir).toHaveBeenCalledTimes(1)
  expect(mockPedir.mock.calls[0]![0]).toBe("/mis-clientes")
})
it("accede a las cuentas por activar y distingue su estado de una dieta pendiente", async () => {
  const inicio = await render(<ClientesInicio />)
  await fireEvent.press(await screen.findByRole("button", { name: "1 cuenta pendiente" }))
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/mis-clientes",
    params: { estado: "pendiente" },
  })
  await inicio.unmount()
  mockFiltro = { estado: "pendiente" }
  await render(<MisClientes />)
  expect(await screen.findByText("Marcos Soler")).toBeTruthy()
  expect(screen.queryByText("Paula Soler")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Otras secciones de Marcos Soler" }))
  await fireEvent.press(screen.getByText("Historial"))
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/nutricion/cliente/[id]",
    params: { id: "id-1", nombre: "Marcos Soler", seccion: "historial" },
  })
})
it.each(["entrenador", "cliente", "empleado"])(
  "no consulta la lista desde otro rol, %s",
  async (rol) => {
    mockCuenta.rol = rol
    await render(<MisClientes />)
    expect(mockPedir).not.toHaveBeenCalled()
    expect(screen.queryByText("Paula Soler")).toBeNull()
    expect(screen.getByRole("alert")).toBeTruthy()
  },
)
it("no ofrece bajas, otros profesionales ni filas repetidas aunque aparezcan en la respuesta", async () => {
  mockPedir.mockResolvedValue({
    total: 4,
    usuarios: [
      datos.usuarios[0],
      { ...datos.usuarios[1], estado: "desactivado" },
      { ...datos.usuarios[2], rol: "empleado" },
      datos.usuarios[0],
    ],
  })
  await render(<ClientesInicio />)
  expect(await screen.findByText("1 cliente asignado")).toBeTruthy()
  expect(screen.queryByText("Marcos Soler")).toBeNull()
  expect(screen.queryByText("Esther Soler")).toBeNull()
})
it("el inicio y la lista admiten reintentos de red sin conservar nombres de la cuenta anterior", async () => {
  mockPedir.mockRejectedValueOnce(new ErrorDeRed())
  const inicio = await render(<ClientesInicio />)
  await fireEvent.press(await screen.findByRole("button", { name: "Reintentar" }))
  await screen.findByText("Paula Soler")
  await inicio.unmount()
  mockPedir.mockRejectedValueOnce(new ErrorDeRed())
  const lista = await render(<MisClientes />)
  await fireEvent.press(await screen.findByRole("button", { name: "Reintentar" }))
  await screen.findByText("Paula Soler")
  mockCuenta.id = "nutri-b"
  mockPedir.mockReturnValue(new Promise(() => undefined))
  await lista.rerender(<MisClientes />)
  expect(screen.queryByText("Paula Soler")).toBeNull()
  expect(screen.getByLabelText("Cargando tus clientes")).toBeTruthy()
})
it("al volver de segundo plano invalida asignaciones y las respuestas anteriores", async () => {
  const suscripcion = jest.mocked(AppState.addEventListener)
  const anterior = suscripcion.getMockImplementation()!
  let estado!: (fase: string) => void
  suscripcion.mockImplementation(((_evento: string, escuchar: (fase: string) => void) => {
    estado = escuchar
    return { remove: () => undefined }
  }) as typeof AppState.addEventListener)
  try {
    let resolver!: (datos: ListadoUsuarios) => void
    mockPedir
      .mockReturnValueOnce(
        new Promise((r) => {
          resolver = r
        }),
      )
      .mockRejectedValueOnce(new ErrorDePermiso())
    await render(<MisClientes />)
    await act(async () => estado("active"))
    expect(await screen.findByRole("alert")).toBeTruthy()
    await act(async () => resolver(datos))
    expect(screen.queryByText("Paula Soler")).toBeNull()
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
  } finally {
    suscripcion.mockImplementation(anterior)
  }
})

it("si no hay buscador, permite ver todas las asignaciones sin perder la sección elegida", async () => {
  mockPedir.mockResolvedValue({ usuarios: datos.usuarios.slice(0, 5), total: 5 })
  await render(<ClientesInicio />)
  await screen.findByText("Paula Soler")
  expect(screen.queryByLabelText("Buscar cliente")).toBeNull()
  expect(screen.queryByText("Eva Soler")).toBeNull()
  await fireEvent.press(screen.getByRole("tab", { name: "Historial" }))
  await fireEvent.press(screen.getByRole("button", { name: "Ver 2 más" }))
  await fireEvent.press(screen.getByText("Eva Soler"))
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/nutricion/cliente/[id]",
    params: { id: "id-4", nombre: "Eva Soler", seccion: "historial" },
  })
  await fireEvent.press(screen.getByRole("button", { name: "Ver menos" }))
  expect(screen.queryByText("Eva Soler")).toBeNull()
})
it("desambigua nombres que coinciden al buscar, sin exponer los demás correos en inicio", async () => {
  mockPedir.mockResolvedValue({
    total: 7,
    usuarios: datos.usuarios.map((c, i) => (i === 1 ? { ...c, nombre: "paula" } : c)),
  })
  await render(<ClientesInicio />)
  await screen.findByText("Paula Soler")
  expect(screen.getByText("cliente0@ejemplo.test")).toBeTruthy()
  expect(screen.getByText("cliente1@ejemplo.test")).toBeTruthy()
  expect(screen.queryByText("cliente2@ejemplo.test")).toBeNull()
})
it("borra búsqueda y selección al cambiar de nutricionista, aunque conserve el acceso a la misma ruta", async () => {
  const inicio = await render(<ClientesInicio />)
  await screen.findByText("Paula Soler")
  await fireEvent.press(screen.getByRole("tab", { name: "Seguimiento" }))
  await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "marcos")
  mockCuenta.id = "otra"
  await inicio.rerender(<ClientesInicio />)
  await screen.findByText("Paula Soler")
  expect(screen.getByLabelText("Buscar cliente").props.value).toBe("")
  expect(screen.getByRole("tab", { name: "Pauta", selected: true })).toBeTruthy()
})
it("al actualizar mantiene la búsqueda, retira imágenes anteriores y no solicita dietas", async () => {
  await render(<MisClientes />)
  await screen.findByText("Paula Soler")
  await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "paula")
  mockPedir.mockResolvedValue({ usuarios: datos.usuarios.slice(1), total: 6 })
  await fireEvent.press(screen.getByRole("button", { name: "Actualizar lista" }))
  expect(await screen.findByText("Ningún cliente coincide con lo que buscas.")).toBeTruthy()
  expect(screen.getByLabelText("Buscar cliente").props.value).toBe("paula")
  expect(screen.queryByText("Paula Soler")).toBeNull()
  expect(mockPedir.mock.calls.map((c) => c[0])).toEqual(["/mis-clientes", "/mis-clientes"])
})
it("enseña el estado de cada dieta y filtra a quien le falta, sin inventarlo si el servidor no lo dice", async () => {
  const dietas = [
    { publicadaEn: null, borrador: false },
    { publicadaEn: null, borrador: true },
    // 00:30 del 24 en Madrid.
    { publicadaEn: "2026-09-23T22:30:00.000Z", borrador: false },
    { publicadaEn: "2026-09-23T22:30:00.000Z", borrador: true },
  ]
  mockPedir.mockResolvedValue({
    total: 7,
    usuarios: datos.usuarios.map((c, i) => ({ ...c, dieta: dietas[i] })),
  })
  await render(<MisClientes />)
  await screen.findByText("Paula Soler")
  expect(screen.getByText("Sin dieta")).toBeTruthy()
  expect(screen.getByText("Borrador sin publicar")).toBeTruthy()
  expect(screen.getByText(/^Dieta del .*24 sept?\.?$/)).toBeTruthy()
  expect(screen.getByText(/24 sept?\.? · con cambios sin publicar$/)).toBeTruthy()
  await fireEvent.press(screen.getByRole("tab", { name: "Sin dieta 2" }))
  expect(screen.getByText("Marcos Soler")).toBeTruthy()
  // Su dieta está publicada, o no se sabe.
  expect(screen.queryByText("Esther Soler")).toBeNull()
  expect(screen.queryByText("Noa Soler")).toBeNull()
})
