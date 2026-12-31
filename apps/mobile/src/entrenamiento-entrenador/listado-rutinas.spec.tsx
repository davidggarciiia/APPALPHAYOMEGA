import { act, fireEvent, render, screen } from "@testing-library/react-native"
import {
  RutinaGuardadaSchema,
  type EditarRutina,
  type GuardarRutina,
  type RutinaGuardada,
} from "@alpha-omega/shared"
import { ErrorDePermiso } from "../lib/http"
import { duplicarRutina, type PaginaRutinas } from "./api-rutinas"
import { ListadoDeRutinas } from "./listado-rutinas"
import { ejercicioDePrueba } from "../catalogo-ejercicios/pruebas/catalogo-en-memoria"
import { exportarRutina } from "./pdf/exportar"

jest.mock("./pdf/exportar", () => ({ exportarRutina: jest.fn() }))
const catalogo = {
  leer: jest.fn(async (id: string) => ejercicioDePrueba(id, "Sentadilla", "pecho")),
}

jest.mock("expo-crypto", () => ({
  randomUUID: jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID,
}))
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))

const rutina = (id: string, nombre: string): RutinaGuardada =>
  RutinaGuardadaSchema.parse({
    id,
    nombre,
    revision: 3,
    patron: {
      sesiones: [
        {
          id: "40000000-0000-4000-8000-000000000001",
          nombre: "Empuje",
          diaSemana: 1,
          ejercicios: [
            {
              id: "40000000-0000-4000-8000-000000000002",
              ejercicioId: "10000000-0000-4000-8000-000000000001",
              indicaciones: null,
              series: [
                {
                  id: "40000000-0000-4000-8000-000000000003",
                  pesoKg: null,
                  tipoMedicion: "repeticiones",
                  repeticiones: 8,
                },
              ],
            },
          ],
        },
      ],
    },
  })

const PIERNA = rutina("20000000-0000-4000-8000-000000000001", "Pierna")

function apiConRutinas(rutinas: RutinaGuardada[] = [PIERNA]) {
  return {
    listar: jest.fn(async () => ({ rutinas, total: rutinas.length })),
    leer: jest.fn(async (id: string) => rutinas.find((r) => r.id === id)!),
    crear: jest.fn(async (datos: GuardarRutina) =>
      RutinaGuardadaSchema.parse({
        ...datos,
        id: "20000000-0000-4000-8000-0000000000ff",
        revision: 0,
      }),
    ),
    editar: jest.fn<Promise<RutinaGuardada>, [string, EditarRutina]>(),
  }
}

