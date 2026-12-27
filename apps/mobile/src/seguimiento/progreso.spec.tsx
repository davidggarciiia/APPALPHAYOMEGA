import { fireEvent, render, screen } from "@testing-library/react-native"
import { CONFIGURACION_SEGUIMIENTO_INICIAL, type DiaDeSeguimiento } from "@alpha-omega/shared"

import type { ApiEntrenamiento } from "../entrenamiento/api"
import { hoyAgenda } from "../entrenamiento/fechas"
import type { ApiSeguimiento } from "./api"
import { ProgresoCliente } from "./progreso"

jest.mock("expo-router", () => {
  const React = jest.requireActual<typeof import("react")>("react")
  return { useFocusEffect: (efecto: () => void) => React.useEffect(efecto, [efecto]) }
})
jest.mock("expo-crypto", () => ({ randomUUID: () => "10000000-0000-4000-8000-000000000001" }))

const entrenamiento = {
  plan: async () => ({ plan: null }),
  semana: async () => ({ sesiones: [], total: 0 }),
} as unknown as ApiEntrenamiento

function api(dias: DiaDeSeguimiento[] = []): ApiSeguimiento {
  return {
    configuracion: async () => ({ ...CONFIGURACION_SEGUIMIENTO_INICIAL, indicadores: ["peso"] }),
    dias: async () => ({ dias }),
    medidas: async () => ({ medidas: [], fechaNacimiento: null }),
    pruebas: async () => ({ pruebas: [] }),
    fuerza: async () => ({ ejercicios: [] }),
  } as unknown as ApiSeguimiento
}

const progreso = (seguimiento: ApiSeguimiento) => (
  <ProgresoCliente clienteId="cliente" seguimiento={seguimiento} entrenamiento={entrenamiento} />
)

it("el entrenador abre ejercicios con historial aunque Fuerza no esté activo y no duplica ese indicador", async () => {
  const seguimiento = api()
  seguimiento.fuerza = async () => ({
    ejercicios: [
      {
        ejercicioId: "press",
        nombre: "Press inclinado",
        puntos: [{ fecha: "2026-10-26", pesoKg: 60, repeticiones: 10, estimado: 80 }],
      },
    ],
  })
  const abrir = jest.fn()
  await render(
    <ProgresoCliente
      clienteId="cliente"
      seguimiento={seguimiento}
      entrenamiento={entrenamiento}
      modo="entrenador"
      abrirEjercicio={abrir}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: /^Press inclinado/ }))
  expect(abrir).toHaveBeenCalledWith("press")
  expect(screen.getByRole("tab", { name: "Peso" })).toBeOnTheScreen()
  expect(screen.queryByRole("tab", { name: "Fuerza" })).toBeNull()
})

it("muestra un esqueleto accesible mientras espera el seguimiento", async () => {
  const seguimiento = api()
  seguimiento.configuracion = () => new Promise(() => {})
  await render(progreso(seguimiento))
  expect(screen.getByRole("progressbar", { name: "Cargando progreso" })).toBeTruthy()
  expect(
    screen.getAllByTestId("esqueleto", { includeHiddenElements: true }).length,
  ).toBeGreaterThan(2)
  expect(screen.queryByText("Cargando tu progreso…")).toBeNull()
})

it("un único peso muestra la cifra y permite añadir una medida sin dibujar una gráfica", async () => {
  await render(
    progreso(
      api([
        {
          fecha: hoyAgenda(),
          pesoKg: 80.2,
          pasos: null,
          suenoMin: null,
          creatina: null,
          suplementos: [],
        },
      ]),
    ),
  )
  expect(await screen.findByText("80,2 kg")).toBeTruthy()
  expect(screen.queryByRole("image")).toBeNull()
  expect(screen.getByRole("button", { name: "Añadir medida" })).toBeTruthy()
})

it("sin registros conserva la cifra vacía y el acceso a añadir medidas", async () => {
  await render(progreso(api()))
  expect(await screen.findByText("— kg")).toBeTruthy()
  expect(screen.queryByRole("image")).toBeNull()
  expect(screen.getByRole("button", { name: "Añadir medida" })).toBeTruthy()
})

