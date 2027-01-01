import { afterEach, beforeEach, describe, it, jest } from "@jest/globals"
import { AppState, Dimensions, Keyboard, type KeyboardEvent } from "react-native"
import { SafeAreaInsetsContext } from "react-native-safe-area-context"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native"
import type {
  ApoyoRegistro,
  Borrador,
  EnviarEntrenamiento,
  GuardarBorrador,
  ListadoResultados,
  ResultadoEntrenamiento,
  SesionCliente,
} from "@alpha-omega/shared"

import type { ApiEntrenamiento } from "./api"
import { almacenDispositivo } from "./almacen-dispositivo"
import { claveSesion, nuevoDocumento } from "./documento-local"
import { RegistroCliente } from "./registro-cliente"
import {
  proponerPersonal,
  personalParaLaProxima,
  type PropuestaPersonal,
} from "./sesion/progreso-personal"
import { desdePrescripcion, registroParaEnviar } from "./registro-modelo"
import * as tablaSeries from "./tabla-series"
import * as molestiaSesion from "./sesion/molestia"
import { ErrorDeRed } from "../lib/http"
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake"

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual<object>("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}))
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}))
jest.mock("expo-crypto", () => ({
  randomUUID: () => jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID(),
}))
// Copia local en memoria: sin cifrado del dispositivo ni SQLite.
const mockFilas = new Map<string, string>()
let mockFalloDeDisco = false
jest.mock("./almacen-dispositivo", () => {
  const { crearAlmacenLocal } =
    jest.requireActual<typeof import("./almacen-local")>("./almacen-local")
  return {
    almacenDispositivo: crearAlmacenLocal(
      {
        leer: async (_c, k) => mockFilas.get(k) ?? null,
        escribir: async (_c, k, v) => {
          if (mockFalloDeDisco) throw new Error("Disco lleno")
          mockFilas.set(k, v)
        },
        borrar: async (_c, k) => {
          mockFilas.delete(k)
        },
        listar: async () => [...mockFilas.keys()],
        limpiar: async () => mockFilas.clear(),
      },
      {
        cifrar: async (_c, _k, t) => t,
        descifrar: async (_c, _k, t) => t,
        olvidar: async () => undefined,
      },
    ),
  }
})
const mockSesion = {
  estado: { fase: "fuera" },
  pedir: () => Promise.reject(new Error("Sin catálogo en la prueba")),
}
jest.mock("../sesion", () => ({ useSesion: () => mockSesion }))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))
jest.mock("./sesion/progreso-personal", () => ({
  MAX_SESIONES: 6,
  proponerPersonal: jest.fn(),
  personalParaLaProxima: jest.fn(),
}))

const CUENTA = "10000000-0000-4000-8000-000000000001"
const ID = "20000000-0000-4000-8000-000000000001"
const SERIE = "30000000-0000-4000-8000-000000000001"
const ventanaOriginal = Dimensions.get("window")
const sesion: SesionCliente = {
  agenda: {
    id: ID,
    clienteId: CUENTA,
    fechaOriginal: "2026-09-14",
    fechaActual: "2026-09-14",
    estado: "abierta",
    revision: 0,
  },
  prescripcion: {
    nombre: "Empuje",
    ejercicios: [
      {
        id: "40000000-0000-4000-8000-000000000001",
        ejercicioId: "50000000-0000-4000-8000-000000000001",
        nombre: "Press banca",
        indicaciones: null,
        series: [{ id: SERIE, tipoMedicion: "repeticiones", pesoKg: 40, repeticiones: 8 }],
      },
    ],
  },
  revisionPrescripcion: 0,
  permiteAjuste: true,
  enviadoEn: null,
  borrador: {
    revision: 1,
    revisionPrescripcion: 0,
    actualizadoEn: "2026-09-14T10:00:00.000Z",
    registro: {
      notas: null,
      checkin: { sensacion: 4, molestia: "nada" },
      inicio: "2026-09-14T09:00:00.000Z",
      cierre: null,
      series: [
        { serieId: SERIE, tipoMedicion: "repeticiones", pesoKg: 40, repeticiones: 8, hecha: true },
      ],
    },
  },
}
const resultado = (envio: EnviarEntrenamiento): ResultadoEntrenamiento => ({
  sesionId: ID,
  prescripcion: sesion.prescripcion,
  revisionPrescripcion: 0,
  enviadoEn: "2026-09-14T11:00:00.000Z",
  notas: envio.registro.notas,
  cierre: envio.registro.cierre ?? null,
  checkin: envio.registro.checkin ?? null,
  inicio: envio.registro.inicio ?? null,
  tiempoActivoSegundos: envio.registro.tiempoActivoSegundos,
  series: [
    {
      serieId: SERIE,
      hecha: true,
      valores: { tipoMedicion: "repeticiones", pesoKg: 40, repeticiones: 8 },
    },
  ],
})
const borradorGuardado = async (_id: string, datos: GuardarBorrador): Promise<Borrador> => ({
  revision: 2,
  revisionPrescripcion: 0,
  registro: datos.registro,
  actualizadoEn: "2026-09-14T10:30:00.000Z",
})

function crearApi() {
  const api = {
    leerCliente: jest.fn(async () => sesion),
    anteriores: jest.fn<ApiEntrenamiento["anteriores"]>(async () => ({ anteriores: [] })),
    resultados: jest.fn<ApiEntrenamiento["resultados"]>(async () => ({ resultados: [] })),
    guardar: jest.fn<ApiEntrenamiento["guardar"]>(),
    enviar: jest.fn<ApiEntrenamiento["enviar"]>(),
    resultado: jest.fn<ApiEntrenamiento["resultado"]>(),
    comentarios: jest.fn(async () => ({ comentarios: [] })),
    molestias: jest.fn(async () => ({ molestias: [] })),
    avisarMolestia: jest.fn(),
  }
  return { api, comoApi: api as unknown as ApiEntrenamiento }
}

async function anotarNota(texto = "Me cansé"): Promise<void> {
  await fireEvent.press(await screen.findByRole("button", { name: "Añadir nota" }))
  await fireEvent.changeText(screen.getByLabelText("Nota para tu entrenador"), texto)
  await waitFor(() =>
    expect(screen.getByTestId("estado-guardado").props.children).toContain("Guardado"),
  )
}

function copiaGuardada() {
  return JSON.parse(mockFilas.get(claveSesion(ID))!).datos
}

function sesionPorBloques(): SesionCliente {
  const ejercicio = sesion.prescripcion.ejercicios[0]!
  return {
    ...sesion,
    borrador: null,
    prescripcion: {
      ...sesion.prescripcion,
      ejercicios: [
        {
          ...ejercicio,
          id: "40000000-0000-4000-8000-000000000002",
          nombre: "Movilidad",
          seccion: "calentamiento",
          series: [
            {
              id: "30000000-0000-4000-8000-000000000002",
              tipoMedicion: "repeticiones",
              pesoKg: null,
              repeticiones: 8,
            },
          ],
        },
        ejercicio,
        {
          ...ejercicio,
          id: "40000000-0000-4000-8000-000000000003",
          nombre: "Estiramientos",
          seccion: "final",
          series: [
            {
              id: "30000000-0000-4000-8000-000000000003",
              tipoMedicion: "repeticiones",
              pesoKg: null,
              repeticiones: 8,
            },
          ],
        },
      ],
    },
  }
}

