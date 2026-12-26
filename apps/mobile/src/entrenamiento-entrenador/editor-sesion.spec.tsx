import { useState } from "react"
import { fireEvent, render, screen, within } from "@testing-library/react-native"
import { SeriePrescritaDistanciaSchema, SesionEnRutinaSchema } from "@alpha-omega/shared"
import {
  agregarEjercicio,
  convertirSerie,
  convertirSesion,
  desdeSesion,
  nuevaSesion,
  type SesionConDistancia,
  type SesionEditable,
} from "./editor-modelo"
import { EditorSesion } from "./editor-sesion"

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 18, left: 0 }),
}))

jest.mock("expo-crypto", () => ({
  randomUUID: jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID,
}))

it("permite configurar RIR y carga de un ejercicio desde el editor de sesión", async () => {
  const inicial = agregarEjercicio(nuevaSesion(), {
    id: "10000000-0000-4000-8000-000000000000",
    nombre: "Plancha",
  })
  inicial.nombre = "Core"
  inicial.ejercicios[0]!.series[0]!.objetivo = "30"
  let actual = inicial
  function Formulario(): React.JSX.Element {
    const [sesion, cambiar] = useState(inicial)
    actual = sesion
    return <EditorSesion valor={sesion} cambiar={cambiar} />
  }
  await render(<Formulario />)
  await fireEvent.press(screen.getByRole("button", { name: /^Editar 1\. / }))
  await fireEvent.press(screen.getByRole("button", { name: "RIR al finalizar Plancha" }))
  await fireEvent.press(screen.getByRole("button", { name: "Plancha sin carga externa" }))
  const ejercicio = convertirSesion(actual).ejercicios[0]!
  expect(ejercicio.modoRir).toBe("alFinalizarEjercicio")
  expect(ejercicio.tipoCarga).toBe("sinCarga")
  expect(screen.queryByLabelText(/Peso kg — Plancha/)).toBeNull()
})

describe("Distancia en metros (D01)", () => {
  const GRANJERO = "10000000-0000-4000-8000-000000000001"
  const SERIE = "40000000-0000-4000-8000-000000000001"
  // Datos sintéticos: un transporte con carga guardado en metros.
  const guardada: SesionConDistancia = {
    id: "20000000-0000-4000-8000-000000000001",
    nombre: "Fuerza",
    diaSemana: 1,
    ejercicios: [
      {
        id: "30000000-0000-4000-8000-000000000001",
        ejercicioId: GRANJERO,
        indicaciones: null,
        tipoCarga: "conCargaExterna",
        series: [
          SeriePrescritaDistanciaSchema.parse({
            id: SERIE,
            tipoMedicion: "distancia",
            pesoKg: 32,
            metros: 20,
          }),
        ],
      },
    ],
  }

  async function editar(inicial: SesionEditable): Promise<() => SesionEditable> {
    let actual = inicial
    function Formulario(): React.JSX.Element {
      const [sesion, cambiar] = useState(inicial)
      actual = sesion
      return <EditorSesion valor={sesion} cambiar={cambiar} mostrarDia={false} />
    }
    await render(<Formulario />)
    await fireEvent.press(screen.getByRole("button", { name: /^Editar 1\. / }))
    return () => actual
  }

  it("una serie en metros se muestra y se edita en metros, con su carga e id", async () => {
    const actual = await editar(desdeSesion(guardada, { [GRANJERO]: "Paseo del granjero" }))
    expect(screen.getByRole("button", { name: /^Unidad de .+, m$/ })).toBeOnTheScreen()
    expect(screen.getByLabelText("Metros — Paseo del granjero, serie 1")).toHaveProp("value", "20")
    expect(screen.getByLabelText("Peso kg — Paseo del granjero, serie 1 (opcional)")).toHaveProp(
      "value",
      "32",
    )
    expect(screen.queryByLabelText(/^(Repeticiones|Segundos) — /)).toBeNull()

    await fireEvent.changeText(screen.getByLabelText("Metros — Paseo del granjero, serie 1"), "25")
    const ejercicio = actual().ejercicios[0]!
    expect(
      SeriePrescritaDistanciaSchema.parse(convertirSerie(ejercicio.series[0]!, ejercicio)),
    ).toEqual({ id: SERIE, tipoMedicion: "distancia", pesoKg: 32, metros: 25 })
  })

  it("al pautar se ofrecen metros, sin arrastrar las repeticiones escritas", async () => {
    const inicial = agregarEjercicio(nuevaSesion(), { id: GRANJERO, nombre: "Paseo del granjero" })
    inicial.nombre = "Fuerza"
    inicial.ejercicios[0]!.series[0]!.objetivo = "12"
    const actual = await editar(inicial)
    await fireEvent.press(screen.getByRole("button", { name: /^Unidad de .+, rep$/ }))
    expect(screen.getByRole("button", { name: "Repeticiones" })).toBeSelected()
    await fireEvent.press(screen.getByRole("button", { name: "Metros" }))
    expect(screen.getByRole("button", { name: /^Unidad de .+, m$/ })).toBeOnTheScreen()
    // Las 12 repeticiones no pasan a 12 m: el campo queda vacío.
    const metros = screen.getByLabelText("Metros — Paseo del granjero, serie 1")
    expect(metros).toHaveProp("value", "")
    await fireEvent.changeText(metros, "20")
    await fireEvent.changeText(
      screen.getByLabelText("Peso kg — Paseo del granjero, serie 1 (opcional)"),
      "32",
    )
    // Publicar: la sesión cumple el contrato público con los metros y la carga.
    const publicada = SesionEnRutinaSchema.parse(convertirSesion(actual()))
    expect(publicada.ejercicios[0]).toMatchObject({
      tipoCarga: "conCargaExterna",
      series: [
        {
          id: inicial.ejercicios[0]!.series[0]!.id,
          tipoMedicion: "distancia",
          pesoKg: 32,
          metros: 20,
        },
      ],
    })
  })

  it("cada campo nombra su unidad y las tres se ofrecen en cada serie", async () => {
    await editar(agregarEjercicio(nuevaSesion(), { id: GRANJERO, nombre: "Plancha" }))
    expect(screen.getByLabelText("Repeticiones — Plancha, serie 1")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: /^Unidad de .+, rep$/ }))
    await fireEvent.press(screen.getByRole("button", { name: "Segundos" }))
    expect(screen.getByLabelText("Segundos — Plancha, serie 1")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: /^Unidad de .+, s$/ }))
    expect(screen.getByRole("button", { name: "Segundos" })).toBeSelected()
    expect(
      screen.getAllByRole("button", { name: /^(Repeticiones|Segundos|Metros)$/ }),
    ).toHaveLength(3)
    await fireEvent.press(screen.getByRole("button", { name: "Añadir serie a Plancha" }))
    expect(screen.getByLabelText("Segundos — Plancha, serie 2")).toHaveDisplayValue("")
    await fireEvent.press(screen.getByRole("button", { name: /^Unidad de .+serie 2, s$/ }))
    expect(
      screen.getAllByRole("button", { name: /^(Repeticiones|Segundos|Metros)$/ }),
    ).toHaveLength(6)
  })

  it("pasar una serie en metros a otra unidad conserva id y carga sin arrastrar la cantidad", async () => {
    const actual = await editar(desdeSesion(guardada, { [GRANJERO]: "Paseo del granjero" }))
    await fireEvent.press(screen.getByRole("button", { name: /^Unidad de .+, m$/ }))
    await fireEvent.press(screen.getByRole("button", { name: "Repeticiones" }))
    expect(actual().ejercicios[0]!.series[0]).toEqual({
      id: SERIE,
      tipoMedicion: "repeticiones",
      peso: "32",
      objetivo: "",
    })
    expect(screen.getByLabelText("Repeticiones — Paseo del granjero, serie 1")).toHaveProp(
      "value",
      "",
    )
  })
})

