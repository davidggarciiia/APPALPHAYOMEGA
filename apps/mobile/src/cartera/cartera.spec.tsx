import { tema } from "../tema"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import type { ListadoUsuarios, ResumenUsuario } from "@alpha-omega/shared"
import { RefreshControl, type RefreshControlProps } from "react-native"

import Cartera from "../../app/(secciones)/cartera"
import { ExpedientePrivado } from "./expediente-drive"
import { listarUsuarios, ErrorDePermiso } from "../lib/api"
import { useSesion } from "../sesion"

const mockPush = jest.fn()
const mockEnfoques = new Set<() => void>()
const mockFoco = () => {
  for (const entrar of mockEnfoques) entrar()
}
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (efecto: () => void | (() => void)) => {
    jest.requireActual<typeof import("react")>("react").useEffect(() => {
      let salir = efecto()
      const entrar = () => {
        salir?.()
        salir = efecto()
      }
      mockEnfoques.add(entrar)
      return () => {
        mockEnfoques.delete(entrar)
        salir?.()
      }
    }, [efecto])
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
    actualizarNombre: jest.fn(),
    pedir,
  })
  jest.mocked(listarUsuarios).mockResolvedValue(listado())
})
afterEach(() => jest.useRealTimers())

const expedienteId = "07c0c88f-63c5-4577-abac-8560c1558785"
const clienteId = "15fba871-56ab-464d-8b5e-a7f5aa5e2a4e"
const rutinaId = "90040e75-2557-4134-a2c7-8aaf32a05567"
const ficha = {
  id: expedienteId,
  cliente_id: null,
  nombre: "Eva",
  estado: "falta_correo",
  documentos: [{ id: "abcdefghijk", tipo: "rutina", titulo: "Rutina A" }],
  sesiones: [{ nombre: "Lunes", pautas: ["Remo 3x10"] }],
}
const resumen = { ...ficha, documentos: 1, sesiones: 1, plantillas: 0, pendientes: 0 }
const sinCuenta = {
  expediente: ficha,
  vinculos: {
    expediente_id: expedienteId,
    cliente_id: null,
    revision: 0,
    estado: ficha.estado,
    plantillas: [],
  },
}
const cuenta = { estado: "pendiente", cliente_id: clienteId }
const vinculado = {
  expediente: { ...ficha, ...cuenta },
  vinculos: { ...sinCuenta.vinculos, ...cuenta, revision: 1 },
}
const enCasa = { rutina_id: rutinaId, nombre: "Semana en casa", revision: 2, revision_actual: 2 }
function conPlantilla(actual = 2) {
  return {
    ...vinculado,
    vinculos: { ...vinculado.vinculos, plantillas: [{ ...enCasa, revision_actual: actual }] },
  }
}
async function entrarEnDrive(detalle: unknown) {
  pedir.mockResolvedValueOnce([resumen]).mockResolvedValueOnce(detalle)
  await render(<Cartera />)
  await fireEvent.press(await screen.findByText("Importaciones de Drive"))
  await fireEvent.press(await screen.findByText("Eva"))
  await screen.findByText("Sesiones originales · 1")
}
it("vincula y relee por ID sin reenviar documentos ni mandar correos", async () => {
  await entrarEnDrive(sinCuenta)
  await fireEvent.press(screen.getByText("Sesiones originales · 1"))
  expect(await screen.findByText("Remo 3x10")).toBeOnTheScreen()
  pedir
    .mockResolvedValueOnce({
      id: ficha.id,
      ...cuenta,
      cuenta_creada: true,
      revision: 1,
      plantillas: 0,
      simulacion: false,
    })
    .mockResolvedValueOnce(vinculado)
  await fireEvent.changeText(screen.getByLabelText("Correo confirmado"), "eva@example.org")
  await fireEvent.press(screen.getByText("Vincular o crear cuenta"))
  expect(await screen.findByText("Pendiente de activación")).toBeOnTheScreen()
  expect(pedir.mock.calls.at(-2)?.[0]).toBe("/migraciones-drive/" + ficha.id + "/vinculos")
  expect(pedir.mock.calls.at(-2)?.[2].method).toBe("PATCH")
  expect(JSON.parse(pedir.mock.calls.at(-2)?.[2].body)).toEqual({
    correo: "eva@example.org",
    revision: 0,
    solo_comprobar: false,
  })
  expect(pedir.mock.calls.at(-1)?.[0]).toBe("/migraciones-drive/" + ficha.id + "/detalle")
  await fireEvent.press(screen.getByText("Datos y activación"))
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: "/entrenador/cliente/[id]",
    params: { id: clienteId, datos: "1" },
  })
})
it("abre una copia de la semana con expediente, cuenta y revisión sin escribir", async () => {
  await entrarEnDrive(conPlantilla())
  await fireEvent.press(screen.getByText("Preparar semana"))
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: "/entrenador/cliente/[id]/plan",
    params: { id: clienteId, expedienteId, plantillaId: rutinaId, revision: "2" },
  })
  expect(pedir).toHaveBeenCalledTimes(2)
})
it("no prepara una semana tras una edición hasta revisar la nueva versión", async () => {
  await entrarEnDrive(conPlantilla(3))
  expect(screen.queryByText("Preparar semana")).toBeNull()
  await fireEvent.press(screen.getByText("He revisado la nueva versión"))
  expect(pedir).toHaveBeenCalledTimes(2)
  await fireEvent.press(screen.getByText("Cancelar"))
  expect(pedir).toHaveBeenCalledTimes(2)
})
it("desvincula solo la referencia tras confirmación", async () => {
  await entrarEnDrive(conPlantilla())
  await fireEvent.press(screen.getByText("Desvincular"))
  expect(pedir).toHaveBeenCalledTimes(2)
  pedir
    .mockResolvedValueOnce({
      id: ficha.id,
      ...cuenta,
      revision: 2,
      plantillas: 0,
      simulacion: false,
    })
    .mockResolvedValueOnce({ ...vinculado, vinculos: { ...vinculado.vinculos, revision: 2 } })
  await fireEvent.press(screen.getByText("Desvincular del expediente"))
  await screen.findByText("Plantilla desvinculada. Se conserva en Mis rutinas.")
  expect(JSON.parse(pedir.mock.calls.at(-2)?.[2].body)).toEqual({
    quitar: [rutinaId],
    revision: 1,
    solo_comprobar: false,
  })
  expect(screen.queryByText(enCasa.nombre)).toBeNull()
})
it("rechaza datos de una cuenta distinta y no ofrece preparar su plan", async () => {
  pedir
    .mockResolvedValueOnce([resumen])
    .mockResolvedValueOnce({ ...conPlantilla(), expediente: { ...ficha, id: clienteId } })
  await render(<Cartera />)
  await fireEvent.press(await screen.findByText("Importaciones de Drive"))
  await fireEvent.press(await screen.findByText("Eva"))
  await screen.findByText("No se pudo leer el expediente.")
  expect(screen.queryByText("Preparar semana")).toBeNull()
})
it("contrasta los homónimos con el correo y pide identificar al titular", async () => {
  await entrarEnDrive(sinCuenta)
  jest
    .mocked(listarUsuarios)
    .mockResolvedValue(
      listado([
        { ...cliente, nombre: "Eva", apellidos: null, id: clienteId, email: "eva@example.org" },
        cliente,
      ]),
    )
  await fireEvent.press(screen.getByText("Buscar en la cartera"))
  await fireEvent.press(await screen.findByText("eva@example.org"))
  expect(pedir).toHaveBeenCalledTimes(2)
  pedir
    .mockResolvedValueOnce({
      id: ficha.id,
      ...cuenta,
      revision: 1,
      plantillas: 0,
      simulacion: false,
    })
    .mockResolvedValueOnce(vinculado)
  await fireEvent.press(screen.getByText("Confirmar titular"))
  await screen.findByText("Pendiente de activación")
  expect(JSON.parse(pedir.mock.calls.at(-2)?.[2].body)).toMatchObject({
    correo: "eva@example.org",
    cliente_id: clienteId,
    revision: 0,
  })
})
it("vincula desde la cuenta solo al confirmar correo y documentos de un expediente sin titular", async () => {
  const titular = {
    ...cliente,
    id: clienteId,
    nombre: "Eva",
    apellidos: null,
    email: "eva@example.org",
    estado: "pendiente",
  }
  pedir
    .mockResolvedValueOnce({ detalle: null })
    .mockResolvedValueOnce(titular)
    .mockResolvedValueOnce([resumen])
    .mockResolvedValueOnce(sinCuenta)
  await render(<ExpedientePrivado pedir={pedir} origen={{ cliente: clienteId }} />)
  await fireEvent.press(await screen.findByText("Buscar expediente por nombre"))
  await screen.findByText("eva@example.org")
  expect(screen.getByText("· Rutina A")).toBeOnTheScreen()
  expect(pedir).toHaveBeenCalledTimes(4)
  pedir
    .mockResolvedValueOnce({
      id: ficha.id,
      ...cuenta,
      revision: 1,
      plantillas: 0,
      simulacion: false,
    })
    .mockResolvedValueOnce(vinculado)
  await fireEvent.press(screen.getByText("Confirmar titular y vincular"))
  await screen.findByText("Cuenta vinculada sin enviar mensajes.")
  expect(JSON.parse(pedir.mock.calls.at(-2)?.[2].body)).toEqual({
    correo: titular.email,
    cliente_id: clienteId,
    revision: 0,
    solo_comprobar: false,
  })
})
it("evita proponer una coincidencia ambigua o de otra persona", async () => {
  const titular = { ...cliente, id: clienteId, nombre: "Eva", apellidos: null }
  pedir
    .mockResolvedValueOnce({ detalle: null })
    .mockResolvedValueOnce(titular)
    .mockResolvedValueOnce([resumen, { ...resumen, id: rutinaId }])
  await render(<ExpedientePrivado pedir={pedir} origen={{ cliente: clienteId }} />)
  await fireEvent.press(await screen.findByText("Buscar expediente por nombre"))
  await screen.findByText(/No hay una coincidencia única/)
  expect(pedir).toHaveBeenCalledTimes(3)
  expect(screen.queryByText("Confirmar titular y vincular")).toBeNull()
})
it("presenta búsqueda y filtros sin repetir el título de la pestaña", async () => {
  await render(<Cartera />)
  await screen.findByRole("button", { name: "Ana García. ACTIVO. ana@prueba.local" })
  expect(screen.queryByText("TU CARTERA")).toBeNull()
  expect(screen.getByLabelText("Buscar cliente")).toHaveStyle({ minHeight: 48 })
  expect(screen.getByPlaceholderText("Nombre o correo")).toBeOnTheScreen()
  for (const nombre of ["Todos", "Pendientes", "Activos", "De baja"]) {
    const chip = screen.getByRole("button", { name: nombre })
    expect(chip).toHaveStyle({ minHeight: 46 })
  }
  expect(screen.getByTestId("filtros-cartera")).toHaveStyle({
    flexDirection: "row",
    flexWrap: "wrap",
  })
  expect(screen.getByRole("button", { name: "Todos" })).toBeSelected()
  expect(listarUsuarios).toHaveBeenCalledWith(
    pedir,
    {
      rol: "cliente",
      buscar: undefined,
      estado: undefined,
      limite: 100,
      desde: 0,
    },
    expect.objectContaining({ aborted: false }),
  )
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

it("el alta junto al buscador deja disponible el alto de la lista", async () => {
  await render(<Cartera />)
  await screen.findByText("Ana García")
  expect(screen.getByTestId("nuevo-cliente")).not.toHaveStyle({ position: "absolute" })
  const nuevo = screen.getByRole("button", { name: "Dar de alta a un cliente nuevo" })
  expect(nuevo).toHaveTextContent("+ Nuevo")
  expect(screen.getByText("+ Nuevo").parent).toHaveStyle({ minHeight: 52 })
  await fireEvent.press(nuevo)
  expect(mockPush).toHaveBeenCalledWith("/cliente/nuevo")
})

it("espera 300 ms tras escribir y conserva el filtro en la consulta", async () => {
  jest.useFakeTimers()
  await render(<Cartera />)
  await act(async () => undefined)
  await fireEvent.press(screen.getByRole("button", { name: "Pendientes" }))
  await act(async () => undefined)
  expect(screen.getByRole("button", { name: "Pendientes" })).toBeSelected()
  jest.mocked(listarUsuarios).mockClear()
  await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "  Ana  ")
  await act(async () => jest.advanceTimersByTime(299))
  expect(listarUsuarios).not.toHaveBeenCalled()
  await act(async () => jest.advanceTimersByTime(1))
  expect(listarUsuarios).toHaveBeenCalledWith(
    pedir,
    {
      rol: "cliente",
      buscar: "Ana",
      estado: "pendiente",
      limite: 100,
      desde: 0,
    },
    expect.objectContaining({ aborted: false }),
  )
})

it("muestra los cuatro filtros y cinco filas de espera antes de la primera respuesta", async () => {
  jest.mocked(listarUsuarios).mockReturnValue(new Promise(() => undefined))
  await render(<Cartera />)
  expect(screen.getByLabelText("Cargando tu cartera")).toHaveProp("accessibilityState", {
    busy: true,
  })
  expect(screen.getAllByTestId("fila-esqueleto-cartera")).toHaveLength(5)
  expect(screen.getByRole("button", { name: "Pendientes" })).toBeEnabled()
  expect(screen.queryByRole("progressbar")).toBeNull()
})

it.each([
  ["Activos", "activo"],
  ["Pendientes", "pendiente"],
  ["De baja", "desactivado"],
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
    expect(listarUsuarios).toHaveBeenLastCalledWith(
      pedir,
      {
        rol: "cliente",
        buscar: "García",
        estado,
        limite: 100,
        desde: 0,
      },
      expect.objectContaining({ aborted: false }),
    )
    expect(
      screen.getByRole("button", { name: new RegExp(`Ana García\\. .*ana@prueba.local`) }),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Todos" }))
    expect(screen.getByRole("button", { name: "Todos" })).toBeSelected()
    expect(listarUsuarios).toHaveBeenLastCalledWith(
      pedir,
      expect.objectContaining({
        buscar: "García",
        estado: undefined,
      }),
      expect.objectContaining({ aborted: false }),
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
    expect(listarUsuarios).toHaveBeenLastCalledWith(
      pedir,
      expect.objectContaining({ buscar }),
      expect.objectContaining({ aborted: false }),
    )
    expect(screen.getByText("Ana García Ruiz")).toBeOnTheScreen()
  },
)

it("ofrece dar de alta al primer cliente y distingue un filtro vacío", async () => {
  jest.mocked(listarUsuarios).mockResolvedValue(listado([]))
  await render(<Cartera />)
  expect(await screen.findByText("Aún no tienes clientes")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Dar de alta" }))
  expect(mockPush).toHaveBeenCalledWith("/cliente/nuevo")
  await fireEvent.press(screen.getByRole("button", { name: "De baja" }))
  expect(await screen.findByText("Sin clientes de baja")).toBeOnTheScreen()
  expect(screen.queryByText("Aún no tienes clientes")).toBeNull()
})

it("solo muestra el pie cuando el servidor devuelve más clientes de los visibles", async () => {
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente], 120))
  await render(<Cartera />)
  expect(await screen.findByText("Mostrando 1 de 120")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Activos" }))
  await waitFor(() => expect(screen.queryByText(/Mostrando/)).toBeNull())
})

it("carga el siguiente tramo desde donde terminó el anterior, sin repetir filas", async () => {
  const otro = { ...cliente, id: "cliente-2", nombre: "Bea" }
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente], 3))
  await render(<Cartera />)
  expect(await screen.findByText("Mostrando 1 de 3")).toBeOnTheScreen()
  jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente, otro], 3))
  await fireEvent.press(screen.getByRole("button", { name: "Cargar más clientes, quedan 2" }))
  expect(listarUsuarios).toHaveBeenLastCalledWith(
    pedir,
    {
      rol: "cliente",
      buscar: undefined,
      estado: undefined,
      limite: 100,
      desde: 1,
    },
    expect.objectContaining({ aborted: false }),
  )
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
  await fireEvent.press(screen.getByRole("button", { name: "Activos" }))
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
  await act(async () => mockFoco())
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
    ["Expediente de Drive", "/entrenador/cliente/[id]/drive", { id: "lia" }],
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
    await fireEvent.press(screen.getByRole("button", { name: "Pendientes" }))
    await fireEvent.press(screen.getByRole("button", { name: "Quitar filtros" }))
    expect(screen.getByRole("button", { name: "Todos" })).toBeSelected()
    expect(screen.getByLabelText("Buscar cliente")).toHaveProp("value", "")
    expect(screen.getByText("Ana García")).toBeOnTheScreen()
  })

  it("amplía la búsqueda a toda la cartera conservando el nombre", async () => {
    jest.useFakeTimers()
    await render(<Cartera />)
    jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([]))
    await fireEvent.changeText(screen.getByLabelText("Buscar cliente"), "Lía")
    await fireEvent.press(screen.getByRole("button", { name: "Pendientes" }))
    expect(screen.getByText("Nadie coincide")).toBeOnTheScreen()
    jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([lia]))
    await fireEvent.press(screen.getByRole("button", { name: "Buscar en todos" }))
    expect(screen.getByLabelText("Buscar cliente")).toHaveProp("value", "Lía")
    expect(jest.mocked(listarUsuarios).mock.calls.at(-1)?.[1]).toMatchObject({
      buscar: "Lía",
      estado: undefined,
    })
    expect(screen.getByText("Lía Álvarez")).toBeOnTheScreen()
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
    expect(screen.queryByText("+ Nuevo")).toBeNull()
    expect(screen.getByText(/cuenta de entrenador/)).toBeOnTheScreen()
  })
})