async function avanzar(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

it("muestra un esqueleto de carga, no un texto suelto", async () => {
  const api = apiConRutinas()
  let resolver!: () => void
  api.listar.mockImplementationOnce(
    () =>
      new Promise((fin) => {
        resolver = () => fin({ rutinas: [PIERNA], total: 1 })
      }),
  )
  await render(<ListadoDeRutinas api={api} elegir={jest.fn()} />)
  expect(api.listar).toHaveBeenCalledTimes(1)
  expect(screen.getByRole("progressbar", { name: "Cargando rutinas" })).toBeOnTheScreen()
  expect(screen.queryByText("Cargando rutinas…")).toBeNull()
  await act(async () => resolver())
  expect(screen.queryByRole("progressbar")).toBeNull()
})

it("sin ninguna rutina solo ofrece crear la primera", async () => {
  const crear = jest.fn()
  await render(
    <ListadoDeRutinas
      api={apiConRutinas([])}
      elegir={jest.fn()}
      modo="editar"
      catalogo={catalogo}
      crear={crear}
    />,
  )
  await avanzar(250)
  expect(screen.getByText("Aún sin rutinas")).toBeOnTheScreen()
  expect(screen.queryByLabelText("Buscar rutina")).toBeNull()
  expect(screen.queryByRole("button", { name: "+ Nueva rutina" })).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Crear mi primera rutina" }))
  expect(crear).toHaveBeenCalledTimes(1)
})

it("al elegir una rutina como punto de partida el botón dice «Elegir»", async () => {
  const elegir = jest.fn()
  await render(<ListadoDeRutinas api={apiConRutinas()} elegir={elegir} />)
  await avanzar(250)
  await fireEvent.press(screen.getByRole("button", { name: "Elegir Pierna" }))
  expect(elegir).toHaveBeenCalledWith(PIERNA)
  expect(screen.queryByRole("button", { name: "Editar Pierna" })).toBeNull()
  expect(screen.queryByRole("button", { name: "Duplicar Pierna" })).toBeNull()
})

it("en modo editar el botón dice «Editar» y se puede duplicar", async () => {
  const elegir = jest.fn()
  await render(
    <ListadoDeRutinas api={apiConRutinas()} elegir={elegir} modo="editar" catalogo={catalogo} />,
  )
  await avanzar(250)
  expect(screen.queryByRole("button", { name: "Elegir Pierna" })).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Editar Pierna" }))
  expect(elegir).toHaveBeenCalledWith(PIERNA)
  expect(screen.queryByRole("button", { name: "Duplicar Pierna" })).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Detalles de Pierna" }))
  expect(screen.getByText("Empuje")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Duplicar Pierna" })).toBeOnTheScreen()
})

it("duplicar conserva la pauta con identidades independientes y recarga la lista", async () => {
  const api = apiConRutinas()
  await render(<ListadoDeRutinas api={api} elegir={jest.fn()} modo="editar" catalogo={catalogo} />)
  await avanzar(0)
  await fireEvent.press(screen.getByRole("button", { name: "Detalles de Pierna" }))
  await fireEvent.press(screen.getByRole("button", { name: "Duplicar Pierna" }))
  await avanzar(0)
  expect(api.leer).toHaveBeenCalledWith(PIERNA.id)
  expect(api.crear).toHaveBeenCalledTimes(1)
  const datos = api.crear.mock.calls[0]![0]
  expect(datos.nombre).toBe("Pierna (copia)")
  const sesion = datos.patron.sesiones[0]!
  const original = PIERNA.patron.sesiones[0]!
  const ejercicio = sesion.ejercicios[0]!
  const previo = original.ejercicios[0]!
  expect(sesion.id).not.toBe(original.id)
  expect(ejercicio.id).not.toBe(previo.id)
  expect(ejercicio.ejercicioId).toBe(previo.ejercicioId)
  expect(ejercicio.series[0]!.id).not.toBe(previo.series[0]!.id)
  expect(ejercicio.series[0]).toEqual({ ...previo.series[0], id: ejercicio.series[0]!.id })
  expect(api.editar).not.toHaveBeenCalled()
  expect(screen.getByText("Rutina duplicada: «Pierna (copia)».")).toBeOnTheScreen()
  await avanzar(250)
  expect(api.listar).toHaveBeenCalledTimes(2)
})

it("un segundo toque mientras se duplica no crea otra copia", async () => {
  const api = apiConRutinas()
  let terminar!: () => void
  api.leer.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        terminar = () => resolve(PIERNA)
      }),
  )
  await render(<ListadoDeRutinas api={api} elegir={jest.fn()} modo="editar" catalogo={catalogo} />)
  await avanzar(0)
  await fireEvent.press(screen.getByRole("button", { name: "Detalles de Pierna" }))
  await fireEvent.press(screen.getByRole("button", { name: "Duplicar Pierna" }))
  await fireEvent.press(screen.getByRole("button", { name: "Duplicar Pierna" }))
  await act(async () => terminar())
  expect(api.leer).toHaveBeenCalledTimes(1)
  expect(api.crear).toHaveBeenCalledTimes(1)
})

it("si no se puede duplicar lo dice y no anuncia una copia", async () => {
  const api = apiConRutinas()
  api.crear.mockRejectedValueOnce(new Error("Ejercicio retirado"))
  await render(<ListadoDeRutinas api={api} elegir={jest.fn()} modo="editar" catalogo={catalogo} />)
  await avanzar(0)
  await fireEvent.press(screen.getByRole("button", { name: "Detalles de Pierna" }))
  await fireEvent.press(screen.getByRole("button", { name: "Duplicar Pierna" }))
  await avanzar(0)
  expect(screen.getByRole("alert")).toHaveTextContent(/No se pudo duplicar «Pierna»/)
  expect(screen.queryByText(/Rutina duplicada/)).toBeNull()
  expect(screen.getByRole("button", { name: "Duplicar Pierna" })).toBeEnabled()
})

