import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import {
  CONFIGURACION_SEGUIMIENTO_INICIAL,
  type CambiarDia,
  type DiaDeSeguimiento,
  type DocumentoDieta,
  type Medida,
  type RegistrarMedida,
} from "@alpha-omega/shared"

import { fechaLegible, hoyAgenda, sumarDias } from "../entrenamiento/fechas"
import { ErrorDePermiso, ErrorDeRed, ErrorDeSesion, ErrorDelServidor } from "../lib/http"
import type { ApiSeguimiento } from "../seguimiento/api"
import type { ApiNutricion } from "./api"
import { leerCopia } from "./copia-local"
import { HoyInicio, leerHorasYMinutos } from "./hoy-inicio"

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))
jest.mock("../entrenamiento/almacen-dispositivo", () => ({ almacenDispositivo: {} }))
jest.mock("./copia-local", () => ({ leerCopia: jest.fn(async () => null) }))
jest.mock("expo-crypto", () => ({
  randomUUID: () => jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID(),
}))

const CLIENTE = "10000000-0000-4000-8000-000000000000"
const TIPO = "00000000-0000-4000-8000-000000000001"

beforeEach(() => jest.mocked(leerCopia).mockReset().mockResolvedValue(null))

function dieta(suplementos?: DocumentoDieta["suplementos"]): DocumentoDieta {
  return {
    formato: 1,
    nombre: "Plan",
    tiposDeDia: [
      {
        id: TIPO,
        nombre: "Todos los días",
        objetivo: { kcal: 2000, proteinaG: null, hidratosG: null, grasaG: null },
        comidas: [],
      },
    ],
    semana: Array(7).fill(TIPO),
    indicaciones: [],
    ...(suplementos ? { suplementos } : {}),
  }
}

function apis(documento: DocumentoDieta | null, inicial: DiaDeSeguimiento | null = null) {
  let dia = inicial
  const nutricion = {
    vigente: jest.fn(async () => ({
      dieta: documento
        ? {
            id: "30000000-0000-4000-8000-000000000000",
            clienteId: CLIENTE,
            documento,
            publicadaEn: "2026-09-24T08:00:00.000Z",
          }
        : null,
      deNutricionista: true,
    })),
  } satisfies Pick<ApiNutricion, "vigente">
  const seguimiento = {
    configuracion: jest.fn(async () => CONFIGURACION_SEGUIMIENTO_INICIAL),
    dias: jest.fn(async () => ({ dias: dia ? [dia] : [] })),
    cambiarDia: jest.fn(async (_clienteId: string, fecha: string, cambio: CambiarDia) => {
      dia = {
        fecha,
        pesoKg: null,
        pasos: null,
        suenoMin: null,
        creatina: null,
        suplementos: [],
        ...dia,
        ...cambio,
      }
      return dia
    }),
    medidas: jest.fn(async () => ({ medidas: [] as Medida[], fechaNacimiento: null })),
    registrarMedida: jest.fn(
      async (
        _clienteId: string,
        { operacionId: _, ...datos }: RegistrarMedida,
      ): Promise<Medida> => ({
        id: "40000000-0000-4000-8000-000000000000",
        ...datos,
        creadoEn: "2026-09-24T08:00:00.000Z",
      }),
    ),
  } satisfies Pick<
    ApiSeguimiento,
    "configuracion" | "dias" | "cambiarDia" | "medidas" | "registrarMedida"
  >
  return { nutricion, seguimiento }
}

it("sin suplementos publicados conserva Peso, Pasos y Sueño, sin creatina fija", async () => {
  const { nutricion, seguimiento } = apis(dieta())
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={7000}
    />,
  )
  expect(await screen.findByRole("button", { name: "Peso: sin apuntar. Cambiar" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Pasos: sin apuntar. Cambiar" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Sueño: sin apuntar. Cambiar" })).toBeTruthy()
  expect(screen.queryByRole("checkbox", { name: "Creatina" })).toBeNull()
  expect(screen.queryByText("Hoy")).toBeNull()
})

it("espera la configuración y el día con un esqueleto, sin mostrar una tarjeta vacía", async () => {
  const { nutricion, seguimiento } = apis(dieta())
  let terminar!: () => void
  const pendiente = new Promise<void>((resolver) => {
    terminar = resolver
  })
  seguimiento.configuracion.mockImplementationOnce(async () => {
    await pendiente
    return CONFIGURACION_SEGUIMIENTO_INICIAL
  })
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={7000}
    />,
  )
  expect(screen.getByLabelText("Cargando registros de hoy")).toHaveProp("accessibilityState", {
    busy: true,
  })
  expect(
    screen.getAllByTestId("esqueleto", { includeHiddenElements: true }).length,
  ).toBeGreaterThan(0)
  expect(screen.queryByRole("button", { name: /^Peso:/ })).toBeNull()
  await act(async () => terminar())
  expect(await screen.findByRole("button", { name: /^Peso:/ })).toBeEnabled()
  expect(screen.queryByLabelText("Cargando registros de hoy")).toBeNull()
})

it("sin dieta publicada no inventa suplementos y permite apuntar el peso", async () => {
  const { nutricion, seguimiento } = apis(null)
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Peso: sin apuntar. Cambiar" }))
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "111,6")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  await waitFor(() =>
    expect(seguimiento.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), { pesoKg: 111.6 }),
  )
  expect(screen.queryByRole("checkbox")).toBeNull()
})

