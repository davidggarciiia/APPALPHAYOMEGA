import { tema } from "../tema"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import type { ListadoUsuarios, ResumenUsuario } from "@alpha-omega/shared"
import { RefreshControl, type RefreshControlProps } from "react-native"

import Cartera from "../../app/cartera"
import { listarUsuarios, ErrorDePermiso } from "../lib/api"
import { useSesion } from "../sesion"

const mockPush = jest.fn()
let mockFoco: (() => void) | undefined
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (efecto: () => void) => {
    mockFoco = efecto
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto])
  },
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../lib/api", () => ({ ...jest.requireActual("../lib/api"), listarUsuarios: jest.fn() }))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))

const pedir = jest.fn()
const cliente: ResumenUsuario = {
  id: "cliente-1",
  nombre: "Ana",
  apellidos: "García",
  email: "ana@prueba.local",
  rol: "cliente",
  estado: "activo",
}
const listado = (usuarios = [cliente], total = usuarios.length): ListadoUsuarios => ({
  usuarios,
  total,
})

beforeEach(() => {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", tokenAcceso: "token", usuario: { ...cliente, rol: "entrenador" } },
    sesionCaducada: false,
    sinConexion: false,
    entrar: jest.fn(async () => undefined),
    salir: jest.fn(async () => undefined),
    reintentar: jest.fn(),
    pedir,
  })
  jest.mocked(listarUsuarios).mockResolvedValue(listado())
})
afterEach(() => jest.useRealTimers())

it("presenta búsqueda y filtros sin repetir el título de la pestaña", async () => {
  await render(<Cartera />)
  await screen.findByRole("button", { name: "Ana García. ACTIVO. ana@prueba.local" })
  expect(screen.queryByText("TU CARTERA")).toBeNull()
  expect(screen.getByLabelText("Buscar cliente")).toHaveStyle({ minHeight: 52 })
  expect(screen.getByPlaceholderText("Buscar por nombre o correo")).toBeOnTheScreen()
  for (const nombre of ["TODOS", "PENDIENTES DE ACTIVAR", "ACTIVOS", "DE BAJA"]) {
    const chip = screen.getByRole("button", { name: nombre })
    expect(chip).toHaveStyle({ height: 40 })
    expect(chip).toHaveProp("hitSlop", 2)
  }
  expect(screen.getByTestId("filtros-cartera")).toHaveProp("horizontal", true)
  expect(screen.getByRole("button", { name: "TODOS" })).toBeSelected()
  expect(listarUsuarios).toHaveBeenCalledWith(pedir, {
    rol: "cliente",
    buscar: undefined,
    estado: undefined,
    limite: 100,
    desde: 0,
  })
})

it("abre una fila de 72 con avatar cuadrado y expresa las bajas también en texto", async () => {
  jest.mocked(listarUsuarios).mockResolvedValue(listado([{ ...cliente, estado: "desactivado" }]))
  await render(<Cartera />)
  const fila = await screen.findByRole("button", { name: "Ana García. BAJA. ana@prueba.local" })
  // Con 0,55 el nombre y el correo de la baja no pasaban el contraste en web.
  expect(fila).toHaveStyle({ minHeight: 72, opacity: 0.9 })
  expect(screen.getByTestId("avatar-cliente-1")).toHaveStyle({
    width: 44,
    height: 44,
    borderRadius: 12,
  })
  await fireEvent.press(fila)
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/entrenador/cliente/[id]",
    params: { id: cliente.id },
  })
})

it("mantiene el alta como acción flotante a 20 del borde", async () => {
  await render(<Cartera />)
  await screen.findByText("Ana García")
  expect(screen.getByTestId("nuevo-cliente")).toHaveStyle({
    position: "absolute",
    right: 20,
    bottom: 20,
  })
  const nuevo = screen.getByRole("button", { name: "Dar de alta a un cliente nuevo" })
  expect(nuevo).toHaveTextContent("+ NUEVO")
  expect(screen.getByText("+ NUEVO").parent).toHaveStyle({ minHeight: 52 })
  await fireEvent.press(nuevo)
  expect(mockPush).toHaveBeenCalledWith("/cliente/nuevo")
})

