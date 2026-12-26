import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import type { DietaDelHistorico, DocumentoDieta } from "@alpha-omega/shared"
import { ErrorDePeticion, ErrorDeRed } from "../lib/http"
import type { ApiNutricion } from "./api"
import { PanelDieta } from "./panel-dieta"

jest.mock("../componentes/iconos", () => ({ Icono: () => null }))

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))

const CLIENTE = "20000000-0000-4000-8000-000000000000"
const TODOS = "00000000-0000-4000-8000-000000000001"

function documento(nombre: string): DocumentoDieta {
  return {
    formato: 1,
    nombre,
    tiposDeDia: [
      {
        id: TODOS,
        nombre: "Todos los días",
        objetivo: { kcal: 2000, proteinaG: null, hidratosG: null, grasaG: null },
        comidas: [],
      },
    ],
    semana: Array.from({ length: 7 }, () => TODOS),
    indicaciones: [],
  }
}

function api(cambios: Partial<ApiNutricion>): ApiNutricion {
  const falta = (): never => {
    throw new Error("no se usa")
  }
  return {
    vigente: jest.fn().mockResolvedValue({ dieta: null }),
    borrador: jest.fn().mockResolvedValue({
      borrador: {
        id: "50000000-0000-4000-8000-000000000000",
        clienteId: CLIENTE,
        revision: 3,
        documento: documento("Borrador de octubre"),
        actualizadoEn: "2026-09-24T10:00:00.000Z",
      },
    }),
    historico: jest.fn().mockResolvedValue({ dietas: [], total: 0 }),
    guardar: falta,
    publicar: falta,
    comidas: async () => ({ comidas: [] }),
    registrarComida: falta,
    quitarComida: falta,
    descartar: falta,
    delHistorico: falta,
    ...cambios,
  }
}

