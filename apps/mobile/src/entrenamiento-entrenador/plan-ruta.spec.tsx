import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { ExpedienteDelClienteSchema } from "@alpha-omega/shared"
import PrepararPlan from "../../app/entrenador/cliente/[id]/plan"

let mockParametros: {
  id: string
  ejercicioId?: string
  plantillaId?: string
  revision?: string
  expedienteId?: string
} = { id: "cliente" }
const mockConstructor = jest.fn()
const mockAjuste = jest.fn()
const mockLeerPlantilla = jest.fn()
const mockPedir = jest.fn().mockResolvedValue({ nombre: "David", apellidos: "García" })
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParametros,
  useRouter: () => ({ canGoBack: () => true, back: jest.fn() }),
}))
jest.mock("../sesion", () => ({
  useSesion: () => ({
    estado: { fase: "dentro", usuario: { id: "entrenador", rol: "entrenador" } },
    pedir: mockPedir,
  }),
}))
jest.mock("../catalogo-ejercicios/use-catalogo", () => ({ useCatalogo: () => ({}) }))
jest.mock("../entrenamiento/use-entrenamiento", () => ({ useEntrenamiento: () => ({}) }))
jest.mock("../entrenamiento/almacen-dispositivo", () => ({ almacenDispositivo: {} }))
jest.mock("./api-rutinas", () => ({ useRutinas: () => ({ leer: mockLeerPlantilla }) }))
jest.mock("./constructor/constructor", () => ({
  ConstructorPlan: (props: unknown) => {
    mockConstructor(props)
    const { Text } = jest.requireActual<typeof import("react-native")>("react-native")
    return <Text>Constructor</Text>
  },
}))
jest.mock(
  "./ajuste-ejercicio",
  () => ({
    AjusteEjercicio: (props: unknown) => {
      mockAjuste(props)
      const { Text } = jest.requireActual<typeof import("react-native")>("react-native")
      return <Text>Ajuste de RIR</Text>
    },
  }),
  { virtual: true },
)

it("con ejercicioId abre el ajuste del ejercicio sin iniciar una asignación nueva", async () => {
  mockParametros = { id: "cliente", ejercicioId: "press" }
  await render(<PrepararPlan />)
  expect(screen.getByText("Ajuste de RIR")).toBeOnTheScreen()
  expect(mockAjuste).toHaveBeenLastCalledWith(
    expect.objectContaining({ clienteId: "cliente", ejercicioId: "press" }),
  )
  expect(mockConstructor).not.toHaveBeenCalled()
})

it("sin ejercicioId conserva el constructor de una nueva asignación", async () => {
  mockParametros = { id: "cliente" }
  await render(<PrepararPlan />)
  expect(screen.getByText("Constructor")).toBeOnTheScreen()
  expect(mockAjuste).not.toHaveBeenCalled()
})