it("espera 300 ms tras escribir y conserva el filtro en la consulta", async () => {
  jest.useFakeTimers()
  await render(<Cartera />)
  await act(async () => undefined)
  await fireEvent.press(screen.getByRole("button", { name: "PENDIENTES DE ACTIVAR" }))
  await act(async () => undefined)
  expect(screen.getByRole("button", { name: "PENDIENTES DE ACTIVAR" })).toBeSelected()
  jest.mocked(listarUsuarios).mockClear()
  await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "  Ana  ")
  await act(async () => jest.advanceTimersByTime(299))
  expect(listarUsuarios).not.toHaveBeenCalled()
  await act(async () => jest.advanceTimersByTime(1))
  expect(listarUsuarios).toHaveBeenCalledWith(pedir, {
    rol: "cliente",
    buscar: "Ana",
    estado: "pendiente",
    limite: 100,
    desde: 0,
  })
})

it("muestra cinco filas y chips esqueleto mientras espera la primera respuesta", async () => {
  jest.mocked(listarUsuarios).mockReturnValue(new Promise(() => undefined))
  await render(<Cartera />)
  expect(screen.getByLabelText("Cargando tu cartera")).toHaveProp("accessibilityState", {
    busy: true,
  })
  expect(screen.getAllByTestId("fila-esqueleto-cartera")).toHaveLength(5)
  expect(screen.getAllByTestId("chip-esqueleto-cartera")).toHaveLength(3)
  expect(screen.queryByRole("progressbar")).toBeNull()
})

it.each([
  ["ACTIVOS", "activo"],
  ["PENDIENTES DE ACTIVAR", "pendiente"],
  ["DE BAJA", "desactivado"],
] as const)(
  "filtra %s y permite volver a Todos sin perder la búsqueda",
  async (etiqueta, estado) => {
    jest.useFakeTimers()
    await render(<Cartera />)
    await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "García")
    await act(async () => jest.advanceTimersByTime(300))
    jest.mocked(listarUsuarios).mockResolvedValue(listado([{ ...cliente, estado }]))
    await fireEvent.press(screen.getByRole("button", { name: etiqueta }))
    expect(screen.getByRole("button", { name: etiqueta })).toBeSelected()
    expect(listarUsuarios).toHaveBeenLastCalledWith(pedir, {
      rol: "cliente",
      buscar: "García",
      estado,
      limite: 100,
      desde: 0,
    })
    expect(
      screen.getByRole("button", { name: new RegExp(`Ana García\\. .*ana@prueba.local`) }),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "TODOS" }))
    expect(screen.getByRole("button", { name: "TODOS" })).toBeSelected()
    expect(listarUsuarios).toHaveBeenLastCalledWith(
      pedir,
      expect.objectContaining({
        buscar: "García",
        estado: undefined,
      }),
    )
  },
)

it.each(["Ana", "García Ruiz", "Ana García Ruiz"])(
  "busca por nombre, apellidos o ambos: %s",
  async (buscar) => {
    jest.useFakeTimers()
    await render(<Cartera />)
    jest
      .mocked(listarUsuarios)
      .mockResolvedValue(listado([{ ...cliente, apellidos: "García Ruiz" }]))
    await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), `  ${buscar}  `)
    await act(async () => jest.advanceTimersByTime(300))
    expect(listarUsuarios).toHaveBeenLastCalledWith(pedir, expect.objectContaining({ buscar }))
    expect(screen.getByText("Ana García Ruiz")).toBeOnTheScreen()
  },
)

it("ofrece dar de alta al primer cliente y distingue un filtro vacío", async () => {
  jest.mocked(listarUsuarios).mockResolvedValue(listado([]))
  await render(<Cartera />)
  expect(await screen.findByText("Aún no tienes clientes")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Dar de alta" }))
  expect(mockPush).toHaveBeenCalledWith("/cliente/nuevo")
  await fireEvent.press(screen.getByRole("button", { name: "DE BAJA" }))
  expect(await screen.findByText("Nadie coincide")).toBeOnTheScreen()
  expect(screen.queryByText("Aún no tienes clientes")).toBeNull()
})

it("solo muestra el pie cuando el servidor devuelve más clientes de los visibles", async () => {
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente], 120))
  await render(<Cartera />)
  expect(await screen.findByText("Mostrando 1 de 120")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "ACTIVOS" }))
  await waitFor(() => expect(screen.queryByText(/Mostrando/)).toBeNull())
})