it("Inicio muestra solo los suplementos de la dieta y usa el mismo registro que Nutrición", async () => {
  const { nutricion, seguimiento } = apis(
    dieta([
      { nombre: "Creatina monohidrato", dosis: "5 g" },
      { nombre: "Vitamina D", dosis: "1 cápsula" },
    ]),
  )
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await fireEvent.press(await screen.findByRole("checkbox", { name: "Creatina monohidrato" }))
  await waitFor(() =>
    expect(seguimiento.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), { creatina: true }),
  )
  await fireEvent.press(screen.getByRole("checkbox", { name: "Vitamina D" }))
  await waitFor(() =>
    expect(seguimiento.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), {
      suplementos: ["Vitamina D"],
    }),
  )
  expect(screen.getByText("5 g")).toBeTruthy()
  expect(screen.getByText("1 cápsula")).toBeTruthy()
})

it("una recarga lenta no elimina una toma confirmada desde Inicio", async () => {
  const { nutricion, seguimiento } = apis(
    dieta([
      { nombre: "Vitamina D", dosis: null },
      { nombre: "Omega 3", dosis: null },
    ]),
  )
  let terminarLectura!: () => void
  seguimiento.dias.mockResolvedValueOnce({ dias: [] }).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        terminarLectura = () => resolve({ dias: [] })
      }),
  )
  const propiedades = {
    clienteId: CLIENTE,
    nutricion,
    seguimiento,
    objetivoPasos: null,
  }
  const vista = await render(<HoyInicio {...propiedades} />)
  await screen.findByRole("checkbox", { name: "Vitamina D" })
  await vista.rerender(<HoyInicio {...propiedades} seguimiento={{ ...seguimiento }} />)
  expect(seguimiento.dias).toHaveBeenCalledTimes(2)
  await fireEvent.press(screen.getByRole("checkbox", { name: "Vitamina D" }))
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeChecked()

  await act(async () => terminarLectura())
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeChecked()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Omega 3" }))
  expect(seguimiento.cambiarDia).toHaveBeenLastCalledWith(CLIENTE, hoyAgenda(), {
    suplementos: ["Vitamina D", "Omega 3"],
  })
})

it("acepta la recarga del día mientras guarda una medida de cintura independiente", async () => {
  const { nutricion, seguimiento } = apis(dieta([{ nombre: "Vitamina D", dosis: null }]))
  seguimiento.configuracion.mockResolvedValue({
    ...CONFIGURACION_SEGUIMIENTO_INICIAL,
    indicadores: ["cintura"],
    registrosSolicitados: [{ indicador: "cintura", frecuencia: "diaria", diaSemana: null }],
  })
  let terminarLectura!: () => void
  seguimiento.dias.mockResolvedValueOnce({ dias: [] }).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        terminarLectura = () =>
          resolve({
            dias: [
              {
                fecha: hoyAgenda(),
                pesoKg: null,
                pasos: null,
                suenoMin: null,
                creatina: null,
                suplementos: ["Vitamina D"],
              },
            ],
          })
      }),
  )
  let terminarMedida!: () => void
  const pendiente = new Promise<void>((resolve) => {
    terminarMedida = resolve
  })
  const registrar = seguimiento.registrarMedida.getMockImplementation()!
  seguimiento.registrarMedida.mockImplementationOnce(async (...args) => {
    await pendiente
    return registrar(...args)
  })
  const propiedades = {
    clienteId: CLIENTE,
    nutricion,
    seguimiento,
    objetivoPasos: null,
  }
  const vista = await render(<HoyInicio {...propiedades} />)
  await screen.findByRole("button", { name: "Cintura: sin apuntar. Cambiar" })
  await vista.rerender(<HoyInicio {...propiedades} seguimiento={{ ...seguimiento }} />)
  await fireEvent.press(screen.getByRole("button", { name: "Cintura: sin apuntar. Cambiar" }))
  await fireEvent.changeText(screen.getByLabelText("Cintura (cm)"), "92,5")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  await act(async () => terminarLectura())
  // El formulario sigue abierto; la tarjeta diaria está detrás de él.
  expect(
    screen.getByRole("checkbox", { name: "Vitamina D", includeHiddenElements: true }),
  ).toBeChecked()
  await act(async () => terminarMedida())
})

it("una recarga lenta de medidas no sustituye la cintura que acaba de guardar", async () => {
  const { nutricion, seguimiento } = apis(null)
  seguimiento.configuracion.mockResolvedValue({
    ...CONFIGURACION_SEGUIMIENTO_INICIAL,
    indicadores: ["cintura"],
    registrosSolicitados: [{ indicador: "cintura", frecuencia: "diaria", diaSemana: null }],
  })
  let terminarLectura!: () => void
  seguimiento.medidas
    .mockResolvedValueOnce({ medidas: [], fechaNacimiento: null })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          terminarLectura = () => resolve({ medidas: [], fechaNacimiento: null })
        }),
    )
  const propiedades = { clienteId: CLIENTE, nutricion, seguimiento, objetivoPasos: null }
  const vista = await render(<HoyInicio {...propiedades} />)
  await screen.findByRole("button", { name: "Cintura: sin apuntar. Cambiar" })
  await vista.rerender(<HoyInicio {...propiedades} seguimiento={{ ...seguimiento }} />)
  expect(seguimiento.medidas).toHaveBeenCalledTimes(2)
  await fireEvent.press(screen.getByRole("button", { name: "Cintura: sin apuntar. Cambiar" }))
  await fireEvent.changeText(screen.getByLabelText("Cintura (cm)"), "92,5")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  expect(screen.getByRole("button", { name: "Cintura: 92,5 cm. Cambiar" })).toBeOnTheScreen()

  await act(async () => terminarLectura())
  expect(screen.getByRole("button", { name: "Cintura: 92,5 cm. Cambiar" })).toBeOnTheScreen()
})