describe("RegistroCliente · sesión y envío en un toque", () => {
  beforeEach(async () => {
    mockFalloDeDisco = false
    await almacenDispositivo.limpiar(CUENTA)
    almacenDispositivo.habilitar(CUENTA)
    AppState.currentState = "background"
  })
  afterEach(async () => {
    await act(() => Dimensions.set({ window: ventanaOriginal }))
    mockFalloDeDisco = false
    AppState.currentState = "active"
  })

  it("navega por los bloques no vacíos y conserva las series marcadas sin enviar", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue(sesionPorBloques())
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)

    const movilidad = await screen.findByRole("checkbox", { name: "Hecha — Movilidad, serie 1" })
    expect(screen.queryByRole("checkbox", { name: "Hecha — Press banca, serie 1" })).toBeNull()
    await fireEvent.press(movilidad)
    await fireEvent.press(screen.getByRole("button", { name: "Siguiente" }))
    expect(screen.getByLabelText("Bloque 2 de 3, Principal")).toBeOnTheScreen()
    expect(screen.getByRole("checkbox", { name: "Hecha — Press banca, serie 1" })).toBeOnTheScreen()
    expect(screen.queryByRole("checkbox", { name: "Hecha — Movilidad, serie 1" })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Siguiente" }))
    expect(screen.getByLabelText("Bloque 3 de 3, Final")).toBeOnTheScreen()
    expect(
      screen.getByRole("checkbox", { name: "Hecha — Estiramientos, serie 1" }),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Anterior" }))
    await fireEvent.press(screen.getByRole("button", { name: "Anterior" }))
    expect(screen.getByRole("checkbox", { name: "Hecha — Movilidad, serie 1" })).toBeChecked()
    expect(api.enviar).not.toHaveBeenCalled()
  })

  it("conserva una entrada manual incompleta al navegar y evita enviar el valor anterior", async () => {
    const pauta = sesionPorBloques()
    const calentamiento = pauta.prescripcion.ejercicios[0]!
    calentamiento.tipoCarga = "conCargaExterna"
    calentamiento.series[0]!.pesoKg = 10
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue(pauta)
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(await screen.findByRole("button", { name: /^Peso — Movilidad/ }))
    await fireEvent.press(screen.getByRole("button", { name: /^Escribir KG:/ }))
    await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "1,2,3")
    await fireEvent.press(screen.getByRole("button", { name: "Siguiente" }))
    expect(screen.getAllByRole("button", { name: "Terminar" })[0]!).toBeDisabled()
    expect(api.enviar).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole("button", { name: "Anterior" }))
    await fireEvent.press(screen.getByRole("button", { name: /^Peso — Movilidad/ }))
    expect(screen.getByLabelText("Valor manual KG")).toHaveProp("value", "1,2,3")
    await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "12,5")
    await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
    expect(screen.getAllByRole("button", { name: "Terminar" })[0]!).toBeEnabled()
  })

  it("ofrece volver directamente al valor incompleto aunque esté en otro bloque", async () => {
    const pauta = sesionPorBloques()
    const base = pauta.prescripcion.ejercicios[0]!
    base.tipoCarga = "conCargaExterna"
    base.series[0]!.pesoKg = 10
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue(pauta)
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(await screen.findByRole("button", { name: /^Peso — Movilidad/ }))
    await fireEvent.press(screen.getByRole("button", { name: /^Escribir KG:/ }))
    await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "1,2,3")
    await fireEvent.press(screen.getByRole("button", { name: "Siguiente" }))
    await fireEvent.press(screen.getByRole("button", { name: "Siguiente" }))
    expect(screen.getByRole("button", { name: "Pausar entrenamiento" })).toBeDisabled()
    await fireEvent.press(screen.getByRole("button", { name: "Corregir Movilidad · serie 1" }))
    expect(screen.getByLabelText("Valor manual KG")).toHaveProp("value", "1,2,3")
    await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "12,5")
    await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
    expect(screen.queryByRole("button", { name: /Corregir Movilidad/ })).toBeNull()
    expect(screen.getByRole("button", { name: "Pausar entrenamiento" })).toBeEnabled()
    await waitFor(() => expect(copiaGuardada().edicion.series[0].peso).toBe("12,5"))
  })

  it("conserva el bloque y el texto manual inválido al llegar un borrador remoto tardío", async () => {
    const pauta = sesionPorBloques()
    pauta.prescripcion.ejercicios[0]!.tipoCarga = "conCargaExterna"
    pauta.prescripcion.ejercicios[0]!.series[0]!.pesoKg = 10
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), nuevoDocumento(pauta))
    const { api, comoApi } = crearApi()
    let resolver!: (remota: SesionCliente) => void
    api.leerCliente.mockReturnValue(
      new Promise<SesionCliente>((r) => {
        resolver = r
      }),
    )
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(await screen.findByRole("button", { name: /^Peso — Movilidad/ }))
    await fireEvent.press(screen.getByRole("button", { name: /^Escribir KG:/ }))
    await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "1,2,3")
    await act(() =>
      resolver({
        ...pauta,
        borrador: {
          ...sesion.borrador!,
          revision: 2,
          registro: {
            ...sesion.borrador!.registro,
            series: [
              {
                serieId: "30000000-0000-4000-8000-000000000002",
                tipoMedicion: "repeticiones",
                pesoKg: 10,
                repeticiones: 8,
                hecha: true,
              },
            ],
          },
        },
      }),
    )
    await waitFor(() => expect(copiaGuardada().revisionBorrador).toBe(2))
    expect(screen.getByLabelText("Bloque 1 de 3, Calentamiento")).toBeOnTheScreen()
    expect(screen.getByLabelText("Valor manual KG")).toHaveProp("value", "1,2,3")
  })

  it("pide corregir el borrador manual inválido antes de salir de la sesión", async () => {
    const { comoApi } = crearApi()
    const salir = jest.fn()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} salir={salir} />)
    await fireEvent.press(await screen.findByRole("button", { name: /^Peso — Press banca/ }))
    await fireEvent.press(screen.getByRole("button", { name: "Escribir KG: 40" }))
    await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "1,2,3")
    await fireEvent.press(screen.getByRole("button", { name: "Salir de la sesión" }))
    expect(await screen.findByText("Corrige el valor incompleto antes de salir.")).toBeOnTheScreen()
    expect(salir).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Valor manual KG")).toHaveProp("value", "1,2,3")
  })

  it("termina desde el primer bloque contando las series pendientes de todos", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue(sesionPorBloques())
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(
      await screen.findByRole("checkbox", { name: "Hecha — Movilidad, serie 1" }),
    )
    await fireEvent.press(screen.getAllByRole("button", { name: "Terminar" })[0]!)
    expect(screen.getByText("Quedan 2 series sin hacer.")).toBeOnTheScreen()
    expect(api.enviar).not.toHaveBeenCalled()
  })

  it.each(["enviado", "guardado"] as const)(
    "la confirmación %s resume las series de los cuatro bloques",
    async (estado) => {
      const base = sesion.prescripcion.ejercicios[0]!
      const pauta: SesionCliente = {
        ...sesion,
        borrador: null,
        prescripcion: {
          ...sesion.prescripcion,
          circuito: { vueltas: 1 },
          ejercicios: (["calentamiento", "principal", "circuito", "final"] as const).map(
            (seccion, indice) => ({
              ...base,
              id: `40000000-0000-4000-8000-00000000000${indice + 1}`,
              nombre: seccion,
              seccion,
              series: [0, 1].map((n) => ({
                id: `30000000-0000-4000-8000-00000000000${indice * 2 + n + 1}`,
                tipoMedicion: "repeticiones" as const,
                pesoKg: 10,
                repeticiones: 10,
              })),
            }),
          ),
        },
      }
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue(pauta)
      if (estado === "guardado") api.guardar.mockRejectedValue(new ErrorDeRed("Sin conexión"))
      else api.guardar.mockImplementation(borradorGuardado)
      api.enviar.mockImplementation(async (_id, envio) => ({
        ...resultado(envio),
        prescripcion: pauta.prescripcion,
        series: envio.registro.series.map((serie) =>
          serie.hecha
            ? {
                serieId: serie.serieId,
                hecha: true as const,
                valores: { tipoMedicion: "repeticiones" as const, pesoKg: 10, repeticiones: 10 },
              }
            : { serieId: serie.serieId, hecha: false as const },
        ),
      }))
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await fireEvent.press(
        await screen.findByRole("checkbox", { name: "Hecha — calentamiento, serie 1" }),
      )
      await fireEvent.press(screen.getAllByRole("button", { name: "Terminar" })[0]!)
      expect(screen.getByText("Quedan 7 series sin hacer.")).toBeOnTheScreen()
      await fireEvent.press(screen.getByRole("button", { name: "Terminar y enviar" }))
      expect(await screen.findByText(estado.toUpperCase())).toBeOnTheScreen()
      expect(screen.getByLabelText(/^1 de 8 series/)).toBeOnTheScreen()
      expect(api.enviar).toHaveBeenCalledTimes(estado === "enviado" ? 1 : 0)
    },
  )

  it("reabre en el primer bloque que tiene series pendientes", async () => {
    const pauta = sesionPorBloques()
    const copia = nuevoDocumento(pauta)
    copia.edicion.series[0]!.hecha = true
    copia.secuencia = 1
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), copia)
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue(pauta)
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByLabelText("Bloque 2 de 3, Principal")).toBeOnTheScreen()
    expect(screen.getByRole("checkbox", { name: "Hecha — Press banca, serie 1" })).toBeOnTheScreen()
    expect(screen.queryByRole("checkbox", { name: "Hecha — Movilidad, serie 1" })).toBeNull()
  })

  it("al recuperar un borrador remoto más reciente abre el primer bloque pendiente actualizado", async () => {
    const pauta = sesionPorBloques()
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), nuevoDocumento(pauta))
    const { api, comoApi } = crearApi()
    let resolver!: (remota: SesionCliente) => void
    api.leerCliente.mockReturnValue(
      new Promise<SesionCliente>((r) => {
        resolver = r
      }),
    )

    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByLabelText("Bloque 1 de 3, Calentamiento")).toBeOnTheScreen()
    await act(() =>
      resolver({
        ...pauta,
        borrador: {
          ...sesion.borrador!,
          revision: 2,
          registro: {
            ...sesion.borrador!.registro,
            series: [
              {
                serieId: "30000000-0000-4000-8000-000000000002",
                tipoMedicion: "repeticiones",
                pesoKg: null,
                repeticiones: 8,
                hecha: true,
              },
            ],
          },
        },
      }),
    )
    expect(await screen.findByLabelText("Bloque 2 de 3, Principal")).toBeOnTheScreen()
    expect(screen.getByRole("checkbox", { name: "Hecha — Press banca, serie 1" })).not.toBeChecked()
  })

  it("conserva el bloque y la edición si se navega antes de que llegue el borrador remoto", async () => {
    const pauta = sesionPorBloques()
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), nuevoDocumento(pauta))
    const { api, comoApi } = crearApi()
    let resolver!: (remota: SesionCliente) => void
    api.leerCliente.mockReturnValue(
      new Promise<SesionCliente>((r) => {
        resolver = r
      }),
    )

    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(
      await screen.findByRole("checkbox", { name: "Hecha — Movilidad, serie 1" }),
    )
    await fireEvent.press(screen.getByRole("button", { name: "Siguiente" }))
    await fireEvent.press(screen.getByRole("button", { name: "Siguiente" }))
    await act(() => resolver({ ...pauta, borrador: { ...sesion.borrador!, revision: 2 } }))
    await waitFor(() => expect(screen.getByLabelText("Bloque 3 de 3, Final")).toBeOnTheScreen())
    await fireEvent.press(screen.getByRole("button", { name: "Anterior" }))
    await fireEvent.press(screen.getByRole("button", { name: "Anterior" }))
    expect(screen.getByRole("checkbox", { name: "Hecha — Movilidad, serie 1" })).toBeChecked()
    await waitFor(() => expect(copiaGuardada().edicion.series[0].hecha).toBe(true))
  })

  it("abre directamente la sesión e inicia el reloj sin inventar check-in ni cierre", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect((await screen.findAllByRole("button", { name: "Terminar" }))[0]!).toBeTruthy()
    expect(screen.queryByText("¿Cómo llegas?")).toBeNull()
    await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeTruthy())
    expect(copiaGuardada().edicion.checkin).toBeNull()
    expect(copiaGuardada().edicion.cierre).toBeNull()
  })

  it.each([false, true])(
    "E1: muestra la sugerencia y permite enviar manteniendo o editando la carga (%s)",
    async (editar) => {
      const { api, comoApi } = crearApi()
      const ejercicio = sesion.prescripcion.ejercicios[0]!
      api.guardar.mockImplementation(borradorGuardado)
      api.enviar.mockImplementation(async (envioId, datos) => ({
        ...resultado(datos),
        sesionId: envioId,
        series: [
          {
            serieId: SERIE,
            hecha: true,
            valores: {
              tipoMedicion: "repeticiones",
              pesoKg: datos.registro.series[0]!.pesoKg,
              repeticiones: 8,
            },
          },
        ],
      }))
      const previa = { tipoMedicion: "repeticiones" as const, pesoKg: 40, repeticiones: 8, rir: 2 }
      api.anteriores.mockResolvedValue({
        anteriores: [
          {
            ejercicioId: ejercicio.ejercicioId,
            fecha: "2026-09-07T10:00:00.000Z",
            valores: previa,
            series: [{ numero: 1, valores: previa }],
          },
        ],
      })
      api.leerCliente.mockResolvedValue({
        ...sesion,
        borrador: null,
        prescripcion: { ...sesion.prescripcion, ejercicios: [{ ...ejercicio, subidaKg: 2.5 }] },
      })
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      // Propone la subida, pero no toca los kilos que ya había fijado el entrenador.
      expect(await screen.findByText("Hoy, 42,5 kg")).toBeTruthy()
      expect(screen.getByRole("button", { name: "Peso — Press banca, serie 1: 40" })).toBeTruthy()
      if (editar) {
        await fireEvent.press(screen.getByRole("button", { name: /^Peso — Press banca/ }))
        await fireEvent.press(screen.getByRole("button", { name: "Disminuir" }))
        await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
      }
      await fireEvent.press(screen.getByRole("checkbox", { name: "Hecha — Press banca, serie 1" }))
      await fireEvent.press(screen.getAllByRole("button", { name: "Terminar" })[0]!)
      await waitFor(() => expect(api.enviar).toHaveBeenCalledTimes(1))
      expect(api.enviar.mock.calls[0]![1].registro.series[0]!.pesoKg).toBe(editar ? 37.5 : 40)
    },
  )

  it("E1: un fallo del historial no impide entrenar ni muestra una sugerencia", async () => {
    const { api, comoApi } = crearApi()
    api.anteriores.mockRejectedValue(new ErrorDeRed("Sin red"))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect((await screen.findAllByRole("button", { name: "Terminar" }))[0]!).toBeTruthy()
    await waitFor(() => expect(api.anteriores).toHaveBeenCalled())
    expect(screen.queryByText(/^Hoy, /)).toBeNull()
    expect(screen.getByRole("button", { name: /^Peso — Press banca/ })).toBeTruthy()
  })

  it("D10: muestra la fase y permite corregir la sugerencia sin fijar kilos prescritos", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({
      ...sesion,
      borrador: null,
      prescripcion: {
        ...sesion.prescripcion,
        fase: { nombre: "Descarga", ajustes: { factorCarga: 0.875, factorSeries: 0.5 } },
        ejercicios: sesion.prescripcion.ejercicios.map((ejercicio) => ({
          ...ejercicio,
          tipoCarga: "conCargaExterna",
          calibrar: true,
          subidaKg: 2.5,
          series: ejercicio.series.map((serie) => ({ ...serie, pesoKg: null })),
        })),
      },
    })
    api.anteriores.mockResolvedValue({
      anteriores: [
        {
          ejercicioId: sesion.prescripcion.ejercicios[0]!.ejercicioId,
          fecha: "2026-09-07T10:00:00.000Z",
          valores: { tipoMedicion: "repeticiones", pesoKg: 60, repeticiones: 8 },
        },
      ],
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByText(/^Descarga ·/)).toBeTruthy()
    await fireEvent.press(
      await screen.findByRole("button", { name: "Peso — Press banca, serie 1: 52,5" }),
    )
    expect(screen.getByRole("button", { name: "Escribir KG: 52,5" })).toBeTruthy()
    await fireEvent.press(screen.getByRole("button", { name: "Disminuir" }))
    await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
    await waitFor(() => expect(copiaGuardada().edicion.series[0].peso).toBe("50"))
    expect(copiaGuardada().sesion.prescripcion.ejercicios[0].series[0].pesoKg).toBeNull()
  })

  it("conserva los anteriores por serie desde la API hasta cada fila", async () => {
    Dimensions.set({ window: { ...ventanaOriginal, width: 390, fontScale: 1 } })
    const { api, comoApi } = crearApi()
    const ejercicio = sesion.prescripcion.ejercicios[0]!
    const segunda = "30000000-0000-4000-8000-000000000002"
    api.leerCliente.mockResolvedValue({
      ...sesion,
      borrador: null,
      prescripcion: {
        ...sesion.prescripcion,
        ejercicios: [
          {
            ...ejercicio,
            series: [ejercicio.series[0]!, { ...ejercicio.series[0]!, id: segunda }],
          },
        ],
      },
    })
    api.anteriores.mockResolvedValue({
      anteriores: [
        {
          ejercicioId: ejercicio.ejercicioId,
          fecha: "2026-09-07T10:00:00.000Z",
          valores: { tipoMedicion: "repeticiones", pesoKg: 60, repeticiones: 8 },
          series: [
            {
              numero: 1,
              valores: { tipoMedicion: "repeticiones", pesoKg: 55, repeticiones: 7, rir: 0 },
            },
            {
              numero: 2,
              valores: { tipoMedicion: "repeticiones", pesoKg: 50, repeticiones: 6 },
            },
          ],
        },
      ],
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByLabelText("Anterior: 55×7, RIR 0")).toBeOnTheScreen()
    expect(screen.getByLabelText("Anterior: 50×6")).toBeOnTheScreen()
    const filas = screen.getAllByTestId("fila-serie")
    expect(within(filas[0]!).getByLabelText("Anterior: 55×7, RIR 0")).toBeOnTheScreen()
    expect(within(filas[1]!).getByLabelText("Anterior: 50×6")).toBeOnTheScreen()
  })

  it("el reloj avanza sin repintar la tabla ni interrumpir el ajuste", async () => {
    jest.useFakeTimers()
    const tabla = jest.spyOn(tablaSeries, "TablaSeries")
    try {
      const { comoApi } = crearApi()
      const copia = nuevoDocumento(sesion)
      copia.edicion.inicio = new Date().toISOString()
      copia.edicion.tiempoActivoSegundos = 0
      copia.edicion.tramoActivoDesde = copia.edicion.inicio
      copia.descansoHasta = new Date(Date.now() + 90000).toISOString()
      copia.descansoTotal = 90
      await almacenDispositivo.guardar(CUENTA, claveSesion(ID), copia)
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await screen.findByRole("timer", { name: "Tiempo de sesión: 0 minutos 0 segundos" })
      await fireEvent.press(screen.getByRole("button", { name: /^Peso — Press banca/ }))
      await fireEvent.press(screen.getByRole("button", { name: "Aumentar" }))
      tabla.mockClear()
      await act(async () => jest.advanceTimersByTime(1000))
      expect(
        screen.getByRole("timer", { name: "Tiempo de sesión: 0 minutos 1 segundo" }),
      ).toBeTruthy()
      expect(screen.getByLabelText("Quedan 89 segundos de descanso")).toBeTruthy()
      expect(screen.getByRole("button", { name: "Escribir KG: 42,5" })).toBeTruthy()
      expect(tabla).not.toHaveBeenCalled()
      await vista.unmount()
    } finally {
      tabla.mockRestore()
      jest.useRealTimers()
    }
  })

  it("al desbloquear el móvil sincroniza ambos relojes sin esperar otro tic", async () => {
    jest.useFakeTimers()
    const llamadas = jest.mocked(AppState.addEventListener).mock.calls
    const primera = llamadas.length
    const cambiar = (estado: "active" | "background") => {
      for (const [evento, funcion] of llamadas.slice(primera)) {
        if (evento === "change") (funcion as (estado: string) => void)(estado)
      }
    }
    try {
      const { comoApi } = crearApi()
      const copia = nuevoDocumento(sesion)
      copia.edicion.inicio = new Date().toISOString()
      copia.edicion.tiempoActivoSegundos = 0
      copia.edicion.tramoActivoDesde = copia.edicion.inicio
      copia.descansoHasta = new Date(Date.now() + 90_000).toISOString()
      copia.descansoTotal = 90
      await almacenDispositivo.guardar(CUENTA, claveSesion(ID), copia)
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await screen.findByRole("timer", { name: /de descanso/ })
      await act(() => cambiar("background"))
      jest.setSystemTime(Date.now() + 61_000)
      await act(() => cambiar("active"))
      expect(screen.getByRole("timer", { name: /Tiempo de sesión/ })).toHaveTextContent("1:01")
      expect(
        screen.getByRole("timer", { name: "Quedan 29 segundos de descanso" }),
      ).toHaveTextContent("0:29")
      await vista.unmount()
    } finally {
      jest.useRealTimers()
    }
  })

  it("el reloj no repinta el formulario de molestia", async () => {
    jest.useFakeTimers()
    const formulario = jest.spyOn(molestiaSesion, "RegistrarMolestiaPantalla")
    try {
      const { comoApi } = crearApi()
      const copia = nuevoDocumento(sesion)
      copia.edicion.inicio = new Date().toISOString()
      copia.edicion.tiempoActivoSegundos = 0
      copia.edicion.tramoActivoDesde = copia.edicion.inicio
      await almacenDispositivo.guardar(CUENTA, claveSesion(ID), copia)
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await fireEvent.press(
        await screen.findByRole("button", { name: "Tengo una molestia — Press banca" }),
      )
      formulario.mockClear()
      await act(async () => jest.advanceTimersByTime(1000))
      expect(screen.getByRole("header", { name: /MOLESTIA/i })).toBeTruthy()
      expect(formulario).not.toHaveBeenCalled()
      await vista.unmount()
    } finally {
      formulario.mockRestore()
      jest.useRealTimers()
    }
  })

  it("muestra todos los ejercicios y sus series, con el contexto de molestia propio", async () => {
    const { api, comoApi } = crearApi()
    const segundo = {
      ...sesion.prescripcion.ejercicios[0]!,
      id: "40000000-0000-4000-8000-000000000002",
      nombre: "Remo",
      series: [
        {
          id: "30000000-0000-4000-8000-000000000002",
          tipoMedicion: "repeticiones" as const,
          pesoKg: 20,
          repeticiones: 10,
        },
      ],
    }
    api.leerCliente.mockResolvedValue({
      ...sesion,
      prescripcion: {
        ...sesion.prescripcion,
        ejercicios: [...sesion.prescripcion.ejercicios, segundo],
      },
      borrador: null,
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(
      await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
    ).toBeTruthy()
    expect(screen.getByRole("checkbox", { name: "Hecha — Remo, serie 1" })).toBeTruthy()
    await fireEvent.press(screen.getByRole("button", { name: "Enfocar · Press banca" }))
    await fireEvent.press(screen.getByRole("button", { name: "Volver al bloque" }))
    expect(screen.getAllByTestId("series-del-ejercicio")).toHaveLength(2)
    await fireEvent.press(screen.getByRole("button", { name: "Enfocar Press banca" }))
    expect(screen.getByRole("progressbar")).toHaveAccessibilityValue({ now: 0 })
    await fireEvent.press(screen.getByRole("checkbox", { name: "Hecha — Press banca, serie 1" }))
    expect(screen.getByRole("progressbar")).toHaveAccessibilityValue({ now: 1 })
    expect(screen.queryByRole("checkbox", { name: "Hecha — Remo, serie 1" })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Siguiente ejercicio" }))
    expect(screen.getByRole("checkbox", { name: "Hecha — Remo, serie 1" })).toBeTruthy()
    expect(screen.queryByRole("checkbox", { name: "Hecha — Press banca, serie 1" })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Ver todo el bloque" }))
    expect(screen.getAllByTestId("series-del-ejercicio")).toHaveLength(2)
    await fireEvent.press(screen.getByRole("button", { name: "Tengo una molestia — Remo" }))
    expect(screen.getByRole("header", { name: /MOLESTIA/i })).toBeTruthy()
    expect(screen.getByText("Remo · serie 1")).toBeTruthy()
  })

  it("virtualiza una sesión larga y conserva todas las series prescritas en sus datos", async () => {
    const { api, comoApi } = crearApi()
    const ejercicios = Array.from({ length: 30 }, (_, n) => ({
      ...sesion.prescripcion.ejercicios[0]!,
      id: `40000000-0000-4000-8000-${String(n + 1).padStart(12, "0")}`,
      nombre: `Ejercicio ${n + 1}`,
      series: [
        {
          ...sesion.prescripcion.ejercicios[0]!.series[0]!,
          id: `30000000-0000-4000-8000-${String(n + 1).padStart(12, "0")}`,
        },
      ],
    }))
    api.leerCliente.mockResolvedValue({
      ...sesion,
      prescripcion: { ...sesion.prescripcion, ejercicios },
      borrador: null,
    })
    const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await screen.findByRole("checkbox", { name: "Hecha — Ejercicio 1, serie 1" })
    expect(screen.getAllByTestId("series-del-ejercicio").length).toBeLessThanOrEqual(4)
    expect(screen.getByTestId("lista-sesion")).toHaveProp("removeClippedSubviews", false)
    await waitFor(() => {
      expect(copiaGuardada().edicion.series).toHaveLength(30)
    })
    await vista.unmount()
  })

  it("oculta el estado de guardado sin anunciar cada pulsación al lector", async () => {
    const { comoApi } = crearApi()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    const estado = await screen.findByTestId("estado-guardado")
    expect(estado.props.accessibilityLiveRegion).toBe("none")
    expect(estado.props.style).toEqual(expect.objectContaining({ height: 0, opacity: 0 }))
  })

  it("un fallo al leer la copia local conserva los datos y no pide conexión", async () => {
    const { api, comoApi } = crearApi()
    mockFilas.set(claveSesion(ID), "copia local ilegible")
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(
      await screen.findByText(
        "No se pudo leer la copia guardada en este dispositivo. La copia se conserva; reintenta para recuperarla.",
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/Necesitas conexión/)).toBeNull()
    expect(api.leerCliente).not.toHaveBeenCalled()
    expect(mockFilas.get(claveSesion(ID))).toBe("copia local ilegible")
  })

  it("reintentar un guardado local fallido indica el problema del dispositivo", async () => {
    const { api, comoApi } = crearApi()
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), nuevoDocumento(sesion))
    const anterior = mockFilas.get(claveSesion(ID))
    api.leerCliente.mockResolvedValue({ ...sesion, agenda: { ...sesion.agenda, revision: 1 } })
    mockFalloDeDisco = true
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(await screen.findByRole("button", { name: "Reintentar guardado local" }))
    expect(
      await screen.findByText(
        "No se pudo guardar la sesión en este dispositivo. Reintenta antes de salir.",
      ),
    ).toBeTruthy()
    expect(mockFilas.get(claveSesion(ID))).toBe(anterior)
    expect(api.guardar).not.toHaveBeenCalled()
  })

  it("salir guarda y sale en un toque; un fallo de disco conserva nota y permite reintentar", async () => {
    const { comoApi } = crearApi()
    const salir = jest.fn()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} salir={salir} />)
    await anotarNota("No perder")
    mockFalloDeDisco = true
    await fireEvent.press(screen.getByRole("button", { name: "Salir de la sesión" }))
    expect(await screen.findByText(/No se pudo guardar la sesión en este dispositivo/)).toBeTruthy()
    expect(salir).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue("No perder")).toBeTruthy()
    mockFalloDeDisco = false
    await fireEvent.press(screen.getByRole("button", { name: "Salir de la sesión" }))
    await waitFor(() => expect(salir).toHaveBeenCalledTimes(1))
  })

  it("dos pulsaciones de salir durante el guardado navegan una sola vez", async () => {
    const { comoApi } = crearApi()
    const salir = jest.fn()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} salir={salir} />)
    const boton = await screen.findByRole("button", { name: "Salir de la sesión" })
    await waitFor(() => expect(copiaGuardada()).toBeTruthy())
    let continuar!: () => void
    const disco = new Promise<void>((resolver) => {
      continuar = resolver
    })
    const original = almacenDispositivo.guardar.bind(almacenDispositivo)
    const guardar = jest
      .spyOn(almacenDispositivo, "guardar")
      .mockImplementation(async (...argumentos) => {
        await disco
        await original(...argumentos)
      })
    try {
      await fireEvent.press(boton)
      await fireEvent.press(boton)
      expect(salir).not.toHaveBeenCalled()
      await act(async () => continuar())
      await waitFor(() => expect(salir).toHaveBeenCalled())
      expect(salir).toHaveBeenCalledTimes(1)
    } finally {
      continuar()
      guardar.mockRestore()
    }
  })

  it("sin red conserva el envío; reabrir y reintentar entrega exactamente lo comprometido", async () => {
    const { api, comoApi } = crearApi()
    api.guardar.mockRejectedValue(new ErrorDeRed("Sin conexión"))
    const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await anotarNota()
    await fireEvent.press(screen.getAllByRole("button", { name: "Terminar" })[0]!)
    expect(await screen.findByText("GUARDADO")).toBeTruthy()
    expect(api.enviar).not.toHaveBeenCalled()
    expect(screen.queryByRole("checkbox")).toBeNull()
    const original = copiaGuardada().intencionEnvio
    expect(original.registro.cierre).toBeNull()
    expect(original.registro.notas).toBe("Me cansé")
    await vista.unmount()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByText("GUARDADO")).toBeTruthy()
    api.guardar.mockImplementation(borradorGuardado)
    api.enviar.mockRejectedValueOnce(new ErrorDeRed("Sin conexión"))
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar ahora" }))
    await waitFor(() => expect(api.enviar).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Reintentar ahora" }).props.accessibilityState.busy,
      ).toBeFalsy(),
    )
    api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar ahora" }))
    expect(await screen.findByText("ENVIADO")).toBeTruthy()
    expect(api.enviar.mock.calls[1]![1]).toEqual(api.enviar.mock.calls[0]![1])
    expect(api.enviar.mock.calls[1]![1].operacionId).toBe(original.operacionId)
  })

  it("la nota se guarda en la lista y se recupera sin cuestionario ni envío", async () => {
    const { api, comoApi } = crearApi()
    const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await anotarNota("No perder nota")
    await vista.unmount()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByDisplayValue("No perder nota")).toBeTruthy()
    expect(copiaGuardada().edicion.cierre).toBeNull()
    expect(api.enviar).not.toHaveBeenCalled()
  })

  it("una respuesta lenta bloquea la edición y preserva el contenido del envío", async () => {
    const { api, comoApi } = crearApi()
    let responder!: () => void
    const lenta = new Promise<void>((resolve) => {
      responder = resolve
    })
    api.guardar.mockImplementation(async (id, datos) => {
      await lenta
      return borradorGuardado(id, datos)
    })
    api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await anotarNota()
    await fireEvent.press(screen.getAllByRole("button", { name: "Terminar" })[0]!)
    await screen.findByText("GUARDADO")
    expect(screen.queryByRole("checkbox")).toBeNull()
    expect(screen.queryByDisplayValue(/./)).toBeNull()
    responder()
    expect(await screen.findByText("ENVIADO")).toBeTruthy()
    expect(api.enviar).toHaveBeenCalledTimes(1)
    expect(api.enviar.mock.calls[0]![1].registro.cierre).toBeNull()
    expect(api.enviar.mock.calls[0]![1].registro.notas).toBe("Me cansé")
  })

  it("Terminar envía directamente sin cierre y Listo vuelve a Hoy", async () => {
    const { api, comoApi } = crearApi()
    const salir = jest.fn()
    api.leerCliente.mockResolvedValue({
      ...sesion,
      borrador: { ...sesion.borrador!, registro: { ...sesion.borrador!.registro, checkin: null } },
    })
    api.guardar.mockImplementation(borradorGuardado)
    api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} salir={salir} />)
    await fireEvent.press((await screen.findAllByRole("button", { name: "Terminar" }))[0]!)
    expect(await screen.findByText("ENVIADO")).toBeTruthy()
    expect(screen.queryByText("¿Cómo ha ido?")).toBeNull()
    expect(api.enviar.mock.calls[0]![1].registro).toMatchObject({ checkin: null, cierre: null })
    await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
    expect(salir).toHaveBeenCalledTimes(1)
  })

  it("no envía los valores anteriores si el ajuste manual es inválido", async () => {
    const { api, comoApi } = crearApi()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(await screen.findByRole("button", { name: /^Peso — Press banca/ }))
    await fireEvent.press(screen.getByRole("button", { name: "Escribir KG: 40" }))
    await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "1,2,3")
    const terminar = screen.getAllByRole("button", { name: "Terminar" })[0]!
    expect(terminar.props.accessibilityState.disabled).toBe(true)
    await fireEvent.press(terminar)
    expect(api.enviar).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Valor manual KG").props.value).toBe("1,2,3")
    await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "42,5")
    expect(
      screen.getAllByRole("button", { name: "Terminar" })[0]!.props.accessibilityState.disabled,
    ).toBe(false)
  })

  it("no afirma GUARDADO si falla persistir la intención de envío", async () => {
    const { api, comoApi } = crearApi()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await screen.findAllByRole("button", { name: "Terminar" })
    mockFalloDeDisco = true
    await fireEvent.press(screen.getAllByRole("button", { name: "Terminar" })[0]!)
    expect(
      await screen.findByText(
        "No se pudo guardar la sesión en este dispositivo. Reintenta antes de salir.",
      ),
    ).toBeTruthy()
    expect(screen.queryByText("GUARDADO")).toBeNull()
    expect(api.enviar).not.toHaveBeenCalled()
  })

  it("un envío pendiente anterior conserva cierre y UUID sin inventar ni reemplazar datos", async () => {
    const documento = nuevoDocumento(sesion)
    const operacionId = "60000000-0000-4000-8000-000000000001"
    const registro = {
      ...registroParaEnviar(sesion.prescripcion, documento.edicion),
      cierre: { esfuerzo: 8, energia: 2, incomodo: true },
    }
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), {
      ...documento,
      intencionEnvio: { operacionId, revisionPrescripcion: 0, registro },
    })
    const { api, comoApi } = crearApi()
    api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByText("GUARDADO")).toBeTruthy()
    expect(screen.queryAllByRole("radio")).toHaveLength(0)
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar ahora" }))
    expect(await screen.findByText("ENVIADO")).toBeTruthy()
    expect(api.enviar.mock.calls[0]![1]).toMatchObject({ operacionId, registro })
  })

  it("un envío pendiente sin cierre se reintenta tal cual con null", async () => {
    const documento = nuevoDocumento(sesion)
    const operacionId = "60000000-0000-4000-8000-000000000001"
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), {
      ...documento,
      intencionEnvio: {
        operacionId,
        revisionPrescripcion: 0,
        registro: registroParaEnviar(sesion.prescripcion, documento.edicion),
      },
    })
    const { api, comoApi } = crearApi()
    api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(await screen.findByRole("button", { name: "Reintentar ahora" }))
    expect(await screen.findByText("ENVIADO")).toBeTruthy()
    expect(api.enviar.mock.calls[0]![1]).toMatchObject({
      operacionId,
      registro: { cierre: null, notas: null },
    })
  })

  it("muestra el bloque actual y cuenta todas las series en la confirmación", async () => {
    const { api, comoApi } = crearApi()
    const calentamiento = "30000000-0000-4000-8000-000000000002"
    const pauta = {
      ...sesion.prescripcion,
      ejercicios: [
        {
          ...sesion.prescripcion.ejercicios[0]!,
          id: "40000000-0000-4000-8000-000000000002",
          nombre: "Movilidad",
          seccion: "calentamiento" as const,
          series: [
            { id: calentamiento, tipoMedicion: "tiempo" as const, pesoKg: null, segundos: 60 },
          ],
        },
        ...sesion.prescripcion.ejercicios,
      ],
    }
    api.leerCliente.mockResolvedValue({
      ...sesion,
      prescripcion: pauta,
      borrador: {
        ...sesion.borrador!,
        registro: {
          ...sesion.borrador!.registro,
          series: [
            {
              serieId: calentamiento,
              tipoMedicion: "tiempo",
              pesoKg: null,
              segundos: 60,
              hecha: true,
            },
            ...sesion.borrador!.registro.series,
          ],
        },
      },
    })
    api.guardar.mockImplementation(borradorGuardado)
    api.enviar.mockImplementation(async (_id, envio) => ({
      ...resultado(envio),
      prescripcion: pauta,
      series: [
        {
          serieId: calentamiento,
          hecha: true,
          valores: { tipoMedicion: "tiempo", pesoKg: null, segundos: 60 },
        },
        ...resultado(envio).series,
      ],
    }))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByLabelText("Bloque 2 de 2, Principal")).toBeTruthy()
    expect(screen.queryByRole("progressbar")).toBeNull()
    await fireEvent.press(screen.getAllByRole("button", { name: "Terminar" })[0]!)
    expect(await screen.findByLabelText(/2 de 2 series/)).toBeTruthy()
  })

  it("la copia no enviada identifica cada ejercicio y conserva sus unidades", async () => {
    const { comoApi } = crearApi()
    const copia = nuevoDocumento(sesion)
    copia.resultado = resultado({
      operacionId: ID,
      revisionPrescripcion: 0,
      revisionBorrador: 1,
      registro: registroParaEnviar(sesion.prescripcion, copia.edicion),
    })
    const pauta: SesionCliente["prescripcion"] = {
      nombre: "Cardio",
      ejercicios: [
        {
          ...sesion.prescripcion.ejercicios[0]!,
          nombre: "Carrera",
          series: [{ id: SERIE, tipoMedicion: "tiempo", segundos: 60, pesoKg: null }],
        },
        {
          ...sesion.prescripcion.ejercicios[0]!,
          id: "40000000-0000-4000-8000-000000000002",
          nombre: "Paseo del granjero",
          series: [
            {
              id: "30000000-0000-4000-8000-000000000002",
              tipoMedicion: "distancia",
              metros: 40,
              pesoKg: 12.5,
            },
          ],
        },
      ],
    }
    const edicion = desdePrescripcion(pauta)
    edicion.series = edicion.series.map((s, i) => ({
      ...s,
      valor: i === 0 ? "30" : "20",
      peso: i === 0 ? "" : "12,5",
    }))
    copia.respaldo = { prescripcion: pauta, edicion }
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), copia)
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByText("Copia · Carrera · serie 1: 30 s")).toBeTruthy()
    expect(screen.getByText("Copia · Paseo del granjero · serie 1: 20 m · 12,5 kg")).toBeTruthy()
  })

  it("ajusta y salta el descanso persistiendo ambos campos de vista", async () => {
    const { comoApi } = crearApi()
    const copia = nuevoDocumento(sesion)
    copia.descansoHasta = new Date(Date.now() + 90000).toISOString()
    copia.descansoTotal = 90
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), copia)
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(
      await screen.findByRole("button", { name: "Añadir 15 segundos de descanso" }),
    )
    await waitFor(() => expect(copiaGuardada().descansoTotal).toBe(105))
    await fireEvent.press(screen.getByRole("button", { name: "Restar 15 segundos de descanso" }))
    await waitFor(() => expect(copiaGuardada().descansoTotal).toBe(90))
    await fireEvent.press(screen.getByRole("button", { name: "Saltar descanso" }))
    await waitFor(() =>
      expect(copiaGuardada()).toMatchObject({ descansoHasta: null, descansoTotal: null }),
    )
  })

  it("Terminar avisa si no hay series hechas y confirma solo las pendientes", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
    api.guardar.mockImplementation(borradorGuardado)
    api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press((await screen.findAllByRole("button", { name: "Terminar" }))[0]!)
    expect(screen.getByText("Marca al menos una serie")).toBeTruthy()
    expect(api.enviar).not.toHaveBeenCalled()
  })

  it("marcar toma las sugerencias y deshacer conserva un ajuste posterior de peso", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(
      await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
    )
    await waitFor(() =>
      expect(copiaGuardada().edicion.series[0]).toMatchObject({
        hecha: true,
        peso: "40",
        valor: "8",
      }),
    )
    await fireEvent.press(screen.getByRole("button", { name: /^Peso — Press banca/ }))
    await fireEvent.press(screen.getByRole("button", { name: "Aumentar" }))
    await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
    await fireEvent.press(
      await screen.findByRole("button", { name: "Deshacer" }, { timeout: 2500 }),
    )
    await waitFor(() =>
      expect(copiaGuardada().edicion.series[0]).toMatchObject({
        hecha: false,
        peso: "42,5",
        valor: "8",
      }),
    )
  })

  it("celebra el récord una vez, lo retira y no lo repite tras Deshacer y remarcar", async () => {
    jest.useFakeTimers()
    try {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
      api.anteriores.mockResolvedValue({
        anteriores: [
          {
            ejercicioId: sesion.prescripcion.ejercicios[0]!.ejercicioId,
            fecha: "2026-09-13T10:00:00.000Z",
            valores: { tipoMedicion: "repeticiones", pesoKg: 37.5, repeticiones: 8 },
          },
        ],
      })
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      const check = await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" })
      await fireEvent.press(check)
      expect(screen.getByLabelText("Mejor que la última vez: +2,5 kg")).toBeOnTheScreen()
      await act(async () => jest.advanceTimersByTime(4000))
      expect(screen.queryByLabelText(/^Mejor que la última vez:/)).toBeNull()
      await fireEvent.press(screen.getByRole("button", { name: "Deshacer" }))
      expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).not.toBeChecked()
      await fireEvent.press(screen.getByRole("checkbox", { name: /Hecha — Press banca/ }))
      expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).toBeChecked()
      expect(screen.queryByLabelText(/^Mejor que la última vez:/)).toBeNull()
      await vista.unmount()
    } finally {
      jest.useRealTimers()
    }
  })

  it("no usa la mejor serie de otro ejercicio para anunciar un récord", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
    api.anteriores.mockResolvedValue({
      anteriores: [
        {
          ejercicioId: "50000000-0000-4000-8000-000000000099",
          fecha: "2026-09-13T10:00:00.000Z",
          valores: { tipoMedicion: "repeticiones", pesoKg: 37.5, repeticiones: 8 },
        },
      ],
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(await screen.findByRole("checkbox", { name: /Hecha — Press banca/ }))
    expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).toBeChecked()
    expect(screen.queryByLabelText(/^Mejor que la última vez:/)).toBeNull()
  })

  it("una serie recuperada hecha no celebra un récord al cargarla ni al remarcarla", async () => {
    const { api, comoApi } = crearApi()
    api.anteriores.mockResolvedValue({
      anteriores: [
        {
          ejercicioId: sesion.prescripcion.ejercicios[0]!.ejercicioId,
          fecha: "2026-09-13T10:00:00.000Z",
          valores: { tipoMedicion: "repeticiones", pesoKg: 37.5, repeticiones: 8 },
        },
      ],
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    const check = await screen.findByRole("checkbox", { name: /Hecha — Press banca/ })
    expect(check).toBeChecked()
    expect(screen.queryByLabelText(/^Mejor que la última vez:/)).toBeNull()
    await fireEvent.press(check)
    await fireEvent.press(screen.getByRole("checkbox", { name: /Hecha — Press banca/ }))
    expect(screen.queryByLabelText(/^Mejor que la última vez:/)).toBeNull()
  })

  it("remarcar una serie recuperada con la red pendiente no vuelve a celebrar el récord", async () => {
    const { api, comoApi } = crearApi()
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), nuevoDocumento(sesion))
    api.leerCliente.mockReturnValue(new Promise<SesionCliente>(() => undefined))
    api.anteriores.mockResolvedValue({
      anteriores: [
        {
          ejercicioId: sesion.prescripcion.ejercicios[0]!.ejercicioId,
          fecha: "2026-09-13T10:00:00.000Z",
          valores: { tipoMedicion: "repeticiones", pesoKg: 37.5, repeticiones: 8 },
        },
      ],
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    const check = await screen.findByRole("checkbox", { name: /Hecha — Press banca/ })
    expect(api.leerCliente).toHaveBeenCalledWith(ID)
    expect(check).toBeChecked()
    expect(check).toBeEnabled()
    await fireEvent.press(check)
    expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).not.toBeChecked()
    await fireEvent.press(screen.getByRole("checkbox", { name: /Hecha — Press banca/ }))
    expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).toBeChecked()
    expect(screen.queryByLabelText(/^Mejor que la última vez:/)).toBeNull()
  })

  it("recuerda también las series hechas del borrador remoto tras mostrar una copia local pendiente", async () => {
    const { api, comoApi } = crearApi()
    const local = nuevoDocumento(sesion)
    local.edicion.series[0]!.hecha = false
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), local)
    let resolver!: (remota: SesionCliente) => void
    api.leerCliente.mockReturnValue(
      new Promise<SesionCliente>((r) => {
        resolver = r
      }),
    )
    api.anteriores.mockResolvedValue({
      anteriores: [
        {
          ejercicioId: sesion.prescripcion.ejercicios[0]!.ejercicioId,
          fecha: "2026-09-13T10:00:00.000Z",
          valores: { tipoMedicion: "repeticiones", pesoKg: 37.5, repeticiones: 8 },
        },
      ],
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByRole("checkbox", { name: /Hecha — Press banca/ })).not.toBeChecked()
    await act(() => resolver(sesion))
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).toBeChecked(),
    )
    await waitFor(() =>
      expect(screen.getByTestId("estado-guardado").props.children).toBe("Guardado"),
    )
    await fireEvent.press(screen.getByRole("checkbox", { name: /Hecha — Press banca/ }))
    await fireEvent.press(screen.getByRole("checkbox", { name: /Hecha — Press banca/ }))
    expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).toBeChecked()
    expect(screen.queryByLabelText(/^Mejor que la última vez:/)).toBeNull()
  })

  it("recuerda el borrador remoto antes de que el disco termine de guardarlo", async () => {
    const { api, comoApi } = crearApi()
    const local = nuevoDocumento(sesion)
    local.edicion.series[0]!.hecha = false
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), local)
    api.anteriores.mockResolvedValue({
      anteriores: [
        {
          ejercicioId: sesion.prescripcion.ejercicios[0]!.ejercicioId,
          fecha: "2026-09-13T10:00:00.000Z",
          valores: { tipoMedicion: "repeticiones", pesoKg: 37.5, repeticiones: 8 },
        },
      ],
    })
    let resolver!: (remota: SesionCliente) => void
    api.leerCliente.mockReturnValue(
      new Promise<SesionCliente>((r) => {
        resolver = r
      }),
    )
    const guardarOriginal = almacenDispositivo.guardar
    let liberarDisco!: () => void
    const disco = new Promise<void>((r) => {
      liberarDisco = r
    })
    const guardar = jest
      .spyOn(almacenDispositivo, "guardar")
      .mockImplementationOnce(async (...args) => {
        await disco
        return guardarOriginal(...args)
      })
    try {
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      expect(await screen.findByRole("checkbox", { name: /Hecha — Press banca/ })).not.toBeChecked()
      await act(() => resolver(sesion))
      await waitFor(() =>
        expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).toBeChecked(),
      )
      expect(screen.getByTestId("estado-guardado").props.children).toBe("Guardando…")
      expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).toBeEnabled()
      await fireEvent.press(screen.getByRole("checkbox", { name: /Hecha — Press banca/ }))
      await fireEvent.press(screen.getByRole("checkbox", { name: /Hecha — Press banca/ }))
      expect(screen.getByRole("checkbox", { name: /Hecha — Press banca/ })).toBeChecked()
      expect(screen.queryByLabelText(/^Mejor que la última vez:/)).toBeNull()
    } finally {
      await act(() => liberarDisco())
      guardar.mockRestore()
    }
  })

  it("Deshacer acompaña a la barra de ajuste por encima del teclado", async () => {
    jest.useFakeTimers()
    const eventos = new Map<string, (evento: KeyboardEvent) => void>()
    const teclado = jest.spyOn(Keyboard, "addListener").mockImplementation((nombre, escuchar) => {
      eventos.set(nombre, escuchar)
      return { remove: () => undefined } as ReturnType<typeof Keyboard.addListener>
    })
    try {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await fireEvent.press(
        await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
      )
      await act(async () => jest.advanceTimersByTime(1200))
      await fireEvent.press(screen.getByRole("button", { name: /^Peso — Press banca/ }))
      await fireEvent.press(screen.getByRole("button", { name: "Escribir KG: 40" }))
      await act(() =>
        eventos.get("keyboardDidShow")?.({
          endCoordinates: { screenY: 400, height: 400 },
        } as KeyboardEvent),
      )
      const barra = screen.getByTestId("barra-ajuste")
      expect(within(barra).getByText("Press banca · serie 1")).toBeOnTheScreen()
      expect(barra).not.toHaveStyle({ bottom: 20 })
      expect(within(barra).getByRole("button", { name: "Deshacer" })).toBeEnabled()
      await vista.unmount()
    } finally {
      teclado.mockRestore()
      jest.useRealTimers()
    }
  })

  it("abrir y cerrar el ajuste no reinicia los cinco segundos de Deshacer", async () => {
    jest.useFakeTimers()
    try {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await fireEvent.press(
        await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
      )
      await act(async () => jest.advanceTimersByTime(1200))
      await fireEvent.press(screen.getByRole("button", { name: /^Peso — Press banca/ }))
      await act(async () => jest.advanceTimersByTime(2000))
      await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
      expect(screen.getByRole("button", { name: "Deshacer" })).toBeEnabled()
      await act(async () => jest.advanceTimersByTime(2000))
      expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull()
      await vista.unmount()
    } finally {
      jest.useRealTimers()
    }
  })

  it("un Deshacer ya usado no reaparece al cerrar el ajuste", async () => {
    jest.useFakeTimers()
    try {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await fireEvent.press(
        await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
      )
      await act(async () => jest.advanceTimersByTime(1200))
      await fireEvent.press(screen.getByRole("button", { name: /^Peso — Press banca/ }))
      await fireEvent.press(screen.getByRole("button", { name: "Deshacer" }))
      expect(
        screen.getByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
      ).not.toBeChecked()
      await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
      expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull()
      await vista.unmount()
    } finally {
      jest.useRealTimers()
    }
  })

  it("con series pendientes pide confirmar antes de enviar en un toque", async () => {
    const { api, comoApi } = crearApi()
    const segundoId = "30000000-0000-4000-8000-000000000002"
    api.leerCliente.mockResolvedValue({
      ...sesion,
      prescripcion: {
        ...sesion.prescripcion,
        ejercicios: [
          {
            ...sesion.prescripcion.ejercicios[0]!,
            series: [
              ...sesion.prescripcion.ejercicios[0]!.series,
              { id: segundoId, tipoMedicion: "repeticiones", pesoKg: 40, repeticiones: 8 },
            ],
          },
        ],
      },
    })
    api.guardar.mockImplementation(borradorGuardado)
    api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press((await screen.findAllByRole("button", { name: "Terminar" }))[0]!)
    expect(screen.getByText("¿Terminar ya?")).toBeTruthy()
    expect(screen.getByText("Quedan 1 series sin hacer.")).toBeTruthy()
    expect(api.enviar).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole("button", { name: "Terminar y enviar" }))
    expect(await screen.findByText("ENVIADO")).toBeTruthy()
    expect(api.enviar.mock.calls[0]![1].registro.cierre).toBeNull()
  })

  it("la cabecera fija es la única acción Terminar, también al acabar la última serie", async () => {
    const { comoApi } = crearApi()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect((await screen.findAllByRole("button", { name: "Terminar" }))[0]!).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Terminar entreno" })).toBeNull()
  })

  it("mientras falten series mantiene Terminar en la cabecera", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect((await screen.findAllByRole("button", { name: "Terminar" }))[0]!).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Terminar entreno" })).toBeNull()
  })

  it.each(["calentamiento", "circuito", "final"] as const)(
    "D13: marca y envía %s sin exigir ni inventar kilos",
    async (seccion) => {
      const { api, comoApi } = crearApi()
      const pauta: SesionCliente = {
        ...sesion,
        prescripcion: {
          ...sesion.prescripcion,
          ejercicios: [
            {
              ...sesion.prescripcion.ejercicios[0]!,
              seccion,
              tipoCarga: "conCargaExterna",
              series: [{ id: SERIE, tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 8 }],
            },
          ],
        },
        borrador: null,
      }
      api.leerCliente.mockResolvedValue(pauta)
      api.guardar.mockImplementation(borradorGuardado)
      api.enviar.mockImplementation(async (_id, envio) => ({
        ...resultado(envio),
        prescripcion: pauta.prescripcion,
        series: [
          {
            serieId: SERIE,
            hecha: true,
            valores: { tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 8 },
          },
        ],
      }))
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      const casilla = await screen.findByRole("checkbox", { name: /Press banca/ })
      expect(casilla).toBeEnabled()
      await fireEvent.press(casilla)
      await waitFor(() => expect(copiaGuardada().edicion.series[0].hecha).toBe(true))
      expect(screen.queryByText("Falta el peso")).toBeNull()
      await fireEvent.press(screen.getAllByRole("button", { name: "Terminar" })[0]!)
      await waitFor(() => expect(api.enviar).toHaveBeenCalledTimes(1))
      expect(api.enviar.mock.calls[0]![1].registro.series[0]).toMatchObject({
        hecha: true,
        pesoKg: null,
        repeticiones: 8,
      })
    },
  )

  it.each(["principal", undefined] as const)(
    "el peso obligatorio se valida junto a la tabla y no marca la serie (seccion: %s)",
    async (seccion) => {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue({
        ...sesion,
        prescripcion: {
          ...sesion.prescripcion,
          ejercicios: [
            {
              ...sesion.prescripcion.ejercicios[0]!,
              ...(seccion !== undefined && { seccion }),
              tipoCarga: "conCargaExterna",
              calibrar: true,
              series: [{ id: SERIE, tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 8 }],
            },
          ],
        },
        borrador: null,
      })
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      const nombreCasilla = "Hecha — Press banca, serie 1"
      const casilla = await screen.findByRole("checkbox", { name: nombreCasilla })
      expect(casilla).toBeEnabled()
      expect(casilla).not.toBeChecked()
      await fireEvent.press(casilla)
      const tabla = within(screen.getByTestId("series-del-ejercicio"))
      expect(tabla.getByRole("alert", { name: "Falta el peso" })).toBeOnTheScreen()
      expect(tabla.getByRole("checkbox", { name: nombreCasilla })).not.toBeChecked()
    },
  )

  it("el error al abrir la sesión ofrece Volver además de Reintentar", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockRejectedValue(new ErrorDeRed("Sin conexión"))
    const salir = jest.fn()
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} salir={salir} />)
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
    expect(salir).toHaveBeenCalledTimes(1)
  })

  describe("pantalla encendida", () => {
    const activar = jest.mocked(activateKeepAwakeAsync)
    const soltar = jest.mocked(deactivateKeepAwake)
    beforeEach(() => {
      activar.mockClear()
      soltar.mockClear()
    })

    it("la mantiene con la sesión abierta y la suelta al salir", async () => {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await screen.findAllByRole("button", { name: "Terminar" })
      await waitFor(() => expect(activar).toHaveBeenCalled())
      expect(soltar).not.toHaveBeenCalled()
      await vista.unmount()
      expect(soltar).toHaveBeenCalled()
    })

    it("no la mantiene mientras la sesión está en pausa y la recupera al continuar", async () => {
      const { comoApi } = crearApi()
      const copia = nuevoDocumento(sesion)
      copia.edicion.inicio = new Date().toISOString()
      copia.edicion.tiempoActivoSegundos = 60
      copia.edicion.tramoActivoDesde = null
      await almacenDispositivo.guardar(CUENTA, claveSesion(ID), copia)
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await screen.findByRole("button", { name: "Continuar entrenamiento" })
      expect(activar).not.toHaveBeenCalled()
      await fireEvent.press(screen.getByRole("button", { name: "Continuar entrenamiento" }))
      await waitFor(() => expect(activar).toHaveBeenCalled())
    })

    it("no la mantiene en una sesión ya enviada", async () => {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
      api.guardar.mockImplementation(borradorGuardado)
      api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await fireEvent.press(
        await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
      )
      await fireEvent.press((await screen.findAllByRole("button", { name: "Terminar" }))[0]!)
      expect(await screen.findByText("ENVIADO")).toBeTruthy()
      activar.mockClear()
      await act(async () => undefined)
      expect(activar).not.toHaveBeenCalled()
      expect(soltar).toHaveBeenCalled()
    })
  })

  it("pausa desde la cabecera y reanuda sin sumar la interrupción ni perder la nota", async () => {
    jest.useFakeTimers()
    try {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
      const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeTruthy())
      await fireEvent.press(screen.getByRole("button", { name: "Añadir nota" }))
      await fireEvent.changeText(screen.getByLabelText("Nota para tu entrenador"), "Buena técnica")
      await act(async () => jest.advanceTimersByTime(23_000))
      await fireEvent.press(screen.getByRole("button", { name: "Pausar entrenamiento" }))
      await waitFor(() =>
        expect(copiaGuardada().edicion).toMatchObject({
          notas: "Buena técnica",
          tiempoActivoSegundos: 23,
          tramoActivoDesde: null,
        }),
      )
      expect(screen.getAllByRole("button", { name: "Terminar" })[0]).toBeDisabled()
      await act(async () => jest.advanceTimersByTime(50_000))
      expect(screen.getByRole("timer", { name: /Tiempo de sesión/ })).toHaveTextContent("0:23")
      await fireEvent.press(screen.getByRole("button", { name: "Reanudar entrenamiento" }))
      await act(async () => jest.advanceTimersByTime(3_000))
      expect(screen.getByRole("timer", { name: /Tiempo de sesión/ })).toHaveTextContent("0:26")
      expect(screen.getByRole("button", { name: "Pausar entrenamiento" })).toBeEnabled()
      expect(api.enviar).not.toHaveBeenCalled()
      await vista.unmount()
    } finally {
      jest.useRealTimers()
    }
  })

  it("recupera el ejercicio enfocado si sigue pendiente y permite volver a la lista completa", async () => {
    const { api, comoApi } = crearApi()
    const base = sesion.prescripcion.ejercicios[0]!
    const segundo = {
      ...base,
      id: "40000000-0000-4000-8000-000000000002",
      nombre: "Remo",
      series: [{ ...base.series[0]!, id: "30000000-0000-4000-8000-000000000002" }],
    }
    const pauta = {
      ...sesion,
      borrador: null,
      prescripcion: { ...sesion.prescripcion, ejercicios: [base, segundo] },
    }
    api.leerCliente.mockResolvedValue(pauta)
    const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(await screen.findByRole("button", { name: "Enfocar Remo" }))
    await waitFor(() => expect(copiaGuardada().ejercicioElegidoId).toBe(segundo.id))
    await vista.unmount()
    await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeNull())
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByRole("button", { name: "Volver al bloque" })).toBeOnTheScreen()
    expect(screen.queryByRole("checkbox", { name: "Hecha — Press banca, serie 1" })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Volver al bloque" }))
    await waitFor(() => expect(copiaGuardada().ejercicioElegidoId).toBeNull())
    expect(screen.getAllByTestId("series-del-ejercicio")).toHaveLength(2)
  })

  it("al volver sigue donde estaba, salvo que la pausa la pusiera la persona", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
    const abrir = () => render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    const primera = await abrir()
    await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeTruthy())
    await primera.unmount()
    await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeNull())

    const segunda = await abrir()
    await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeTruthy())
    expect(screen.queryByRole("button", { name: "Continuar entrenamiento" })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Pausar entrenamiento" }))
    await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeNull())
    await segunda.unmount()

    await abrir()
    expect(await screen.findByRole("button", { name: "Continuar entrenamiento" })).toBeOnTheScreen()
  })

  it("al reabrir cancela el descanso al desmarcar la serie que lo inició", async () => {
    const { api, comoApi } = crearApi()
    const pauta = {
      ...sesion,
      borrador: null,
      prescripcion: {
        ...sesion.prescripcion,
        ejercicios: [{ ...sesion.prescripcion.ejercicios[0]!, descanso: "1 min 30 s" }],
      },
    }
    api.leerCliente.mockResolvedValue(pauta)
    const vista = await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(
      await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
    )
    await waitFor(() =>
      expect(copiaGuardada()).toMatchObject({ descansoSerieId: SERIE, descansoTotal: 90 }),
    )
    await vista.unmount()
    await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeNull())
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByRole("timer", { name: /de descanso/ })).toBeOnTheScreen()
    await waitFor(() => expect(copiaGuardada().edicion.tramoActivoDesde).toBeTruthy())
    await fireEvent.press(screen.getByRole("checkbox", { name: "Hecha — Press banca, serie 1" }))
    await waitFor(() =>
      expect(copiaGuardada()).toMatchObject({
        descansoSerieId: null,
        descansoTotal: null,
        descansoHasta: null,
      }),
    )
    expect(screen.queryByRole("timer", { name: /de descanso/ })).toBeNull()
  })

  it("en pausa avisa, apaga las series y tocar una pide continuar sin anotar nada", async () => {
    const { comoApi } = crearApi()
    const copia = nuevoDocumento(sesion)
    copia.edicion.inicio = new Date().toISOString()
    copia.edicion.tiempoActivoSegundos = 60
    copia.edicion.tramoActivoDesde = null
    await almacenDispositivo.guardar(CUENTA, claveSesion(ID), copia)
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByText(/Entrenamiento en pausa/)).toBeOnTheScreen()
    const hechaAntes = copiaGuardada().edicion.series[0].hecha
    const casilla = screen.getByRole("checkbox", { name: "Hecha — Press banca, serie 1" })
    expect(casilla).toBeEnabled()
    expect(casilla).toHaveProp("accessibilityHint", "Entrenamiento en pausa. Toca para continuar")
    await fireEvent.press(casilla)
    await waitFor(() => expect(screen.queryByText(/Entrenamiento en pausa/)).toBeNull())
    expect(copiaGuardada().edicion.tramoActivoDesde).toBeTruthy()
    expect(copiaGuardada().edicion.series[0].hecha).toBe(hechaAntes)
  })

  it("deshacer una serie cancela el descanso que esa serie arrancó", async () => {
    const { api, comoApi } = crearApi()
    const pauta = {
      ...sesion,
      borrador: null,
      prescripcion: {
        ...sesion.prescripcion,
        ejercicios: [{ ...sesion.prescripcion.ejercicios[0]!, descanso: "90 s" }],
      },
    }
    api.leerCliente.mockResolvedValue(pauta)
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(
      await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
    )
    expect(await screen.findByRole("timer", { name: /de descanso/ })).toBeOnTheScreen()
    await waitFor(() => expect(copiaGuardada().descansoHasta).toBeTruthy())
    await fireEvent.press(
      await screen.findByRole("button", { name: "Deshacer" }, { timeout: 3000 }),
    )
    await waitFor(() =>
      expect(copiaGuardada()).toMatchObject({ descansoHasta: null, descansoTotal: null }),
    )
    expect(screen.queryByRole("timer", { name: /de descanso/ })).toBeNull()
  })

  describe("sin descanso pautado", () => {
    const SEGUNDA = "30000000-0000-4000-8000-000000000002"
    const TERCERA = "30000000-0000-4000-8000-000000000003"
    const conTresSeries = (descanso?: string): SesionCliente => {
      const [ejercicio] = sesion.prescripcion.ejercicios
      const [serie] = ejercicio!.series
      return {
        ...sesion,
        borrador: null,
        prescripcion: {
          ...sesion.prescripcion,
          ejercicios: [
            {
              ...ejercicio!,
              ...(descanso !== undefined && { descanso }),
              series: [serie!, { ...serie!, id: SEGUNDA }, { ...serie!, id: TERCERA }],
            },
          ],
        },
      }
    }
    const hacer = async (numero: number) =>
      fireEvent.press(
        await screen.findByRole("checkbox", { name: `Hecha — Press banca, serie ${numero}` }),
      )

    it("cuenta lo que se lleva, deja elegir una duración y la recuerda en la sesión", async () => {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue(conTresSeries())
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await hacer(1)
      expect(await screen.findByLabelText(/^Llevas \d+ segundos de descanso$/)).toBeOnTheScreen()
      await fireEvent.press(
        screen.getByRole("button", { name: "Descansar 90 segundos entre series" }),
      )
      expect(await screen.findByLabelText(/^Quedan (90|89) segundos/)).toBeOnTheScreen()
      expect(screen.queryByLabelText(/^Llevas/)).toBeNull()
      await fireEvent.press(screen.getByRole("button", { name: "Saltar descanso" }))
      await hacer(2)
      expect(await screen.findByLabelText(/^Quedan (90|89) segundos/)).toBeOnTheScreen()
      await waitFor(() => expect(copiaGuardada()).toMatchObject({ descansoElegido: 90 }))
    })

    it("se puede quitar y no aparece tras la última serie", async () => {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue(conTresSeries())
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await hacer(1)
      await fireEvent.press(
        await screen.findByRole("button", { name: "Quitar la cuenta de descanso" }),
      )
      expect(screen.queryByLabelText(/^Llevas/)).toBeNull()
      await hacer(2)
      expect(await screen.findByLabelText(/^Llevas/)).toBeOnTheScreen()
      await hacer(3)
      expect(screen.queryByLabelText(/^Llevas/)).toBeNull()
    })

    it("respeta lo que diga el entrenador aunque no sea un tiempo", async () => {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue(conTresSeries("Sin descanso"))
      await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
      await hacer(1)
      await waitFor(() => expect(copiaGuardada().edicion.series[0].hecha).toBe(true))
      expect(screen.queryByRole("timer", { name: /de descanso/ })).toBeNull()
    })
  })

  it("el circuito usa su nombre, vueltas y descanso; las notas del entrenador se ven", async () => {
    const { api, comoApi } = crearApi()
    const ejercicio = sesion.prescripcion.ejercicios[0]!
    api.leerCliente.mockResolvedValue({
      ...sesion,
      borrador: null,
      prescripcion: {
        ...sesion.prescripcion,
        nota: "Banca: 60 kg de inicio",
        circuito: { nombre: "Core", vueltas: 3, descanso: "1 min" },
        ejercicios: [
          {
            ...ejercicio,
            seccion: "circuito",
            nota: "Pausa arriba",
            alternativas: ["Press mancuernas"],
            dosis: "3×8 por lado",
            calibrar: true,
            tipoCarga: "conCargaExterna",
            series: [{ id: SERIE, tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 8 }],
          },
        ],
      },
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(
      await screen.findByLabelText("Bloque 1 de 1, Core, 3 vueltas · descanso 1 min"),
    ).toBeOnTheScreen()
    expect(screen.getByText("3 vueltas · descanso 1 min")).toBeOnTheScreen()
    expect(screen.getByLabelText("Nota del entrenador: Banca: 60 kg de inicio")).toBeOnTheScreen()
    expect(screen.getByLabelText("Nota del entrenador: Pausa arriba")).toBeOnTheScreen()
    expect(screen.getByText("Alternativas · Press mancuernas")).toBeOnTheScreen()
    expect(screen.getByText("Dosis · 3×8 por lado")).toBeOnTheScreen()
    expect(screen.getByText(/Carga por calibrar/)).toBeOnTheScreen()
  })

  it("sin kilos pautados propone la carga de la serie anterior y, al empezar, la última vez", async () => {
    const { api, comoApi } = crearApi()
    const ejercicio = sesion.prescripcion.ejercicios[0]!
    const SERIE2 = "30000000-0000-4000-8000-0000000000a2"
    api.leerCliente.mockResolvedValue({
      ...sesion,
      borrador: null,
      prescripcion: {
        ...sesion.prescripcion,
        ejercicios: [
          {
            ...ejercicio,
            tipoCarga: "conCargaExterna",
            series: [
              { id: SERIE, tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 8 },
              { id: SERIE2, tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 8 },
            ],
          },
        ],
      },
    })
    api.anteriores.mockResolvedValue({
      anteriores: [
        {
          ejercicioId: ejercicio.ejercicioId,
          fecha: "2026-09-13T10:00:00.000Z",
          valores: { tipoMedicion: "repeticiones", pesoKg: 50, repeticiones: 8 },
        },
      ],
    })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /^Peso — Press banca/ })[0]).toHaveProp(
        "accessibilityLabel",
        expect.stringContaining(": 50"),
      ),
    )
    await fireEvent.press(screen.getAllByRole("button", { name: /^Peso — Press banca/ })[0]!)
    expect(screen.getByRole("button", { name: /^Escribir KG: 50$/ })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Aumentar" }))
    await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
    expect(screen.getAllByRole("button", { name: /^Peso — Press banca/ })[1]).toHaveProp(
      "accessibilityLabel",
      expect.stringContaining(": 52,5"),
    )
    // Es solo una sugerencia: la segunda serie no queda registrada hasta confirmarla.
    expect(copiaGuardada().edicion.series[1].peso).toBe("")
  })

  it("explica cómo omitir una serie mientras no se haya omitido ninguna", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(
      await screen.findByText("Para omitir una serie, mantén pulsada su casilla."),
    ).toBeOnTheScreen()
  })

  it("el resumen final nombra la sesión y su fecha; solo se celebra el envío hecho aquí", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({ ...sesion, borrador: null })
    api.guardar.mockImplementation(borradorGuardado)
    api.enviar.mockImplementation(async (_id, envio) => resultado(envio))
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    await fireEvent.press(
      await screen.findByRole("checkbox", { name: "Hecha — Press banca, serie 1" }),
    )
    await fireEvent.press((await screen.findAllByRole("button", { name: "Terminar" }))[0]!)
    expect(await screen.findByText("ENVIADO")).toBeTruthy()
    expect(screen.getByText(/^Empuje · Lunes, 14 /)).toBeOnTheScreen()
    expect(screen.getByRole("image", { name: "Alpha & Omega" })).toBeOnTheScreen()
  })

  it("al abrir una sesión ya enviada no repite la animación de ENVIADO", async () => {
    const { api, comoApi } = crearApi()
    api.leerCliente.mockResolvedValue({
      ...sesion,
      borrador: null,
      enviadoEn: "2026-09-14T11:00:00.000Z",
    })
    api.resultado.mockResolvedValue(
      resultado({ operacionId: ID, registro: { notas: null, series: [] } } as never),
    )
    await render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} />)
    expect(await screen.findByText("ENVIADO")).toBeTruthy()
    expect(screen.getByText(/^Empuje · Lunes, 14 /)).toBeOnTheScreen()
    expect(screen.queryByRole("image", { name: "Alpha & Omega" })).toBeNull()
  })

  describe("Registro guiado", () => {
    const segunda = "30000000-0000-4000-8000-000000000022"
    const tercera = "30000000-0000-4000-8000-000000000033"
    const original = sesion.prescripcion.ejercicios[0]!
    function crearPauta(): SesionCliente {
      return {
        ...sesion,
        borrador: null,
        prescripcion: {
          ...sesion.prescripcion,
          ejercicios: [
            {
              ...original,
              tipoCarga: "conCargaExterna",
              subidaKg: 1.25,
              descanso: "90 s",
              series: [
                original.series[0]!,
                { id: segunda, tipoMedicion: "repeticiones", pesoKg: 37.5, repeticiones: 10 },
              ],
            },
            {
              ...original,
              nombre: "Sentadilla",
              id: "40000000-0000-4000-8000-000000000022",
              ejercicioId: "50000000-0000-4000-8000-000000000022",
              series: [{ id: tercera, tipoMedicion: "repeticiones", pesoKg: 65, repeticiones: 6 }],
            },
          ],
        },
      }
    }

    const boton = (name: string | RegExp) => screen.findByRole("button", { name })
    const pulsar = async (nombre: string | RegExp) => fireEvent.press(await boton(nombre))
    function prepararProgreso() {
      const { api, comoApi } = crearApi()
      const pauta = crearPauta()
      const ejercicio = pauta.prescripcion.ejercicios[0]!
      ejercicio.series = [SERIE, segunda, tercera].map((id) => ({
        id,
        tipoMedicion: "repeticiones",
        pesoKg: null,
        repeticiones: 8,
        repeticionesMax: 12,
      }))
      pauta.prescripcion.ejercicios = [ejercicio]
      api.leerCliente.mockResolvedValue(pauta)
      const previa: ListadoResultados = {
        resultados: [1, 7].map((dia) => ({
          agenda: { ...pauta.agenda, id: "anterior-" + dia, fechaActual: "2026-09-0" + dia },
          resultado: {
            sesionId: "anterior-" + dia,
            prescripcion: pauta.prescripcion,
            revisionPrescripcion: 0,
            enviadoEn: "2026-09-0" + dia + "T12:00:00.000Z",
            notas: null,
            series: ejercicio.series.map((s) => ({
              serieId: s.id,
              hecha: true,
              valores: { tipoMedicion: "repeticiones", pesoKg: 20, repeticiones: 10, rir: 2 },
            })),
          },
        })),
      }
      api.resultados.mockResolvedValue(previa)
      api.guardar.mockImplementation(borradorGuardado)
      const propuesta: PropuestaPersonal = {
        tipo: "baja",
        titulo: "Hoy, 20 kg y la última con 17,5 kg",
        motivo: "Deja margen en la última.",
        base: "personal",
        pesoKg: null,
        desdeKg: 20,
        series: [20, 20, 17.5].map((pesoKg, i) => ({ numero: i + 1, pesoKg, reps: 11 - i })),
      }
      jest
        .mocked(proponerPersonal)
        .mockImplementation(({ checkin }) =>
          checkin?.sensacion === 1 ? { ...propuesta, titulo: "Hoy, con calma" } : propuesta,
        )
      jest
        .mocked(personalParaLaProxima)
        .mockReturnValue({ ...propuesta, titulo: "La próxima vez, prueba estos pesos" })
      const mostrar = () =>
        render(<RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} vistaInicial="guiada" />)
      return { api, previa, mostrar, propuesta, pauta }
    }

    it("presenta un conjunto accesible y reversible sin rellenar las repeticiones personales", async () => {
      Dimensions.set({ window: { ...ventanaOriginal, width: 320, fontScale: 1.8 } })
      const { api, mostrar, propuesta } = prepararProgreso()
      await mostrar()
      const pesos = "1.ª y 2.ª: 20 kg · 3.ª: 17,5 kg"
      expect(await screen.findByText(pesos)).toBeOnTheScreen()
      expect(
        screen.getAllByLabelText([propuesta.titulo, pesos, propuesta.motivo].join(". ")),
      ).toHaveLength(1)
      expect(screen.getByText("Objetivo de hoy: 11")).toBeOnTheScreen()
      expect(await boton(/^Registrar serie 1 — Press banca, 20 kg × 8/)).toBeOnTheScreen()
      await pulsar(/^Serie 3, pendiente/)
      expect(await boton(/^Registrar serie 3 — Press banca, 17,5 kg/)).toBeOnTheScreen()
      expect(screen.getByText("Objetivo de hoy: 9")).toBeOnTheScreen()
      await pulsar("Deshacer pesos")
      expect(await boton(/^Registrar serie 3 — Press banca, 20 kg/)).toBeOnTheScreen()
      // Las 9 eran con 17,5 kg.
      expect(screen.queryByText(/^Objetivo de hoy/)).toBeNull()
      await pulsar("Poner estos pesos")
      expect(await boton(/^Registrar serie 3 — Press banca, 17,5 kg/)).toBeOnTheScreen()
      await pulsar(/^Serie 1, pendiente/)
      await pulsar(/^Registrar serie 1/)
      await waitFor(() =>
        expect(copiaGuardada().edicion.series[0]).toMatchObject({
          peso: "20",
          valor: "8",
          hecha: true,
        }),
      )
      expect(copiaGuardada().edicion.series[2]).toMatchObject({ peso: "", valor: "", hecha: false })
      expect(JSON.stringify(copiaGuardada())).not.toContain("2026-09-07")
      expect(JSON.stringify(copiaGuardada())).not.toContain(propuesta.motivo)
      expect(api.resultados).toHaveBeenCalledTimes(1)
    })

    it("mantiene los kilos en la tabla, en el editor y al volver a la guía", async () => {
      const { mostrar, propuesta } = prepararProgreso()
      await mostrar()
      await screen.findByText(propuesta.titulo)
      await pulsar(/^Serie 3, pendiente/)
      await pulsar(/^Peso \(kg\) 17,5/)
      expect(screen.getByLabelText("Valor manual KG")).toHaveProp("value", "17,5")
      await pulsar("Listo")
      await pulsar("Más opciones")
      await pulsar("Ver tabla del bloque")
      expect(await boton(/^Peso — Press banca, serie 3: 17,5/)).toBeEnabled()
      await pulsar(/^Peso — Press banca, serie 1:/)
      await pulsar("Aumentar")
      await pulsar("Listo")
      expect(await boton(/^Peso — Press banca, serie 3: 21,25/)).toBeEnabled()
      await pulsar(/^Volver al ejercicio 1,/)
      await pulsar(/^Serie 3, pendiente/)
      expect(await boton(/^Registrar serie 3 — Press banca, 21,25 kg/)).toBeOnTheScreen()
      await pulsar("Poner estos pesos")
      expect(await boton(/^Registrar serie 3 — Press banca, 17,5 kg/)).toBeOnTheScreen()
      await pulsar("Deshacer pesos")
      expect(await boton(/^Registrar serie 3 — Press banca, 21,25 kg/)).toBeOnTheScreen()
    })

    it("recalcula al contestar sin pedir de nuevo el historial ni el apoyo", async () => {
      const { api, mostrar, propuesta } = prepararProgreso()
      await mostrar()
      await screen.findByText(propuesta.titulo)
      await pulsar("Más opciones")
      await pulsar("Contar cómo llegas hoy")
      await fireEvent.press(await screen.findByRole("radio", { name: "1" }))
      await fireEvent.press(screen.getByRole("radio", { name: "Nada" }))
      await pulsar("Empezar")
      expect(await screen.findByText("Hoy, con calma")).toBeOnTheScreen()
      expect(api.resultados).toHaveBeenCalledTimes(1)
      expect(api.anteriores).toHaveBeenCalledTimes(1)
    })

    describe("Plazo de la propuesta del primer ejercicio", () => {
      beforeEach(() => {
        jest.useFakeTimers()
      })
      afterEach(() => {
        jest.useRealTimers()
      })

      const general = "Hoy, 31,25 kg"
      const avanzar = (ms: number) =>
        act(async () => {
          jest.advanceTimersByTime(ms)
        })
      const peso = (kg: string) =>
        screen.getByRole("button", {
          name: new RegExp("^Registrar serie 1 — Press banca, " + kg + " kg"),
        })

      async function abrirConLecturasPendientes() {
        const { api, mostrar, pauta, previa, propuesta } = prepararProgreso()
        const valores = {
          tipoMedicion: "repeticiones" as const,
          pesoKg: 30,
          repeticiones: 12,
          rir: 2,
        }
        const datos: ApoyoRegistro = {
          sesionId: ID,
          revisionPrescripcion: pauta.revisionPrescripcion,
          fechaActual: pauta.agenda.fechaActual,
          ejercicios: [
            {
              ejercicioPrescritoId: original.id,
              ejercicioId: original.ejercicioId,
              anterior: {
                ejercicioId: original.ejercicioId,
                fecha: "2026-09-07T12:00:00.000Z",
                valores,
                series: [1, 2, 3].map((numero) => ({ numero, valores })),
              },
            },
          ],
        }
        let resolverApoyo!: (datos: ApoyoRegistro) => void
        let resolverHistorial!: (datos: ListadoResultados) => void
        let rechazarHistorial!: (error: Error) => void
        const apoyo = jest.fn<NonNullable<ApiEntrenamiento["apoyo"]>>()
        apoyo.mockReturnValue(
          new Promise((resolver) => {
            resolverApoyo = resolver
          }),
        )
        Object.assign(api, { apoyo })
        api.resultados.mockReturnValue(
          new Promise((resolver, rechazar) => {
            resolverHistorial = resolver
            rechazarHistorial = rechazar
          }),
        )
        const vista = await mostrar()
        expect(apoyo).toHaveBeenCalledTimes(1)
        expect(api.resultados).toHaveBeenCalledTimes(1)
        expect(api.resultados).toHaveBeenCalledWith(CUENTA, 24, expect.anything())
        return {
          vista,
          personal: propuesta.titulo,
          llegaApoyo: () => act(() => resolverApoyo(datos)),
          llegaHistorial: () => act(() => resolverHistorial(previa)),
          fallaHistorial: () => act(() => rechazarHistorial(new ErrorDeRed("Sin red"))),
        }
      }

      it("muestra la personal si el historial llega antes del apoyo", async () => {
        const { llegaApoyo, llegaHistorial, personal } = await abrirConLecturasPendientes()
        await llegaHistorial()
        expect(screen.getByText(personal)).toBeOnTheScreen()
        await llegaApoyo()
        await avanzar(1500)
        expect(peso("20")).toBeEnabled()
        expect(screen.queryByText(general)).toBeNull()
      })

      it("cuenta desde el apoyo y aprovecha el historial hasta el último milisegundo", async () => {
        const { llegaApoyo, llegaHistorial, personal } = await abrirConLecturasPendientes()
        await avanzar(2000)
        await llegaApoyo()
        await avanzar(1499)
        expect(peso("30")).toBeEnabled()
        expect(screen.queryByText(general)).toBeNull()
        await llegaHistorial()
        await avanzar(1)
        expect(screen.getByText(personal)).toBeOnTheScreen()
        expect(peso("20")).toBeEnabled()
      })

      it("fija la general a los 1500 ms aunque después llegue el historial", async () => {
        const { llegaApoyo, llegaHistorial, personal } = await abrirConLecturasPendientes()
        await llegaApoyo()
        await avanzar(1500)
        expect(screen.getByText(general)).toBeOnTheScreen()
        expect(peso("31,25")).toBeEnabled()
        await llegaHistorial()
        expect(screen.queryByText(personal)).toBeNull()
        expect(peso("31,25")).toBeEnabled()
      })

      it("si falla el historial muestra la general sin consumir el plazo", async () => {
        const { llegaApoyo, fallaHistorial } = await abrirConLecturasPendientes()
        await llegaApoyo()
        expect(screen.queryByText(general)).toBeNull()
        await fallaHistorial()
        expect(screen.getByText(general)).toBeOnTheScreen()
        expect(peso("31,25")).toBeEnabled()
      })

      it("cancela el plazo si se sale mientras espera el historial", async () => {
        const { vista, llegaApoyo } = await abrirConLecturasPendientes()
        const programar = jest.spyOn(global, "setTimeout")
        const cancelar = jest.spyOn(global, "clearTimeout")
        try {
          await llegaApoyo()
          // La pantalla también tiene relojes de descanso y animaciones.
          const indice = programar.mock.calls.findIndex(([, ms]) => ms === 1500)
          expect(indice).toBeGreaterThanOrEqual(0)
          const plazo = programar.mock.results[indice]!.value
          await vista.unmount()
          expect(cancelar).toHaveBeenCalledWith(plazo)
        } finally {
          programar.mockRestore()
          cancelar.mockRestore()
        }
      })

      it("conserva los kilos visibles si se empieza antes de recibir el historial", async () => {
        const { llegaApoyo, llegaHistorial, personal } = await abrirConLecturasPendientes()
        await llegaApoyo()
        expect(peso("30")).toBeEnabled()
        await fireEvent.press(screen.getByRole("radio", { name: "RIR 2" }))
        await llegaHistorial()
        await avanzar(1500)
        expect(peso("30")).toBeEnabled()
        expect(screen.queryByText(personal)).toBeNull()
        expect(screen.queryByText(general)).toBeNull()
      })
    })

    it("respeta una edición aunque aún estén pendientes las dos lecturas", async () => {
      const { api, mostrar, previa, propuesta } = prepararProgreso()
      let resolver!: (datos: ListadoResultados) => void
      api.resultados.mockReturnValue(
        new Promise((listo) => {
          resolver = listo
        }),
      )
      api.anteriores.mockReturnValue(new Promise(() => undefined))
      const vista = await mostrar()
      await pulsar(/^Subir peso/)
      await act(() => resolver(previa))
      expect(screen.queryByText(propuesta.titulo)).toBeNull()
      await pulsar(/^Serie 3, pendiente/)
      expect(await boton(/^Registrar serie 3 — Press banca, 1,25 kg/)).toBeOnTheScreen()
      const signal = api.resultados.mock.calls[0]![2]!
      await vista.unmount()
      expect(signal.aborted).toBe(true)
    })

    it("usa las series realizadas para la próxima vez en la guía y en el resumen enviado", async () => {
      const { api, mostrar, propuesta, pauta } = prepararProgreso()
      api.enviar.mockImplementation(async (_, envio) => ({
        ...resultado(envio),
        prescripcion: pauta.prescripcion,
        series: envio.registro.series.map(({ serieId, pesoKg, rir }) => ({
          serieId,
          hecha: true,
          valores: { tipoMedicion: "repeticiones", pesoKg, repeticiones: 8, rir },
        })),
      }))
      await mostrar()
      await screen.findByText(propuesta.titulo)
      for (const n of [1, 2, 3]) {
        await fireEvent.press(screen.getByRole("radio", { name: "RIR 2" }))
        await pulsar(new RegExp("^Registrar serie " + n))
      }
      expect(await screen.findByText("La próxima vez, prueba estos pesos")).toBeOnTheScreen()
      await act(() => new Promise<void>((listo) => setTimeout(listo, 400)))
      await pulsar("Terminar y enviar")
      expect(
        await screen.findByText("Press banca · 1.ª y 2.ª: 20 kg · 3.ª: 17,5 kg"),
      ).toBeOnTheScreen()
      const historial = jest.mocked(personalParaLaProxima).mock.calls.at(-1)![0].historial
      expect(historial).toHaveLength(3)
      expect(historial.at(-1)).toMatchObject({
        fecha: "2026-09-14",
        series: [20, 20, 17.5].map((pesoKg, i) => ({ numero: i + 1, pesoKg, reps: 8, rir: 2 })),
      })
      expect(api.resultados).toHaveBeenCalledTimes(1)
    })
    async function abrir(pauta = crearPauta()) {
      const { api, comoApi } = crearApi()
      api.leerCliente.mockResolvedValue(pauta)
      api.anteriores.mockResolvedValue({
        anteriores: [
          {
            ejercicioId: original.ejercicioId,
            fecha: "2026-09-10T00:00:00.000Z",
            valores: { tipoMedicion: "repeticiones", pesoKg: 60, repeticiones: 7 },
            series: [
              {
                numero: 1,
                valores: { tipoMedicion: "repeticiones", pesoKg: 42.5, repeticiones: 9, rir: 2 },
              },
            ],
          },
        ],
      })
      await render(
        <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 22, left: 0 }}>
          <RegistroCliente cuenta={CUENTA} id={ID} api={comoApi} vistaInicial="guiada" />
        </SafeAreaInsetsContext.Provider>,
      )
      await boton(/Ejercicio 1 \/ 2/)
      return api
    }

    /** Sin kilos del entrenador: los propone la app desde la serie de 42,5 kg × 9 con RIR 2. */
    function sinKilos(): SesionCliente {
      const pauta = crearPauta()
      const primero = pauta.prescripcion.ejercicios[0]!
      primero.series = [{ ...original.series[0]!, pesoKg: null } as (typeof primero.series)[0]]
      return pauta
    }

    it("trae puesto el peso que toca y deja seguir con el de siempre en un toque", async () => {
      await abrir(sinKilos())
      expect(await screen.findByText("Hoy, 43,75 kg")).toBeOnTheScreen()
      expect(await boton(/^Registrar serie 1 — Press banca, 43,75 kg/)).toBeOnTheScreen()
      await pulsar("Seguir con 42,5 kg")
      expect(await boton(/^Registrar serie 1 — Press banca, 42,5 kg/)).toBeOnTheScreen()
      await pulsar("Poner 43,75 kg")
      expect(await boton(/^Registrar serie 1 — Press banca, 43,75 kg/)).toBeOnTheScreen()
    })

    it("al apuntar una serie sin RIR lo pregunta con la serie ya guardada", async () => {
      await abrir(sinKilos())
      await screen.findByText("Hoy, 43,75 kg")
      await pulsar(/^Registrar serie 1/)
      expect(await screen.findByText("¿Cuántas repeticiones más podías hacer?")).toBeOnTheScreen()
      expect(copiaGuardada().edicion.series[0]).toMatchObject({ hecha: true, peso: "43,75" })
      await fireEvent.press(screen.getAllByRole("radio", { name: /^RIR 2/ }).at(-1)!)
      await waitFor(() =>
        expect(copiaGuardada().edicion.series[0]).toMatchObject({ hecha: true, rir: 2 }),
      )
      expect(await screen.findByText("La próxima vez, 45 kg")).toBeOnTheScreen()
    })

    it("no vuelve a preguntar si el RIR ya estaba puesto", async () => {
      await abrir(sinKilos())
      await screen.findByText("Hoy, 43,75 kg")
      await fireEvent.press(screen.getByRole("radio", { name: "RIR 1" }))
      await pulsar(/^Registrar serie 1/)
      await boton("Siguiente · Sentadilla")
      expect(screen.queryByText("¿Cuántas repeticiones más podías hacer?")).toBeNull()
    })

    it("la nota de la sesión se lee en el primer ejercicio y luego en Más opciones", async () => {
      const pauta = sinKilos()
      pauta.prescripcion.nota = "Calienta bien el hombro"
      await abrir(pauta)
      expect(screen.getByText("Calienta bien el hombro")).toBeOnTheScreen()
      await fireEvent.press(screen.getByRole("radio", { name: "RIR 1" }))
      await pulsar(/^Registrar serie 1/)
      // La guía ignora un segundo toque inmediato sobre el mismo botón.
      await act(() => new Promise<void>((listo) => setTimeout(listo, 400)))
      await pulsar("Siguiente · Sentadilla")
      await boton(/Ejercicio 2 \/ 2/)
      expect(screen.queryByText("Calienta bien el hombro")).toBeNull()
      await pulsar("Más opciones")
      expect(await screen.findByText("Calienta bien el hombro")).toBeOnTheScreen()
    })

    it("el reintento de la guía guarda kilos y RIR sin bloquear los ajustes ni repetir un envío", async () => {
      jest.useFakeTimers()
      try {
        const api = await abrir()
        AppState.currentState = "active"
        api.guardar.mockRejectedValueOnce(new ErrorDeRed("sin red"))
        await fireEvent.press(screen.getByRole("radio", { name: "RIR 0" }))
        await act(async () => jest.advanceTimersByTime(5100))
        expect(api.guardar).toHaveBeenCalledTimes(1)
        const duda = api.guardar.mock.calls[0]![1]
        expect(duda.registro.series[0]).toMatchObject({ rir: 0 })
        expect(screen.getByText("Sin conexión")).toBeOnTheScreen()
        await pulsar(/^Subir peso/)
        await fireEvent.press(screen.getByRole("radio", { name: "RIR 5 o más" }))
        let confirmar!: () => void
        api.guardar
          .mockImplementationOnce(
            (_id, datos) =>
              new Promise<Borrador>((resolve) => {
                confirmar = () =>
                  resolve({
                    revision: 1,
                    revisionPrescripcion: 0,
                    registro: datos.registro,
                    actualizadoEn: new Date().toISOString(),
                  })
              }),
          )
          .mockImplementation(borradorGuardado)
        await pulsar(/Reintentar/)
        expect(screen.getByText("Sincronizando…")).toBeOnTheScreen()
        expect(await boton(/^Subir peso/)).toBeEnabled()
        await pulsar(/^Subir repeticiones/)
        expect(api.guardar).toHaveBeenCalledTimes(2)
        expect(api.guardar.mock.calls[1]![1]).toEqual(duda)
        await act(async () => confirmar())
        expect(api.guardar).toHaveBeenCalledTimes(3)
        expect(api.guardar.mock.calls[2]![1].registro.series[0]).toMatchObject({
          pesoKg: 41.25,
          repeticiones: 9,
          rir: 5,
          hecha: false,
        })
        expect(screen.getByRole("radio", { name: "RIR 5 o más" })).toBeChecked()
        expect(screen.getByText("Sincronizado")).toBeOnTheScreen()
        await act(async () => jest.advanceTimersByTime(3000))
        expect(screen.queryByText("Sincronizado")).toBeNull()
        expect(api.enviar).not.toHaveBeenCalled()
      } finally {
        jest.useRealTimers()
      }
    })

    it("si falla otra vez el reintento conserva el aviso, el valor y la acción para volver a intentar", async () => {
      jest.useFakeTimers()
      try {
        const api = await abrir()
        AppState.currentState = "active"
        api.guardar.mockRejectedValue(new ErrorDeRed("sin red"))
        await fireEvent.press(screen.getByRole("radio", { name: "RIR 0" }))
        await act(async () => jest.advanceTimersByTime(5100))
        await pulsar(/Reintentar/)
        expect(await boton(/Reintentar/)).toBeEnabled()
        expect(screen.getByRole("radio", { name: "RIR 0" })).toBeChecked()
        expect(screen.queryByText("Sincronizado")).toBeNull()
        expect(screen.queryByText(/No se pudo confirmar la operación/)).toBeNull()
        expect(api.guardar).toHaveBeenCalledTimes(2)
        expect(api.enviar).not.toHaveBeenCalled()
      } finally {
        jest.useRealTimers()
      }
    })

    it("el progreso de la guía responde al registrar y deshacer sin alterar el RIR", async () => {
      await abrir()
      const progreso = () => screen.getByRole("progressbar", { name: "Progreso de la sesión" })
      expect(progreso()).toHaveAccessibilityValue({ min: 0, max: 3, now: 0 })
      await fireEvent.press(screen.getByRole("radio", { name: "RIR 2" }))
      await pulsar(/^Registrar serie 1 /)
      expect(progreso()).toHaveAccessibilityValue({ min: 0, max: 3, now: 1 })
      await pulsar("Deshacer")
      expect(progreso()).toHaveAccessibilityValue({ min: 0, max: 3, now: 0 })
      expect(screen.getByRole("radio", { name: "RIR 2" })).toBeChecked()
    })

    it("mantener respeta el paso del entrenador y soltar no suma otro paso", async () => {
      await abrir()
      jest.useFakeTimers()
      try {
        const mas = screen.getByRole("button", { name: /^Subir peso/ })
        await fireEvent(mas, "pressIn")
        await act(() => jest.advanceTimersByTime(399))
        expect(screen.getByRole("button", { name: /^Peso \(kg\) 40/ })).toBeEnabled()
        await act(() => jest.advanceTimersByTime(451))
        await fireEvent(mas, "pressOut")
        await fireEvent.press(mas)
        await act(() => jest.advanceTimersByTime(600))
        expect(screen.getByRole("button", { name: /^Peso \(kg\) 45/ })).toBeEnabled()
        expect(copiaGuardada().edicion.series[0]).toMatchObject({ peso: "45", hecha: false })
        expect(copiaGuardada().edicion.series[1].peso).toBe("")
      } finally {
        jest.useRealTimers()
      }
    })

    it("una pulsación anterior no modifica las repeticiones de la siguiente serie", async () => {
      await abrir()
      jest.useFakeTimers()
      try {
        const mas = screen.getByRole("button", { name: /^Subir repeticiones/ })
        await fireEvent(mas, "pressIn")
        await act(() => jest.advanceTimersByTime(401))
        await fireEvent.press(screen.getByRole("button", { name: /^Serie 2,/ }))
        await act(() => jest.advanceTimersByTime(1000))
        const otra = screen.getByRole("button", { name: /^Subir repeticiones/ })
        await fireEvent(otra, "pressOut")
        await fireEvent.press(otra)
        expect(screen.getByRole("button", { name: /^Repeticiones 10/ })).toBeEnabled()
        expect(copiaGuardada().edicion.series[0].valor).toBe("9")
        expect(copiaGuardada().edicion.series[1].valor).toBe("")
      } finally {
        jest.useRealTimers()
      }
    })

    it("mantiene el objetivo en la misma fila al cambiar y recuperar el valor indicado", async () => {
      await abrir()
      const objetivo = "Objetivo · 40 kg × 8"
      expect(screen.getByText(objetivo)).toBeOnTheScreen()
      await pulsar(/^Subir peso 1,25/)
      expect(screen.getByText(objetivo)).toBeOnTheScreen()
      await pulsar(/^Bajar peso 1,25/)
      expect(screen.getByText(objetivo)).toBeOnTheScreen()
    })

    it("conserva la serie, los kilos y el RIR al girar y al ampliar la letra", async () => {
      const cambiarPantalla = (width: number, height: number, fontScale = 1) =>
        act(() => Dimensions.set({ window: { ...ventanaOriginal, width, height, fontScale } }))
      await cambiarPantalla(390, 844)
      await abrir()
      await pulsar(/^Subir peso 1,25/)
      await pulsar(/^Subir repeticiones/)
      await fireEvent.press(screen.getByRole("radio", { name: "RIR 2" }))
      for (const [ancho, alto, escala] of [
        [812, 375, 1],
        [812, 375, 1.6],
        [1024, 768, 1],
        [390, 844, 1],
      ] as const) {
        await cambiarPantalla(ancho, alto, escala)
        expect(await boton(/Registrar serie 1 .*41,25 kg × 9.*RIR 2/)).toBeEnabled()
        expect(screen.getByRole("radio", { name: "RIR 2" })).toBeChecked()
      }
      await pulsar(/^Registrar serie 1/)
      expect(await boton(/^Registrar serie 2/)).toBeEnabled()
      expect(screen.getByRole("radio", { name: "RIR 2" })).not.toBeChecked()
    })

    it("confirma solo la serie visible, inicia descanso y conserva la selección del ejercicio", async () => {
      const api = await abrir()
      expect(screen.queryByRole("checkbox")).toBeNull()
      await pulsar(/^Subir peso 1,25/)
      await pulsar(/^Bajar repeticiones/)
      await pulsar("Registrar serie 1 — Press banca, 41,25 kg × 7")
      expect(await boton("Registrar serie 2 — Press banca, 37,5 kg × 10")).toBeEnabled()
      await waitFor(() => expect(copiaGuardada().descansoSerieId).toBe(SERIE))
      expect(copiaGuardada().edicion.series[0]).toMatchObject({
        hecha: true,
        peso: "41,25",
        valor: "7",
      })
      expect(copiaGuardada().edicion.series[1].hecha).toBe(false)
      await pulsar("Repetir serie 1 de hoy · 41,25 kg × 7")
      await waitFor(() =>
        expect(copiaGuardada().edicion.series[1]).toMatchObject({
          hecha: false,
          peso: "41,25",
          valor: "7",
        }),
      )
      await pulsar(/^Serie 1, registrada/)
      await pulsar(/^Subir peso 1,25/)
      await waitFor(() => expect(copiaGuardada().edicion.series[0].peso).toBe("42,5"))
      expect(copiaGuardada().edicion.series[1].peso).toBe("41,25")
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("toca la cifra una vez, admite punto y coma decimal y no conserva un teclado obsoleto", async () => {
      await abrir()
      await pulsar(/^Peso \(kg\) 40/)
      await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "52.5")
      await pulsar("Listo")
      await pulsar(/^Subir peso/)
      await pulsar(/^Peso \(kg\) 53,75/)
      expect(screen.getByLabelText("Valor manual KG")).toHaveProp("value", "53,75")
      await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "51,25")
      await pulsar("Listo")
      await pulsar("Registrar serie 1 — Press banca, 51,25 kg × 8")
      await waitFor(() => expect(copiaGuardada().edicion.series[0].peso).toBe("51,25"))
    })

    it("permite recorrer el selector y volver a una cifra incompleta sin asignarla a otra serie", async () => {
      const api = await abrir()
      await pulsar(/^Peso \(kg\)/)
      await fireEvent.changeText(screen.getByLabelText("Valor manual KG"), "56,,")
      expect(await boton("Listo")).toBeDisabled()
      await pulsar(/^Ejercicio 1 \/ 2/)
      await pulsar(/^2\. Sentadilla/)
      expect(await boton("Terminar")).toBeDisabled()
      expect(await boton("Registrar serie 1 — Sentadilla, 65 kg × 6")).toBeEnabled()
      await pulsar("Corregir Press banca · serie 1")
      expect(await screen.findByLabelText("Valor manual KG")).toHaveProp("value", "56,,")
      await pulsar("Descartar entrada incompleta")
      expect(await boton("Terminar")).toBeEnabled()
      expect(await boton("Registrar serie 1 — Press banca, 40 kg × 8")).toBeEnabled()
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("restaura el valor previo al descartar una cifra a medias y pide corregir antes de registrar", async () => {
      const api = await abrir()
      await pulsar(/^Subir peso/)
      await pulsar(/^Peso \(kg\) 41,25/)
      const teclado = screen.getByLabelText("Valor manual KG")
      await fireEvent.changeText(teclado, "5")
      await fireEvent.changeText(teclado, "56,,")
      await pulsar(/^Serie 2, pendiente/)
      expect(await boton(/^Registrar serie 2/)).toBeEnabled()
      await pulsar(/^Serie 1, pendiente/)
      expect(screen.queryByRole("button", { name: /^Registrar serie 1/ })).toBeNull()
      await pulsar("Corregir serie 1")
      expect(screen.getByLabelText("Valor manual KG")).toHaveProp("value", "56,,")
      await pulsar("Descartar entrada incompleta")
      expect(await boton("Registrar serie 1 — Press banca, 41,25 kg × 8")).toBeEnabled()
      await waitFor(() =>
        expect(copiaGuardada().edicion.series[0]).toMatchObject({ peso: "41,25", hecha: false }),
      )
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("permite copiar la serie equivalente anterior sin heredar su RIR ni la mejor marca", async () => {
      const api = await abrir()
      expect(screen.queryByText("Última vez")).toBeNull()
      await pulsar("Objetivo e historial")
      await pulsar("Repetir 42,5 kg × 9 de última vez en la serie 1")
      await waitFor(() =>
        expect(copiaGuardada().edicion.series[0]).toMatchObject({
          hecha: false,
          peso: "42,5",
          valor: "9",
        }),
      )
      expect(copiaGuardada().edicion.series[0].rir).toBeUndefined()
      expect(copiaGuardada().edicion.series[1].peso).toBe("")
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("vuelve a la segunda serie elegida aunque la primera siga pendiente", async () => {
      const api = await abrir()
      await pulsar(/^Serie 2, pendiente/)
      await fireEvent.press(screen.getByRole("radio", { name: "RIR 0" }))
      await pulsar("Más opciones")
      await pulsar("Ver tabla del bloque")
      expect(await boton(/^RIR — Press banca, serie 2: 0/)).toBeEnabled()
      await pulsar(/^Volver al ejercicio 1,/)
      expect(await boton(/^Registrar serie 2 .*37,5 kg × 10.*RIR 0/)).toBeEnabled()
      expect(screen.getByRole("radio", { name: "RIR 0" })).toBeChecked()
      expect(copiaGuardada().edicion.series[0].hecha).toBe(false)
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("distingue dos apariciones de la misma ficha al leer los pesos y al volver", async () => {
      const pauta = crearPauta()
      const otra = pauta.prescripcion.ejercicios[1]!
      otra.nombre = original.nombre
      otra.ejercicioId = original.ejercicioId
      const api = await abrir(pauta)
      await pulsar(/^Ejercicio 1/)
      await pulsar(/^2\. Press banca/)
      await pulsar(/^Ejercicio 2/)
      await pulsar("Ver tabla del bloque")
      expect(await boton("Peso — Press banca, ejercicio 1, serie 1: 40")).toBeEnabled()
      expect(await boton("Peso — Press banca, ejercicio 2, serie 1: 65")).toBeEnabled()
      expect(await boton("Enfocar Press banca, ejercicio 1")).toBeEnabled()
      await pulsar("Volver al ejercicio 2, Press banca")
      expect(await boton(/^Ejercicio 2 \/ 2/)).toBeEnabled()
      expect(await boton(/^Registrar serie 1 .*65 kg × 6/)).toBeEnabled()
      await waitFor(() => expect(copiaGuardada().ejercicioElegidoId).toBe(otra.id))
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("conserva la numeración global al recorrer bloques de un ejercicio", async () => {
      const pauta = crearPauta()
      pauta.prescripcion.ejercicios[0]!.seccion = "calentamiento"
      const api = await abrir(pauta)
      await pulsar(/^Calentamiento · Ejercicio 1/)
      await pulsar(/^2\. Sentadilla/)
      await pulsar("Más opciones")
      await pulsar("Ver tabla del bloque")
      expect(await screen.findByText("EJERCICIO 2 / 2")).toBeTruthy()
      expect(screen.queryByText("EJERCICIO 1 / 2")).toBeNull()
      await pulsar("Bloque anterior")
      expect(await boton(/^Volver al ejercicio 1, Press banca/)).toBeEnabled()
      await pulsar("Bloque siguiente")
      await pulsar(/^Volver al ejercicio 2, Sentadilla/)
      expect(await boton(/^Ejercicio 2 \/ 2/)).toBeEnabled()
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("al tocar una celda de otra tabla vuelve al ejercicio y la serie editados", async () => {
      const api = await abrir()
      await pulsar(/^Ejercicio 1/)
      await pulsar(/^2\. Sentadilla/)
      await pulsar("Más opciones")
      await pulsar("Ver tabla del bloque")
      await pulsar(/^Peso — Press banca, serie 2:/)
      await pulsar("Listo")
      await pulsar(/^Volver al ejercicio 1, Press banca/)
      expect(await boton(/^Registrar serie 2 .*37,5 kg × 10/)).toBeEnabled()
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("recorre tabla, guía y notas conservando las cifras y permite deshacer una omisión", async () => {
      const api = await abrir()
      await pulsar(/^Subir peso/)
      await pulsar("Más opciones")
      await anotarNota("Comentario de la sesión")
      await pulsar("Ver tabla del bloque")
      expect(await boton("Peso — Press banca, serie 1: 41,25")).toBeEnabled()
      await pulsar("Enfocar Press banca")
      await pulsar("Más opciones")
      await pulsar("Omitir serie 1")
      await waitFor(() => expect(copiaGuardada().edicion.series[0].omitida).toBe(true))
      await pulsar("Deshacer")
      await waitFor(() => expect(copiaGuardada().edicion.series[0].omitida).toBeUndefined())
      expect(copiaGuardada().edicion.notas).toBe("Comentario de la sesión")
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("anota RIR por serie sin heredarlo al repetir y se puede corregir hasta el cero", async () => {
      const api = await abrir()
      await pulsar("RIR, qué significa")
      expect(screen.getByText(/Si hiciste 8/)).toBeTruthy()
      await pulsar("Cerrar")
      const marcar = (n: string) => fireEvent.press(screen.getByRole("radio", { name: n }))
      await marcar("RIR 5 o más")
      expect(await boton(/Registrar serie 1 .*RIR 5\+/)).toBeEnabled()
      await pulsar("Quitar RIR")
      expect(screen.getByRole("radio", { name: "RIR 5 o más" })).not.toBeChecked()
      await marcar("RIR 2")
      await pulsar(/^Registrar serie 1/)
      expect(screen.getByRole("radio", { name: "RIR 2" })).not.toBeChecked()
      await pulsar(/^Repetir serie 1 de hoy/)
      expect(screen.getByRole("radio", { name: "RIR 2" })).not.toBeChecked()
      await marcar("RIR 0")
      await pulsar(/^Registrar serie 2/)
      await pulsar(/^Serie 1, registrada/)
      expect(screen.getByRole("radio", { name: "RIR 2" })).toBeChecked()
      await marcar("RIR 1")
      await waitFor(() =>
        expect(copiaGuardada().edicion.series[0]).toMatchObject({ rir: 1, hecha: true }),
      )
      expect(copiaGuardada().edicion.series[1]).toMatchObject({ rir: 0, hecha: true })
      await pulsar("Más opciones")
      await pulsar("Ver tabla del bloque")
      expect(screen.getAllByText("RIR").length).toBeGreaterThan(0)
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("respeta no preguntar y el intervalo de RIR sin rellenar la respuesta", async () => {
      const pauta = crearPauta()
      pauta.prescripcion.ejercicios[0]!.modoRir = "desactivado"
      pauta.prescripcion.ejercicios[1]!.rir = { min: 2, max: 3 }
      await abrir(pauta)
      expect(screen.queryByRole("radio")).toBeNull()
      await pulsar(/^Ejercicio 1/)
      await pulsar(/^2\. Sentadilla/)
      expect(screen.getByRole("radio", { name: "RIR 2, objetivo" })).not.toBeChecked()
      expect(screen.getByRole("radio", { name: "RIR 3, objetivo" })).not.toBeChecked()
      await pulsar(/^Registrar serie 1/)
      await waitFor(() => expect(copiaGuardada().edicion.series[2].hecha).toBe(true))
      expect(copiaGuardada().edicion.series[2].rir).toBeUndefined()
    })

    it("identifica el registro al avanzar y actualiza el RIR corregido sin alargar Deshacer", async () => {
      await abrir()
      jest.useFakeTimers()
      try {
        const marcar = (n: string) => fireEvent.press(screen.getByRole("radio", { name: n }))
        const tocar = (name: string | RegExp) =>
          fireEvent.press(screen.getByRole("button", { name }))
        await marcar("RIR 2")
        await tocar(/^Registrar serie 1/)
        expect(screen.getByText("Serie 1 · Press banca")).toBeOnTheScreen()
        expect(screen.getByText("40 kg × 8 · RIR 2")).toBeOnTheScreen()
        await act(() => jest.advanceTimersByTime(2800))
        await tocar(/^Serie 1, registrada/)
        await marcar("RIR 0")
        expect(screen.getByText("40 kg × 8 · RIR 0")).toBeOnTheScreen()
        expect(screen.queryByText("40 kg × 8 · RIR 2")).toBeNull()
        await act(() => jest.advanceTimersByTime(2250))
        expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull()
        expect(copiaGuardada().edicion.series[0]).toMatchObject({ hecha: true, rir: 0 })
      } finally {
        jest.useRealTimers()
      }
    })

    it("el doble toque al pasar a Sentadilla no registra la primera serie del ejercicio nuevo", async () => {
      const pauta = crearPauta()
      pauta.prescripcion.ejercicios[0]!.series = [original.series[0]!]
      const api = await abrir(pauta)
      jest.useFakeTimers()
      try {
        const tocar = (name: string | RegExp) =>
          fireEvent.press(screen.getByRole("button", { name }))
        await tocar(/^Registrar serie 1/)
        await act(() => jest.advanceTimersByTime(450))
        await tocar("Siguiente · Sentadilla")
        await act(() => jest.advanceTimersByTime(95))
        await tocar(/^Registrar serie 1 — Sentadilla/)
        expect(
          screen.getByRole("button", { name: /^Registrar serie 1 — Sentadilla/ }),
        ).toBeEnabled()
        await act(() => jest.advanceTimersByTime(520))
        expect(copiaGuardada().edicion.series[1].hecha).toBe(false)
        await tocar(/^Registrar serie 1 — Sentadilla/)
        await act(() => jest.advanceTimersByTime(520))
        expect(copiaGuardada().edicion.series[1].hecha).toBe(true)
        expect(api.enviar).not.toHaveBeenCalled()
      } finally {
        jest.useRealTimers()
      }
    })

    it("ajustar el RIR permite confirmar sin esperar al terminar el cambio de ejercicio", async () => {
      const pauta = crearPauta()
      pauta.prescripcion.ejercicios[0]!.series = [original.series[0]!]
      const api = await abrir(pauta)
      jest.useFakeTimers()
      try {
        const tocar = (name: string | RegExp) =>
          fireEvent.press(screen.getByRole("button", { name }))
        await tocar(/^Registrar serie 1/)
        await act(() => jest.advanceTimersByTime(450))
        await tocar("Ahora no")
        await act(() => jest.advanceTimersByTime(450))
        await tocar("Siguiente · Sentadilla")
        await act(() => jest.advanceTimersByTime(95))
        await fireEvent.press(screen.getByRole("radio", { name: "RIR 2" }))
        await tocar(/^Registrar serie 1 — Sentadilla/)
        await act(() => jest.advanceTimersByTime(520))
        expect(copiaGuardada().edicion.series[1]).toMatchObject({ hecha: true, rir: 2 })
        expect(api.enviar).not.toHaveBeenCalled()
      } finally {
        jest.useRealTimers()
      }
    })

    it("respeta el RIR final y solo cambia de ejercicio cuando se confirma el nombre", async () => {
      const pauta = crearPauta()
      pauta.prescripcion.ejercicios[0]!.series = [original.series[0]!]
      pauta.prescripcion.ejercicios[0]!.modoRir = "alFinalizarEjercicio"
      const api = await abrir(pauta)
      await pulsar(/^Registrar serie 1/)
      await fireEvent.press(await screen.findByRole("radio", { name: "RIR 3" }))
      await waitFor(() => expect(copiaGuardada().edicion.series[0].rir).toBe(3))
      expect(await boton("Siguiente · Sentadilla")).toBeEnabled()
      expect(await boton(/^Ejercicio 1 \/ 2/)).toBeOnTheScreen()
      expect(api.enviar).not.toHaveBeenCalled()
    })

    it("guía las unidades sin carga, conserva la pauta y no convierte segundos en metros", async () => {
      const pauta = crearPauta()
      const primero = pauta.prescripcion.ejercicios[0]!
      primero.nombre = "Movilidad"
      primero.tipoCarga = "sinCarga"
      primero.series = [
        { id: SERIE, tipoMedicion: "tiempo", pesoKg: null, segundos: 30 },
        { id: segunda, tipoMedicion: "distancia", pesoKg: null, metros: 15 },
      ]
      await abrir(pauta)
      expect(screen.queryByRole("button", { name: /^Peso/ })).toBeNull()
      await pulsar(/^Subir tiempo 5 seg/)
      await pulsar("Registrar serie 1 — Movilidad, 35 s")
      expect(await boton("Registrar serie 2 — Movilidad, 15 m")).toBeEnabled()
      expect(screen.queryByText(/^Repetir serie/)).toBeNull()
    })
  })
})
