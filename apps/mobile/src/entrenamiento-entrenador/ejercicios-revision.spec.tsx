import { fireEvent, render, screen } from "@testing-library/react-native"
import type { ListadoResultados } from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { EjerciciosRevision } from "./ejercicios-revision"

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}))

// Sustituye «la revisión observa $estado frente a la última semana con datos».
it.each([
  { pesos: [60, 57.5], estado: "Progresa" },
  { pesos: [60, 60], estado: null },
  { pesos: [60, 62.5], estado: null },
  { pesos: [60, 60, 60], estado: "Estancado" },
  { pesos: [60, 62.5, 65], estado: "Baja" },
  { pesos: [80, 60, 60, 60], estado: "Estancado", revisar: 1 },
  { pesos: [80, 60, 60, 60], estado: "Estancado", revisar: 1, mismoDia: true },
])(
  "la revisión observa $estado con las sesiones anteriores (revisar: $revisar, mismo día: $mismoDia)",
  async ({ pesos, estado, revisar = 0, mismoDia = false }) => {
    const resultados = pesos.map((pesoKg, i) => ({
      agenda: { fechaActual: mismoDia ? "2026-10-28" : `2026-10-${28 - i}` },
      resultado: {
        sesionId: `sesion-${i}`,
        enviadoEn: mismoDia ? `2026-10-28T${15 - i}:00:00Z` : `2026-10-${28 - i}T12:00:00Z`,
        revisionPrescripcion: 0,
        notas: null,
        prescripcion: {
          nombre: "Empuje",
          ejercicios: [
            {
              id: "prescrito",
              ejercicioId: "press",
              nombre: "Press inclinado",
              seccion: "principal",
              indicaciones: null,
              tipoCarga: "conCargaExterna",
              rir: { min: 2, max: 2 },
              series: [
                {
                  id: "serie",
                  tipoMedicion: "repeticiones",
                  pesoKg: 60,
                  repeticiones: 8,
                  repeticionesMax: 10,
                },
              ],
            },
            {
              id: "aproximacion",
              ejercicioId: "calentamiento",
              nombre: "Aproximaciones",
              seccion: "calentamiento",
              indicaciones: null,
              series: [{ id: "cal", tipoMedicion: "repeticiones", pesoKg: 100, repeticiones: 10 }],
            },
          ],
        },
        series: [
          {
            serieId: "serie",
            hecha: true,
            valores: { tipoMedicion: "repeticiones", pesoKg, repeticiones: 10, rir: null },
          },
          {
            serieId: "cal",
            hecha: true,
            valores: { tipoMedicion: "repeticiones", pesoKg: i === 0 ? 100 : 50, repeticiones: 10 },
          },
        ],
      },
    })) as ListadoResultados["resultados"]
    const api = {
      comentarios: async () => ({ comentarios: [] }),
      molestias: async () => ({ molestias: [], total: 0 }),
      resultados: jest.fn(async () => ({ resultados })),
    } as unknown as ApiEntrenamiento
    await render(
      <EjerciciosRevision
        resultado={resultados[revisar]!.resultado}
        clienteId="cliente"
        nombreCliente="David"
        api={api}
        sinAcceso={jest.fn()}
      />,
    )
    if (estado) {
      expect(await screen.findByText(estado)).toBeOnTheScreen()
      expect(screen.getAllByText(estado)).toHaveLength(1)
    } else {
      expect(await screen.findByText("Press inclinado")).toBeOnTheScreen()
      expect(screen.queryByText(/^(Progresa|Estancado|Baja)$/)).toBeNull()
    }
    expect(screen.queryByText(/Próxima vez|Sube/)).toBeNull()
    expect(api.resultados).toHaveBeenCalledWith(
      "cliente",
      60,
      expect.objectContaining({ aborted: false }),
    )
  },
)

it.each([
  {
    marca: "remo",
    prescrito: undefined,
    titulo: "Mejor serie · Ejercicio 4/4",
    nombre: "Remo pesado",
    etiqueta: /RIR 0.*Mejor serie de la sesión/,
  },
  {
    marca: undefined,
    prescrito: "c",
    titulo: "Ejercicio 3/4",
    nombre: "Remo ligero",
    etiqueta: /RIR 3.*Serie de la búsqueda/,
  },
])(
  "lleva a $nombre, destaca su serie y conserva el orden y las notas al restaurar",
  async ({ marca, prescrito, titulo, nombre, etiqueta }) => {
    const ejercicio = (id: string, ejercicioId: string, nombre: string, seccion = "principal") => ({
      id,
      ejercicioId,
      nombre,
      compuesto: true,
      seccion,
      indicaciones: null,
      series: [{ id: "s-" + id, tipoMedicion: "repeticiones", pesoKg: 50, repeticiones: 8 }],
    })
    const ejercicios = [
      ejercicio("a", "remo", "Remo previo", "calentamiento"),
      ejercicio("b", "banca", "Press de banca"),
      ejercicio("c", "remo", "Remo ligero"),
      ejercicio("d", "remo", "Remo pesado"),
    ]
    const resultado = {
      sesionId: "dia",
      enviadoEn: "2026-10-28T15:00:00Z",
      revisionPrescripcion: 0,
      notas: null,
      prescripcion: { nombre: "Fuerza", ejercicios },
      series: ejercicios.map((e, i) => ({
        serieId: e.series[0]!.id,
        hecha: true,
        valores: {
          tipoMedicion: "repeticiones",
          pesoKg: [90, 80, 62.5, 62.5][i],
          repeticiones: i === 3 ? 10 : 8,
          rir: i === 3 ? 0 : 3,
        },
      })),
    } as ListadoResultados["resultados"][number]["resultado"]
    const api = {
      comentarios: async () => ({ comentarios: [] }),
      molestias: async () => ({ molestias: [], total: 0 }),
      resultados: async () => ({ resultados: [] }),
      comentar: jest.fn(),
    } as unknown as ApiEntrenamiento
    await render(
      <EjerciciosRevision
        marca={marca}
        prescrito={prescrito}
        resultado={resultado}
        clienteId="cliente"
        nombreCliente="Clara"
        api={api}
        sinAcceso={jest.fn()}
      />,
    )
    expect(await screen.findByText(titulo)).toBeOnTheScreen()
    expect(screen.getAllByRole("header")[0]).toHaveTextContent(nombre)
    expect(screen.getByLabelText(etiqueta)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Comentar " + nombre }))
    await fireEvent.changeText(
      screen.getByLabelText("Comentario sobre " + nombre),
      "Revisar el agarre",
    )
    await fireEvent.press(screen.getByRole("button", { name: "Orden original" }))
    expect(screen.getAllByRole("header")[0]).toHaveTextContent("Remo previo")
    expect(screen.queryByLabelText(etiqueta)).toBeNull()
    expect(screen.getByLabelText("Comentario sobre " + nombre)).toHaveDisplayValue(
      "Revisar el agarre",
    )
    expect(api.comentar).not.toHaveBeenCalled()
  },
)