it("respeta la creatina guardada en el campo antiguo al volver a Inicio", async () => {
  const { nutricion, seguimiento } = apis(dieta([{ nombre: "Creatina", dosis: null }]), {
    fecha: hoyAgenda(),
    pesoKg: null,
    pasos: null,
    suenoMin: null,
    creatina: true,
    suplementos: [],
  })
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await waitFor(() =>
    expect(
      screen.getByRole("checkbox", { name: "Creatina" }).props.accessibilityState.checked,
    ).toBe(true),
  )
})

it("solo ofrece los indicadores visibles y solicitados por el entrenador, en su orden", async () => {
  const { nutricion, seguimiento } = apis(dieta())
  seguimiento.configuracion.mockResolvedValue({
    ...CONFIGURACION_SEGUIMIENTO_INICIAL,
    indicadores: ["sueno", "pasos"],
    registrosSolicitados: [
      { indicador: "peso", frecuencia: "diaria", diaSemana: null },
      { indicador: "pasos", frecuencia: "diaria", diaSemana: null },
      { indicador: "sueno", frecuencia: "diaria", diaSemana: null },
    ],
  })
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await screen.findByRole("button", { name: "Sueño: sin apuntar. Cambiar" })
  expect(screen.queryByRole("button", { name: /^Peso:/ })).toBeNull()
  expect(screen.getAllByRole("button").map((boton) => boton.props.accessibilityLabel)).toEqual([
    "Sueño: sin apuntar. Cambiar",
    "Pasos: sin apuntar. Cambiar",
    "Apuntar un día anterior",
  ])
})

it("no solicita indicadores configurados como No pedir", async () => {
  const { nutricion, seguimiento } = apis(dieta())
  seguimiento.configuracion.mockResolvedValue({
    ...CONFIGURACION_SEGUIMIENTO_INICIAL,
    registrosSolicitados: [],
  })
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await waitFor(() => expect(seguimiento.configuracion).toHaveBeenCalled())
  expect(screen.queryByRole("button", { name: /sin apuntar/ })).toBeNull()
  expect(screen.getByText("Hoy no tienes registros pautados en esta pantalla.")).toBeTruthy()
})

it.each([true, false])("respeta el día semanal pautado (corresponde hoy: %s)", async (tocaHoy) => {
  const { nutricion, seguimiento } = apis(dieta())
  const diaSemana = new Date(`${hoyAgenda()}T00:00:00Z`).getUTCDay() || 7
  seguimiento.configuracion.mockResolvedValue({
    ...CONFIGURACION_SEGUIMIENTO_INICIAL,
    registrosSolicitados: [
      {
        indicador: "peso",
        frecuencia: "semanal",
        diaSemana: tocaHoy ? diaSemana : (diaSemana % 7) + 1,
      },
    ],
  })
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await waitFor(() => expect(seguimiento.configuracion).toHaveBeenCalled())
  const peso = screen.queryByRole("button", { name: /^Peso:/ })
  expect(peso !== null).toBe(tocaHoy)
})

it("bloquea los suplementos durante el guardado y conserva ambos al registrarlos seguidos", async () => {
  const { nutricion, seguimiento } = apis(
    dieta([
      { nombre: "Vitamina D", dosis: null },
      { nombre: "Omega 3", dosis: null },
    ]),
  )
  let terminar!: () => void
  const pendiente = new Promise<void>((resolve) => {
    terminar = resolve
  })
  const guardar = seguimiento.cambiarDia.getMockImplementation()!
  seguimiento.cambiarDia.mockImplementationOnce(async (...args) => {
    await pendiente
    return guardar(...args)
  })
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await fireEvent.press(await screen.findByRole("checkbox", { name: "Vitamina D" }))
  expect(screen.getByRole("checkbox", { name: "Omega 3" })).toBeDisabled()
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).not.toBeChecked()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Omega 3" }))
  expect(seguimiento.cambiarDia).toHaveBeenCalledTimes(1)
  await act(async () => terminar())
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeChecked()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Omega 3" }))
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeChecked()
  expect(screen.getByRole("checkbox", { name: "Omega 3" })).toBeChecked()
  expect(seguimiento.cambiarDia).toHaveBeenLastCalledWith(CLIENTE, hoyAgenda(), {
    suplementos: ["Vitamina D", "Omega 3"],
  })
})

it("un guardado fallido no marca el suplemento y permite reintentarlo", async () => {
  const { nutricion, seguimiento } = apis(dieta([{ nombre: "Vitamina D", dosis: null }]))
  seguimiento.cambiarDia.mockRejectedValueOnce(new Error("Sin conexión"))
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await fireEvent.press(await screen.findByRole("checkbox", { name: "Vitamina D" }))
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).not.toBeChecked()
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeEnabled()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Vitamina D" }))
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeChecked()
})

