import { StrictMode } from "react"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native"
import { AppState } from "react-native"
import {
  SeriePrescritaDistanciaSchema,
  ValoresEjecutadosDistanciaSchema,
} from "@alpha-omega/shared"
import type { ComentarioSesion, Molestia, ResultadoEntrenamiento } from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { ErrorDePermiso, ErrorDeSesion } from "../lib/http"
import { PrescripcionVisible } from "../entrenamiento/resultado"
import { DetalleEntrenador } from "./detalle"

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("../entrenamiento/fecha-sesion", () => ({ FechaSesion: () => null }))
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}))
jest.mock("../entrenamiento/resultado", () => {
  const real = jest.requireActual("../entrenamiento/resultado")
  return { ...real, PrescripcionVisible: jest.fn(real.PrescripcionVisible) }
})

beforeEach(() => {
  Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" })
})

function crearApi(parcial: object): ApiEntrenamiento {
  return {
    comentarios: jest.fn(async () => ({ comentarios: [] })),
    molestias: jest.fn(async () => ({ molestias: [], total: 0 })),
    resultados: jest.fn(async () => ({ resultados: [] })),
    ...parcial,
  } as unknown as ApiEntrenamiento
}

const sesion = {
  agenda: {
    id: "10000000-0000-4000-8000-000000000000",
    clienteId: "20000000-0000-4000-8000-000000000000",
    fechaOriginal: "2026-09-24",
    fechaActual: "2026-09-24",
    estado: "cerrada",
    revision: 1,
  },
  prescripcion: {
    nombre: "Fuerza",
    ejercicios: [
      {
        id: "30000000-0000-4000-8000-000000000010",
        ejercicioId: "30000000-0000-4000-8000-000000000011",
        nombre: "Plancha",
        indicaciones: null,
        series: [
          {
            id: "30000000-0000-4000-8000-000000000012",
            tipoMedicion: "tiempo" as const,
            pesoKg: null,
            segundos: 30,
          },
        ],
      },
    ],
  },
  revisionPrescripcion: 1,
  permiteAjuste: false,
  enviadoEn: "2026-09-24T10:00:00.000Z",
  revisadaEn: null as string | null,
}

const resultadoBase: ResultadoEntrenamiento = {
  sesionId: sesion.agenda.id,
  prescripcion: sesion.prescripcion,
  revisionPrescripcion: sesion.revisionPrescripcion,
  enviadoEn: sesion.enviadoEn,
  notas: null,
  series: [
    {
      serieId: "30000000-0000-4000-8000-000000000012",
      hecha: true,
      valores: { tipoMedicion: "tiempo", pesoKg: null, segundos: 30 },
    },
  ],
}

it.each([sesion.prescripcion.ejercicios[0]!.id, null, "fuera-de-prescripcion"])(
  "responde y actualiza la molestia desde revisión (ejercicio %s)",
  async (ejercicioPrescritoId) => {
    const molestia = {
      id: "molestia-a",
      sesionId: sesion.agenda.id,
      clienteId: sesion.agenda.clienteId,
      ejercicioPrescritoId,
      zona: "hombro",
      intensidad: 5,
      nivel: "ambar",
      sintomas: [],
      estado: "abierta",
      ejercicio: ejercicioPrescritoId ? "Plancha" : null,
      serie: null,
      nota: null,
    } as unknown as Molestia
    const atenderMolestia = jest.fn(async () => ({
      ...molestia,
      estado: "atendida" as const,
      respuesta: "Reduce la carga",
    }))
    const api = crearApi({
      leerEntrenador: async () => sesion,
      resultado: async () => resultadoBase,
      molestias: async () => ({ molestias: [molestia], total: 1 }),
      atenderMolestia,
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} nombreCliente="Lara" />)
    await fireEvent.press(await screen.findByRole("button", { name: /^Responder:/ }))
    await fireEvent.changeText(
      screen.getByLabelText("Respuesta para el cliente"),
      "Reduce la carga",
    )
    await fireEvent.press(screen.getByRole("button", { name: "Enviar respuesta" }))
    expect(atenderMolestia).toHaveBeenCalledWith("molestia-a", "Reduce la carga")
    expect(await screen.findByText("Tu respuesta: Reduce la carga")).toBeOnTheScreen()
    expect(screen.queryByText("Pendiente de ti")).toBeNull()
    expect(screen.queryByRole("button", { name: /^Responder:/ })).toBeNull()
  },
)

