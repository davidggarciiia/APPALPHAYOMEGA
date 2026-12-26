import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { crearPruebaEstandar, PASOS_INICIALES, protocoloInicial } from "@alpha-omega/shared"
import type {
  CambiarValoracion,
  CrearValoracion,
  DefinicionCorporal,
  ErrorDeApi,
  GuardarPlantillaValoracion,
  ListadoValoraciones,
  PlantillaValoracion,
  ProximaRevision,
  PublicacionValoracion,
  PublicarValoracion,
  ValoracionProfesional,
} from "@alpha-omega/shared"

import { ErrorDePeticion, ErrorDeRed } from "../lib/http"
import { ValoracionesProfesional } from "./editor-valoracion"
import type { ApiValoraciones } from "./valoraciones-api"

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))

const CLIENTE = "10000000-0000-4000-8000-000000000000"
const VISITA = "20000000-0000-4000-8000-000000000000"
let contador = 0
const nuevoId = () => `30000000-0000-4000-8000-${String(++contador).padStart(12, "0")}`

// Definiciones y valores sintéticos.
const peso: DefinicionCorporal = {
  id: "40000000-0000-4000-8000-000000000001",
  version: 1,
  bloque: "medidas",
  magnitud: "peso",
  nombre: "Peso",
  unidad: "kg",
  zona: null,
  lateralidad: null,
  instrumento: null,
  protocolo: null,
  activa: true,
}
const altura: DefinicionCorporal = {
  ...peso,
  id: "40000000-0000-4000-8000-000000000002",
  magnitud: "altura",
  nombre: "Altura",
  unidad: "cm",
}

function visita(
  revision = 1,
  valores: { peso?: number; altura?: number } = {},
): ValoracionProfesional {
  const resultado = (d: DefinicionCorporal, valor?: number) =>
    valor === undefined
      ? { definicionId: d.id, estado: "pendiente" as const }
      : { definicionId: d.id, estado: "registrado" as const, valor }
  return {
    id: VISITA,
    clienteId: CLIENTE,
    tipo: "inicial",
    anteriorId: null,
    estado: "borrador",
    creadaEn: "2026-09-24T08:00:00.000Z",
    publicacion: null,
    documentoVigente: null,
    borrador: {
      id: "50000000-0000-4000-8000-000000000000",
      revision,
      fechaToma: "2026-09-24",
      corrigePublicacionId: null,
      creadoEn: "2026-09-24T08:00:00.000Z",
      actualizadoEn: "2026-09-24T08:00:00.000Z",
      documento: {
        definiciones: { corporales: [peso, altura], pruebas: [] },
        bloques: ["medidas"],
        corporales: [resultado(peso, valores.peso), resultado(altura, valores.altura)],
        pruebas: [],
        grasaPorPliegues: null,
        destacados: [],
        conclusion: null,
        notasInternas: null,
      },
    },
  }
}

function api(
  plantilla: PlantillaValoracion = { revision: 1, corporales: [peso, altura], pruebas: [] },
) {
  let servidor: ValoracionProfesional | null = null
  const falsa = {
    plantilla: jest.fn(async () => plantilla),
    guardarPlantilla: jest.fn(async (_c: string, datos: GuardarPlantillaValoracion) => ({
      ...datos,
      revision: datos.revision + 1,
    })),
    listar: jest.fn(async (): Promise<ListadoValoraciones> =>
      servidor
        ? {
            total: 1,
            valoraciones: [
              {
                id: VISITA,
                tipo: "inicial" as const,
                estado: "borrador" as const,
                fechaToma: "2026-09-24",
                publicadaEn: null,
                numeroPublicacion: null,
              },
            ],
          }
        : { total: 0, valoraciones: [] },
    ),
    leer: jest.fn(async () => servidor!),
    crear: jest.fn(async (_c: string, _d: CrearValoracion) => (servidor = visita())),
    cambiar: jest.fn(async (_c: string, _id: string, datos: CambiarValoracion) => {
      const [p, a] = datos.contenido.corporales
      servidor = visita(datos.revision + 1, {
        peso: p?.estado === "registrado" ? p.valor : undefined,
        altura: a?.estado === "registrado" ? a.valor : undefined,
      })
      return servidor
    }),
    publicar: jest.fn(
      async (_c: string, _id: string, _d: PublicarValoracion): Promise<PublicacionValoracion> => {
        throw new Error("no usado")
      },
    ),
    proximaRevision: jest.fn(async (): Promise<ProximaRevision> => ({
      revision: 0,
      pauta: null,
      cumplidaPorId: null,
      actualizadaEn: null,
    })),
    guardarProximaRevision: jest.fn(async () => {
      throw new Error("no usado")
    }),
  } satisfies ApiValoraciones
  return falsa
}