it("publicar pide confirmación y reintenta con la misma operación", async () => {
  const publicar = jest
    .fn()
    .mockRejectedValueOnce(new ErrorDeRed("Sin red"))
    .mockResolvedValueOnce({
      id: "50000000-0000-4000-8000-000000000000",
      clienteId: CLIENTE,
      documento: documento("Borrador de octubre"),
      publicadaEn: "2026-09-24T11:00:00.000Z",
    })
  const ids = ["70000000-0000-4000-8000-000000000001", "70000000-0000-4000-8000-000000000002"]
  const nuevoId = jest.fn(() => ids.shift() ?? "sin-id")
  await render(
    <PanelDieta clienteId={CLIENTE} api={api({ publicar })} editar={jest.fn()} nuevoId={nuevoId} />,
  )

  await fireEvent.press(await screen.findByRole("button", { name: "Publicar" }))
  expect(screen.getByText(/el cliente verá «Borrador de octubre»/)).toBeOnTheScreen()
  expect(publicar).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Confirmar y publicar" }))
  expect(await screen.findByText(/no se publicará dos veces/)).toBeOnTheScreen()
  expect(screen.getByRole("alert")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Confirmar y publicar" }))
  await waitFor(() => expect(publicar).toHaveBeenCalledTimes(2))
  expect(publicar.mock.calls[1]).toEqual(publicar.mock.calls[0])
  expect(publicar.mock.calls[0]).toEqual([CLIENTE, "70000000-0000-4000-8000-000000000001", 3])
  expect(await screen.findByText("Dieta publicada. El cliente ya la ve.")).toBeOnTheScreen()
})

it("permite recuperar dietas del histórico posteriores a la primera página", async () => {
  const dietas = Array.from({ length: 21 }, (_, n) => ({
    id: `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    nombre: `Dieta histórica ${n + 1}`,
    estado: "archivada" as const,
    publicadaEn: "2026-09-01T10:00:00.000Z",
    archivadaEn: "2026-09-24T10:00:00.000Z",
    publicadaPor: { id: CLIENTE, nombre: "Profesional" },
  }))
  const historico = jest.fn(async (_cliente, desplazamiento) => ({
    dietas: dietas.slice(desplazamiento, desplazamiento + 20),
    total: 21,
  }))
  await render(
    <PanelDieta
      clienteId={CLIENTE}
      api={api({ historico })}
      editar={jest.fn()}
      nuevoId={() => CLIENTE}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Ver más dietas" }))
  expect(await screen.findByText("Dieta histórica 21")).toBeOnTheScreen()
  expect(historico).toHaveBeenLastCalledWith(CLIENTE, 20)
})

it("sin borrador ofrece editar la vigente o empezar de cero, y abre el histórico en lectura", async () => {
  const editar = jest.fn()
  const delHistorico = jest.fn().mockResolvedValue({
    id: "60000000-0000-4000-8000-000000000000",
    clienteId: CLIENTE,
    nombre: "Septiembre",
    estado: "archivada",
    publicadaEn: "2026-09-01T10:00:00.000Z",
    archivadaEn: "2026-09-24T10:00:00.000Z",
    publicadaPor: { id: "80000000-0000-4000-8000-000000000000", nombre: "Marta" },
    documento: documento("Septiembre"),
  })
  await render(
    <PanelDieta
      clienteId={CLIENTE}
      editar={editar}
      nuevoId={jest.fn()}
      api={api({
        borrador: jest.fn().mockResolvedValue({ borrador: null }),
        vigente: jest.fn().mockResolvedValue({
          dieta: {
            id: "90000000-0000-4000-8000-000000000000",
            clienteId: CLIENTE,
            documento: documento("Octubre"),
            publicadaEn: "2026-09-24T10:00:00.000Z",
          },
        }),
        historico: jest.fn().mockResolvedValue({
          total: 2,
          dietas: [
            {
              id: "90000000-0000-4000-8000-000000000000",
              nombre: "Octubre",
              estado: "publicada",
              publicadaEn: "2026-09-24T10:00:00.000Z",
              archivadaEn: null,
              publicadaPor: { id: "80000000-0000-4000-8000-000000000000", nombre: "Marta" },
            },
            {
              id: "60000000-0000-4000-8000-000000000000",
              nombre: "Septiembre",
              estado: "archivada",
              publicadaEn: "2026-09-01T10:00:00.000Z",
              archivadaEn: "2026-09-24T10:00:00.000Z",
              publicadaPor: { id: "80000000-0000-4000-8000-000000000000", nombre: "Marta" },
            },
          ],
        }),
        delHistorico,
      })}
    />,
  )
  await fireEvent.press(
    await screen.findByRole("button", { name: "Editar a partir de la vigente" }),
  )
  expect(editar).toHaveBeenCalledWith("vigente")
  await fireEvent.press(screen.getByRole("button", { name: "Nueva dieta desde cero" }))
  expect(editar).toHaveBeenCalledWith("nueva")
  await fireEvent.press(screen.getByRole("button", { name: "Ver Septiembre" }))
  expect(await screen.findByText("DIETA ANTERIOR · SOLO LECTURA")).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Editar Septiembre" })).toBeNull()
})

it("la vista previa del borrador distingue las indicaciones del cálculo privado", async () => {
  const publicar = jest.fn()
  const plan = documento("Semana de enero")
  plan.nota = "Trae las dudas a consulta"
  plan.suplementos = [{ nombre: "Ejemplo", dosis: "Dosis escrita" }]
  plan.calculo = {
    sexo: "mujer",
    pesoKg: 76,
    alturaCm: 172,
    edad: 36,
    grasaPct: null,
    factorActividad: 1.55,
    nota: "Texto solo profesional",
  }
  const borrador = jest.fn().mockResolvedValue({
    borrador: {
      id: CLIENTE,
      clienteId: CLIENTE,
      revision: 1,
      documento: plan,
      actualizadoEn: "2026-09-24T10:00:00.000Z",
    },
  })
  await render(
    <PanelDieta
      clienteId={CLIENTE}
      api={api({ borrador, publicar })}
      editar={jest.fn()}
      nuevoId={jest.fn()}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Vista previa" }))
  expect(screen.getByText("Vista del cliente")).toBeOnTheScreen()
  expect(screen.getByText("Trae las dudas a consulta")).toBeOnTheScreen()
  expect(screen.getByText("Ejemplo · Dosis escrita")).toBeOnTheScreen()
  expect(screen.queryByText("Texto solo profesional")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar vista previa" }))
  expect(screen.getByRole("button", { name: "Publicar" })).toBeOnTheScreen()
  expect(publicar).not.toHaveBeenCalled()
})

const archivada = (n: number): DietaDelHistorico => ({
  id: "60000000-0000-4000-8000-00000000000" + n,
  clienteId: CLIENTE,
  nombre: "Anterior " + n,
  estado: "archivada",
  publicadaEn: "2026-09-01T10:00:00.000Z",
  archivadaEn: "2026-09-24T10:00:00.000Z",
  publicadaPor: { id: CLIENTE, nombre: "Profesional" },
  documento: {
    ...documento("Plan " + n),
    nota: "Nota " + n,
    suplementos: [{ nombre: "Ejemplo " + n, dosis: null }],
  },
})
const historico = async () => ({ total: 2, dietas: [archivada(1), archivada(2)] })

it("abre solo la última petición al revisar el historial y muestra las notas y los suplementos", async () => {
  let resolver!: (dieta: DietaDelHistorico) => void
  const pendiente = new Promise<DietaDelHistorico>((r) => {
    resolver = r
  })
  const delHistorico = jest.fn().mockReturnValueOnce(pendiente).mockResolvedValueOnce(archivada(2))
  await render(
    <PanelDieta
      clienteId={CLIENTE}
      api={api({ historico, delHistorico })}
      editar={jest.fn()}
      nuevoId={jest.fn()}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Ver Anterior 1" }))
  await fireEvent.press(screen.getByRole("button", { name: "Ver Anterior 2" }))
  await screen.findByText("Plan 2")
  await act(async () => resolver(archivada(1)))
  expect(screen.queryByText("Plan 1")).toBeNull()
  expect(screen.getByText("Nota 2")).toBeOnTheScreen()
  expect(screen.getByText("Ejemplo 2")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar dieta anterior" }))
  expect(screen.queryByText("Plan 2")).toBeNull()
})

it("rechaza el historial que no corresponde a la persona de la ficha", async () => {
  const delHistorico = jest.fn().mockResolvedValue({ ...archivada(1), clienteId: TODOS })
  await render(
    <PanelDieta
      clienteId={CLIENTE}
      api={api({ historico, delHistorico })}
      editar={jest.fn()}
      nuevoId={jest.fn()}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Ver Anterior 1" }))
  expect(await screen.findByText("No se pudo abrir esa dieta.")).toBeOnTheScreen()
  expect(screen.queryByText("Plan 1")).toBeNull()
})

it("el resumen de publicación compara la semana y un conflicto permite recargar el borrador", async () => {
  const anterior = documento("Vigente")
  anterior.tiposDeDia[0]!.objetivo!.kcal = 1800
  anterior.registroComidas = false
  const vigente = jest.fn().mockResolvedValue({
    dieta: {
      id: TODOS,
      clienteId: CLIENTE,
      documento: anterior,
      publicadaEn: "2026-08-01T10:00:00.000Z",
    },
  })
  const publicar = jest.fn().mockRejectedValue(
    new ErrorDePeticion({
      statusCode: 409,
      codigo: "revision_obsoleta",
      message: "El borrador ha cambiado.",
    }),
  )
  await render(
    <PanelDieta
      clienteId={CLIENTE}
      api={api({ vigente, publicar })}
      editar={jest.fn()}
      nuevoId={() => TODOS}
    />,
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Publicar" }))
  expect(screen.getByText("Objetivos distintos en 7 días")).toBeOnTheScreen()
  expect(screen.getByText("Se activa el registro de comidas")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Confirmar y publicar" }))
  await fireEvent.press(await screen.findByRole("button", { name: "Actualizar borrador" }))
  expect(await screen.findByRole("button", { name: "Publicar" })).toBeOnTheScreen()
  expect(vigente).toHaveBeenCalledTimes(2)
  expect(publicar).toHaveBeenCalledTimes(1)
})