it.each([new ErrorDePermiso(), new ErrorDeSesion()])(
  "retira la sesión si responder pierde el acceso y solo reintenta a petición del entrenador (%s)",
  async (causa) => {
    const molestia = {
      id: "molestia-a",
      sesionId: sesion.agenda.id,
      clienteId: sesion.agenda.clienteId,
      ejercicioPrescritoId: null,
      zona: "hombro",
      intensidad: 5,
      nivel: "ambar",
      sintomas: [],
      estado: "abierta",
    } as unknown as Molestia
    const api = crearApi({
      leerEntrenador: async () => sesion,
      resultado: async () => resultadoBase,
      molestias: async () => ({ molestias: [molestia], total: 1 }),
      atenderMolestia: async () => {
        throw causa
      },
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    await fireEvent.press(await screen.findByRole("button", { name: /^Responder:/ }))
    await fireEvent.changeText(
      screen.getByLabelText("Respuesta para el cliente"),
      "Reduce la carga",
    )
    await fireEvent.press(screen.getByRole("button", { name: "Enviar respuesta" }))
    expect(screen.queryByRole("button", { name: "Marcar como revisado" })).toBeNull()
    expect(screen.queryByText("Plancha")).toBeNull()
    expect(screen.getByRole("alert")).toHaveTextContent(/No tienes permiso|Tu sesión ha caducado/)
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
    expect(screen.getByText("Plancha")).toBeOnTheScreen()
  },
)

function comentario(texto: string, ejercicioPrescritoId: string | null = null): ComentarioSesion {
  return {
    id: `comentario-${texto}`,
    sesionId: sesion.agenda.id,
    ejercicioPrescritoId,
    ejercicio: ejercicioPrescritoId ? "Plancha" : null,
    texto,
    autor: { id: "entrenador", nombre: "Carlos", rol: "entrenador" },
    creadoEn: "2026-10-01T10:00:00.000Z",
  }
}

it.each([
  [new ErrorDePermiso(), false],
  [new ErrorDeSesion(), false],
  [new ErrorDePermiso(), true],
  [new ErrorDeSesion(), true],
])(
  "retira los datos de salud si comentar pierde el acceso (%s, ejercicio: %s)",
  async (causa, ejercicio) => {
    const api = crearApi({
      leerEntrenador: async () => sesion,
      resultado: async () => resultadoBase,
      comentar: async () => {
        throw causa
      },
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} nombreCliente="David" />)
    if (ejercicio)
      await fireEvent.press(await screen.findByRole("button", { name: "Comentar Plancha" }))
    await fireEvent.changeText(
      await screen.findByLabelText(
        ejercicio ? "Comentario sobre Plancha" : "Comentario para David",
      ),
      "Baja el ritmo",
    )
    await fireEvent.press(
      screen.getByRole("button", {
        name: ejercicio ? "Enviar comentario sobre Plancha" : "Enviar comentario general",
      }),
    )
    expect(screen.queryByText("Plancha")).toBeNull()
    expect(screen.queryByLabelText("Comentario para David")).toBeNull()
    expect(screen.getByRole("alert")).toHaveTextContent(/No tienes permiso|Tu sesión ha caducado/)
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
    expect(screen.getByText("Plancha")).toBeOnTheScreen()
  },
)

it.each([undefined, "Nombre anterior"])(
  "identifica a la persona desde la sesión aunque el enlace diga %s",
  async (nombreCliente) => {
    const api = crearApi({
      leerEntrenador: async () => ({ ...sesion, nombreCliente: "Vega Soto" }),
      resultado: async () => resultadoBase,
    })
    await render(
      <DetalleEntrenador id={sesion.agenda.id} api={api} nombreCliente={nombreCliente} />,
    )
    expect(await screen.findByText("Vega Soto")).toBeOnTheScreen()
    expect(await screen.findByLabelText("Comentario para Vega Soto")).toBeOnTheScreen()
    expect(screen.queryByText("Nombre anterior")).toBeNull()
  },
)

it("envía comentarios con efectos de StrictMode sin ofrecer revisión", async () => {
  const revisar = jest.fn(async () => ({ ...sesion, revisadaEn: sesion.enviadoEn }))
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => resultadoBase,
    revisar,
    comentar: async (_id: string, datos: Parameters<ApiEntrenamiento["comentar"]>[1]) =>
      comentario(datos.texto),
  })
  await render(
    <StrictMode>
      <DetalleEntrenador
        id={sesion.agenda.id}
        api={api}
        nombreCliente="David"
        nuevoId={() => "operacion"}
      />
    </StrictMode>,
  )
  await fireEvent.changeText(
    screen.getByLabelText("Comentario para David"),
    "Comentario en StrictMode",
  )
  await fireEvent.press(screen.getByRole("button", { name: "Enviar comentario general" }))
  expect(screen.getByText("Comentario en StrictMode")).toBeOnTheScreen()
  expect(screen.queryByText(/Sin revisar|Revisada|Marcar como revisad/)).toBeNull()
  expect(revisar).not.toHaveBeenCalled()
})

it("muestra esqueleto y reintenta la lectura fallida sin confirmar una revisión", async () => {
  let rechazar!: (error: Error) => void
  const leerEntrenador = jest
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rechazar = reject
        }),
    )
    .mockResolvedValue(sesion)
  const api = crearApi({ leerEntrenador, resultado: async () => resultadoBase })
  await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
  expect(
    screen.getAllByTestId("esqueleto", { includeHiddenElements: true }).length,
  ).toBeGreaterThan(3)
  await act(async () => rechazar(new Error("sin red")))
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
  expect(screen.getByText("Fuerza")).toBeOnTheScreen()
  expect(screen.queryByRole("alert")).toBeNull()
})

it("comenta el ejercicio correcto y deja los comentarios generales al final", async () => {
  const ejercicioId = sesion.prescripcion.ejercicios[0]!.id
  const comentar = jest.fn(async (_: string, datos: Parameters<ApiEntrenamiento["comentar"]>[1]) =>
    comentario(datos.texto, datos.ejercicioPrescritoId),
  )
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => ({ ...resultadoBase, notas: "Me sentí fuerte" }),
    comentar,
    comentarios: async () => ({
      comentarios: [comentario("Mantén la espalda", ejercicioId), comentario("Buen trabajo")],
    }),
  })
  await render(
    <DetalleEntrenador
      id={sesion.agenda.id}
      api={api}
      nombreCliente="David"
      nuevoId={() => "operacion"}
    />,
  )
  expect(screen.getByText("«Me sentí fuerte»")).toBeOnTheScreen()
  expect(
    within(screen.getByTestId(`comentarios-${ejercicioId}`)).getByText("Mantén la espalda"),
  ).toBeOnTheScreen()
  expect(
    within(screen.getByTestId("comentarios-generales")).getByText("Buen trabajo"),
  ).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Comentar Plancha" }))
  await fireEvent.changeText(
    screen.getByLabelText("Comentario sobre Plancha"),
    "  Controla el tempo  ",
  )
  await fireEvent.press(screen.getByRole("button", { name: "Enviar comentario sobre Plancha" }))
  expect(comentar).toHaveBeenLastCalledWith(sesion.agenda.id, {
    operacionId: "operacion",
    ejercicioPrescritoId: ejercicioId,
    texto: "Controla el tempo",
  })
  await fireEvent.changeText(screen.getByLabelText("Comentario para David"), "Buen entreno")
  await fireEvent.press(screen.getByRole("button", { name: "Enviar comentario general" }))
  expect(comentar).toHaveBeenLastCalledWith(sesion.agenda.id, {
    operacionId: "operacion",
    ejercicioPrescritoId: null,
    texto: "Buen entreno",
  })
})

it("conserva la operación de un comentario incierto para reintentarlo y distingue sus fechas", async () => {
  const comentar = jest
    .fn()
    .mockRejectedValueOnce(new Error("respuesta perdida"))
    .mockImplementation(async (_id, datos) => comentario(datos.texto))
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => resultadoBase,
    comentar,
    comentarios: async () => ({
      comentarios: [
        comentario("Uno"),
        { ...comentario("Dos"), creadoEn: "2026-10-22T10:00:00.000Z" },
      ],
    }),
  })
  const nuevoId = jest.fn(() => "operacion-unica")
  await render(
    <DetalleEntrenador id={sesion.agenda.id} api={api} nombreCliente="David" nuevoId={nuevoId} />,
  )
  expect(screen.getByText(/Carlos.*1 oct/)).toBeOnTheScreen()
  expect(screen.getByText(/Carlos.*22 oct/)).toBeOnTheScreen()
  await fireEvent.changeText(screen.getByLabelText("Comentario para David"), "Comentario original")
  await fireEvent.press(screen.getByRole("button", { name: "Enviar comentario general" }))
  expect(screen.getByLabelText("Comentario para David").props.editable).toBe(false)
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar comentario general" }))
  expect(comentar.mock.calls[1]).toEqual(comentar.mock.calls[0])
  expect(nuevoId).toHaveBeenCalledTimes(1)
  expect(screen.getByText("Comentario original")).toBeOnTheScreen()
})

