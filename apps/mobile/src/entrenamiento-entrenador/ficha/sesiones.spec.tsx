import { fireEvent, render, screen } from "@testing-library/react-native"
import type { ListadoResultados, Molestia } from "@alpha-omega/shared"

import { SesionesDelCliente } from "./sesiones"

const mockPintarTarjeta = jest.fn()
jest.mock("../../componentes/pulsable", () => {
  const { Pulsable } = jest.requireActual<typeof import("../../componentes/pulsable")>(
    "../../componentes/pulsable",
  )
  return {
    Pulsable: (props: React.ComponentProps<typeof Pulsable>) => {
      mockPintarTarjeta(props.accessibilityLabel)
      return <Pulsable {...props} />
    },
  }
})

const resultados: ListadoResultados["resultados"] = ["Empuje", "Tracción"].map((nombre) => ({
  agenda: {
    id: nombre,
    clienteId: "cliente",
    fechaOriginal: "2026-10-01",
    fechaActual: "2026-10-01",
    estado: "cerrada",
    revision: 0,
  },
  resultado: {
    sesionId: nombre,
    revisionPrescripcion: 0,
    enviadoEn: "2026-10-01T10:00:00Z",
    notas: null,
    prescripcion: {
      nombre,
      ejercicios: [
        {
          id: "cal",
          ejercicioId: "movilidad",
          nombre: "Movilidad",
          indicaciones: null,
          seccion: "calentamiento",
          series: [{ id: "cal", tipoMedicion: "tiempo", pesoKg: null, segundos: 60 }],
        },
        {
          id: "principal",
          ejercicioId: "remo",
          nombre: "Remo",
          indicaciones: null,
          rir: { min: 3, max: 4 },
          series: ["bien", "rir", "reps", "omitida"].map((id) => ({
            id,
            tipoMedicion: "repeticiones",
            pesoKg: 20,
            repeticiones: 8,
          })),
        },
      ],
    },
    series: [
      {
        serieId: "cal",
        hecha: true,
        valores: { tipoMedicion: "tiempo", pesoKg: null, segundos: 60 },
      },
      {
        serieId: "bien",
        hecha: true,
        valores: { tipoMedicion: "repeticiones", pesoKg: 22.5, repeticiones: 8, rir: 3 },
      },
      {
        serieId: "rir",
        hecha: true,
        valores: { tipoMedicion: "repeticiones", pesoKg: 20, repeticiones: 8, rir: 1 },
      },
      {
        serieId: "reps",
        hecha: true,
        valores: { tipoMedicion: "repeticiones", pesoKg: 20, repeticiones: 6, rir: 3 },
      },
      { serieId: "omitida", hecha: false, omitida: true },
    ],
  },
}))