describe("abrir la plantilla privada desde el expediente", () => {
  const enlace = {
    id: "20000000-0000-4000-8000-000000000001",
    expedienteId: "30000000-0000-4000-8000-000000000002",
    plantillaId: "40000000-0000-4000-8000-000000000003",
    revision: "0",
  }
  const plantilla = { id: enlace.plantillaId, nombre: "Semana base", revision: 0 }
  const referencia = {
    rutina_id: plantilla.id,
    revision: 0,
    revision_actual: 0,
    nombre: plantilla.nombre,
  }
  const expediente = {
    id: enlace.expedienteId,
    cliente_id: enlace.id,
    estado: "pendiente",
    nombre: "Cliente",
    apellidos: "Simulado",
    documentos: [{ id: "documento-prueba", titulo: "Rutina", tipo: "rutina" }],
  }
  const vinculos = {
    expediente_id: expediente.id,
    cliente_id: enlace.id,
    estado: "pendiente",
    revision: 14,
    plantillas: [referencia],
  }
  const respuesta = ExpedienteDelClienteSchema.parse({ detalle: { expediente, vinculos } })
  beforeEach(() => {
    mockParametros = enlace
  })

  it("comprueba la revisión de la plantilla, independiente de la del expediente", async () => {
    mockPedir.mockResolvedValueOnce(respuesta)
    mockLeerPlantilla.mockResolvedValueOnce(plantilla)
    await render(<PrepararPlan />)
    expect(await screen.findByText("Constructor")).toBeOnTheScreen()
    expect(mockPedir).toHaveBeenCalledWith(
      `/migraciones-drive/cliente/${enlace.id}`,
      ExpedienteDelClienteSchema,
      expect.objectContaining({ signal: expect.anything() }),
    )
    expect(mockLeerPlantilla).toHaveBeenCalledWith(plantilla.id, expect.anything())
    expect(mockConstructor).toHaveBeenLastCalledWith(
      expect.objectContaining({
        clienteId: enlace.id,
        nombreCliente: "Cliente Simulado",
        origen: { expedienteId: expediente.id, plantilla },
      }),
    )
  })

  it.each([
    { revision: undefined },
    { revision: "-1" },
    { revision: "0.5" },
    { expedienteId: "incorrecto" },
    { ejercicioId: "otro" },
  ])("rechaza parámetros incompatibles o incompletos %j", async (cambio) => {
    mockParametros = { ...enlace, ...cambio }
    await render(<PrepararPlan />)
    expect(await screen.findByText(/enlace de la plantilla no es válido/)).toBeOnTheScreen()
    expect(mockPedir).not.toHaveBeenCalled()
    expect(mockConstructor).not.toHaveBeenCalled()
    expect(mockAjuste).not.toHaveBeenCalled()
  })

  it.each([
    null,
    { expediente: { ...expediente, id: enlace.id }, vinculos },
    { expediente: { ...expediente, cliente_id: expediente.id }, vinculos },
    { expediente, vinculos: { ...vinculos, cliente_id: expediente.id } },
    { expediente, vinculos: { ...vinculos, expediente_id: enlace.id } },
    { expediente, vinculos: { ...vinculos, plantillas: [] } },
    {
      expediente,
      vinculos: { ...vinculos, plantillas: [{ ...referencia, rutina_id: enlace.id }] },
    },
    { expediente, vinculos: { ...vinculos, plantillas: [{ ...referencia, revision: 1 }] } },
    { expediente, vinculos: { ...vinculos, plantillas: [{ ...referencia, revision_actual: 1 }] } },
  ])("no pide la plantilla si la vinculación no concuerda (caso %#)", async (detalle) => {
    mockPedir.mockResolvedValueOnce({ detalle })
    await render(<PrepararPlan />)
    expect(await screen.findByText(/vínculo han cambiado/)).toBeOnTheScreen()
    expect(mockLeerPlantilla).not.toHaveBeenCalled()
    expect(mockConstructor).not.toHaveBeenCalled()
  })

  it.each([{ id: enlace.id }, { revision: 1 }])(
    "rechaza una plantilla distinta al leerla %j",
    async (cambio) => {
      mockPedir.mockResolvedValueOnce(respuesta)
      mockLeerPlantilla.mockResolvedValueOnce({ ...plantilla, ...cambio })
      await render(<PrepararPlan />)
      expect(await screen.findByText(/vínculo han cambiado/)).toBeOnTheScreen()
      expect(mockConstructor).not.toHaveBeenCalled()
    },
  )

  it("al reintentar comprueba el vínculo de nuevo y nunca muestra un editor en blanco", async () => {
    mockPedir.mockRejectedValueOnce(Error("Sin red")).mockResolvedValueOnce(respuesta)
    mockLeerPlantilla.mockResolvedValueOnce(plantilla)
    await render(<PrepararPlan />)
    expect(await screen.findByText(/No se pudo comprobar la plantilla/)).toBeOnTheScreen()
    expect(mockConstructor).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("Constructor")).toBeOnTheScreen()
    expect(mockPedir).toHaveBeenCalledTimes(2)
  })

  it("descarta la respuesta tardía al cambiar de cliente", async () => {
    let responder!: (valor: unknown) => void
    mockPedir.mockReturnValueOnce(
      new Promise((resolve) => {
        responder = resolve
      }),
    )
    const vista = await render(<PrepararPlan />)
    expect(screen.getByLabelText("Comprobando plantilla")).toBeOnTheScreen()
    mockParametros = { ...enlace, id: plantilla.id }
    mockPedir.mockResolvedValueOnce({ detalle: null })
    await vista.rerender(<PrepararPlan />)
    await act(async () => responder(respuesta))
    expect(mockLeerPlantilla).not.toHaveBeenCalled()
    expect(mockConstructor).not.toHaveBeenCalled()
  })
})