it("copia una serie sin compartir el id y mantiene separados objetivo, RIR y respuesta", async () => {
  const inicio = agregarEjercicio(nuevaSesion(), {
    id: "10000000-0000-4000-8000-000000000001",
    nombre: "Press",
    grupoPrincipal: "pecho",
  })
  inicio.nombre = "Superior"
  let actual = inicio
  function Formulario(): React.JSX.Element {
    const [dato, cambiar] = useState(inicio)
    actual = dato
    return <EditorSesion valor={dato} cambiar={cambiar} />
  }
  await render(<Formulario />)
  await fireEvent.press(screen.getByRole("button", { name: /^Editar 1\. Press/ }))
  await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
  const hoja = within(screen.getByTestId("hoja-modal"))
  expect(hoja.getByText("Falta el objetivo · serie 1")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "RIR cada serie Press" })).toBeSelected()
  await fireEvent.changeText(screen.getByLabelText("Repeticiones — Press, serie 1"), "8")
  const campo = screen.getByLabelText("Peso kg — Press, serie 1 (opcional)")
  await fireEvent.changeText(campo, "47,,5")
  expect(hoja.getByText("Revisa los kilos · serie 1")).toBeOnTheScreen()
  await fireEvent.changeText(campo, "47,5")
  await fireEvent.press(screen.getByRole("button", { name: "Copiar última serie de Press" }))
  expect(screen.getByLabelText("Peso kg — Press, serie 2 (opcional)")).toHaveDisplayValue("47,5")
  await fireEvent.changeText(screen.getByLabelText("Repeticiones — Press, serie 2"), "9")
  await fireEvent.press(screen.getByRole("radio", { name: "RIR 0" }))
  expect(screen.getByRole("radio", { name: "RIR 0" })).toBeChecked()
  await fireEvent.press(screen.getByRole("button", { name: "Press sin carga externa" }))
  expect(convertirSesion(actual).ejercicios[0]?.series[0]?.pesoKg).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Press con carga externa" }))
  await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
  const ejercicio = convertirSesion(actual).ejercicios[0]!
  expect(ejercicio).not.toHaveProperty("grupoPrincipal")
  expect(ejercicio.rir).toEqual({ min: 0, max: 0 })
  expect(ejercicio.modoRir).toBe("cadaSerie")
  expect(ejercicio.series[0]!.id).not.toBe(ejercicio.series[1]!.id)
  expect(ejercicio.series[0]).toMatchObject({ pesoKg: 47.5, repeticiones: 8 })
  expect(ejercicio.series[1]).toMatchObject({ pesoKg: 47.5, repeticiones: 9 })
})