it("espera el registro del día antes de permitir cambiar suplementos", async () => {
  const { nutricion, seguimiento } = apis(
    dieta([
      { nombre: "Vitamina D", dosis: null },
      { nombre: "Omega 3", dosis: null },
    ]),
    {
      fecha: hoyAgenda(),
      pesoKg: null,
      pasos: null,
      suenoMin: null,
      creatina: null,
      suplementos: ["Vitamina D"],
    },
  )
  let terminar!: () => void
  const pendiente = new Promise<void>((resolve) => {
    terminar = resolve
  })
  const leer = seguimiento.dias.getMockImplementation()!
  seguimiento.dias.mockImplementationOnce(async () => {
    await pendiente
    return leer()
  })
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  expect(screen.getByLabelText("Cargando registros de hoy")).toBeTruthy()
  expect(screen.queryByRole("checkbox", { name: "Omega 3" })).toBeNull()
  expect(seguimiento.cambiarDia).not.toHaveBeenCalled()
  await act(async () => terminar())
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeChecked()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Omega 3" }))
  expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeChecked()
  expect(screen.getByRole("checkbox", { name: "Omega 3" })).toBeChecked()
})

it("protege el valor del diálogo hasta que el servidor confirma el guardado", async () => {
  const { nutricion, seguimiento } = apis(dieta())
  let terminar!: () => void
  const pendiente = new Promise<void>((resolve) => {
    terminar = resolve
  })
  const guardar = seguimiento.cambiarDia.getMockImplementation()!
  seguimiento.cambiarDia.mockImplementationOnce(async (...args) => {
    await pendiente
    return guardar(...args)
  })
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Peso: sin apuntar. Cambiar" }))
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "80")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  expect(screen.getByLabelText("Peso (kg)")).toBeDisabled()
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "81")
  expect(screen.getByDisplayValue("80")).toBeTruthy()
  await act(async () => terminar())
  expect(screen.getByRole("button", { name: "Peso: 80,0 kg. Cambiar" })).toBeTruthy()
})

it("limpia el error de carga al volver a enfocar y cargar la configuración", async () => {
  const { nutricion, seguimiento } = apis(dieta())
  seguimiento.configuracion.mockRejectedValueOnce(new Error("Sin red"))
  const vista = await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  expect(
    await screen.findByText("No se pudo cargar el seguimiento pautado. Revisa la conexión."),
  ).toBeTruthy()
  await vista.rerender(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={{ ...seguimiento }}
      objetivoPasos={null}
    />,
  )
  await screen.findByRole("button", { name: "Peso: sin apuntar. Cambiar" })
  expect(
    screen.queryByText("No se pudo cargar el seguimiento pautado. Revisa la conexión."),
  ).toBeNull()
})