it("reintenta una carga fallida y sustituye el error por los indicadores", async () => {
  const seguimiento = api()
  seguimiento.dias = jest
    .fn()
    .mockRejectedValueOnce(new Error("sin red"))
    .mockResolvedValue({ dias: [] })
  await render(progreso(seguimiento))
  expect(await screen.findByText("No se pudo cargar tu progreso. Revisa la conexión.")).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
  expect(await screen.findByRole("tab", { name: "Peso" })).toBeTruthy()
  expect(screen.queryByText("No se pudo cargar tu progreso. Revisa la conexión.")).toBeNull()
})

it("el indicador diario muestra su tendencia con los registros disponibles", async () => {
  const seguimiento = api([
    {
      fecha: "2026-10-01",
      pesoKg: null,
      pasos: 6000,
      suenoMin: 420,
      creatina: null,
      suplementos: [],
    },
    {
      fecha: "2026-10-02",
      pesoKg: null,
      pasos: 7000,
      suenoMin: 480,
      creatina: null,
      suplementos: [],
    },
  ])
  seguimiento.configuracion = async () => ({
    ...CONFIGURACION_SEGUIMIENTO_INICIAL,
    indicadores: ["pasos", "sueno"],
  })
  await render(progreso(seguimiento))
  expect(
    await screen.findByRole("image", { name: "Pasos por día. Último registro: 7.000 pasos." }),
  ).toBeTruthy()
  await fireEvent.press(screen.getByRole("tab", { name: "Sueño" }))
  expect(
    screen.getByRole("image", { name: "Sueño por día. Último registro: 8 h 00." }),
  ).toBeTruthy()
})