it("exporta la plantilla guardada sin publicarla ni asociarla a un cliente y bloquea dobles toques", async () => {
  const api = apiConRutinas()
  let terminar!: () => void
  jest.mocked(exportarRutina).mockImplementationOnce(
    () =>
      new Promise<void>((fin) => {
        terminar = fin
      }),
  )
  await render(<ListadoDeRutinas api={api} elegir={jest.fn()} modo="editar" catalogo={catalogo} />)
  await avanzar(0)
  await fireEvent.press(screen.getByRole("button", { name: "Detalles de Pierna" }))
  await fireEvent.press(screen.getByRole("button", { name: "Fotos del PDF, Gimnasio, Pierna" }))
  expect(screen.getByRole("radio", { name: "Gimnasio" })).toBeChecked()
  expect(screen.getByRole("radio", { name: "Bomberos" })).toBeVisible()
  await fireEvent.press(screen.getByRole("radio", { name: "Policía" }))
  expect(screen.getByRole("button", { name: "Fotos del PDF, Policía, Pierna" })).toBeVisible()
  const boton = screen.getByRole("button", { name: "Exportar rutina Pierna" })
  await fireEvent.press(boton)
  await fireEvent.press(boton)
  await avanzar(0)
  expect(boton).toBeDisabled()
  expect(exportarRutina).toHaveBeenCalledTimes(1)
  expect(exportarRutina).toHaveBeenCalledWith(
    {
      nombre: "Pierna",
      patron: PIERNA.patron,
      nombres: { "10000000-0000-4000-8000-000000000001": "Sentadilla" },
      fichas: {
        "10000000-0000-4000-8000-000000000001": expect.objectContaining({
          nombre: "Sentadilla",
          instrucciones: expect.any(String),
        }),
      },
    },
    "Policía",
    expect.objectContaining({ aborted: false }),
  )
  await act(async () => terminar())
  expect(boton).toBeEnabled()
  expect(api.editar).not.toHaveBeenCalled()
  expect(api.crear).not.toHaveBeenCalled()
})

describe("duplicarRutina", () => {
  it("recorta el nombre para que la marca quepa en 120 caracteres", async () => {
    const larga = rutina("20000000-0000-4000-8000-000000000002", "x".repeat(120))
    const api = apiConRutinas([larga])
    await duplicarRutina(api, larga.id)
    const { nombre } = api.crear.mock.calls[0]![0]
    expect(nombre).toHaveLength(120)
    expect(nombre.endsWith(" (copia)")).toBe(true)
  })
})