describe("cintura desde Inicio", () => {
  const diaSemana = new Date(`${hoyAgenda()}T00:00:00Z`).getUTCDay() || 7
  function conCintura(
    seguimiento: ReturnType<typeof apis>["seguimiento"],
    frecuencia: "diaria" | "semanal" = "diaria",
    dia: number | null = null,
    indicadores = CONFIGURACION_SEGUIMIENTO_INICIAL.indicadores,
  ) {
    seguimiento.configuracion.mockResolvedValue({
      ...CONFIGURACION_SEGUIMIENTO_INICIAL,
      indicadores,
      registrosSolicitados: [{ indicador: "cintura", frecuencia, diaSemana: dia }],
    })
  }
  const pintar = async (apisDePrueba: ReturnType<typeof apis>) =>
    render(
      <HoyInicio
        clienteId={CLIENTE}
        nutricion={apisDePrueba.nutricion}
        seguimiento={apisDePrueba.seguimiento}
        objetivoPasos={null}
      />,
    )

  it("lee solo la última cintura del día y cancela la petición al salir", async () => {
    const fuentes = apis(null)
    conCintura(fuentes.seguimiento)
    const cinturaDia = jest.fn().mockResolvedValue({ cinturaCm: 81.7 })
    Object.assign(fuentes.seguimiento, { cinturaDia })
    const vista = await pintar(fuentes)
    expect(await screen.findByText("81,7 cm")).toBeOnTheScreen()
    expect(fuentes.seguimiento.medidas).not.toHaveBeenCalled()
    const signal = cinturaDia.mock.calls[0]![2] as AbortSignal
    await vista.unmount()
    expect(signal.aborted).toBe(true)
  })

  it("se apunta en cm con coma decimal cuando está pautada a diario", async () => {
    const apisDePrueba = apis(dieta())
    conCintura(apisDePrueba.seguimiento)
    await pintar(apisDePrueba)
    await fireEvent.press(
      await screen.findByRole("button", { name: "Cintura: sin apuntar. Cambiar" }),
    )
    await fireEvent.changeText(screen.getByLabelText("Cintura (cm)"), "92,5")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(apisDePrueba.seguimiento.registrarMedida).toHaveBeenCalledWith(CLIENTE, {
        operacionId: expect.any(String),
        fecha: hoyAgenda(),
        pesoKg: null,
        cinturaCm: 92.5,
        grasaPct: null,
        alturaCm: null,
      }),
    )
    expect(await screen.findByRole("button", { name: "Cintura: 92,5 cm. Cambiar" })).toBeTruthy()
    expect(apisDePrueba.seguimiento.cambiarDia).not.toHaveBeenCalled()
  })

  it("muestra la cintura ya apuntada hoy", async () => {
    const apisDePrueba = apis(dieta())
    conCintura(apisDePrueba.seguimiento)
    apisDePrueba.seguimiento.medidas.mockResolvedValue({
      medidas: [
        {
          id: "40000000-0000-4000-8000-000000000001",
          fecha: hoyAgenda(),
          pesoKg: 80,
          cinturaCm: 90,
          grasaPct: null,
          alturaCm: null,
          creadoEn: "2026-09-24T07:00:00.000Z",
        },
      ],
      fechaNacimiento: null,
    })
    await pintar(apisDePrueba)
    await fireEvent.press(await screen.findByRole("button", { name: "Cintura: 90 cm. Cambiar" }))
    await fireEvent.press(screen.getByRole("button", { name: "Sumar 0,1 cm" }))
    await fireEvent.press(screen.getByRole("button", { name: "Restar 0,1 cm" }))
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    expect(apisDePrueba.seguimiento.registrarMedida).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Cintura (cm)")).toBeNull()
  })

  it.each([true, false])(
    "respeta el día semanal de la cintura (corresponde hoy: %s)",
    async (hoy) => {
      const apisDePrueba = apis(dieta())
      conCintura(apisDePrueba.seguimiento, "semanal", hoy ? diaSemana : (diaSemana % 7) + 1)
      await pintar(apisDePrueba)
      await waitFor(() => expect(apisDePrueba.seguimiento.configuracion).toHaveBeenCalled())
      if (hoy) expect(await screen.findByRole("button", { name: /^Cintura:/ })).toBeTruthy()
      else expect(screen.queryByRole("button", { name: /^Cintura:/ })).toBeNull()
    },
  )

  it("no la pide si el entrenador ocultó el indicador", async () => {
    const apisDePrueba = apis(dieta())
    conCintura(apisDePrueba.seguimiento, "diaria", null, ["peso", "pasos"])
    await pintar(apisDePrueba)
    await waitFor(() => expect(apisDePrueba.seguimiento.configuracion).toHaveBeenCalled())
    expect(screen.queryByRole("button", { name: /^Cintura:/ })).toBeNull()
  })

  it("un valor fuera de rango no se envía y conserva lo escrito", async () => {
    const apisDePrueba = apis(dieta())
    conCintura(apisDePrueba.seguimiento)
    await pintar(apisDePrueba)
    await fireEvent.press(await screen.findByRole("button", { name: /^Cintura:/ }))
    await fireEvent.changeText(screen.getByLabelText("Cintura (cm)"), "12")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    expect(screen.getByText("Escribe una cintura entre 30 y 300 cm.")).toBeTruthy()
    expect(screen.getByDisplayValue("12")).toBeTruthy()
    expect(apisDePrueba.seguimiento.registrarMedida).not.toHaveBeenCalled()
  })

  it("un fallo de red mantiene la edición y el reintento usa la misma operación", async () => {
    const apisDePrueba = apis(dieta())
    conCintura(apisDePrueba.seguimiento)
    apisDePrueba.seguimiento.registrarMedida.mockRejectedValueOnce(new Error("Sin red"))
    await pintar(apisDePrueba)
    await fireEvent.press(await screen.findByRole("button", { name: /^Cintura:/ }))
    await fireEvent.changeText(screen.getByLabelText("Cintura (cm)"), "92,5")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    expect(await screen.findByText(/No se pudo guardar/)).toBeTruthy()
    expect(screen.getByDisplayValue("92,5")).toBeTruthy()
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    expect(await screen.findByRole("button", { name: "Cintura: 92,5 cm. Cambiar" })).toBeTruthy()
    const [primera, segunda] = apisDePrueba.seguimiento.registrarMedida.mock.calls
    expect(segunda![1].operacionId).toBe(primera![1].operacionId)
  })

  it("pulsar Guardar varias veces durante una respuesta lenta registra una sola medida", async () => {
    const apisDePrueba = apis(dieta())
    conCintura(apisDePrueba.seguimiento)
    let terminar!: () => void
    const pendiente = new Promise<void>((resolve) => {
      terminar = resolve
    })
    const registrar = apisDePrueba.seguimiento.registrarMedida.getMockImplementation()!
    apisDePrueba.seguimiento.registrarMedida.mockImplementationOnce(async (...args) => {
      await pendiente
      return registrar(...args)
    })
    await pintar(apisDePrueba)
    await fireEvent.press(await screen.findByRole("button", { name: /^Cintura:/ }))
    await fireEvent.changeText(screen.getByLabelText("Cintura (cm)"), "91")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled()
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    expect(screen.getByLabelText("Cintura (cm)")).toBeDisabled()
    await act(async () => terminar())
    expect(await screen.findByRole("button", { name: "Cintura: 91 cm. Cambiar" })).toBeTruthy()
    expect(apisDePrueba.seguimiento.registrarMedida).toHaveBeenCalledTimes(1)
  })
})