it("carga el siguiente tramo desde donde terminó el anterior, sin repetir filas", async () => {
  const otro = { ...cliente, id: "cliente-2", nombre: "Bea" }
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente], 3))
  await render(<Cartera />)
  expect(await screen.findByText("Mostrando 1 de 3")).toBeOnTheScreen()
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente, otro], 3))
  await fireEvent.press(screen.getByRole("button", { name: "Cargar más clientes, quedan 2" }))
  expect(listarUsuarios).toHaveBeenLastCalledWith(pedir, {
    rol: "cliente",
    buscar: undefined,
    estado: undefined,
    limite: 100,
    desde: 1,
  })
  expect(await screen.findByText("Bea García")).toBeOnTheScreen()
  expect(screen.getAllByText("Ana García")).toHaveLength(1)
  expect(screen.getByText("Mostrando 2 de 3")).toBeOnTheScreen()
})

it("avisa si falla cargar más y deja reintentarlo", async () => {
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente], 2))
  await render(<Cartera />)
  await screen.findByText("Mostrando 1 de 2")
  jest.mocked(listarUsuarios).mockRejectedValueOnce(new Error("Sin red"))
  await fireEvent.press(screen.getByRole("button", { name: /^Cargar más clientes/ }))
  expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido cargar más clientes.")
  expect(screen.getByText("Ana García")).toBeOnTheScreen()
  jest
    .mocked(listarUsuarios)
    .mockResolvedValueOnce(listado([{ ...cliente, id: "cliente-2", nombre: "Bea" }], 2))
  await fireEvent.press(screen.getByRole("button", { name: /^Cargar más clientes/ }))
  expect(await screen.findByText("Bea García")).toBeOnTheScreen()
  expect(screen.queryByText(/Mostrando/)).toBeNull()
  expect(screen.queryByRole("alert")).toBeNull()
})

it("un tramo que llega tarde no se cuelga de otro filtro", async () => {
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente], 3))
  await render(<Cartera />)
  await screen.findByText("Mostrando 1 de 3")
  let resolverTramo: (respuesta: ListadoUsuarios) => void = () => undefined
  jest.mocked(listarUsuarios).mockReturnValueOnce(
    new Promise((resolver) => {
      resolverTramo = resolver
    }),
  )
  await fireEvent.press(screen.getByRole("button", { name: /^Cargar más clientes/ }))
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([{ ...cliente, nombre: "Caro" }]))
  await fireEvent.press(screen.getByRole("button", { name: "ACTIVOS" }))
  expect(await screen.findByText("Caro García")).toBeOnTheScreen()
  await act(async () =>
    resolverTramo(listado([{ ...cliente, id: "cliente-9", nombre: "Tardía" }], 3)),
  )
  expect(screen.queryByText("Tardía García")).toBeNull()
})

it("permite reintentar un fallo de carga", async () => {
  jest.mocked(listarUsuarios).mockRejectedValueOnce(new Error("Sin red"))
  await render(<Cartera />)
  expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido cargar tu cartera.")
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
  expect(await screen.findByText("Ana García")).toBeOnTheScreen()
})

it("respeta los errores que no permiten reintentar", async () => {
  jest.mocked(listarUsuarios).mockRejectedValueOnce(new ErrorDePermiso())
  await render(<Cartera />)
  expect(await screen.findByRole("alert")).toHaveTextContent(/No tienes permiso/)
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
})