it("reintenta una lectura fallida sin ofrecer ni invocar la revisión", async () => {
  const leerEntrenador = jest
    .fn()
    .mockRejectedValueOnce(new Error("sin red"))
    .mockResolvedValue(sesion)
  const revisar = jest.fn()
  const api = crearApi({
    leerEntrenador,
    resultado: async () => resultadoBase,
    revisar,
  })
  await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
  expect(screen.getByRole("alert")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
  expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()
  expect(screen.queryByText(/Sin revisar|Revisada|Marcar como revisad/)).toBeNull()
  expect(revisar).not.toHaveBeenCalled()
  expect(screen.queryByRole("alert")).toBeNull()
})

it("una lectura tardía de otra ruta no sustituye la sesión visible", async () => {
  let resolver!: (valor: typeof sesion) => void
  const otra = {
    ...sesion,
    agenda: { ...sesion.agenda, id: "otra" },
    prescripcion: { ...sesion.prescripcion, nombre: "Otra sesión" },
  }
  const api = crearApi({
    leerEntrenador: (id: string) =>
      id === "otra"
        ? Promise.resolve(otra)
        : new Promise<typeof sesion>((resolve) => (resolver = resolve)),
    resultado: async (id: string) => ({ ...resultadoBase, sesionId: id }),
  })
  await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
  await screen.rerender(<DetalleEntrenador id="otra" api={api} />)
  await act(async () => resolver(sesion))
  expect(screen.getByText("Otra sesión")).toBeOnTheScreen()
  expect(screen.queryByText("Fuerza")).toBeNull()
  expect(screen.queryByText(/Sin revisar|Revisada|Marcar como revisad/)).toBeNull()
})

it("sitúa las molestias de este ejercicio y esta sesión sin recomendar cargas", async () => {
  const ejercicioId = sesion.prescripcion.ejercicios[0]!.id
  const molestia = {
    id: "m1",
    sesionId: sesion.agenda.id,
    clienteId: sesion.agenda.clienteId,
    ejercicioPrescritoId: ejercicioId,
    ejercicio: "Plancha",
    serie: 1,
    zona: "hombro",
    intensidad: 4,
    sintomas: [],
    nivel: "ambar",
    nota: null,
    creadaEn: sesion.enviadoEn,
    estado: "abierta",
    respuesta: null,
    atendidaEn: null,
  }
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => resultadoBase,
    molestias: async () => ({
      molestias: [molestia, { ...molestia, id: "m2", sesionId: "otra", zona: "lumbar" }],
      total: 2,
    }),
  })
  await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
  expect(screen.queryByText(/^Próxima vez/)).toBeNull()
  expect(screen.getByText("Molestia · hombro, serie 1")).toBeOnTheScreen()
  expect(screen.getByText("Pendiente de ti")).toBeOnTheScreen()
  expect(screen.queryByText(/lumbar/)).toBeNull()
})

it("reintenta las molestias sin atribuir una progresión a un ejercicio por tiempo", async () => {
  let rechazar!: (error: Error) => void
  const molestias = jest
    .fn()
    .mockImplementationOnce(() => new Promise((_, reject) => (rechazar = reject)))
    .mockResolvedValue({ molestias: [], total: 0 })
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => resultadoBase,
    molestias,
  })
  await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
  expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()
  expect(screen.queryByText(/^Próxima vez/)).toBeNull()

  await act(async () => rechazar(new Error("sin red")))
  expect(screen.queryByText(/^Próxima vez/)).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar comentarios y molestias" }))

  expect(screen.queryByText(/^Próxima vez|Sube/)).toBeNull()
  expect(screen.queryByRole("button", { name: "Reintentar comentarios y molestias" })).toBeNull()
  expect(molestias).toHaveBeenCalledTimes(2)
})

it("reintenta la lectura auxiliar sin ocultar las series ni duplicar comentarios", async () => {
  const comentarios = jest
    .fn()
    .mockRejectedValueOnce(new Error("sin red"))
    .mockResolvedValueOnce({ comentarios: [comentario("Carga recuperada")] })
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => resultadoBase,
    comentarios,
  })
  await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
  expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()
  expect(screen.getByRole("alert")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar comentarios y molestias" }))
  expect(screen.getByText("Carga recuperada")).toBeOnTheScreen()
  expect(screen.queryByRole("alert")).toBeNull()
})