it("al volver a enfocar recarga sin vaciar la tarjeta de Hoy (N-03)", async () => {
  const { nutricion, seguimiento } = apis(dieta())
  const vista = await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={7000}
    />,
  )
  expect(await screen.findByRole("button", { name: "Peso: sin apuntar. Cambiar" })).toBeTruthy()

  // La recarga tarda: mientras llega, lo ya mostrado no debe desaparecer ni parpadear.
  seguimiento.configuracion.mockImplementationOnce(() => new Promise(() => undefined))
  await vista.rerender(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={{ ...seguimiento }}
      objetivoPasos={7000}
    />,
  )
  expect(screen.getByRole("button", { name: "Peso: sin apuntar. Cambiar" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Pasos: sin apuntar. Cambiar" })).toBeTruthy()
})

it.each([new ErrorDeRed(), new ErrorDelServidor(503), new Error("Respuesta inválida")])(
  "conserva los suplementos de la copia en solo lectura ante %s (N-04)",
  async (fallo) => {
    const { nutricion, seguimiento } = apis(dieta([{ nombre: "Vitamina D", dosis: "1 cápsula" }]))
    const vigente = await nutricion.vigente()
    jest.mocked(leerCopia).mockResolvedValue({ ...vigente, actualizadaEn: "2026-10-28T08:00:00Z" })
    nutricion.vigente.mockRejectedValue(fallo)

    await render(
      <HoyInicio
        clienteId={CLIENTE}
        nutricion={nutricion}
        seguimiento={seguimiento}
        objetivoPasos={null}
      />,
    )
    const suplemento = await screen.findByRole("checkbox", { name: "Vitamina D" })
    expect(suplemento).toBeDisabled()
    expect(screen.getByText("1 cápsula")).toBeTruthy()
    expect(screen.getByText("Suplementos de la copia guardada · solo lectura.")).toBeTruthy()
    await fireEvent.press(suplemento)
    expect(seguimiento.cambiarDia).not.toHaveBeenCalled()
    expect(leerCopia).toHaveBeenCalledWith(expect.anything(), CLIENTE)
  },
)

it.each([
  new ErrorDeSesion(),
  new ErrorDePermiso(),
  new ErrorDelServidor(409),
  new ErrorDelServidor(404),
])("no consulta la copia cuando falla la autorización con %s (N-04)", async (fallo) => {
  const { nutricion, seguimiento } = apis(null)
  nutricion.vigente.mockRejectedValue(fallo)
  await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await screen.findByRole("button", { name: "Peso: sin apuntar. Cambiar" })
  expect(leerCopia).not.toHaveBeenCalled()
  expect(screen.queryByRole("checkbox")).toBeNull()
})

it("recupera la edición de suplementos al volver a cargar desde el servidor (N-04)", async () => {
  const { nutricion, seguimiento } = apis(dieta([{ nombre: "Vitamina D", dosis: null }]))
  const vigente = await nutricion.vigente()
  jest.mocked(leerCopia).mockResolvedValue({ ...vigente, actualizadaEn: "2026-10-28T08:00:00Z" })
  nutricion.vigente.mockRejectedValueOnce(new ErrorDeRed())
  const vista = await render(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={nutricion}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  expect(await screen.findByRole("checkbox", { name: "Vitamina D" })).toBeDisabled()
  await vista.rerender(
    <HoyInicio
      clienteId={CLIENTE}
      nutricion={{ ...nutricion }}
      seguimiento={seguimiento}
      objetivoPasos={null}
    />,
  )
  await waitFor(() => expect(screen.getByRole("checkbox", { name: "Vitamina D" })).toBeEnabled())
  expect(screen.queryByText("Suplementos de la copia guardada · solo lectura.")).toBeNull()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Vitamina D" }))
  expect(seguimiento.cambiarDia).toHaveBeenCalledTimes(1)
})

describe("sueño en horas y minutos", () => {
  it("lee dos campos de cifras, sin dos puntos ni coma", () => {
    expect(leerHorasYMinutos("7", "40")).toEqual({ suenoMin: 460 })
    expect(leerHorasYMinutos("8", "")).toEqual({ suenoMin: 480 })
    expect(leerHorasYMinutos("", "45")).toEqual({ suenoMin: 45 })
    expect(leerHorasYMinutos("24", "0")).toEqual({ suenoMin: 1440 })
    expect(leerHorasYMinutos("", "")).toEqual({ suenoMin: null })
    for (const [horas, minutos] of [
      ["7", "60"],
      ["25", "0"],
      ["24", "1"],
      ["7:4", "0"],
      ["7,5", ""],
      ["abc", ""],
      ["123", ""],
    ] as const)
      expect(typeof leerHorasYMinutos(horas, minutos)).toBe("string")
  })

  it("el diálogo pide horas y minutos con teclado numérico y guarda los minutos totales", async () => {
    const { nutricion, seguimiento } = apis(dieta())
    await render(
      <HoyInicio
        clienteId={CLIENTE}
        nutricion={nutricion}
        seguimiento={seguimiento}
        objetivoPasos={null}
      />,
    )
    await fireEvent.press(
      await screen.findByRole("button", { name: "Sueño: sin apuntar. Cambiar" }),
    )
    expect(screen.getByLabelText("Horas")).toHaveProp("keyboardType", "number-pad")
    expect(screen.getByLabelText("Minutos")).toHaveProp("keyboardType", "number-pad")
    expect(screen.getByText(/Por ejemplo, 7 horas y 40 minutos/)).toBeTruthy()
    await fireEvent.changeText(screen.getByLabelText("Horas"), "7")
    await fireEvent.changeText(screen.getByLabelText("Minutos"), "60")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    expect(
      await screen.findByText(/Escribe las horas \(0 a 24\) y los minutos \(0 a 59\)/),
    ).toBeTruthy()
    expect(seguimiento.cambiarDia).not.toHaveBeenCalled()
    await fireEvent.changeText(screen.getByLabelText("Minutos"), "40")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(seguimiento.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), { suenoMin: 460 }),
    )
    expect(await screen.findByRole("button", { name: "Sueño: 7 h 40. Cambiar" })).toBeTruthy()
  })

  it("al corregir un sueño guardado abre las horas y los minutos por separado", async () => {
    const { nutricion, seguimiento } = apis(dieta(), {
      fecha: hoyAgenda(),
      pesoKg: null,
      pasos: null,
      suenoMin: 425,
      creatina: null,
      suplementos: [],
    })
    await render(
      <HoyInicio
        clienteId={CLIENTE}
        nutricion={nutricion}
        seguimiento={seguimiento}
        objetivoPasos={null}
      />,
    )
    await fireEvent.press(await screen.findByRole("button", { name: "Sueño: 7 h 05. Cambiar" }))
    expect(screen.getByLabelText("Horas")).toHaveProp("value", "7")
    expect(screen.getByLabelText("Minutos")).toHaveProp("value", "5")
  })
})

describe("recuperación del registro diario", () => {
  const fuentes = () => ({
    ...apis(dieta([{ nombre: "Hierro", dosis: "" }]), {
      fecha: hoyAgenda(),
      pesoKg: 76.3,
      pasos: 230,
      suenoMin: null,
      creatina: null,
      suplementos: [],
    }),
    objetivoPasos: null,
    clienteId: CLIENTE,
  })
  it("permite volver a cargar sin salir y respeta lo ya visible si solo falta red", async () => {
    const props = fuentes()
    const vista = await render(<HoyInicio {...props} />)
    await screen.findByText("76,3 kg")
    props.seguimiento.dias.mockRejectedValueOnce(new ErrorDeRed())
    await vista.rerender(<HoyInicio {...props} seguimiento={{ ...props.seguimiento }} />)
    const boton = await screen.findByRole("button", { name: "Reintentar" })
    expect(screen.getByText("76,3 kg")).toBeTruthy()
    await fireEvent.press(boton)
    await waitFor(() => expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull())
    expect(props.seguimiento.dias).toHaveBeenCalledTimes(3)
    expect(screen.getByText("76,3 kg")).toBeTruthy()
  })
  it.each([new ErrorDePermiso(), new ErrorDeSesion()])(
    "retira también la edición en curso si se pierde el acceso al actualizar (%s)",
    async (fallo) => {
      const props = fuentes()
      const vista = await render(<HoyInicio {...props} />)
      await fireEvent.press(await screen.findByRole("button", { name: /Peso: 76/ }))
      await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "81")
      props.seguimiento.configuracion.mockRejectedValueOnce(fallo)
      await vista.rerender(<HoyInicio {...props} seguimiento={{ ...props.seguimiento }} />)
      await screen.findByText(/permiso para acceder|sesión ha caducado/)
      expect(screen.queryByDisplayValue("81")).toBeNull()
      expect(screen.queryByText("76,3 kg")).toBeNull()
      expect(screen.queryByText("Hierro")).toBeNull()
      expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
    },
  )
  it("un guardado que llega después de perder el permiso no vuelve a mostrar los datos", async () => {
    const props = fuentes()
    const vista = await render(<HoyInicio {...props} />)
    let terminar!: () => void
    const lento = new Promise<void>((listo) => {
      terminar = listo
    })
    const anterior = props.seguimiento.cambiarDia.getMockImplementation()!
    props.seguimiento.cambiarDia.mockImplementationOnce(async (...args) => {
      await lento
      return anterior(...args)
    })
    await fireEvent.press(await screen.findByRole("button", { name: /Peso: 76/ }))
    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "81")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    props.seguimiento.dias.mockRejectedValueOnce(new ErrorDePermiso())
    await vista.rerender(<HoyInicio {...props} seguimiento={{ ...props.seguimiento }} />)
    await screen.findByText(/permiso para acceder/)
    await act(async () => terminar())
    expect(screen.queryByText("81,0 kg")).toBeNull()
    expect(screen.queryByText("76,3 kg")).toBeNull()
    expect(screen.queryByText("Hierro")).toBeNull()
    expect(screen.queryByDisplayValue("81")).toBeNull()
  })
  it("un rechazo al guardar cierra la edición y oculta los demás indicadores", async () => {
    const props = fuentes()
    await render(<HoyInicio {...props} />)
    props.seguimiento.cambiarDia.mockRejectedValueOnce(new ErrorDePermiso())
    await fireEvent.press(await screen.findByRole("button", { name: /Peso: 76/ }))
    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "81")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    await screen.findByText(/permiso para acceder/)
    expect(screen.queryByText("76,3 kg")).toBeNull()
    expect(screen.queryByText("Hierro")).toBeNull()
    expect(screen.queryByDisplayValue("81")).toBeNull()
  })
})