it("recarga al volver de la ficha y con pull-to-refresh", async () => {
  await render(<Cartera />)
  await screen.findByText("Ana García")
  await act(async () => mockFoco?.())
  expect(listarUsuarios).toHaveBeenCalledTimes(2)
  // El doble oficial nativo expone la última instancia, sin reenviar props a su vista.
  const control = (
    RefreshControl as typeof RefreshControl & {
      latestRef: { props: RefreshControlProps }
    }
  ).latestRef
  expect(control.props.tintColor).toBe(tema.acento)
  await act(async () => {
    void control.props.onRefresh?.()
  })
  expect(listarUsuarios).toHaveBeenCalledTimes(3)
})

it("una respuesta antigua no pisa los resultados de la búsqueda actual", async () => {
  jest.useFakeTimers()
  let resolverAntigua: (respuesta: ListadoUsuarios) => void = () => undefined
  jest
    .mocked(listarUsuarios)
    .mockReturnValueOnce(
      new Promise((resolver) => {
        resolverAntigua = resolver
      }),
    )
    .mockResolvedValueOnce(listado([{ ...cliente, id: "cliente-2", nombre: "Bea" }]))
  await render(<Cartera />)
  await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "Bea")
  await act(async () => jest.advanceTimersByTime(300))
  expect(screen.getByText("Bea García")).toBeOnTheScreen()
  await act(async () => resolverAntigua(listado()))
  expect(screen.getByText("Bea García")).toBeOnTheScreen()
  expect(screen.queryByText("Ana García")).toBeNull()
})