it("consulta solo fuerza al abrir Ejercicios, busca sin tildes y conserva la identidad de una variante", async () => {
  const seguimiento = api()
  const abrir = jest.fn()
  const configuracion = jest.spyOn(seguimiento, "configuracion")
  const dias = jest.spyOn(seguimiento, "dias")
  const medidas = jest.spyOn(seguimiento, "medidas")
  const pruebas = jest.spyOn(seguimiento, "pruebas")
  const fuerza = jest.spyOn(seguimiento, "fuerza").mockResolvedValue({
    ejercicios: Array.from({ length: 18 }, (_, i) => ({
      ejercicioId: "e" + i,
      nombre: i === 17 ? "Jalón al pecho en polea" : "Ejercicio " + String(i + 1).padStart(2, "0"),
      puntos: [{ fecha: "2026-10-26", pesoKg: 50, repeticiones: 8, estimado: 63 }],
    })),
  })
  await render(
    <ProgresoCliente
      modo="entrenador"
      apartado="ejercicios"
      clienteId="cliente"
      abrirEjercicio={abrir}
      seguimiento={seguimiento}
      entrenamiento={entrenamiento}
    />,
  )
  await screen.findByText("Ejercicio 01")
  expect(fuerza).toHaveBeenCalledTimes(1)
  for (const consulta of [configuracion, dias, medidas, pruebas])
    expect(consulta).not.toHaveBeenCalled()
  expect(screen.queryByText(/Ver más ejercicios/)).toBeNull()
  expect(screen.getByText("18 ejercicios")).toBeOnTheScreen()
  const busqueda = screen.getByLabelText("Buscar ejercicio")
  await fireEvent.changeText(busqueda, "inexistente")
  expect(await screen.findByText("No hay ejercicios con ese nombre.")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Borrar búsqueda" }))
  expect(screen.getByText("Ejercicio 01")).toBeOnTheScreen()
  await fireEvent.changeText(busqueda, "PECHO JALON")
  expect(screen.queryByRole("button", { name: /Ejercicio 01/ })).toBeNull()
  await fireEvent(busqueda, "submitEditing")
  expect(screen.getByText("1 ejercicio")).toBeOnTheScreen()
  expect(screen.queryByText("Ejercicio 01")).toBeNull()
  await fireEvent.press(screen.getByText("Jalón al pecho en polea"))
  expect(abrir).toHaveBeenCalledWith("e17")
  expect(fuerza).toHaveBeenCalledTimes(1)
})

it("el seguimiento permite ver indicadores sin abrir el editor ni cargar de nuevo el historial de fuerza", async () => {
  const seguimiento = api()
  const fuerza = jest.spyOn(seguimiento, "fuerza")
  await render(
    <ProgresoCliente
      modo="entrenador"
      apartado="registro"
      clienteId="cliente"
      abrirEjercicio={jest.fn()}
      seguimiento={seguimiento}
      entrenamiento={entrenamiento}
    />,
  )
  const ajustes = await screen.findByRole("button", { name: "Configurar seguimiento" })
  expect(screen.queryByText("Guardar seguimiento")).toBeNull()
  expect(fuerza).not.toHaveBeenCalled()
  await fireEvent.press(ajustes)
  expect(screen.getByText("Guardar seguimiento")).toBeOnTheScreen()
})

it("consulta 1.388 variantes sin montar todas, presenta RIR 0 y 5+ y entra en la última", async () => {
  const seguimiento = api()
  const abrir = jest.fn()
  const fuerza = jest.spyOn(seguimiento, "fuerza").mockResolvedValue({
    ejercicios: Array.from({ length: 1388 }, (_, i) => ({
      ejercicioId: "v" + i,
      nombre: i === 1387 ? "Zancada única posterior" : "Ejercicio " + String(i).padStart(4, "0"),
      puntos: [
        { fecha: "2026-10-25", pesoKg: 45, repeticiones: 8, estimado: 57, rir: i === 0 ? 0 : 5 },
      ],
    })),
  })
  await render(
    <ProgresoCliente
      modo="entrenador"
      apartado="ejercicios"
      clienteId="cliente"
      abrirEjercicio={abrir}
      seguimiento={seguimiento}
      entrenamiento={entrenamiento}
    />,
  )
  await screen.findByText("Ejercicio 0000")
  expect(screen.getByText(/RIR 0/)).toBeOnTheScreen()
  expect(screen.getAllByRole("button", { name: /Ejercicio \d/ }).length).toBeLessThan(42)
  expect(screen.queryByText("Zancada única posterior")).toBeNull()
  const buscar = screen.getByLabelText("Buscar ejercicio")
  await fireEvent.changeText(buscar, "unica zancada")
  await screen.findByText("Zancada única posterior")
  expect(screen.getByText("45 × 8 · RIR 5+")).toBeOnTheScreen()
  const unica = screen.getByRole("button", { name: /Zancada única posterior.*RIR 5 o más/ })
  await fireEvent.press(unica)
  expect(abrir).toHaveBeenCalledWith("v1387")
  await fireEvent(buscar, "keyPress", { nativeEvent: { key: "Escape" } })
  expect(screen.getByText("Ejercicio 0000")).toBeOnTheScreen()
  expect(fuerza).toHaveBeenCalledTimes(1)
})
it("al salir o cambiar de deportista cancela incluso una petición que sigue en espera", async () => {
  const seguimiento = api(),
    abrir = jest.fn()
  const fuerza = jest.spyOn(seguimiento, "fuerza").mockImplementation(() => new Promise(() => {}))
  const vista = (id: string) => (
    <ProgresoCliente
      modo="entrenador"
      apartado="ejercicios"
      clienteId={id}
      abrirEjercicio={abrir}
      seguimiento={seguimiento}
      entrenamiento={entrenamiento}
    />
  )
  await render(vista("cliente"))
  const anterior = fuerza.mock.calls[0]?.[1]
  expect(anterior?.aborted).toBe(false)
  await screen.rerender(vista("otro"))
  expect(anterior?.aborted).toBe(true)
  const actual = fuerza.mock.calls[1]?.[1]
  expect(actual?.aborted).toBe(false)
  await screen.unmount()
  expect(actual?.aborted).toBe(true)
})
