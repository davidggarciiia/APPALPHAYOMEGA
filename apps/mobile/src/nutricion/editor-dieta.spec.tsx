import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { act } from "react"
import type { BorradorDieta, DocumentoDieta } from "@alpha-omega/shared"
import { ErrorDePeticion, ErrorDeRed } from "../lib/http"
import type { ApiNutricion } from "./api"
import { EditorDieta } from "./editor-dieta"

jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))

const CLIENTE = "20000000-0000-4000-8000-000000000000"

function generador(): () => string {
  let n = 0
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`
}

function api(cambios: Partial<ApiNutricion> = {}): ApiNutricion {
  const falta = (): never => {
    throw new Error("no se usa")
  }
  return {
    vigente: falta,
    borrador: falta,
    guardar: falta,
    publicar: falta,
    descartar: falta,
    historico: falta,
    delHistorico: falta,
    comidas: async () => ({ comidas: [] }),
    registrarComida: falta,
    quitarComida: falta,
    ...cambios,
  }
}

function borrador(documento: DocumentoDieta, revision: number): BorradorDieta {
  return {
    id: "50000000-0000-4000-8000-000000000000",
    clienteId: CLIENTE,
    revision,
    documento,
    actualizadoEn: "2026-09-24T10:00:00.000Z",
  }
}

it("parte de una semana editable y conserva los objetivos al estructurar comidas", async () => {
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api()}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.press(screen.getByText("Separar entreno y descanso"))
  expect(screen.getByLabelText("lunes: Entreno")).toBeChecked()
  await fireEvent.press(screen.getByLabelText("lunes: Descanso"))
  expect(screen.getByLabelText("lunes: Descanso")).toBeChecked()
  await fireEvent.changeText(screen.getByLabelText("Kcal — objetivo de Entreno"), "2140")
  await fireEvent.press(screen.getAllByText("Organizar comidas")[0]!)
  await fireEvent.press(screen.getByLabelText("4 comidas"))
  await fireEvent.press(screen.getByText("Añadir 4 comidas"))
  expect(screen.getByLabelText("Kcal — objetivo de Entreno")).toHaveDisplayValue("2140")
  expect(screen.getAllByText("Organizar comidas")).toHaveLength(1)
  expect(screen.getByLabelText("Merienda, desplegar")).toBeOnTheScreen()
  expect(screen.queryByLabelText("Media mañana, desplegar")).toBeNull()
  await fireEvent.press(screen.getByLabelText("Cena, desplegar"))
  expect(screen.getByRole("radio", { name: "Intercambio" })).toBeChecked()
})
it("una respuesta lenta no marca guardada una edición posterior ni permite otro guardado en curso", async () => {
  let resolver!: (valor: BorradorDieta) => void
  const guardar = jest.fn(async (_c: string, revision: number, documento: DocumentoDieta) => {
    if (revision === 0)
      return new Promise<BorradorDieta>((done) => {
        resolver = done
      })
    return borrador(documento, revision + 1)
  })
  const volver = jest.fn()
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar })}
      origen="nueva"
      ids={generador()}
      volver={volver}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Versión A")
  await fireEvent.changeText(screen.getByLabelText("Kcal — objetivo de Todos los días"), "2000")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Versión B")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  expect(guardar).toHaveBeenCalledTimes(1)
  await act(async () => {
    resolver(borrador(guardar.mock.calls[0]![2], 1))
  })
  expect(screen.getByDisplayValue("Versión B")).toBeOnTheScreen()
  expect(screen.getByText("Cambios sin guardar")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Volver a la dieta" }))
  expect(volver).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Seguir editando" }))
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  await waitFor(() => expect(guardar).toHaveBeenCalledTimes(2))
  expect(guardar.mock.calls[1]![1]).toBe(1)
  expect(guardar.mock.calls[1]![2].nombre).toBe("Versión B")
})

it("guarda una dieta solo de objetivos con la revisión 0 y confirma el guardado", async () => {
  const guardar = jest.fn(async (_c: string, _r: number, documento: DocumentoDieta) =>
    borrador(documento, 1),
  )
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Objetivos de octubre")
  await fireEvent.changeText(screen.getByLabelText("Kcal — objetivo de Todos los días"), "2.100")
  await fireEvent.changeText(
    screen.getByLabelText("Proteína (g) — objetivo de Todos los días"),
    "150",
  )
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  await waitFor(() => expect(guardar).toHaveBeenCalledTimes(1))
  const [, revision, documento] = guardar.mock.calls[0]!
  expect(revision).toBe(0)
  expect(documento.tiposDeDia[0]?.objetivo).toEqual({
    kcal: 2100,
    proteinaG: 150,
    hidratosG: null,
    grasaG: null,
  })
  expect(await screen.findByText("Guardado")).toBeOnTheScreen()
})

it("no llama al servidor si falta algo y explica qué", async () => {
  const guardar = jest.fn()
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  expect(await screen.findByText("Pon un nombre a la dieta.")).toBeOnTheScreen()
  expect(
    screen.getByText("Todos los días: añade una comida o algún número del objetivo."),
  ).toBeOnTheScreen()
  expect(guardar).not.toHaveBeenCalled()
})

it("ante un conflicto conserva la copia en pantalla y permite cargar la guardada", async () => {
  const guardar = jest
    .fn()
    .mockRejectedValue(
      new ErrorDePeticion({ statusCode: 409, codigo: "revision_obsoleta", message: "Ha cambiado" }),
    )
  const guardada: DocumentoDieta = {
    formato: 1,
    nombre: "La del nutricionista",
    tiposDeDia: [
      {
        id: "00000000-0000-4000-8000-000000000900",
        nombre: "Todos los días",
        objetivo: { kcal: 1900, proteinaG: null, hidratosG: null, grasaG: null },
        comidas: [],
      },
    ],
    semana: Array.from({ length: 7 }, () => "00000000-0000-4000-8000-000000000900"),
    indicaciones: [],
  }
  const leerBorrador = jest.fn().mockResolvedValue({ borrador: borrador(guardada, 4) })
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar, borrador: leerBorrador })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Mi versión")
  await fireEvent.changeText(screen.getByLabelText("Kcal — objetivo de Todos los días"), "2000")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  expect(
    await screen.findByText("Otra persona ha guardado esta dieta mientras la editabas"),
  ).toBeOnTheScreen()
  expect(screen.getByDisplayValue("Mi versión")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Cargar la versión guardada" }))
  expect(await screen.findByDisplayValue("La del nutricionista")).toBeOnTheScreen()
})

it("duplica una alternativa con un identificador nuevo", async () => {
  const guardar = jest.fn(async (_c: string, _r: number, documento: DocumentoDieta) =>
    borrador(documento, 1),
  )
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Con desayuno")
  await fireEvent.press(screen.getByRole("button", { name: "+ Comida" }))
  await fireEvent.press(screen.getByRole("button", { name: "Desayuno, desplegar" }))
  await fireEvent.changeText(screen.getByLabelText("Título del plato"), "Tostadas")
  await fireEvent.changeText(screen.getByLabelText("Alimento 1 — Tostadas"), "Pan integral")
  await fireEvent.changeText(screen.getByLabelText("Cantidad 1 — Tostadas"), "60 g")
  await fireEvent.press(screen.getByRole("button", { name: "Duplicar Tostadas" }))
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  await waitFor(() => expect(guardar).toHaveBeenCalledTimes(1))
  const comida = guardar.mock.calls[0]![2].tiposDeDia[0]!.comidas[0]!
  if (comida.forma !== "alternativas") throw new Error("forma inesperada")
  const [primera, segunda] = comida.grupos[0]!.alternativas
  expect(segunda?.alimentos).toEqual([{ nombre: "Pan integral", cantidad: "60 g" }])
  expect(segunda?.id).not.toBe(primera?.id)
})

it("permite elegir la forma de cada comida y propone intercambio para Comida y Cena", async () => {
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api()}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  for (let n = 0; n < 3; n++) {
    await fireEvent.press(screen.getByRole("button", { name: "+ Comida" }))
  }
  await fireEvent.press(screen.getByRole("button", { name: "Comida, desplegar" }))
  expect(screen.getByRole("radio", { name: "Intercambio" })).toBeChecked()
  await fireEvent.press(screen.getByRole("radio", { name: "Platos completos" }))
  expect(
    screen.getByText(/los grupos de intercambio.*quedarán fuera de la dieta/i),
  ).toBeOnTheScreen()
  expect(screen.getByRole("radio", { name: "Intercambio" })).toBeChecked()
  await fireEvent.press(screen.getByRole("button", { name: "Cambiar a platos completos" }))
  expect(screen.getByRole("radio", { name: "Platos completos" })).toBeChecked()
})

it("avisa antes de apartar platos completos y deja cancelar el cambio sin perderlos", async () => {
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api()}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.press(screen.getByRole("button", { name: "+ Comida" }))
  await fireEvent.press(screen.getByRole("button", { name: "Desayuno, desplegar" }))
  await fireEvent.changeText(screen.getByLabelText("Título del plato"), "Tostadas")
  await fireEvent.changeText(screen.getByLabelText("Alimento 1 — Tostadas"), "Pan")

  await fireEvent.press(screen.getByRole("radio", { name: "Intercambio" }))
  expect(screen.getByText(/los platos completos.*quedarán fuera de la dieta/i)).toBeOnTheScreen()
  expect(screen.getByRole("radio", { name: "Platos completos" })).toBeChecked()
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar cambio" }))
  expect(screen.getByDisplayValue("Tostadas")).toBeOnTheScreen()
  expect(screen.queryByText(/quedarán fuera de la dieta/i)).toBeNull()

  await fireEvent.press(screen.getByRole("radio", { name: "Intercambio" }))
  await fireEvent.press(screen.getByRole("button", { name: "Cambiar a intercambio" }))
  expect(screen.getByRole("radio", { name: "Intercambio" })).toBeChecked()
})

describe("autoguardado del borrador (N-02)", () => {
  // El formulario es larguísimo y «Guardar borrador» está al final: si se cierra la app
  // o se pierde la conexión sin pulsarlo, se perdía todo lo escrito.
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  const avanzar = async (ms: number): Promise<void> => {
    await act(async () => {
      jest.advanceTimersByTime(ms)
    })
  }
  const montar = async (guardar: ApiNutricion["guardar"]): Promise<void> => {
    await render(
      <EditorDieta
        clienteId={CLIENTE}
        api={api({ guardar })}
        origen="nueva"
        ids={generador()}
        volver={jest.fn()}
      />,
    )
  }
  const rellenarValido = async (): Promise<void> => {
    await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Definición")
    await fireEvent.changeText(screen.getByLabelText("Kcal — objetivo de Todos los días"), "2000")
  }

  it("guarda sola el borrador, ya válido, cuando se deja de escribir", async () => {
    const guardar = jest.fn(async (_c: string, revision: number, documento: DocumentoDieta) =>
      borrador(documento, revision + 1),
    )
    await montar(guardar)
    await rellenarValido()
    expect(guardar).not.toHaveBeenCalled()
    await avanzar(2600)
    expect(guardar).toHaveBeenCalledTimes(1)
    expect(guardar.mock.calls[0]![1]).toBe(0)
    expect(screen.getByText("Guardado")).toBeOnTheScreen()
  })

  it("no guarda mientras se sigue escribiendo", async () => {
    const guardar = jest.fn(async (_c: string, revision: number, documento: DocumentoDieta) =>
      borrador(documento, revision + 1),
    )
    await montar(guardar)
    await rellenarValido()
    await avanzar(2000)
    await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Definición 2")
    await avanzar(2000)
    expect(guardar).not.toHaveBeenCalled()
    await avanzar(700)
    expect(guardar).toHaveBeenCalledTimes(1)
  })

  it("si falta algo no manda nada ni llena la pantalla de errores", async () => {
    const guardar = jest.fn()
    await montar(guardar)
    await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Solo el nombre")
    await avanzar(2600)
    expect(guardar).not.toHaveBeenCalled()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(screen.getByText("Cambios sin guardar")).toBeOnTheScreen()
  })

  it("un fallo de red al autoguardar es silencioso y los cambios siguen en pantalla", async () => {
    const guardar = jest.fn(async () => {
      throw new ErrorDeRed("sin red")
    })
    await montar(guardar)
    await rellenarValido()
    await avanzar(2600)
    expect(guardar).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/No se pudo guardar/)).toBeNull()
    expect(screen.getByText("Cambios sin guardar")).toBeOnTheScreen()
    expect(screen.getByDisplayValue("Definición")).toBeOnTheScreen()
    await avanzar(10_000)
    expect(guardar).toHaveBeenCalledTimes(1)
  })
})

it("permite preparar turnos, revisar la distribución y reasignar una fecha sin crear alimentos", async () => {
  const guardar = jest.fn()
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Turnos de verano")
  await fireEvent.press(screen.getByRole("button", { name: "Más distribuciones" }))
  await fireEvent.press(screen.getByRole("radio", { name: "Por turnos" }))
  expect(screen.getByText("Mañana · lunes y martes")).toBeOnTheScreen()
  expect(screen.queryByDisplayValue("Mañana")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Crear 3 tipos de día" }))
  expect(screen.getByDisplayValue("Turnos de verano")).toBeOnTheScreen()
  expect(screen.getByLabelText("Kcal — objetivo de Mañana")).toHaveDisplayValue("")
  expect(screen.getAllByLabelText("Nombre del tipo de día")).toHaveLength(1)
  await fireEvent.press(screen.getByRole("button", { name: "lunes · Mañana" }))
  await fireEvent.press(screen.getByRole("radio", { name: "lunes: Tarde" }))
  expect(screen.getByRole("button", { name: "lunes · Tarde" })).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Editar Tarde" }))
  expect(screen.getByLabelText("Kcal — objetivo de Tarde")).toHaveDisplayValue("")
  expect(screen.queryByText("Más distribuciones")).toBeNull()
  expect(guardar).not.toHaveBeenCalled()
})

it("copia solo las comidas escogidas entre tipos sin modificar los objetivos ni vincular sus alimentos", async () => {
  const guardar = jest.fn(async (_c: string, revision: number, documento: DocumentoDieta) =>
    borrador(documento, revision + 1),
  )
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Habituales")
  await fireEvent.press(screen.getByText("Separar entreno y descanso"))
  await fireEvent.changeText(screen.getByLabelText("Kcal — objetivo de Descanso"), "1900")
  await fireEvent.press(screen.getAllByRole("button", { name: "+ Comida" })[0]!)
  await fireEvent.press(screen.getByLabelText("Desayuno, desplegar"))
  await fireEvent.changeText(screen.getByLabelText("Título del plato"), "Tostadas")
  await fireEvent.changeText(screen.getByLabelText("Alimento 1 — Tostadas"), "Pan")
  await fireEvent.press(screen.getByLabelText("Desayuno, plegar"))
  await fireEvent.press(screen.getByRole("button", { name: "Copiar comidas a Descanso" }))
  expect(screen.getByRole("button", { name: "Copiar selección" })).toBeDisabled()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Desayuno de Entreno" }))
  await fireEvent.press(screen.getByRole("button", { name: "Copiar selección" }))
  await fireEvent.press(screen.getAllByLabelText("Desayuno, desplegar")[1]!)
  await fireEvent.changeText(screen.getByLabelText("Alimento 1 — Tostadas"), "Pan de centeno")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  await waitFor(() => expect(guardar).toHaveBeenCalled())
  const [entreno, descanso] = guardar.mock.calls.at(-1)![2].tiposDeDia
  const primera = entreno!.comidas[0]!,
    segunda = descanso!.comidas[0]!
  if (primera.forma !== "alternativas" || segunda.forma !== "alternativas")
    throw Error("Falta plato")
  expect(segunda.id).not.toEqual(primera.id)
  expect(primera.grupos[0]!.alternativas[0]!.alimentos[0]!.nombre).toEqual("Pan")
  expect(segunda.grupos[0]!.alternativas[0]!.alimentos[0]!.nombre).toEqual("Pan de centeno")
  expect(descanso!.objetivo?.kcal).toEqual(1900)
  expect(entreno!.objetivo).toBeNull()
})
it("permite preparar dos alternativas por comida sin añadir alimentos por cuenta propia", async () => {
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api()}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.press(screen.getByText("Organizar comidas"))
  await fireEvent.press(screen.getByRole("radio", { name: "2 comidas" }))
  await fireEvent.press(screen.getByRole("radio", { name: "A elegir" }))
  await fireEvent.press(screen.getByRole("button", { name: "Añadir 2 comidas" }))
  await fireEvent.press(screen.getByLabelText("Cena, desplegar"))
  expect(screen.getAllByLabelText("Título del plato")).toHaveLength(2)
  expect(screen.getAllByLabelText(/Alimento 1/).every((c) => c.props.value === "")).toBe(true)
})

it("revisa el plan sin publicarlo y conserva los textos al volver de la vista del cliente", async () => {
  const guardar = jest.fn(),
    publicar = jest.fn()
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar, publicar })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Vista previa" }))
  expect(screen.getByText("Pon un nombre a la dieta.")).toBeOnTheScreen()
  expect(screen.queryByText("Vista del cliente")).toBeNull()
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Pauta de invierno")
  await fireEvent.changeText(screen.getByLabelText("Kcal — objetivo de Todos los días"), "2180")
  await fireEvent.press(screen.getByRole("button", { name: "Vista previa" }))
  expect(screen.getByText("Vista del cliente")).toBeOnTheScreen()
  expect(screen.getByText("Hoy · Todos los días")).toBeOnTheScreen()
  expect(screen.getByLabelText("2180 kilocalorías al día")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar vista previa" }))
  expect(screen.getByDisplayValue("Pauta de invierno")).toBeOnTheScreen()
  expect(screen.getByDisplayValue("2180")).toBeOnTheScreen()
  expect(publicar).not.toHaveBeenCalled()
  expect(guardar).not.toHaveBeenCalled()
})

it("permite preparar un plan de consulta, con nota y suplementos manuales, antes de publicar", async () => {
  const guardar = jest.fn(async (_c: string, _r: number, documento: DocumentoDieta) =>
    borrador(documento, 1),
  )
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Turnos")
  await fireEvent.changeText(screen.getByLabelText("Kcal — objetivo de Todos los días"), "2000")
  await fireEvent.press(screen.getByRole("button", { name: "Opciones del cliente" }))
  await fireEvent.press(screen.getByRole("radio", { name: "Solo consulta" }))
  await fireEvent.changeText(
    screen.getByLabelText("Nota para el cliente"),
    "Lleva el plan a la revisión.",
  )
  await fireEvent.press(screen.getByRole("button", { name: "Añadir suplemento" }))
  await fireEvent.changeText(screen.getByLabelText("Suplemento 1"), "A")
  expect(screen.getByLabelText("Dosis 1 (opcional)")).toHaveDisplayValue("")
  await fireEvent.press(screen.getByRole("button", { name: "Añadir suplemento" }))
  await fireEvent.changeText(screen.getByLabelText("Suplemento 2"), "B")
  await fireEvent.changeText(screen.getByLabelText("Dosis 2 (opcional)"), "Pauta de la revisión")
  await fireEvent.press(screen.getByRole("button", { name: "Vista previa" }))
  expect(screen.getByText("Lleva el plan a la revisión.")).toBeTruthy()
  expect(screen.getByText("B · Pauta de la revisión")).toBeTruthy()
  expect(screen.getByText("Comidas solo para consulta")).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar vista previa" }))
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  expect(guardar.mock.calls[0]![2]).toEqual(
    expect.objectContaining({
      registroComidas: false,
      nota: "Lleva el plan a la revisión.",
      suplementos: [
        { nombre: "A", dosis: null },
        { nombre: "B", dosis: "Pauta de la revisión" },
      ],
    }),
  )
})

it("el editor permite reintentar tras un fallo de carga sin abandonar la ficha", async () => {
  const cargar = jest
    .fn()
    .mockRejectedValueOnce(new ErrorDeRed())
    .mockResolvedValueOnce({ borrador: null })
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ borrador: cargar })}
      origen="borrador"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Reintentar" }))
  expect(await screen.findByLabelText("Nombre de la dieta")).toBeTruthy()
  expect(cargar).toHaveBeenCalledTimes(2)
})

it("no deja editar un borrador de otra persona aunque la respuesta sea válida", async () => {
  const id = generador()()
  const documento: DocumentoDieta = {
    formato: 1,
    nombre: "Plan ajeno",
    tiposDeDia: [
      {
        id,
        nombre: "Todos",
        objetivo: { kcal: 2000, proteinaG: null, grasaG: null, hidratosG: null },
        comidas: [],
      },
    ],
    semana: Array<string>(7).fill(id),
    indicaciones: [],
  }
  const delOtro = { ...borrador(documento, 1), clienteId: "50000000-0000-4000-8000-000000000003" }
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ borrador: async () => ({ borrador: delOtro }) })}
      origen="borrador"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  expect(await screen.findByText("No tienes acceso a la dieta de este cliente.")).toBeOnTheScreen()
  expect(screen.queryByDisplayValue("Plan ajeno")).toBeNull()
})

it("pega alimentos de una tabla tras revisar las filas sin perder los que ya estaban escritos", async () => {
  const guardar = jest.fn(async (_c: string, _r: number, documento: DocumentoDieta) =>
    borrador(documento, 1),
  )
  await render(
    <EditorDieta
      clienteId={CLIENTE}
      api={api({ guardar })}
      origen="nueva"
      ids={generador()}
      volver={jest.fn()}
    />,
  )
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Con desayuno")
  await fireEvent.press(screen.getByRole("button", { name: "+ Comida" }))
  await fireEvent.press(screen.getByRole("button", { name: "Desayuno, desplegar" }))
  await fireEvent.changeText(screen.getByLabelText("Título del plato"), "Tostadas")
  await fireEvent.changeText(screen.getByLabelText("Alimento 1 — Tostadas"), "Pan")
  await fireEvent.press(screen.getByRole("button", { name: "Pegar lista — Tostadas" }))
  await fireEvent.changeText(screen.getByLabelText("Lista de alimentos"), "Tomate\n;1")
  expect(screen.getByText(/fila 2.*alimento/i)).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Añadir 2 alimentos" })).toBeNull()
  await fireEvent.changeText(
    screen.getByLabelText("Lista de alimentos"),
    "Tomate\nAceite\tal gusto",
  )
  expect(screen.getByText("Aceite")).toBeOnTheScreen()
  expect(guardar).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Añadir 2 alimentos" }))
  expect(screen.getByLabelText("Alimento 1 — Tostadas")).toHaveDisplayValue("Pan")
  expect(screen.getByLabelText("Alimento 2 — Tostadas")).toHaveDisplayValue("Tomate")
  expect(screen.getByLabelText("Cantidad 3 — Tostadas")).toHaveDisplayValue("al gusto")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar borrador" }))
  const comida = guardar.mock.calls[0]![2].tiposDeDia[0]!.comidas[0]!
  if (comida.forma !== "alternativas") throw Error("Falta plato")
  expect(comida.grupos[0]!.alternativas[0]!.alimentos).toEqual([
    { nombre: "Pan", cantidad: null },
    { nombre: "Tomate", cantidad: null },
    { nombre: "Aceite", cantidad: "al gusto" },
  ])
})