describe("búsqueda y cambios de acceso durante la consulta", () => {
  const buscar = () => screen.getByLabelText("Buscar cliente")
  const iniciar = async () => {
    jest.useFakeTimers()
    await render(<Cartera />)
    jest.mocked(listarUsuarios).mockClear()
  }
  it("Intro ejecuta la consulta una sola vez y Escape borra sin esperar", async () => {
    await iniciar()
    await fireEvent.changeText(buscar(), "  Álvarez ")
    await fireEvent(buscar(), "submitEditing")
    expect(jest.mocked(listarUsuarios).mock.calls[0]?.[1].buscar).toBe("Álvarez")
    await act(async () => jest.advanceTimersByTime(330))
    expect(listarUsuarios).toHaveBeenCalledTimes(1)
    await fireEvent(buscar(), "keyPress", { nativeEvent: { key: "Escape" } })
    expect(buscar()).toHaveProp("value", "")
    expect(jest.mocked(listarUsuarios).mock.calls[1]?.[1].buscar).toBeUndefined()
    expect(listarUsuarios).toHaveBeenCalledTimes(2)
  })
  it("elegir un estado confirma el texto en curso, sin pedir el texto anterior", async () => {
    await iniciar()
    await fireEvent.changeText(buscar(), "Iker")
    await fireEvent.press(screen.getByRole("button", { name: "Activos" }))
    expect(jest.mocked(listarUsuarios).mock.calls[0]?.[1]).toMatchObject({
      buscar: "Iker",
      estado: "activo",
    })
    await act(async () => jest.advanceTimersByTime(340))
    expect(listarUsuarios).toHaveBeenCalledTimes(1)
  })
  it("la primera letra cancela la lectura anterior y conserva las filas sin interacción", async () => {
    await iniciar()
    let resolver!: (r: ListadoUsuarios) => void
    jest.mocked(listarUsuarios).mockReturnValueOnce(
      new Promise((fin) => {
        resolver = fin
      }),
    )
    await fireEvent.changeText(buscar(), "Ana")
    await act(async () => jest.advanceTimersByTime(310))
    const signal = jest.mocked(listarUsuarios).mock.calls[0]?.[2]
    expect(signal?.aborted).toBe(false)
    await fireEvent.changeText(buscar(), "Ana B")
    expect(signal?.aborted).toBe(true)
    expect(screen.getByText("Ana García", { includeHiddenElements: true })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Acciones de Ana García" })).toBeNull()
    await act(async () => resolver(listado([{ ...cliente, nombre: "Tardía" }])))
    expect(screen.queryByText("Tardía García", { includeHiddenElements: true })).toBeNull()
  })
  it("cancela el tramo adicional al cambiar la consulta y al salir", async () => {
    jest.useFakeTimers()
    jest.mocked(listarUsuarios).mockResolvedValueOnce(listado([cliente], 5))
    const vista = await render(<Cartera />)
    jest.mocked(listarUsuarios).mockReturnValue(new Promise(() => undefined))
    await fireEvent.press(screen.getByRole("button", { name: /^Cargar más clientes/ }))
    const tramo = jest.mocked(listarUsuarios).mock.calls.at(-1)?.[2]
    expect(tramo?.aborted).toBe(false)
    await fireEvent.changeText(buscar(), "Mar")
    expect(tramo?.aborted).toBe(true)
    await act(async () => jest.advanceTimersByTime(310))
    const consulta = jest.mocked(listarUsuarios).mock.calls.at(-1)?.[2]
    expect(consulta?.aborted).toBe(false)
    await vista.unmount()
    expect(consulta?.aborted).toBe(true)
  })
  it("al cambiar de entrenador no reutiliza la búsqueda ni muestra los nombres anteriores", async () => {
    jest.useFakeTimers()
    const vista = await render(<Cartera />)
    await fireEvent.changeText(buscar(), "Ana")
    await act(async () => jest.advanceTimersByTime(310))
    expect(screen.getByText("Ana García")).toBeTruthy()
    jest.mocked(listarUsuarios).mockReturnValue(new Promise(() => undefined))
    jest.mocked(useSesion).mockReturnValue({
      ...useSesion(),
      estado: {
        fase: "dentro",
        tokenAcceso: "otro",
        usuario: { ...cliente, id: "otro", rol: "entrenador" },
      },
    })
    await vista.rerender(<Cartera />)
    expect(buscar()).toHaveProp("value", "")
    expect(screen.queryByText("Ana García", { includeHiddenElements: true })).toBeNull()
    expect(jest.mocked(listarUsuarios).mock.calls.at(-1)?.[1].buscar).toBeUndefined()
  })
})