describe("edición rápida desde Inicio", () => {
  async function abrir(nombre: RegExp, datos: Partial<DiaDeSeguimiento> = {}) {
    const fuentes = apis(null, {
      fecha: hoyAgenda(),
      pesoKg: null,
      pasos: null,
      suenoMin: null,
      creatina: null,
      suplementos: [],
      ...datos,
    })
    await render(<HoyInicio {...fuentes} clienteId={CLIENTE} objetivoPasos={null} />)
    await fireEvent.press(await screen.findByRole("button", { name: nombre }))
    return fuentes.seguimiento
  }
  const pulsar = (name: string) => fireEvent.press(screen.getByRole("button", { name }))

  it.each(["12.500", "12 500", "12\u202f500", "12500"])(
    "acepta %s pasos y termina con Intro",
    async (valor) => {
      const api = await abrir(/^Pasos:/)
      const campo = screen.getByLabelText("Pasos")
      await fireEvent.changeText(campo, valor)
      await fireEvent(campo, "submitEditing")
      expect(api.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), { pasos: 12500 })
      expect(await screen.findByText("12.500")).toBeTruthy()
    },
  )
  it.each(["8.5", "8..500", ".", "12.34.5", "1,5", "10 00", "100.001"])(
    "evita convertir %s en una cantidad distinta",
    async (valor) => {
      const api = await abrir(/^Pasos:/, { pasos: 1234 })
      await fireEvent.changeText(screen.getByLabelText("Pasos"), valor)
      await pulsar("Guardar")
      expect(screen.getByText(/Escribe los pasos/)).toBeTruthy()
      expect(api.cambiarDia).not.toHaveBeenCalled()
      await fireEvent.changeText(screen.getByLabelText("Pasos"), "1500")
      expect(screen.queryByText(/Escribe los pasos/)).toBeNull()
      await pulsar("Cancelar")
      expect(screen.queryByText(/Escribe los pasos/)).toBeNull()
    },
  )
  it("dejar en blanco un peso nuevo no crea un día", async () => {
    const api = await abrir(/^Peso:/)
    await pulsar("Guardar")
    expect(api.cambiarDia).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Peso (kg)")).toBeTruthy()
    await pulsar("Cancelar")
    expect(screen.queryByRole("alert")).toBeNull()
  })
  it("al vaciar un valor guardado se puede cancelar o confirmar el borrado solo de ese dato", async () => {
    const api = await abrir(/^Peso:/, { pesoKg: 76.3, pasos: 2400 })
    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "")
    await pulsar("Guardar")
    expect(api.cambiarDia).not.toHaveBeenCalled()
    expect(screen.getByText(/Vas a borrar 76,3 kg/)).toBeTruthy()
    await pulsar("Seguir editando")
    expect(screen.getByDisplayValue("76,3")).toBeTruthy()
    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "")
    await pulsar("Guardar")
    await pulsar("Borrar")
    expect(api.cambiarDia).toHaveBeenCalledTimes(1)
    expect(api.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), { pesoKg: null })
    expect(await screen.findByText("2.400")).toBeTruthy()
  })
  it("permite ajustar una décima y conserva el progreso confirmado", async () => {
    const api = await abrir(/^Peso:/, { pesoKg: 76.3 })
    await pulsar("Sumar 0,1 kg")
    expect(screen.getByDisplayValue("76,4")).toBeTruthy()
    await pulsar("Restar 0,1 kg")
    await pulsar("Guardar")
    expect(api.cambiarDia).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole("button", { name: /^Peso:/ }))
    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "76.8")
    await pulsar("Sumar 0,1 kg")
    await pulsar("Guardar")
    expect(api.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), { pesoKg: 76.9 })
    expect(await screen.findByText("76,9 kg")).toBeTruthy()
  })
  it("pasa de horas a minutos, ajusta en cuartos de hora y termina con Intro", async () => {
    const api = await abrir(/^Sueño:/)
    const horas = screen.getByLabelText("Horas")
    expect(horas).toHaveProp("returnKeyType", "next")
    await fireEvent.changeText(horas, "7")
    await fireEvent(horas, "submitEditing")
    expect(api.cambiarDia).not.toHaveBeenCalled()
    const minutos = screen.getByLabelText("Minutos")
    await fireEvent.changeText(minutos, "50")
    await pulsar("Sumar 15 min")
    expect(horas).toHaveProp("value", "8")
    expect(minutos).toHaveProp("value", "5")
    await fireEvent(minutos, "submitEditing")
    expect(api.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), { suenoMin: 485 })
    expect(await screen.findByText("8 h 05")).toBeTruthy()
  })
  it("no rebasa el límite al intentar ajustar", async () => {
    const api = await abrir(/^Pasos:/, { pasos: 99950 })
    expect(screen.getByRole("button", { name: "Sumar 100 pasos" })).toBeDisabled()
    await pulsar("Restar 100 pasos")
    await pulsar("Guardar")
    expect(api.cambiarDia).toHaveBeenCalledWith(CLIENTE, hoyAgenda(), { pasos: 99850 })
  })
})