it("una petición lenta de comentario bloquea edición y doble envío y no aparece en otra sesión", async () => {
  let resolver!: (valor: ComentarioSesion) => void
  const comentar = jest.fn(
    () =>
      new Promise<ComentarioSesion>((resolve) => {
        resolver = resolve
      }),
  )
  const api = crearApi({
    leerEntrenador: async (id: string) => ({ ...sesion, agenda: { ...sesion.agenda, id } }),
    resultado: async (id: string) => ({ ...resultadoBase, sesionId: id }),
    comentar,
  })
  await render(
    <DetalleEntrenador
      id={sesion.agenda.id}
      api={api}
      nombreCliente="David"
      nuevoId={() => "operacion"}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Comentario para David"), "Comentario A")
  const boton = screen.getByRole("button", { name: "Enviar comentario general" })
  await fireEvent.press(boton)
  await fireEvent.press(boton)
  expect(comentar).toHaveBeenCalledTimes(1)
  expect(screen.getByLabelText("Comentario para David").props.editable).toBe(false)
  await screen.rerender(<DetalleEntrenador id="otra" api={api} nombreCliente="David" />)
  await act(async () => resolver(comentario("Comentario A")))
  expect(screen.queryByText("Comentario A")).toBeNull()
  expect(screen.getByLabelText("Comentario para David").props.value).toBe("")
})

it("conserva el borrador de un ejercicio abierto sin seguir sondeando la sesión enviada", async () => {
  jest.useFakeTimers()
  try {
    const leerEntrenador = jest.fn(async () => ({ ...sesion }))
    const api = crearApi({
      leerEntrenador,
      resultado: async () => ({ ...resultadoBase }),
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    await fireEvent.press(screen.getByRole("button", { name: "Comentar Plancha" }))
    await fireEvent.changeText(
      screen.getByLabelText("Comentario sobre Plancha"),
      "Borrador del ejercicio",
    )
    await act(async () => jest.advanceTimersByTime(5000))
    expect(screen.getByLabelText("Comentario sobre Plancha").props.value).toBe(
      "Borrador del ejercicio",
    )
    expect(leerEntrenador).toHaveBeenCalledTimes(1)
  } finally {
    jest.useRealTimers()
  }
})

it.each([null, "2026-09-24T11:00:00.000Z"])(
  "abre cualquier sesión enviada sin etiquetas, acciones ni peticiones de revisión (%s)",
  async (revisadaEn) => {
    Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" })
    const leerEntrenador = jest.fn(async () => ({ ...sesion, revisadaEn }))
    const revisar = jest.fn(async () => ({ ...sesion, revisadaEn: "2026-09-24T11:00:00.000Z" }))
    const api = crearApi({
      leerEntrenador,
      revisar,
      resultado: jest.fn(async () => resultadoBase),
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    await waitFor(() => expect(screen.getByText("Fuerza")).toBeTruthy())
    expect(revisar).not.toHaveBeenCalled()
    expect(
      screen.getByRole("text", { name: /Serie 1.*Hecho: 30 s.*Objetivo: 30 s/ }),
    ).toBeOnTheScreen()
    expect(screen.queryByText(/Sin revisar|Revisada|Marcar como revisad/)).toBeNull()
    expect(screen.queryByTestId("barra-revision")).toBeNull()
  },
)

it("lee un resultado en metros como metros, con su carga (D01, aún sin publicar)", async () => {
  Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" })
  const real = jest.requireActual<typeof import("../entrenamiento/resultado")>(
    "../entrenamiento/resultado",
  )
  // Aquí sí se pinta el resumen real; al terminar vuelve el simulado vacío.
  const resumen = jest.mocked(PrescripcionVisible)
  const vacio = resumen.getMockImplementation()!
  resumen.mockImplementation(real.PrescripcionVisible)
  const [primera, segunda] = [
    "30000000-0000-4000-8000-000000000001",
    "30000000-0000-4000-8000-000000000002",
  ].map((id) =>
    SeriePrescritaDistanciaSchema.parse({ id, tipoMedicion: "distancia", pesoKg: 32, metros: 20 }),
  )
  const prescripcion = {
    nombre: "Transportes",
    ejercicios: [
      {
        id: "30000000-0000-4000-8000-000000000003",
        ejercicioId: "30000000-0000-4000-8000-000000000004",
        nombre: "Paseo del granjero",
        indicaciones: null,
        tipoCarga: "conCargaExterna",
        series: [primera, segunda],
      },
    ],
  }
  const resultado = {
    sesionId: sesion.agenda.id,
    prescripcion,
    revisionPrescripcion: 1,
    enviadoEn: sesion.enviadoEn,
    notas: null,
    series: [
      {
        serieId: primera!.id,
        hecha: true,
        valores: ValoresEjecutadosDistanciaSchema.parse({
          tipoMedicion: "distancia",
          pesoKg: 34,
          metros: 18,
          rir: null,
        }),
      },
      { serieId: segunda!.id, hecha: false, omitida: true },
    ],
  }
  const api = crearApi({
    leerEntrenador: jest.fn(async () => ({ ...sesion, prescripcion })),
    resultado: jest.fn(async () => resultado),
    revisar: jest.fn(),
  })
  try {
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    await waitFor(() => expect(screen.getByText("34 kg × 18 m")).toBeTruthy())
    expect(screen.getByRole("text", { name: /Serie 1.*Objetivo: 32 kg × 20 m/ })).toBeTruthy()
    expect(screen.getByRole("text", { name: /Serie 2.*Objetivo: 32 kg × 20 m/ })).toBeTruthy()
    expect(screen.getByText("Omitida")).toBeTruthy()
    expect(screen.getByText(/1 de 2 series/)).toBeTruthy()
    expect(screen.queryByText(/rep/)).toBeNull()
  } finally {
    resumen.mockImplementation(vacio)
  }
})

describe("sondeo del detalle (T-18)", () => {
  beforeEach(() => {
    jest.useFakeTimers()
    Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" })
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it.each([
    ["sesion", new ErrorDePermiso("403")],
    ["resultado", new ErrorDeSesion("401")],
  ])("retira los datos y acciones al perder acceso en %s", async (origen, error) => {
    const leerEntrenador = jest.fn().mockResolvedValue(sesion)
    const resultado = jest
      .fn()
      .mockRejectedValueOnce(new Error("Sin conexión"))
      .mockResolvedValue(resultadoBase)
    const api = crearApi({ leerEntrenador, resultado })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    expect(screen.getByText("Fuerza")).toBeOnTheScreen()
    if (origen === "sesion") leerEntrenador.mockRejectedValue(error)
    else resultado.mockRejectedValue(error)

    await act(async () => jest.advanceTimersByTime(5000))

    expect(screen.queryByText("Fuerza")).toBeNull()
    expect(screen.queryByLabelText("Comentario para Cliente")).toBeNull()
    expect(screen.queryByRole("button", { name: "Marcar como revisado" })).toBeNull()
    expect(screen.getByRole("alert")).toBeOnTheScreen()
  })

  it("un resultado tardío no restaura datos después de revocarse el permiso", async () => {
    let confirmar!: (valor: ResultadoEntrenamiento) => void
    const leerEntrenador = jest
      .fn()
      .mockResolvedValueOnce(sesion)
      .mockRejectedValue(new ErrorDePermiso("403"))
    const api = crearApi({
      leerEntrenador,
      resultado: jest
        .fn()
        .mockRejectedValueOnce(new Error("Sin conexión"))
        .mockImplementationOnce(
          () => new Promise<ResultadoEntrenamiento>((resolve) => (confirmar = resolve)),
        ),
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    await act(async () => jest.advanceTimersByTime(5000))
    await act(async () => confirmar(resultadoBase))

    expect(screen.queryByText("Fuerza")).toBeNull()
    expect(screen.queryByRole("button", { name: "Revisada" })).toBeNull()
  })

  it.each([null, sesion.enviadoEn])(
    "deja de sondear y recargar al activar la app con resultado enviado, sea cual sea revisadaEn (%s)",
    async (revisadaEn) => {
      const actividad = jest.spyOn(AppState, "addEventListener")
      const leerEntrenador = jest.fn(async () => ({ ...sesion, revisadaEn }))
      const resultado = jest.fn(async () => resultadoBase)
      const api = crearApi({ leerEntrenador, resultado })
      await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
      expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()

      await act(async () => {
        jest.advanceTimersByTime(15_000)
        actividad.mock.calls[0]![1]("active")
      })

      expect(leerEntrenador).toHaveBeenCalledTimes(1)
      expect(resultado).toHaveBeenCalledTimes(1)
    },
  )

  const cabecera = {
    agenda: sesion.agenda,
    revisionPrescripcion: sesion.revisionPrescripcion,
    nombreCliente: "Carmen",
    enviadoEn: sesion.enviadoEn,
    revisadaEn: null,
    permiteAjuste: false,
  }
  const compacta = {
    vista: "enviada",
    sesion: cabecera,
    resultado: resultadoBase,
    comparacion: { sesionId: sesion.agenda.id, revisionPrescripcion: 1, ejercicios: [] },
    comentarios: [comentario("Ya disponible")],
    molestias: [],
  }

  it("una revisión ya enviada llega con anotaciones y conserva el borrador sin más lecturas", async () => {
    const revision = jest.fn().mockResolvedValue(compacta)
    const api = crearApi({
      revision,
      leerEntrenador: jest.fn(),
      resultado: jest.fn(),
      comparacion: jest.fn(),
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} nombreCliente="Otro nombre" />)
    expect(screen.getByText("Ya disponible")).toBeOnTheScreen()
    expect(screen.getByText("Carmen")).toBeOnTheScreen()
    expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()
    await fireEvent.changeText(
      screen.getByLabelText("Comentario para Carmen"),
      "Pendiente de enviar",
    )
    await act(async () => jest.advanceTimersByTime(20000))
    expect(screen.getByDisplayValue("Pendiente de enviar")).toBeOnTheScreen()
    expect(revision).toHaveBeenCalledTimes(1)
    for (const consulta of [
      api.leerEntrenador,
      api.resultado,
      api.comentarios,
      api.molestias,
      api.comparacion,
    ])
      expect(consulta).not.toHaveBeenCalled()
  })

  it("una cabecera vigente conserva la pauta abierta y al llegar el resultado detiene la consulta", async () => {
    const pendiente = { ...cabecera, enviadoEn: null }
    const revision = jest
      .fn()
      .mockResolvedValueOnce({
        vista: "pendiente",
        sesion: { ...pendiente, permiteAjuste: true, prescripcion: sesion.prescripcion },
      })
      .mockResolvedValueOnce({ vista: "vigente", sesion: pendiente })
      .mockResolvedValue(compacta)
    const api = crearApi({ revision, resultado: jest.fn() })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    await fireEvent.press(
      screen.getByRole("button", { name: /Plancha, 30 s.*Ver series previstas/ }),
    )
    expect(screen.getByText("Ajustar esta sesión")).toBeOnTheScreen()
    await act(async () => jest.advanceTimersByTime(5000))
    expect(screen.queryByText("Ajustar esta sesión")).toBeNull()
    expect(screen.getByRole("text", { name: /Serie 1 prevista, 30 s/ })).toBeOnTheScreen()
    await act(async () => jest.advanceTimersByTime(5000))
    expect(screen.getByText("Ya disponible")).toBeOnTheScreen()
    expect(screen.queryByText("Sesión prevista")).toBeNull()
    await act(async () => jest.advanceTimersByTime(15000))
    expect(revision.mock.calls.map((p) => p[1])).toEqual([undefined, 1, 1])
    expect(api.resultado).not.toHaveBeenCalled()
  })

  it("acepta que el servidor responda solo con la pauta anterior sin volver a pedir la sesión", async () => {
    const revision = jest.fn().mockResolvedValue(sesion)
    const api = crearApi({
      revision,
      leerEntrenador: jest.fn(),
      resultado: jest.fn().mockResolvedValue(resultadoBase),
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()
    expect(revision).toHaveBeenCalledTimes(1)
    expect(api.leerEntrenador).not.toHaveBeenCalled()
    expect(api.resultado).toHaveBeenCalledTimes(1)
    expect(api.comentarios).toHaveBeenCalledTimes(1)
  })

  it("en la API anterior solicita referencias al confirmar la entrega, sin esperar al documento de series", async () => {
    let terminar!: (r: ResultadoEntrenamiento) => void
    const resultado = jest.fn(
      () =>
        new Promise<ResultadoEntrenamiento>((ok) => {
          terminar = ok
        }),
    )
    const api = crearApi({ revision: jest.fn().mockResolvedValue(sesion), resultado })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    expect(resultado).toHaveBeenCalledTimes(1)
    expect(api.comentarios).toHaveBeenCalledTimes(1)
    expect(api.molestias).toHaveBeenCalledTimes(1)
    expect(api.resultados).toHaveBeenCalledTimes(1)
    await act(async () => terminar(resultadoBase))
    expect(screen.getByText("Plancha")).toBeOnTheScreen()
    expect(api.comentarios).toHaveBeenCalledTimes(1)
    expect(api.resultados).toHaveBeenCalledTimes(1)
  })
  it("una anotación lenta del servidor anterior no bloquea la tabla ni reemplaza lo que se escribe", async () => {
    let terminar!: (c: { comentarios: ComentarioSesion[] }) => void
    const comentarios = jest.fn(
      () =>
        new Promise<{ comentarios: ComentarioSesion[] }>((ok) => {
          terminar = ok
        }),
    )
    const api = crearApi({
      revision: jest.fn().mockResolvedValue(sesion),
      resultado: jest.fn().mockResolvedValue(resultadoBase),
      comentarios,
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} nombreCliente="Marta" />)
    await act(async () => jest.advanceTimersByTime(110))
    expect(screen.getByText("Plancha")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Comentar Plancha" }))
    await fireEvent.changeText(screen.getByLabelText("Comentario sobre Plancha"), "Borrador local")
    await act(async () => jest.advanceTimersByTime(10500))
    expect(comentarios).toHaveBeenCalledTimes(1)
    await act(async () => terminar({ comentarios: [comentario("Respuesta pendiente")] }))
    expect(screen.getByText("Respuesta pendiente")).toBeOnTheScreen()
    expect(screen.getByLabelText("Comentario sobre Plancha")).toHaveDisplayValue("Borrador local")
    expect(api.resultado).toHaveBeenCalledTimes(1)
  })
  it("revocar acceso a un comentario del servidor anterior cancela un resultado que sigue cargando", async () => {
    const resultado = jest.fn().mockImplementation(() => new Promise(() => {}))
    let revocar!: (error: Error) => void
    const api = crearApi({
      revision: jest.fn().mockResolvedValue(sesion),
      resultado,
      comentarios: jest.fn().mockImplementation(
        () =>
          new Promise((_, no) => {
            revocar = no
          }),
      ),
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    expect(resultado).toHaveBeenCalledTimes(1)
    await act(async () => revocar(new ErrorDePermiso()))
    expect(screen.getByRole("alert")).toHaveTextContent(/No tienes permiso/)
    expect(screen.queryByText("Plancha")).toBeNull()
    expect(resultado.mock.calls[0]![1].aborted).toBe(true)
  })
  it("al fallar una lectura auxiliar antigua entrega las demás y el reintento no vuelve a pedir la sesión", async () => {
    const molestias = jest
      .fn()
      .mockRejectedValueOnce(new Error("Sin respuesta"))
      .mockResolvedValue({ molestias: [], total: 0 })
    const api = crearApi({
      revision: jest.fn().mockResolvedValue(sesion),
      resultado: jest.fn().mockResolvedValue(resultadoBase),
      molestias,
      comentarios: jest
        .fn()
        .mockResolvedValue({ comentarios: [comentario("Pregunta del cliente")] }),
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    expect(screen.getByText("Plancha")).toBeOnTheScreen()
    expect(screen.getByText("Pregunta del cliente")).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole("button", { name: "Reintentar comentarios y molestias" }),
    )
    expect(molestias).toHaveBeenCalledTimes(2)
    expect(api.resultado).toHaveBeenCalledTimes(1)
    expect(screen.getAllByText("Pregunta del cliente")).toHaveLength(1)
    expect(screen.queryByRole("alert")).toBeNull()
  })
  it("cancela al salir y no solicita otra revisión si está en segundo plano", async () => {
    const actividad = jest.spyOn(AppState, "addEventListener")
    const revision = jest.fn().mockImplementation(() => new Promise(() => {}))
    const vista = await render(
      <DetalleEntrenador id={sesion.agenda.id} api={crearApi({ revision })} />,
    )
    expect(revision).toHaveBeenCalledTimes(1)
    await act(async () => {
      actividad.mock.calls[0]![1]("background")
      jest.advanceTimersByTime(15000)
    })
    expect(revision.mock.calls[0]![2].aborted).toBe(true)
    expect(revision).toHaveBeenCalledTimes(1)
    await act(async () => actividad.mock.calls[0]![1]("active"))
    expect(revision).toHaveBeenCalledTimes(2)
    await vista.unmount()
    expect(revision.mock.calls[1]![2].aborted).toBe(true)
  })

  it("no reutiliza una pauta de otra revisión y borra la sesión si cambia el cliente", async () => {
    const pendiente = { ...cabecera, enviadoEn: null }
    const revision = jest
      .fn()
      .mockResolvedValueOnce({
        vista: "pendiente",
        sesion: { ...pendiente, prescripcion: sesion.prescripcion },
      })
      .mockResolvedValueOnce({
        vista: "vigente",
        sesion: { ...pendiente, revisionPrescripcion: 2 },
      })
      .mockResolvedValueOnce({
        vista: "pendiente",
        sesion: {
          ...pendiente,
          prescripcion: sesion.prescripcion,
          agenda: { ...sesion.agenda, clienteId: "otra" },
        },
      })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={crearApi({ revision })} />)
    expect(screen.getByText("Fuerza")).toBeOnTheScreen()
    await act(async () => jest.advanceTimersByTime(5000))
    expect(screen.getByRole("alert")).toBeOnTheScreen()
    await act(async () => jest.advanceTimersByTime(5000))
    expect(revision.mock.calls.map((p) => p[1])).toEqual([undefined, 1, undefined])
    expect(screen.queryByText("Fuerza")).toBeNull()
    expect(screen.getByRole("alert")).toHaveTextContent(/No tienes permiso/)
  })

  it("si una lectura previa pierde el permiso, no espera a una segunda lectura bloqueada", async () => {
    const leerEntrenador = jest
      .fn()
      .mockResolvedValueOnce(sesion)
      .mockRejectedValue(new ErrorDePermiso())
    const resultado = jest
      .fn()
      .mockRejectedValueOnce(new Error("Sin respuesta"))
      .mockImplementationOnce(() => new Promise(() => {}))
    await render(
      <DetalleEntrenador id={sesion.agenda.id} api={crearApi({ leerEntrenador, resultado })} />,
    )
    await act(async () => jest.advanceTimersByTime(5000))
    expect(screen.queryByText("Fuerza")).toBeNull()
    expect(screen.getByRole("alert")).toHaveTextContent(/No tienes permiso/)
    expect(resultado.mock.calls[1]![1].aborted).toBe(true)
  })

  it("deja de sondear al completar la carga de un resultado pendiente", async () => {
    let completar!: (valor: ResultadoEntrenamiento) => void
    const leerEntrenador = jest.fn(async () => sesion)
    const resultado = jest.fn(
      () => new Promise<ResultadoEntrenamiento>((resolve) => (completar = resolve)),
    )
    const api = crearApi({ leerEntrenador, resultado })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    await act(async () => jest.advanceTimersByTime(5_000))
    expect(leerEntrenador).toHaveBeenCalledTimes(1)
    await act(async () => completar(resultadoBase))
    expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()

    await act(async () => jest.advanceTimersByTime(15_000))

    expect(leerEntrenador).toHaveBeenCalledTimes(1)
    expect(resultado).toHaveBeenCalledTimes(1)
  })

  it("solo consulta la sesión mientras está pendiente y carga el resultado al enviarse", async () => {
    const leerEntrenador = jest
      .fn()
      .mockResolvedValueOnce({ ...sesion, enviadoEn: null })
      .mockResolvedValue(sesion)
    const resultado = jest.fn(async () => resultadoBase)
    const api = crearApi({ leerEntrenador, resultado })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    expect(screen.getByText(/Pendiente de envío/)).toBeOnTheScreen()
    expect(screen.getByText("Sesión prevista")).toBeOnTheScreen()
    expect(screen.getByText("1 serie")).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole("button", { name: /Plancha, 30 s.*Ver series previstas/ }),
    )
    expect(screen.getByRole("text", { name: "Serie 1 prevista, 30 s" })).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Ver técnica" })).toBeOnTheScreen()
    expect(screen.queryByText("HECHO")).toBeNull()
    expect(resultado).not.toHaveBeenCalled()

    await act(async () => jest.advanceTimersByTime(5_000))

    expect(leerEntrenador).toHaveBeenCalledTimes(2)
    expect(resultado).toHaveBeenCalledTimes(1)
    expect(screen.queryByText("Sesión prevista")).toBeNull()
    expect(screen.queryByRole("text", { name: "Serie 1 prevista, 30 s" })).toBeNull()
    expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()
    expect(screen.queryByText(/Sin revisar|Revisada|Marcar como revisad/)).toBeNull()
  })

  it("muestra la sesión recién leída aunque falle su resultado", async () => {
    const api = crearApi({
      leerEntrenador: jest.fn(async () => sesion),
      resultado: jest.fn(async () => {
        throw new Error("Sin conexión")
      }),
    })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)

    expect(screen.getByText("Fuerza")).toBeTruthy()
    expect(screen.getByText("No se pudo actualizar el entrenamiento.")).toBeTruthy()
  })

  it("consulta en paralelo una sesión enviada y conserva el resultado si falla la sesión", async () => {
    let rechazar!: (error: Error) => void
    const leerEntrenador = jest
      .fn()
      .mockResolvedValueOnce(sesion)
      .mockImplementationOnce(() => new Promise((_, reject) => (rechazar = reject)))
    const actualizado = { ...resultadoBase, notas: "Resultado actualizado" }
    const resultado = jest
      .fn()
      .mockRejectedValueOnce(new Error("Sin conexión"))
      .mockResolvedValue(actualizado)
    const api = crearApi({ leerEntrenador, resultado })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)

    await act(async () => jest.advanceTimersByTime(5_000))
    expect(resultado).toHaveBeenCalledTimes(2)
    await act(async () => rechazar(new Error("Sin conexión")))

    expect(screen.getByText("Fuerza")).toBeTruthy()
    expect(jest.mocked(PrescripcionVisible).mock.calls.at(-1)![0].resultado).toBe(actualizado)
    expect(screen.getByText("No se pudo actualizar el entrenamiento.")).toBeTruthy()
  })

  it("recupera un resultado fallido antes de parar el sondeo de una sesión enviada", async () => {
    const leerEntrenador = jest.fn(async () => sesion)
    const resultado = jest
      .fn()
      .mockRejectedValueOnce(new Error("Sin conexión"))
      .mockResolvedValue(resultadoBase)
    const api = crearApi({ leerEntrenador, resultado })
    await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)
    expect(screen.getByText("No se pudo actualizar el entrenamiento.")).toBeTruthy()

    await act(async () => jest.advanceTimersByTime(5_000))
    expect(screen.getByRole("text", { name: /Serie 1.*30 s/ })).toBeOnTheScreen()
    expect(screen.queryByText("No se pudo actualizar el entrenamiento.")).toBeNull()
    await act(async () => jest.advanceTimersByTime(15_000))

    expect(leerEntrenador).toHaveBeenCalledTimes(2)
    expect(resultado).toHaveBeenCalledTimes(2)
  })

  it("no solicita el resultado si la lectura termina después de salir de la pantalla", async () => {
    let resolver!: (valor: typeof sesion) => void
    const leerEntrenador = jest.fn(
      () => new Promise<typeof sesion>((resolve) => (resolver = resolve)),
    )
    const resultado = jest.fn(async () => resultadoBase)
    const api = crearApi({ leerEntrenador, resultado })
    const vista = await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)

    await vista.unmount()
    await act(async () => resolver(sesion))

    expect(leerEntrenador).toHaveBeenCalledTimes(1)
    expect(resultado).not.toHaveBeenCalled()
  })

  it("quita el intervalo y la escucha de actividad al salir de la pantalla", async () => {
    const remove = jest.fn()
    jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove })
    const leerEntrenador = jest.fn(async () => sesion)
    const api = crearApi({
      leerEntrenador,
      resultado: jest.fn(async () => resultadoBase),
    })
    const vista = await render(<DetalleEntrenador id={sesion.agenda.id} api={api} />)

    await vista.unmount()
    await act(async () => jest.advanceTimersByTime(15_000))

    expect(remove).toHaveBeenCalledTimes(1)
    expect(leerEntrenador).toHaveBeenCalledTimes(1)
  })
})

it("abre el editor del ejercicio con foco y protege por separado sus borradores y el general", async () => {
  const salir = jest.fn()
  const comentar = jest.fn(async (_: string, datos: Parameters<ApiEntrenamiento["comentar"]>[1]) =>
    comentario(datos.texto, datos.ejercicioPrescritoId),
  )
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => resultadoBase,
    comentar,
  })
  await render(
    <DetalleEntrenador
      id={sesion.agenda.id}
      api={api}
      nombreCliente="Marta"
      salir={salir}
      nuevoId={() => "operacion"}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Comentar Plancha" }))
  const campo = screen.getByLabelText("Comentario sobre Plancha")
  expect(campo).toHaveProp("autoFocus", true)
  expect(screen.getByLabelText("Comentario para Marta").props.autoFocus).toBeFalsy()
  await fireEvent.changeText(campo, "Revisar el apoyo")
  await fireEvent.press(screen.getByRole("button", { name: "Ocultar comentario sobre Plancha" }))
  expect(screen.queryByLabelText("Comentario sobre Plancha")).toBeNull()
  await fireEvent.changeText(screen.getByLabelText("Comentario para Marta"), "Buen trabajo")
  await fireEvent.press(screen.getByRole("button", { name: "Enviar comentario general" }))
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(salir).not.toHaveBeenCalled()
  expect(screen.getByText("¿Salir sin enviar?")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Seguir escribiendo" }))
  await fireEvent.press(screen.getByRole("button", { name: "Continuar comentario sobre Plancha" }))
  expect(screen.getByLabelText("Comentario sobre Plancha")).toHaveDisplayValue("Revisar el apoyo")
  await fireEvent.press(screen.getByRole("button", { name: "Enviar comentario sobre Plancha" }))
  expect(comentar).toHaveBeenCalledTimes(2)
  expect(screen.getByText("Revisar el apoyo")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(salir).toHaveBeenCalledTimes(1)
})
it("salir sin enviar descarta el comentario local sin crear ninguna operación", async () => {
  const salir = jest.fn()
  const comentar = jest.fn()
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => resultadoBase,
    comentar,
  })
  await render(
    <DetalleEntrenador id={sesion.agenda.id} api={api} nombreCliente="Marta" salir={salir} />,
  )
  await fireEvent.changeText(await screen.findByLabelText("Comentario para Marta"), "Sin enviar")
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(salir).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Salir sin enviar" }))
  expect(comentar).not.toHaveBeenCalled()
  expect(salir).toHaveBeenCalledTimes(1)
})

it("si llega la confirmación mientras se decide si salir, cierra el aviso sin abandonar la revisión", async () => {
  const salir = jest.fn()
  let terminar!: (dato: ComentarioSesion) => void
  const comentar = jest.fn(
    () =>
      new Promise<ComentarioSesion>((aceptar) => {
        terminar = aceptar
      }),
  )
  const api = crearApi({
    leerEntrenador: async () => sesion,
    resultado: async () => resultadoBase,
    comentar,
  })
  await render(
    <DetalleEntrenador
      id={sesion.agenda.id}
      api={api}
      nombreCliente="Marta"
      salir={salir}
      nuevoId={() => "o"}
    />,
  )
  await fireEvent.changeText(
    await screen.findByLabelText("Comentario para Marta"),
    "Comentario lento",
  )
  await fireEvent.press(screen.getByRole("button", { name: "Enviar comentario general" }))
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(screen.getByText("¿Salir con un envío pendiente?")).toBeOnTheScreen()
  await act(async () => terminar(comentario("Comentario lento")))
  expect(screen.queryByText(/¿Salir/)).toBeNull()
  expect(screen.getByText("Enviado")).toBeOnTheScreen()
  expect(salir).not.toHaveBeenCalled()
  expect(comentar).toHaveBeenCalledTimes(1)
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(salir).toHaveBeenCalledTimes(1)
})

function sesionExtensa() {
  const ejercicios = Array.from({ length: 12 }, (_, i) => ({
    ...sesion.prescripcion.ejercicios[0]!,
    id: "prescrito-" + i,
    ejercicioId: i === 0 || i === 11 ? "remo" : "ejercicio-" + i,
    nombre: i === 0 || i === 11 ? "Remo con barra" : "Alternativa " + (i + 1),
    seccion: i === 0 ? ("calentamiento" as const) : ("principal" as const),
    series: Array.from({ length: 9 }, (_, j) => ({
      id: "s-" + i + "-" + j,
      tipoMedicion: "repeticiones" as const,
      pesoKg: 50,
      repeticiones: 8,
    })),
  }))
  const prescripcion = { ...sesion.prescripcion, ejercicios }
  const resultado: ResultadoEntrenamiento = {
    ...resultadoBase,
    prescripcion,
    series: ejercicios
      .flatMap((e, i) =>
        e.series.map((s, j) =>
          j === 0 && i === 11
            ? { serieId: s.id, hecha: false as const, omitida: true as const }
            : {
                serieId: s.id,
                hecha: true as const,
                valores: {
                  tipoMedicion: "repeticiones" as const,
                  pesoKg: 50 + i,
                  repeticiones: 7 + j,
                  rir: j === 0 ? 0 : 5,
                },
              },
        ),
      )
      .reverse(),
  }
  return { prescripcion, resultado }
}

it("llega por nombre o número al bloque repetido, conserva el primer borrador y permite volver a elegir el mismo", async () => {
  const { prescripcion, resultado } = sesionExtensa()
  const comentar = jest.fn(async (_: string, datos: Parameters<ApiEntrenamiento["comentar"]>[1]) =>
    comentario(datos.texto, datos.ejercicioPrescritoId),
  )
  const api = crearApi({
    leerEntrenador: async () => ({ ...sesion, prescripcion }),
    resultado: async () => resultado,
    comentar,
  })
  await render(
    <DetalleEntrenador
      id={sesion.agenda.id}
      api={api}
      nombreCliente="Marta"
      salir={jest.fn()}
      nuevoId={() => "o"}
    />,
  )
  const ir = async () =>
    fireEvent.press(await screen.findByRole("button", { name: "12 ejercicios" }))
  expect(await screen.findByText(/98 de 99 series/)).toBeOnTheScreen()
  expect(screen.getAllByLabelText(/^Serie \d+\. Hecho:/)).toHaveLength(4)
  await fireEvent.press(
    screen.getByRole("button", { name: "Comentar Remo con barra, ejercicio 1" }),
  )
  await fireEvent.changeText(
    screen.getByLabelText("Comentario sobre Remo con barra, ejercicio 1"),
    "Para el calentamiento",
  )
  await ir()
  const filtro = screen.getByLabelText("Buscar ejercicio en esta sesión")
  await fireEvent.changeText(filtro, "BÁRRA REMO")
  expect(screen.getAllByRole("button", { name: /^Ir al ejercicio/ })).toHaveLength(2)
  await fireEvent.press(screen.getByRole("button", { name: /^Ir al ejercicio 12, Remo con barra/ }))
  await waitFor(() => expect(screen.queryByLabelText("Buscar ejercicio en esta sesión")).toBeNull())
  expect(screen.getByText("Ejercicio 12/12")).toBeOnTheScreen()
  expect(screen.queryByLabelText(/Serie de la búsqueda/)).toBeNull()
  expect(screen.getByLabelText(/Serie 1. Hecho: Omitida/)).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Ver las 9 series de Remo con barra" }))
  expect(screen.getAllByLabelText(/^Serie \d+\. Hecho:/)).toHaveLength(9)
  await fireEvent.press(
    screen.getByRole("button", { name: "Comentar Remo con barra, ejercicio 12" }),
  )
  await fireEvent.changeText(
    screen.getByLabelText("Comentario sobre Remo con barra, ejercicio 12"),
    "Solo para el último",
  )
  await fireEvent.press(
    screen.getByRole("button", { name: "Enviar comentario sobre Remo con barra, ejercicio 12" }),
  )
  expect(comentar).toHaveBeenLastCalledWith(sesion.agenda.id, {
    operacionId: "o",
    texto: "Solo para el último",
    ejercicioPrescritoId: "prescrito-11",
  })
  await fireEvent.press(screen.getByRole("button", { name: "Orden original" }))
  expect(screen.getByLabelText("Comentario sobre Remo con barra, ejercicio 1")).toHaveDisplayValue(
    "Para el calentamiento",
  )
  await ir()
  await fireEvent.changeText(screen.getByLabelText("Buscar ejercicio en esta sesión"), "12")
  expect(screen.getAllByRole("button", { name: /^Ir al ejercicio/ })).toHaveLength(1)
  await fireEvent.press(screen.getByRole("button", { name: /^Ir al ejercicio 12, Remo con barra/ }))
  await waitFor(() => expect(screen.queryByLabelText("Buscar ejercicio en esta sesión")).toBeNull())
  expect(screen.getByText("Ejercicio 12/12")).toBeOnTheScreen()
  expect(screen.getByText("Solo para el último")).toBeOnTheScreen()
})

it("localiza una molestia pendiente en un bloque cerrado y no muestra un aviso falso después de responder", async () => {
  const { prescripcion, resultado } = sesionExtensa()
  const molestia = {
    id: "m",
    sesionId: resultado.sesionId,
    clienteId: sesion.agenda.clienteId,
    ejercicioPrescritoId: "prescrito-6",
    zona: "hombro",
    intensidad: 3,
    nivel: "ambar",
    sintomas: [],
    estado: "abierta",
    ejercicio: "Alternativa 7",
    serie: 1,
    nota: null,
  } as unknown as Molestia
  const atenderMolestia = jest.fn(async () => ({
    ...molestia,
    estado: "atendida",
    respuesta: "Comentémoslo hoy.",
  }))
  const api = crearApi({
    leerEntrenador: async () => ({ ...sesion, prescripcion }),
    resultado: async () => resultado,
    molestias: async () => ({ molestias: [molestia], total: 1 }),
    atenderMolestia,
  })
  await render(<DetalleEntrenador id={sesion.agenda.id} api={api} nombreCliente="Marta" />)
  await fireEvent.press(await screen.findByRole("button", { name: "Ver 1 molestia pendiente" }))
  expect(screen.getByText("Ejercicio 7/12")).toBeOnTheScreen()
  expect(screen.getByText("Pendiente de ti")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: /^Responder:/ }))
  await fireEvent.changeText(
    screen.getByLabelText("Respuesta para el cliente"),
    "Comentémoslo hoy.",
  )
  await fireEvent.press(screen.getByRole("button", { name: "Enviar respuesta" }))
  expect(atenderMolestia).toHaveBeenCalledTimes(1)
  await fireEvent.press(screen.getByRole("button", { name: "Orden original" }))
  expect(screen.queryByRole("button", { name: "Ver 1 molestia pendiente" })).toBeNull()
})