const conflicto = (): ErrorDePeticion =>
  new ErrorDePeticion({
    statusCode: 409,
    codigo: "revision_obsoleta",
    message: "La valoración ha cambiado",
  } satisfies ErrorDeApi)

async function abrirNueva(falsa: ReturnType<typeof api>): Promise<void> {
  await render(<ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Nueva valoración" }))
  await fireEvent.press(screen.getByRole("button", { name: "Crear valoración" }))
  await screen.findByText("Valoración inicial")
}

it("el acceso inicial abre los bloques corporales activos de plantilla sin crear todavía", async () => {
  const pliegue: DefinicionCorporal = {
    ...peso,
    id: nuevoId(),
    bloque: "pliegues",
    magnitud: "pliegue",
    nombre: "Tríceps",
    unidad: "mm",
  }
  const bio: DefinicionCorporal = {
    ...peso,
    id: nuevoId(),
    bloque: "bioimpedancia",
    magnitud: "grasa",
    nombre: "Grasa",
    unidad: "%",
  }
  const falsa = api({
    revision: 1,
    corporales: [peso, pliegue, bio],
    pruebas: [crearPruebaEstandar("flexiones1min", nuevoId())],
  })
  await render(
    <ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} iniciarInicial />,
  )
  expect(await screen.findByRole("checkbox", { name: "Medidas" })).toBeChecked()
  expect(screen.getByRole("checkbox", { name: "Pliegues" })).toBeChecked()
  expect(screen.getByRole("checkbox", { name: "Bioimpedancia" })).toBeChecked()
  expect(screen.getByRole("checkbox", { name: "Pruebas físicas" })).not.toBeChecked()
  expect(falsa.crear).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Crear valoración" }))
  await waitFor(() =>
    expect(falsa.crear).toHaveBeenCalledWith(
      CLIENTE,
      expect.objectContaining({
        tipo: "inicial",
        bloques: ["medidas", "pliegues", "bioimpedancia"],
      }),
    ),
  )
})

it("el acceso inicial omite los bloques inactivos y permite cancelar o cambiar la selección", async () => {
  const falsa = api({
    revision: 1,
    corporales: [
      peso,
      { ...altura, activa: false },
      {
        ...peso,
        id: nuevoId(),
        bloque: "pliegues",
        magnitud: "pliegue",
        nombre: "Tríceps",
        unidad: "mm",
        activa: false,
      },
    ],
    pruebas: [],
  })
  await render(
    <ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} iniciarInicial />,
  )
  await screen.findByRole("checkbox", { name: "Medidas" })
  expect(screen.queryByRole("checkbox", { name: "Pliegues" })).toBeNull()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Medidas" }))
  expect(screen.getByRole("button", { name: "Crear valoración" })).toBeDisabled()
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }))
  await screen.findByRole("button", { name: "Nueva valoración" })
  expect(falsa.crear).not.toHaveBeenCalled()
})