describe("biblioteca ligera", () => {
  const resumen = {
    id: PIERNA.id,
    revision: PIERNA.revision,
    nombre: PIERNA.nombre,
    sesiones: [{ nombre: "Empuje", diaSemana: 1, ejercicios: 1 }],
  }
  const pagina = { rutinas: [resumen], total: 1 }
  const fuentes = () => ({
    ...apiConRutinas(),
    listar: jest.fn(
      async (_t: string, _p: number, _s?: AbortSignal): Promise<PaginaRutinas> => pagina,
    ),
  })
  const boton = (name: string) => screen.getByRole("button", { name })
  const buscar = () => screen.getByLabelText("Buscar rutina")

  it("avisa y vuelve a leer si cambia la plantilla antes de exportarla", async () => {
    const api = fuentes()
    api.leer.mockResolvedValueOnce({ ...PIERNA, revision: PIERNA.revision + 1 })
    await render(
      <ListadoDeRutinas api={api} elegir={jest.fn()} modo="editar" catalogo={catalogo} />,
    )
    await fireEvent.press(boton("Detalles de Pierna"))
    await fireEvent.press(boton("Exportar rutina Pierna"))
    expect(screen.getByText(/La plantilla ha cambiado/)).toBeOnTheScreen()
    expect(api.listar).toHaveBeenCalledTimes(2)
    expect(exportarRutina).not.toHaveBeenCalled()
    expect(catalogo.leer).not.toHaveBeenCalled()
  })
  it("si cierro el detalle durante la preparación, cancela la descarga pendiente", async () => {
    const api = fuentes()
    let resolver!: (r: RutinaGuardada) => void
    api.leer.mockReturnValueOnce(
      new Promise((res) => {
        resolver = res
      }),
    )
    await render(
      <ListadoDeRutinas api={api} elegir={jest.fn()} modo="editar" catalogo={catalogo} />,
    )
    await fireEvent.press(boton("Detalles de Pierna"))
    await fireEvent.press(boton("Exportar rutina Pierna"))
    await fireEvent.press(boton("Ocultar detalles de Pierna"))
    await act(async () => resolver(PIERNA))
    expect(exportarRutina).not.toHaveBeenCalled()
    expect(catalogo.leer).not.toHaveBeenCalled()
    expect(screen.queryByRole("alert")).toBeNull()
  })
  it("abre el editor por id sin volver a leer el documento", async () => {
    const api = fuentes(),
      elegir = jest.fn()
    await render(<ListadoDeRutinas api={api} elegir={elegir} modo="editar" catalogo={catalogo} />)
    await fireEvent.press(boton("Detalles de Pierna"))
    expect(screen.getByText("Empuje")).toBeOnTheScreen()
    await fireEvent.press(boton("Editar Pierna"))
    expect(elegir).toHaveBeenCalledWith(resumen)
    expect(api.leer).not.toHaveBeenCalled()
  })
  it("elige solo la plantilla pulsada y nunca sustituye el plan con otra versión", async () => {
    const api = fuentes(),
      elegir = jest.fn()
    await render(<ListadoDeRutinas api={api} elegir={elegir} />)
    expect(api.leer).not.toHaveBeenCalled()
    api.leer.mockResolvedValueOnce({ ...PIERNA, revision: PIERNA.revision + 1 })
    await fireEvent.press(boton("Elegir Pierna"))
    expect(elegir).not.toHaveBeenCalled()
    expect(screen.getByText(/La plantilla ha cambiado/)).toBeTruthy()
    expect(api.listar).toHaveBeenCalledTimes(2)
    await fireEvent.press(boton("Elegir Pierna"))
    expect(elegir).toHaveBeenCalledWith(PIERNA)
    expect(api.leer).toHaveBeenCalledTimes(2)
  })
  it("espera solo entre letras, bloquea filas antiguas y cancela en la primera pulsación", async () => {
    const api = fuentes()
    await render(<ListadoDeRutinas api={api} elegir={jest.fn()} />)
    expect(api.listar).toHaveBeenCalledTimes(1)
    await fireEvent.changeText(buscar(), "pie")
    await avanzar(230)
    expect(api.listar).toHaveBeenCalledTimes(1)
    expect(boton("Elegir Pierna")).toBeDisabled()
    let resolver!: () => void
    api.listar.mockImplementationOnce(
      () =>
        new Promise((fin) => {
          resolver = () => fin({ rutinas: [], total: 0 })
        }),
    )
    await fireEvent(buscar(), "submitEditing")
    const llamada = api.listar.mock.calls[1]!
    expect(llamada[0]).toBe("pie")
    expect(llamada[2]?.aborted).toBe(false)
    await fireEvent.changeText(buscar(), "pierna")
    expect(llamada[2]?.aborted).toBe(true)
    await avanzar(251)
    expect(api.listar).toHaveBeenCalledTimes(3)
    await act(async () => resolver())
    expect(boton("Elegir Pierna")).toBeEnabled()
    await fireEvent.press(boton("Borrar búsqueda"))
    expect(api.listar).toHaveBeenCalledTimes(4)
    expect(api.listar.mock.calls.at(-1)?.[0]).toBe("")
  })
  it("desmontar o cambiar el nombre buscado cancela la carga del detalle", async () => {
    const api = fuentes(),
      elegir = jest.fn()
    let terminar!: () => void
    api.leer.mockImplementationOnce(
      () =>
        new Promise((fin) => {
          terminar = () => fin(PIERNA)
        }),
    )
    const vista = await render(<ListadoDeRutinas api={api} elegir={elegir} />)
    await fireEvent.press(boton("Elegir Pierna"))
    await fireEvent.press(boton("Elegir Pierna"))
    expect(api.leer).toHaveBeenCalledTimes(1)
    await fireEvent.changeText(buscar(), "otra")
    await act(async () => terminar())
    expect(elegir).not.toHaveBeenCalled()
    await avanzar(250)
    const signal = api.listar.mock.calls.at(-1)?.[2]
    await vista.unmount()
    expect(signal?.aborted).toBe(true)
  })
  it("los controles de página no esperan al temporizador de escritura", async () => {
    const api = fuentes()
    api.listar.mockResolvedValue({ ...pagina, total: 11 })
    await render(<ListadoDeRutinas api={api} elegir={jest.fn()} />)
    await fireEvent.press(boton("Más rutinas"))
    expect(api.listar.mock.calls[1]?.[1]).toBe(10)
    await fireEvent.press(boton("Rutinas anteriores"))
    expect(api.listar.mock.calls[2]?.[1]).toBe(0)
  })
  it("reintenta los cortes de red y oculta los nombres si se pierden los permisos", async () => {
    const api = fuentes()
    api.listar.mockRejectedValueOnce(new Error("red"))
    await render(<ListadoDeRutinas api={api} elegir={jest.fn()} />)
    await fireEvent.press(boton("Reintentar rutinas"))
    expect(boton("Elegir Pierna")).toBeEnabled()
    api.listar.mockRejectedValueOnce(new ErrorDePermiso())
    await fireEvent.changeText(buscar(), "otra")
    await avanzar(251)
    expect(screen.queryByText("Pierna")).toBeNull()
    expect(screen.getByText(/No tienes permiso/)).toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: "Reintentar rutinas" })).toBeNull()
  })
  it("un documento de otra rutina no se puede duplicar ni reutilizar", async () => {
    const api = fuentes()
    api.leer.mockResolvedValue({ ...PIERNA, id: "20000000-0000-4000-8000-000000000022" })
    await expect(duplicarRutina(api, PIERNA.id, PIERNA.revision)).rejects.toThrow(
      "La plantilla ha cambiado",
    )
    expect(api.crear).not.toHaveBeenCalled()
  })
})