it("abre cualquier sesión enviada sin etiquetas, filtro ni consultas de revisión", async () => {
  const abrir = jest.fn()
  await render(<SesionesDelCliente resultados={resultados} molestias={[]} abrir={abrir} />)
  expect(screen.queryAllByText(/revis/i)).toHaveLength(0)
  expect(screen.queryByRole("button", { name: "Todas" })).toBeNull()
  expect(screen.queryAllByLabelText(/revis/i)).toHaveLength(0)
  expect(screen.queryByLabelText("Comentario sobre la sesión")).toBeNull()
  expect(screen.queryByRole("button", { name: "Sesión anterior" })).toBeNull()
  for (const nombre of ["Empuje", "Tracción"]) {
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${nombre} ·`) }))
    expect(abrir).toHaveBeenLastCalledWith(nombre)
  }
})

it("representa cada serie de trabajo y comunica RIR bajo, carga y molestia", async () => {
  await render(
    <SesionesDelCliente
      resultados={[resultados[0]!]}
      molestias={[
        {
          id: "m",
          sesionId: "Empuje",
          ejercicioPrescritoId: "principal",
          estado: "abierta",
        } as Molestia,
      ]}
      abrir={jest.fn()}
    />,
  )
  expect(screen.getAllByTestId(/^serie-resumen-/)).toHaveLength(4)
  expect(screen.getByTestId("serie-resumen-bien")).toHaveStyle({
    width: 14,
    height: 14,
    borderRadius: 4,
  })
  expect(screen.getByTestId("serie-resumen-rir")).toHaveStyle({ borderStyle: "dashed" })
  expect(screen.getByTestId("serie-resumen-reps")).toHaveStyle({ borderStyle: "dashed" })
  expect(screen.getByLabelText("Serie 4, omitida")).toBeOnTheScreen()
  expect(screen.getByText("1 serie con RIR bajo")).toBeOnTheScreen()
  expect(screen.getByText("Cargas que suben")).toBeOnTheScreen()
  expect(screen.getByText("Molestia pendiente")).toBeOnTheScreen()
})

it("incorpora nuevas sesiones sin filtrar y muestra el vacío solo sin envíos", async () => {
  const vista = (lista: typeof resultados) => (
    <SesionesDelCliente resultados={lista} molestias={[]} abrir={jest.fn()} />
  )
  await render(vista([resultados[1]!]))
  expect(screen.getByRole("button", { name: /^Tracción ·/ })).toBeOnTheScreen()
  await screen.rerender(vista(resultados))
  expect(screen.getAllByRole("button")).toHaveLength(2)
  await screen.rerender(vista([]))
  expect(screen.getByText("El cliente aún no ha enviado ninguna sesión.")).toBeOnTheScreen()
})

it("ignora marcas históricas de revisión y permite abrir ambas sesiones", async () => {
  const abrir = jest.fn()
  const lista = resultados.map((r, i) => ({
    ...r,
    revisadaEn: i === 0 ? null : "2026-10-01T12:00:00Z",
  }))
  await render(<SesionesDelCliente resultados={lista} molestias={[]} abrir={abrir} />)
  expect(screen.queryAllByText(/revis/i)).toHaveLength(0)
  expect(screen.queryAllByLabelText(/revis/i)).toHaveLength(0)
  expect(screen.getAllByRole("button")).toHaveLength(2)
  await fireEvent.press(screen.getByRole("button", { name: /^Tracción ·/ }))
  expect(abrir).toHaveBeenCalledWith("Tracción")
})

it("virtualiza el historial de 60 sesiones sin montar todas sus series", async () => {
  const historial = Array.from({ length: 60 }, (_, i) => ({
    ...resultados[0]!,
    agenda: { ...resultados[0]!.agenda, id: `sesion-${i}` },
  }))
  await render(<SesionesDelCliente resultados={historial} molestias={[]} abrir={jest.fn()} />)
  expect(screen.getAllByRole("button").length).toBeLessThan(20)
  expect(screen.getByTestId("historial-sesiones")).toBeOnTheScreen()
})

it("conserva las tarjetas al actualizar estado ajeno al historial", async () => {
  const abrir = jest.fn()
  const molestias: Molestia[] = []
  const vista = () => (
    <SesionesDelCliente resultados={resultados} molestias={molestias} abrir={abrir} />
  )
  await render(vista())
  mockPintarTarjeta.mockClear()
  await screen.rerender(vista())
  expect(mockPintarTarjeta).not.toHaveBeenCalled()
})

const seis = (rir = 0): typeof resultados =>
  Array.from({ length: 6 }, (_, i) => {
    const visita = resultados[i % 2]!
    const id = "sesion-" + i
    return {
      ...visita,
      agenda: { ...visita.agenda, id, fechaActual: "2026-10-0" + (i + 1) },
      resultado: {
        ...visita.resultado,
        sesionId: id,
        series: visita.resultado.series.map((s) =>
          s.serieId === "bien" && s.hecha ? { ...s, valores: { ...s.valores, rir } } : s,
        ),
      },
    }
  })

it("encuentra un ejercicio en una fecha, indica la mejor serie real y abre la sesión exacta", async () => {
  const abrir = jest.fn()
  await render(<SesionesDelCliente resultados={seis()} molestias={[]} abrir={abrir} />)
  const campo = screen.getByLabelText("Buscar en sesiones")
  await fireEvent.changeText(campo, "remo 02/10")
  expect(screen.getByText("22,5 kg × 8 · RIR 0")).toBeOnTheScreen()
  expect(screen.getByText("1 sesión")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: /^Tracción ·/ }))
  expect(abrir).toHaveBeenCalledWith("sesion-1", "principal")
  await fireEvent.changeText(campo, "  traccion  ")
  expect(screen.getAllByRole("button", { name: /^Tracción ·/ })).toHaveLength(3)
  await fireEvent.changeText(campo, "movilidad remo")
  expect(screen.getByText("Sin coincidencias")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Borrar búsqueda" }))
  expect(screen.getAllByRole("button", { name: /^(Tracción|Empuje) ·/ })).toHaveLength(6)
})

it("respeta el máximo de RIR y los ejercicios de tiempo al buscar", async () => {
  await render(<SesionesDelCliente resultados={seis(5)} molestias={[]} abrir={jest.fn()} />)
  const campo = screen.getByLabelText("Buscar en sesiones")
  await fireEvent.changeText(campo, "01/10 remo")
  expect(screen.getByText("22,5 kg × 8 · RIR 5+")).toBeOnTheScreen()
  await fireEvent.changeText(campo, "01/10 movilidad")
  expect(screen.getByText("60 s")).toBeOnTheScreen()
})

it("evita dibujar filas de cuadrados verdes cuando todas las series cumplen el objetivo", async () => {
  const lista = seis(4)
  const visita = lista[0]!
  visita.resultado.series = visita.resultado.series.map((s) => ({
    serieId: s.serieId,
    hecha: true as const,
    valores: { tipoMedicion: "repeticiones" as const, repeticiones: 8, pesoKg: 20, rir: 3 },
  }))
  await render(<SesionesDelCliente resultados={[visita]} molestias={[]} abrir={jest.fn()} />)
  expect(screen.queryAllByTestId(/^serie-resumen-/)).toHaveLength(0)
  expect(screen.getByText(/4 de 4 series/)).toBeOnTheScreen()
})

it("no marca una sesión como cumplida si falta el RIR solicitado", async () => {
  const visita = seis()[0]!
  visita.resultado.series = visita.resultado.series.map((s) => ({
    serieId: s.serieId,
    hecha: true as const,
    valores: {
      tipoMedicion: "repeticiones" as const,
      repeticiones: 8,
      pesoKg: 20,
      rir: s.serieId === "bien" ? null : 3,
    },
  }))
  await render(<SesionesDelCliente resultados={[visita]} molestias={[]} abrir={jest.fn()} />)
  expect(screen.getByText("1 serie sin RIR")).toBeOnTheScreen()
  expect(screen.getByLabelText("Serie 1, sin RIR")).toBeOnTheScreen()
})
it("las sesiones largas mantienen el resumen de cada excepción sin un indicador por serie", async () => {
  const visita = seis()[0]!
  const principal = visita.resultado.prescripcion.ejercicios[1]!
  visita.resultado.prescripcion = {
    ...visita.resultado.prescripcion,
    ejercicios: [
      {
        ...principal,
        series: [
          ...principal.series,
          ...Array.from({ length: 10 }, (_, i) => ({ ...principal.series[0]!, id: "otra" + i })),
        ],
      },
    ],
  }
  await render(<SesionesDelCliente resultados={[visita]} molestias={[]} abrir={jest.fn()} />)
  expect(screen.queryAllByTestId(/^serie-resumen-/)).toHaveLength(0)
  expect(screen.getByText("2 series con RIR bajo")).toBeOnTheScreen()
  expect(screen.getByText("1 serie omitida")).toBeOnTheScreen()
  expect(screen.getByText(/3 de 14 series/)).toBeOnTheScreen()
})