it("si ya existe borrador el acceso inicial permite continuar sin crear otra visita", async () => {
  const falsa = api()
  falsa.listar.mockResolvedValue({
    total: 1,
    valoraciones: [
      {
        id: VISITA,
        tipo: "inicial",
        estado: "borrador",
        fechaToma: "2026-09-24",
        publicadaEn: null,
        numeroPublicacion: null,
      },
    ],
  })
  falsa.leer.mockResolvedValue(visita())
  await render(
    <ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} iniciarInicial />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Continuar valoración" }))
  expect(await screen.findByLabelText("Peso (kg)")).toBeOnTheScreen()
  expect(falsa.crear).not.toHaveBeenCalled()
})

it("Volver conserva el borrador de valoración hasta confirmar que se descarta", async () => {
  await abrirNueva(api())
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "78,5")
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(screen.getByDisplayValue("78,5")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Seguir editando" }))
  expect(screen.getByDisplayValue("78,5")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  await fireEvent.press(screen.getByRole("button", { name: "Salir sin guardar" }))
  expect(await screen.findByText("Valoraciones")).toBeOnTheScreen()
})

it("permite consultar valoraciones posteriores a la primera página", async () => {
  const valoraciones: ListadoValoraciones["valoraciones"] = Array.from({ length: 21 }, (_, n) => ({
    id: `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    tipo: "revision",
    estado: "publicada",
    fechaToma: n === 20 ? "2026-08-01" : "2026-09-24",
    publicadaEn: "2026-09-24T10:00:00.000Z",
    numeroPublicacion: 1,
  }))
  const listar = jest.fn(
    async (_cliente: string, _limite = 20, desplazamiento = 0): Promise<ListadoValoraciones> => ({
      valoraciones: valoraciones.slice(desplazamiento, desplazamiento + 20),
      total: 21,
    }),
  )
  await render(
    <ValoracionesProfesional clienteId={CLIENTE} api={{ ...api(), listar }} nuevoId={nuevoId} />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Ver más valoraciones" }))
  expect(
    await screen.findByRole("button", { name: /Revisión del .*ago.*Publicada/ }),
  ).toBeOnTheScreen()
  expect(listar).toHaveBeenLastCalledWith(CLIENTE, 20, 20)
})

it("sin medidas en la plantilla ofrece añadir peso y altura explícitamente", async () => {
  const falsa = api({ revision: 0, corporales: [], pruebas: [] })
  await render(<ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} />)
  await fireEvent.press(
    await screen.findByRole("button", { name: "Añadir peso y altura a la plantilla" }),
  )
  await waitFor(() => expect(falsa.guardarPlantilla).toHaveBeenCalled())
  const [, datos] = falsa.guardarPlantilla.mock.calls[0]!
  expect(datos.corporales.map((d) => [d.magnitud, d.unidad, d.version])).toEqual([
    ["peso", "kg", 1],
    ["altura", "cm", 1],
  ])
  expect(await screen.findByRole("button", { name: "Nueva valoración" })).toBeTruthy()
  expect(falsa.crear).not.toHaveBeenCalled()
})

it("crea una visita inicial con solo el bloque disponible y guarda peso y altura", async () => {
  const falsa = api()
  await abrirNueva(falsa)
  expect(falsa.crear).toHaveBeenCalledWith(
    CLIENTE,
    expect.objectContaining({ tipo: "inicial", bloques: ["medidas"] }),
  )
  // Solo aparecen los bloques que tiene la plantilla; las fotos aún no tienen formulario.
  expect(screen.queryByText(/Pliegues|Bioimpedancia|Pruebas físicas|Fotos/)).toBeNull()
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "80,5")
  await fireEvent.changeText(screen.getByLabelText("Altura (cm)"), "180")
  expect(screen.getByText("Cambios sin guardar")).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  await waitFor(() => expect(screen.getByText("Guardado")).toBeTruthy())
  expect(falsa.cambiar).toHaveBeenCalledWith(CLIENTE, VISITA, {
    borradorId: "50000000-0000-4000-8000-000000000000",
    revision: 1,
    fechaToma: "2026-09-24",
    contenido: expect.objectContaining({
      corporales: [
        { definicionId: peso.id, estado: "registrado", valor: 80.5 },
        { definicionId: altura.id, estado: "registrado", valor: 180 },
      ],
    }),
  })
})

it("un campo vacío queda pendiente, no a cero, y un valor fuera de rango no se envía", async () => {
  const falsa = api()
  await abrirNueva(falsa)
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "900")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  expect(screen.getByText(/Peso: escribe un valor entre 30 y 400 kg/)).toBeTruthy()
  expect(falsa.cambiar).not.toHaveBeenCalled()
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "")
  await fireEvent.press(screen.getByRole("checkbox", { name: "No realizado — Altura" }))
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  await waitFor(() => expect(falsa.cambiar).toHaveBeenCalled())
  expect(falsa.cambiar.mock.calls[0]![2].contenido.corporales).toEqual([
    { definicionId: peso.id, estado: "pendiente" },
    { definicionId: altura.id, estado: "noRealizado", motivo: null },
  ])
})

it("durante un guardado lento bloquea el formulario y no envía dos veces", async () => {
  const falsa = api()
  let terminar!: () => void
  const pendiente = new Promise<void>((resolve) => {
    terminar = resolve
  })
  const guardar = falsa.cambiar.getMockImplementation()!
  falsa.cambiar.mockImplementationOnce(async (...args) => {
    await pendiente
    return guardar(...args)
  })
  await abrirNueva(falsa)
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "81")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  expect(screen.getAllByText("Guardando…").length).toBeGreaterThan(0)
  expect(screen.getByLabelText("Peso (kg)")).toBeDisabled()
  await fireEvent.press(screen.getByRole("button", { name: "Guardando…" }))
  await act(async () => terminar())
  expect(await screen.findByText("Guardado")).toBeTruthy()
  expect(falsa.cambiar).toHaveBeenCalledTimes(1)
})

it("un fallo de red conserva lo escrito y el reintento lo guarda", async () => {
  const falsa = api()
  falsa.cambiar.mockRejectedValueOnce(new ErrorDeRed())
  await abrirNueva(falsa)
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "82,4")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  expect(await screen.findByText("No se pudo guardar")).toBeTruthy()
  expect(screen.getByDisplayValue("82,4")).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  expect(await screen.findByText("Guardado")).toBeTruthy()
  expect(screen.getByDisplayValue("82,4")).toBeTruthy()
})

it("al volver y continuar recupera exactamente lo confirmado por el servidor", async () => {
  const falsa = api()
  await abrirNueva(falsa)
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "79,9")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  await screen.findByText("Guardado")
  await fireEvent.press(screen.getByText("Volver"))
  await fireEvent.press(await screen.findByRole("button", { name: "Continuar valoración" }))
  expect(await screen.findByDisplayValue("79,9")).toBeTruthy()
  expect(falsa.leer).toHaveBeenCalledWith(CLIENTE, VISITA)
})

it("un conflicto no pisa el servidor: permite cargar la versión guardada o conservar la edición", async () => {
  const falsa = api()
  await abrirNueva(falsa)
  falsa.cambiar.mockRejectedValueOnce(conflicto())
  falsa.leer.mockResolvedValueOnce(visita(3, { peso: 70 }))
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "85")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  expect(await screen.findByText("Otra edición se guardó antes")).toBeTruthy()
  expect(screen.getByDisplayValue("85")).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Conservar mi edición" }))
  await waitFor(() => expect(screen.getByText("Cambios sin guardar")).toBeTruthy())
  expect(screen.getByDisplayValue("85")).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  await waitFor(() => expect(falsa.cambiar).toHaveBeenCalledTimes(2))
  expect(falsa.cambiar.mock.calls[1]![2].revision).toBe(3)

  falsa.cambiar.mockRejectedValueOnce(conflicto())
  falsa.leer.mockResolvedValueOnce(visita(6, { peso: 71 }))
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "86")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  await fireEvent.press(await screen.findByRole("button", { name: "Cargar versión guardada" }))
  expect(await screen.findByDisplayValue("71")).toBeTruthy()
  expect(screen.getByText("Guardado")).toBeTruthy()
})

const PUBLICACION = "60000000-0000-4000-8000-000000000001"
it.each(["Cargar versión guardada", "Conservar mi edición"])(
  "muestra la valoración publicada si otro dispositivo publica antes de %s",
  async (resolver) => {
    const falsa = api()
    await abrirNueva(falsa)
    falsa.cambiar.mockRejectedValueOnce(conflicto())
    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "85")
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
    await screen.findByText("Otra edición se guardó antes")
    falsa.leer.mockResolvedValue(publicada())
    await fireEvent.press(screen.getByRole("button", { name: resolver }))
    expect(await screen.findByRole("button", { name: "Corregir" })).toBeTruthy()
    expect(screen.queryByLabelText("Peso (kg)")).toBeNull()
  },
)

function publicada(numero = 1): ValoracionProfesional {
  const base = visita(3, { peso: 80 })
  const documento = base.borrador!.documento
  return {
    ...base,
    estado: "publicada",
    borrador: null,
    documentoVigente: { ...documento, notasInternas: "Nota interna sintética" },
    publicacion: {
      id: PUBLICACION,
      valoracionId: VISITA,
      numero,
      sustituyeId: null,
      tipo: "inicial",
      fechaToma: "2026-09-24",
      autor: { id: "70000000-0000-4000-8000-000000000001", nombre: "Entrenador" },
      publicadaEn: "2026-09-24T12:00:00.000Z",
      documento: {
        definiciones: { corporales: [peso], pruebas: [] },
        bloques: ["medidas"],
        corporales: [{ definicionId: peso.id, estado: "registrado", valor: 80 }],
        pruebas: [],
        grasaPorPliegues: null,
        destacados: [],
        conclusion: "Conclusión sintética",
      },
    },
  }
}

it("Publicar pide confirmación y cancelar conserva el borrador sin publicarlo", async () => {
  const falsa = api()
  await abrirNueva(falsa)
  await fireEvent.press(screen.getByRole("button", { name: "Publicar" }))
  expect(falsa.publicar).not.toHaveBeenCalled()
  expect(screen.getByRole("header", { name: "¿Publicar la valoración?" })).toBeOnTheScreen()
  expect(screen.getByText(/El cliente verá esta valoración y recibirá un aviso/)).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }))
  expect(screen.queryByRole("button", { name: "Sí, publicar" })).toBeNull()
  expect(screen.getByLabelText("Peso (kg)")).toBeOnTheScreen()
  expect(screen.getByText("Guardado")).toBeOnTheScreen()
  expect(falsa.publicar).not.toHaveBeenCalled()
})

it("confirmar una publicación lenta bloquea el diálogo y envía una sola vez", async () => {
  const falsa = api()
  let terminar!: (publicacion: PublicacionValoracion) => void
  falsa.publicar.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        terminar = resolve
      }),
  )
  falsa.leer.mockResolvedValue(publicada())
  await abrirNueva(falsa)
  await fireEvent.press(screen.getByRole("button", { name: "Publicar" }))
  const confirmar = screen.getByRole("button", { name: "Sí, publicar" })
  await fireEvent.press(confirmar)
  expect(confirmar).toBeDisabled()
  expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled()
  await fireEvent.press(confirmar)
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }))
  expect(falsa.publicar).toHaveBeenCalledTimes(1)
  await act(async () => terminar(publicada().publicacion!))
  expect(await screen.findByRole("button", { name: "Corregir" })).toBeOnTheScreen()
})

it("publicar exige lo guardado y un reintento reutiliza la misma operación", async () => {
  const falsa = api()
  await abrirNueva(falsa)
  await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "80")
  expect(screen.queryByRole("button", { name: "Publicar" })).toBeNull()
  expect(screen.getByText("Guarda los cambios para poder publicar.")).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }))
  await screen.findByText("Guardado")
  falsa.publicar.mockRejectedValueOnce(new ErrorDeRed())
  falsa.publicar.mockResolvedValueOnce(publicada().publicacion!)
  await fireEvent.press(screen.getByRole("button", { name: "Publicar" }))
  await fireEvent.press(screen.getByRole("button", { name: "Sí, publicar" }))
  expect(await screen.findByText(/No hemos podido conectar/)).toBeTruthy()
  falsa.leer.mockResolvedValue(publicada())
  await fireEvent.press(screen.getByRole("button", { name: "Publicar" }))
  expect(falsa.publicar).toHaveBeenCalledTimes(1)
  await fireEvent.press(screen.getByRole("button", { name: "Sí, publicar" }))
  expect(await screen.findByRole("button", { name: "Corregir" })).toBeTruthy()
  const [primera, segunda] = falsa.publicar.mock.calls
  expect(segunda![2].operacionId).toBe(primera![2].operacionId)
  expect(segunda![2]).toMatchObject({ revision: 2, sustituyePublicacionId: null })
  expect(screen.getByText(/Notas internas: Nota interna sintética/)).toBeTruthy()
})

it("corregir una publicación abre un borrador de la misma visita que la sustituye", async () => {
  const falsa = api()
  falsa.listar.mockResolvedValue({
    total: 1,
    valoraciones: [
      {
        id: VISITA,
        tipo: "inicial",
        estado: "publicada",
        fechaToma: "2026-09-24",
        publicadaEn: "2026-09-24T12:00:00.000Z",
        numeroPublicacion: 1,
      },
    ],
  })
  falsa.leer.mockResolvedValue(publicada())
  const correccion = visita(4, { peso: 80 })
  correccion.estado = "corrigiendo"
  correccion.borrador!.corrigePublicacionId = PUBLICACION
  falsa.crear.mockResolvedValue(correccion)
  await render(<ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} />)
  await fireEvent.press(await screen.findByRole("button", { name: /Inicial del .*Publicada/ }))
  await fireEvent.press(await screen.findByRole("button", { name: "Corregir" }))
  expect(await screen.findByText("Corrección de la valoración")).toBeTruthy()
  expect(falsa.crear).toHaveBeenCalledWith(CLIENTE, {
    operacionId: expect.any(String),
    corrigePublicacionId: PUBLICACION,
  })
  falsa.publicar.mockResolvedValueOnce({ ...publicada(2).publicacion!, sustituyeId: PUBLICACION })
  await fireEvent.press(screen.getByRole("button", { name: "Publicar la corrección" }))
  expect(falsa.publicar).not.toHaveBeenCalled()
  expect(screen.getByRole("header", { name: "¿Publicar la corrección?" })).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Sí, publicar" }))
  await waitFor(() =>
    expect(falsa.publicar).toHaveBeenCalledWith(
      CLIENTE,
      VISITA,
      expect.objectContaining({ sustituyePublicacionId: PUBLICACION }),
    ),
  )
})

it("una revisión pautada se crea con la pauta que cumple y solo con bloques disponibles", async () => {
  const falsa = api()
  falsa.listar.mockResolvedValue({
    total: 1,
    valoraciones: [
      {
        id: VISITA,
        tipo: "inicial",
        estado: "publicada",
        fechaToma: "2026-09-24",
        publicadaEn: "2026-09-24T12:00:00.000Z",
        numeroPublicacion: 1,
      },
    ],
  })
  falsa.proximaRevision.mockResolvedValue({
    revision: 3,
    pauta: { fecha: null, intervaloSemanas: 6, bloques: ["medidas", "pliegues"] },
    cumplidaPorId: null,
    actualizadaEn: "2026-09-24T12:00:00.000Z",
  })
  await render(<ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} />)
  expect(await screen.findByText("Próxima revisión: Cada 6 semanas")).toBeTruthy()
  await fireEvent.press(
    screen.getByRole("button", { name: "Hacer la revisión pautada (Cada 6 semanas)" }),
  )
  await waitFor(() =>
    expect(falsa.crear).toHaveBeenCalledWith(CLIENTE, {
      operacionId: expect.any(String),
      tipo: "revision",
      fechaToma: expect.any(String),
      bloques: ["medidas"],
      anteriorId: VISITA,
      cumplePauta: 3,
    }),
  )
})

it("una nueva revisión deja elegir los bloques y no crea nada sin ninguno", async () => {
  const falsa = api()
  falsa.listar.mockResolvedValue({
    total: 1,
    valoraciones: [
      {
        id: VISITA,
        tipo: "inicial",
        estado: "publicada",
        fechaToma: "2026-09-24",
        publicadaEn: "2026-09-24T12:00:00.000Z",
        numeroPublicacion: 1,
      },
    ],
  })
  await render(<ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Nueva revisión" }))
  await fireEvent.press(screen.getByRole("checkbox", { name: "Medidas" }))
  expect(
    screen.getByRole("button", { name: "Crear revisión" }).props.accessibilityState,
  ).toMatchObject({ disabled: true })
  expect(screen.getByText(/Elige al menos un bloque/)).toBeTruthy()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Medidas" }))
  expect(screen.queryByText(/Elige al menos un bloque/)).toBeNull()
  expect(
    screen.getByRole("button", { name: "Crear revisión" }).props.accessibilityState,
  ).toMatchObject({ disabled: false })
  expect(falsa.crear).not.toHaveBeenCalled()
})

it("una revisión muestra solo pliegues anteriores compatibles y jamás copia sus resultados", async () => {
  const pliegue: DefinicionCorporal = {
    ...peso,
    id: nuevoId(),
    nombre: "Tríceps",
    bloque: "pliegues",
    magnitud: "pliegue",
    unidad: "mm",
    instrumento: "Plicómetro",
  }
  const otro: DefinicionCorporal = { ...pliegue, id: nuevoId(), nombre: "Abdominal" }
  const anterior = publicada()
  const doc = anterior.publicacion!.documento
  doc.definiciones.corporales = [pliegue, otro]
  doc.bloques = ["pliegues"]
  doc.corporales = [
    { definicionId: pliegue.id, estado: "registrado", valor: 12.15 },
    { definicionId: otro.id, estado: "registrado", valor: 34.5 },
  ]
  const actual = visita()
  actual.id = nuevoId()
  actual.tipo = "revision"
  actual.anteriorId = anterior.id
  actual.borrador!.fechaToma = "2026-10-24"
  const borrador = actual.borrador!.documento
  borrador.bloques = ["pliegues"]
  borrador.definiciones.corporales = [
    { ...pliegue, nombre: "Brazo" },
    { ...otro, version: 2 },
  ]
  borrador.corporales = [
    { definicionId: pliegue.id, estado: "pendiente" },
    { definicionId: otro.id, estado: "pendiente" },
  ]
  const falsa = api({ corporales: borrador.definiciones.corporales, revision: 1, pruebas: [] })
  falsa.listar.mockResolvedValue({
    total: 1,
    valoraciones: [
      {
        id: anterior.id,
        estado: "publicada",
        tipo: "inicial",
        fechaToma: anterior.publicacion!.fechaToma,
        publicadaEn: anterior.publicacion!.publicadaEn,
        numeroPublicacion: 1,
      },
    ],
  })
  falsa.crear.mockResolvedValue(actual)
  falsa.leer.mockResolvedValue(anterior)
  await render(<ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Nueva revisión" }))
  await fireEvent.press(screen.getByRole("button", { name: "Crear revisión" }))
  expect(await screen.findByText("24 sep 2026 · 12,15 mm")).toBeTruthy()
  expect(screen.queryByText(/34,5/)).toBeNull()
  const valor = screen.getByLabelText("Valor adoptado (mm) — Brazo")
  expect(valor).toHaveProp("value", "")
  await fireEvent.changeText(valor, "12,21")
  expect(screen.getByText("+0,06 mm")).toBeTruthy()
  expect(falsa.cambiar).not.toHaveBeenCalled()
  expect(falsa.publicar).not.toHaveBeenCalled()
})

it("ofrece el plicómetro desde la primera visita sin crear medidas ni publicar por defecto", async () => {
  const falsa = api({ revision: 0, corporales: [], pruebas: [] })
  await render(<ValoracionesProfesional clienteId={CLIENTE} api={falsa} nuevoId={nuevoId} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Configurar plicómetro" }))
  await fireEvent.changeText(screen.getByLabelText("Nombres de los pliegues"), "Punto A\nPunto B")
  await fireEvent.press(screen.getByRole("button", { name: "Añadir a la plantilla" }))
  expect(falsa.guardarPlantilla).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Guardar plantilla" }))
  await waitFor(() => expect(falsa.guardarPlantilla).toHaveBeenCalledTimes(1))
  expect(falsa.guardarPlantilla.mock.calls[0]![1].corporales.map((d) => d.nombre)).toEqual([
    "Punto A",
    "Punto B",
  ])
  expect(falsa.crear).not.toHaveBeenCalled()
})

it("alta guiada: espera el consentimiento, va a las seis fotos, guarda el peso y sigue con la cinta", async () => {
  const falsa = api({ revision: 0, corporales: [], pruebas: [] })
  let vigente = false
  const consentimiento = jest.fn(async () => ({
    vigente,
    version: null,
    aceptadoEn: null,
    retiradoEn: null,
    versionVigente: "test",
  }))
  const v = visita()
  const doc = v.borrador!.documento
  doc.bloques = [...PASOS_INICIALES]
  doc.definiciones = protocoloInicial(nuevoId)
  doc.corporales = doc.definiciones.corporales.map((d) => ({
    definicionId: d.id,
    estado: "pendiente",
  }))
  doc.pruebas = doc.definiciones.pruebas.map((d) => ({ definicionId: d.id, estado: "pendiente" }))
  falsa.crear.mockResolvedValue(v)
  falsa.cambiar.mockImplementation(async (_c, _id, datos) => ({
    ...v,
    borrador: { ...v.borrador!, revision: 2, documento: { ...doc, ...datos.contenido } },
  }))
  const medios = {
    fotosDeValoracion: jest.fn(async () => ({ fotos: [] })),
  } as unknown as import("./medios-api").ApiMedios
  await render(
    <ValoracionesProfesional
      clienteId={CLIENTE}
      api={falsa}
      medios={medios}
      nuevoId={nuevoId}
      iniciarInicial
      consentimiento={consentimiento}
    />,
  )
  const comprobar = await screen.findByText("Comprobar ahora")
  expect(falsa.crear).not.toHaveBeenCalled()
  vigente = true
  await fireEvent.press(comprobar)
  await screen.findByText("0 de 6 poses guardadas")
  expect(falsa.crear).toHaveBeenCalledTimes(1)
  expect(falsa.crear).toHaveBeenCalledWith(
    CLIENTE,
    expect.objectContaining({ tipo: "inicial", protocoloInicial: true, bloques: PASOS_INICIALES }),
  )
  await fireEvent.press(screen.getByText("Siguiente · Peso en báscula"))
  await fireEvent.changeText(screen.getByLabelText("Peso (kg), Báscula de bioimpedancia"), "72,3")
  await fireEvent.press(screen.getByText("Siguiente · Perímetros"))
  await screen.findByLabelText("Brazo · derecha (cm)")
  expect(falsa.cambiar.mock.calls[0]![2].contenido.corporales[0]).toMatchObject({
    estado: "registrado",
    valor: 72.3,
  })
  await fireEvent.press(screen.getByText("Siguiente · Plicómetro"))
  await screen.findByText("0 de 4 puntos revisados")
  await fireEvent.press(screen.getByText("Siguiente · Pruebas físicas"))
  await fireEvent.press(screen.getByText("Revisar y publicar"))
  await screen.findByText("Resumen de la visita")
  expect(falsa.publicar).not.toHaveBeenCalled()
}, 30000)