describe("apuntar un día anterior", () => {
  const montar = async () => {
    const { nutricion, seguimiento } = apis(null)
    await render(
      <HoyInicio
        clienteId={CLIENTE}
        nutricion={nutricion}
        seguimiento={seguimiento}
        objetivoPasos={null}
      />,
    )
    await screen.findByRole("button", { name: /^Peso:/ })
    return seguimiento
  }
  const ayer = sumarDias(hoyAgenda(), -1)

  it("guarda el peso de ayer en ayer, lo dice en el panel y permite volver a hoy", async () => {
    const seguimiento = await montar()
    await fireEvent.press(screen.getByRole("button", { name: "Apuntar un día anterior" }))
    expect(
      await screen.findByRole("header", { name: `Registro del ${fechaLegible(ayer)}` }),
    ).toBeOnTheScreen()
    await fireEvent.press(await screen.findByRole("button", { name: /^Peso:/ }))
    expect(screen.getByText(`Peso en ayunas · ${fechaLegible(ayer)}`)).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "80")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(seguimiento.cambiarDia).toHaveBeenCalledWith(CLIENTE, ayer, { pesoKg: 80 }),
    )
    await fireEvent.press(screen.getByRole("button", { name: "Volver a hoy" }))
    expect(await screen.findByRole("header", { name: "Registro diario" })).toBeOnTheScreen()
  })

  it("no retrocede más de siete días", async () => {
    const seguimiento = await montar()
    await fireEvent.press(screen.getByRole("button", { name: "Apuntar un día anterior" }))
    for (let n = 1; n < 7; n++)
      await fireEvent.press(screen.getByRole("button", { name: "Día anterior" }))
    const limite = sumarDias(hoyAgenda(), -7)
    await waitFor(() =>
      expect(seguimiento.dias).toHaveBeenLastCalledWith(CLIENTE, limite, limite, expect.anything()),
    )
    expect(screen.queryByRole("button", { name: "Día anterior" })).toBeNull()
  })
})