describe("organizar y atender clientes", () => {
  const lia: ResumenUsuario = {
    ...cliente,
    id: "lia",
    nombre: "Lía",
    apellidos: "Álvarez",
    email: "lia@prueba.local",
  }

  it("ordena por apellido en la cartera completa sin pedir páginas nuevas", async () => {
    jest.mocked(listarUsuarios).mockResolvedValue(listado([cliente, lia]))
    await render(<Cartera />)
    const filas = () =>
      screen
        .getAllByRole("button", { name: /^Acciones de / })
        .map((b) => b.props.accessibilityLabel)
    await fireEvent.press(await screen.findByRole("button", { name: "Apellidos" }))
    expect(filas()).toEqual(["Acciones de Lía Álvarez", "Acciones de Ana García"])
    expect(screen.getByRole("button", { name: "Apellidos" })).toBeSelected()
    await fireEvent.press(screen.getByRole("button", { name: "Nombre" }))
    expect(filas()).toEqual(["Acciones de Ana García", "Acciones de Lía Álvarez"])
    expect(listarUsuarios).toHaveBeenCalledTimes(1)
  })

  it("no ofrece ordenar una lista que todavía tiene páginas sin cargar", async () => {
    jest.mocked(listarUsuarios).mockResolvedValue(listado([cliente, lia], 5))
    await render(<Cartera />)
    expect(await screen.findByText("Mostrando 2 de 5")).toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: "Apellidos" })).toBeNull()
  })

  it.each([
    ["Valoraciones", "/entrenador/cliente/[id]/valoraciones", { id: "lia" }],
    ["Progreso", "/entrenador/cliente/[id]/progreso", { id: "lia" }],
    ["Ver semana", "/entrenador/cliente/[id]/entrenos", { id: "lia" }],
    ["Plan de entrenamiento", "/entrenador/cliente/[id]/plan", { id: "lia" }],
    ["Agenda", "/reservas", { clienteId: "lia", nombre: "Lía Álvarez" }],
    ["Nutrición", "/nutricion/cliente/[id]", { id: "lia", nombre: "Lía Álvarez" }],
    ["Datos y acceso", "/entrenador/cliente/[id]", { id: "lia", datos: "1" }],
  ] as const)(
    "abre %s de la persona elegida sin descargar fichas adicionales",
    async (texto, pathname, params) => {
      jest.mocked(listarUsuarios).mockResolvedValue(listado([cliente, lia]))
      await render(<Cartera />)
      await fireEvent.press(await screen.findByRole("button", { name: "Acciones de Lía Álvarez" }))
      expect(screen.getByRole("header", { name: "Lía Álvarez" })).toBeOnTheScreen()
      await fireEvent.press(screen.getByRole("button", { name: texto + " de Lía Álvarez" }))
      expect(mockPush).toHaveBeenLastCalledWith({ pathname, params })
      expect(listarUsuarios).toHaveBeenCalledTimes(1)
    },
  )

  it("solo muestra gestión de acceso para una cuenta de baja, sin activar nada", async () => {
    jest.mocked(listarUsuarios).mockResolvedValue(listado([{ ...cliente, estado: "desactivado" }]))
    await render(<Cartera />)
    await fireEvent.press(await screen.findByRole("button", { name: "Acciones de Ana García" }))
    expect(screen.queryByRole("button", { name: /^Progreso de / })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Plan de entrenamiento de / })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Agenda de / })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Nutrición de / })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Datos y acceso de Ana García" }))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/entrenador/cliente/[id]",
      params: { id: cliente.id, datos: "1" },
    })
  })

  it("una cuenta pendiente permite preparar su plan o gestionar la activación", async () => {
    jest.mocked(listarUsuarios).mockResolvedValue(listado([{ ...cliente, estado: "pendiente" }]))
    await render(<Cartera />)
    await fireEvent.press(await screen.findByRole("button", { name: "Acciones de Ana García" }))
    expect(
      screen.getByRole("button", { name: "Plan de entrenamiento de Ana García" }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole("button", { name: "Datos y activación de Ana García" }),
    ).toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: /^Progreso de / })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Agenda de / })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
    expect(mockPush).not.toHaveBeenCalled()
  })

  it("al buscar desactiva los atajos anteriores hasta recibir la lista correcta", async () => {
    jest.useFakeTimers()
    await render(<Cartera />)
    await act(async () => undefined)
    const buscar = screen.getByLabelText("Buscar cliente")
    expect(buscar).toHaveProp("maxLength", 80)
    await fireEvent.changeText(buscar, "Lía")
    expect(screen.queryByRole("button", { name: "Acciones de Ana García" })).toBeNull()
    jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([lia]))
    await act(async () => jest.advanceTimersByTime(300))
    expect(screen.getByRole("button", { name: "Acciones de Lía Álvarez" })).toBeEnabled()
    expect(screen.queryByText("Ana García")).toBeNull()
  })

  it("permite restablecer búsqueda y estado de una vez tras un resultado vacío", async () => {
    jest.useFakeTimers()
    await render(<Cartera />)
    await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "nadie")
    await act(async () => jest.advanceTimersByTime(300))
    jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([]))
    await fireEvent.press(screen.getByRole("button", { name: "PENDIENTES DE ACTIVAR" }))
    await fireEvent.press(screen.getByRole("button", { name: "Quitar filtros" }))
    expect(screen.getByRole("button", { name: "TODOS" })).toBeSelected()
    expect(screen.getByLabelText("Buscar cliente")).toHaveProp("value", "")
    expect(screen.getByText("Ana García")).toBeOnTheScreen()
  })

  it("una revocación al continuar la paginación oculta la página previa y no reintenta", async () => {
    jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente], 2))
    await render(<Cartera />)
    await screen.findByText("Mostrando 1 de 2")
    jest.mocked(listarUsuarios).mockRejectedValueOnce(new ErrorDePermiso())
    await fireEvent.press(screen.getByRole("button", { name: /^Cargar más clientes/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent(/No tienes permiso/)
    expect(screen.queryByText("Ana García")).toBeNull()
    expect(screen.queryByRole("button", { name: /^Cargar más clientes/ })).toBeNull()
  })

  it("un perfil ajeno al entrenador no consulta la cartera ni ve el alta", async () => {
    jest.mocked(useSesion).mockReturnValue({
      ...useSesion(),
      estado: { fase: "dentro", tokenAcceso: "otro", usuario: cliente },
    })
    await render(<Cartera />)
    expect(listarUsuarios).not.toHaveBeenCalled()
    expect(screen.queryByText("Ana García")).toBeNull()
    expect(screen.queryByText("+ NUEVO")).toBeNull()
    expect(screen.getByText(/cuenta de entrenador/)).toBeOnTheScreen()
  })
})
