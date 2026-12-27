import type { Molestia } from "@alpha-omega/shared"

import { crearPeticionAutenticada } from "../lib/peticion-autenticada"
import { crearApiEntrenamiento } from "./api"

jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))

function molestia(numero: number): Molestia {
  return {
    id: `60000000-0000-4000-8000-${String(numero).padStart(12, "0")}`,
    sesionId: "20000000-0000-4000-8000-000000000000",
    clienteId: "30000000-0000-4000-8000-000000000000",
    ejercicioPrescritoId: null,
    ejercicio: null,
    serie: null,
    zona: "hombro",
    intensidad: 7,
    sintomas: [],
    nivel: "rojo",
    nota: null,
    creadaEn: "2026-10-28T10:00:00.000Z",
    estado: "abierta",
    respuesta: null,
    atendidaEn: null,
  }
}

const fetchMock = jest.spyOn(globalThis, "fetch")
const api = crearApiEntrenamiento(crearPeticionAutenticada(() => "token-vigente"))
afterEach(() => fetchMock.mockReset())

it("incluye las molestias antiguas de otras páginas conservando filtro y autenticación", async () => {
  const primera = Array.from({ length: 100 }, (_, i) => molestia(i))
  const antigua = molestia(100)
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ molestias: primera, total: 101 })))
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ molestias: [antigua], total: 101 })),
  )
  await expect(api.molestias("cliente/uno", "abierta")).resolves.toEqual({
    molestias: [...primera, antigua],
    total: 101,
  })
  expect(fetchMock).toHaveBeenCalledTimes(2)
  for (const [i, [url, opciones]] of fetchMock.mock.calls.entries()) {
    const consulta = new URL(String(url))
    expect(consulta.pathname).toBe("/entrenamiento/clientes/cliente%2Funo/molestias")
    expect(consulta.searchParams.get("estado")).toBe("abierta")
    expect(consulta.searchParams.get("limite")).toBe("100")
    expect(consulta.searchParams.get("desplazamiento")).toBe(String(i * 100))
    expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer token-vigente")
  }
})

it("rechaza una lectura incompleta en lugar de declarar que no quedan molestias", async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ molestias: [molestia(0)], total: 2 })),
  )
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ molestias: [], total: 2 })))
  await expect(api.molestias("cliente")).rejects.toThrow("cargar todas las molestias")
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it("no duplica una molestia que cambia de página durante la lectura", async () => {
  const primera = molestia(0)
  const antigua = molestia(1)
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ molestias: [primera], total: 2 })))
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ molestias: [primera, antigua], total: 2 })),
  )
  await expect(api.molestias("cliente")).resolves.toEqual({
    molestias: [primera, antigua],
    total: 2,
  })
})

it("propaga el fallo de una página posterior sin devolver un historial parcial", async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ molestias: [molestia(0)], total: 2 })),
  )
  fetchMock.mockRejectedValueOnce(new TypeError("Sin conexión"))
  await expect(api.molestias("cliente")).rejects.toThrow()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it("comprueba el estado sin identificadores personales en la consulta y valida la respuesta", async () => {
  const estado = {
    revisionAgenda: 2,
    revisionBorrador: 1,
    revisionPrescripcion: 4,
    permiteAjuste: false,
    enviadoEn: null,
    revisadaEn: null,
  }
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(estado)))
  const señal = new AbortController().signal
  await expect(api.estadoCliente!("a/b", señal)).resolves.toEqual(estado)
  const [url, opciones] = fetchMock.mock.calls[0]!
  expect(new URL(String(url)).pathname).toBe("/entrenamiento/sesiones/a%2Fb")
  expect(new URL(String(url)).search).toBe("?soloEstado=1")
  expect(opciones?.signal).toBeDefined()
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...estado, revisionBorrador: -1 })))
  await expect(api.estadoCliente!("a/b")).rejects.toThrow()
})

it("valida las referencias por ejercicio y conserva el acceso autenticado", async () => {
  const sesionId = molestia(1).sesionId
  const ejercicioId = molestia(2).id
  const fila = { ejercicioId, ejercicioPrescritoId: molestia(3).id, grupoPrincipal: "pecho" }
  const respuesta = {
    sesionId,
    fechaActual: "2026-11-18",
    revisionPrescripcion: 1,
    ejercicios: [fila],
  }
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(respuesta)))
  await expect(api.apoyo!("cliente/uno", new AbortController().signal)).resolves.toEqual(respuesta)
  const [url, opciones] = fetchMock.mock.calls[0]!
  expect(new URL(String(url)).pathname).toBe("/entrenamiento/sesiones/cliente%2Funo/apoyo")
  expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer token-vigente")
  expect(opciones?.signal).toBeDefined()
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ ...respuesta, ejercicios: [fila, fila] })),
  )
  await expect(api.apoyo!(sesionId!)).rejects.toThrow()
})

it("pide inicios solo para la agenda personal y acepta la respuesta de una versión anterior", async () => {
  const basica = { sesiones: [], total: 0 }
  const personal = { ...basica, inicios: {} }
  for (const respuesta of [personal, basica, basica])
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(respuesta)))
  const signal = new AbortController().signal
  await expect(api.semanaPersonal!("perfil/uno", "2026-10-12", signal)).resolves.toEqual(personal)
  await expect(api.semanaPersonal!("perfil/uno", "2026-10-12")).resolves.toEqual(basica)
  await expect(api.semana("perfil/uno", "2026-10-12")).resolves.toEqual(basica)
  for (const [i, [url, opciones]] of fetchMock.mock.calls.entries()) {
    const ruta = new URL(String(url))
    expect(ruta.pathname + ruta.search).toBe(
      "/entrenamiento/clientes/perfil%2Funo/sesiones?semana=2026-10-12",
    )
    const headers = new Headers(opciones?.headers)
    expect(headers.get("Authorization")).toBe("Bearer token-vigente")
    expect(headers.get("Prefer")).toBe(i < 2 ? "incluir-inicios" : null)
  }
})

it("consulta la actividad de la ficha con autenticación y permite interrumpir una descarga", async () => {
  const breve = {
    sesiones: [],
    total: 0,
    actividad: { entregas: [], avisos: { total: 0, abiertos: 0, ultimo: null, atendido: null } },
  }
  const anterior = { sesiones: [], total: 0 }
  fetchMock
    .mockResolvedValueOnce(new Response(JSON.stringify(breve)))
    .mockResolvedValueOnce(new Response(JSON.stringify(anterior)))
  await expect(api.semanaFicha!("persona/uno", "2026-10-12")).resolves.toEqual(breve)
  const [ruta, opciones] = fetchMock.mock.calls[0]!
  expect(String(ruta)).toContain("/persona%2Funo/sesiones?semana=2026-10-12")
  expect(new Headers(opciones?.headers).get("Prefer")).toBe("actividad-ficha")
  expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer token-vigente")
  await expect(api.semanaFicha!("persona/uno", "2026-10-12")).resolves.toEqual(anterior)
  const c = new AbortController()
  c.abort()
  await expect(api.resultados("persona", 60, c.signal)).rejects.toThrow("cancelada")
  await expect(api.molestias("persona", "todas", c.signal)).rejects.toThrow("cancelada")
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it("en Progreso omite los avisos y en Sesiones admite la respuesta completa de una API anterior", async () => {
  const breves = { entregas: [] }
  const anterior = { resultados: [] }
  fetchMock
    .mockResolvedValueOnce(new Response(JSON.stringify(breves)))
    .mockResolvedValueOnce(new Response(JSON.stringify(anterior)))
  await expect(api.actividadResultados!("cliente/uno", 60, false)).resolves.toEqual(breves)
  await expect(api.actividadResultados!("cliente/uno", 60, true)).resolves.toEqual(anterior)
  for (const [i, [url, opciones]] of fetchMock.mock.calls.entries()) {
    expect(String(url)).toContain("/cliente%2Funo/resultados?limite=60")
    expect(new Headers(opciones?.headers).get("Prefer")).toBe(
      i === 0 ? "solo-entregas" : "actividad-ficha",
    )
  }
})

it("consulta solo la progresión elegida y transmite la señal de salida", async () => {
  const clienteId = "10000000-0000-4000-8000-000000000001"
  const ejercicioId = "20000000-0000-4000-8000-000000000002"
  const ficha = {
    cliente: { id: clienteId, nombre: "Alex", apellidos: null },
    ejercicioId,
    nombre: null,
    puntos: [],
    sesiones: [],
  }
  const { signal } = new AbortController()
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(ficha)))
  await expect(api.progresionEjercicio!(clienteId, ejercicioId, signal)).resolves.toEqual(ficha)
  const [url, opciones] = fetchMock.mock.calls[0]!
  expect(new URL(String(url)).pathname).toBe(
    `/entrenamiento/clientes/${clienteId}/progresion/${ejercicioId}`,
  )
  expect(opciones?.signal).toBeDefined()
  const segunda = new AbortController()
  fetchMock.mockImplementationOnce(
    (_url, op) =>
      new Promise<Response>((_ok, fallo) => {
        op?.signal?.addEventListener("abort", () => fallo(new Error("Cancelada al salir")))
      }),
  )
  const pendiente = api.progresionEjercicio!(clienteId, ejercicioId, segunda.signal)
  await Promise.resolve()
  expect(fetchMock.mock.calls[1]?.[1]?.signal?.aborted).toBe(false)
  segunda.abort()
  await expect(pendiente).rejects.toThrow("Cancelada al salir")
  expect(fetchMock.mock.calls[1]?.[1]?.signal?.aborted).toBe(true)
  expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer token-vigente")
})

it("cancela la consulta de plan cuando se abandona la ficha", async () => {
  const salida = new AbortController()
  let resolver!: (respuesta: Response) => void
  fetchMock.mockImplementationOnce(
    (_url, op) =>
      new Promise<Response>((ok, fallo) => {
        resolver = ok
        op?.signal?.addEventListener("abort", () => fallo(new Error("Cancelada al salir")))
      }),
  )
  const pendiente = api.plan("entrenado", "2026-10-12", salida.signal)
  await Promise.resolve()
  const activa = fetchMock.mock.calls[0]?.[1]?.signal
  expect(activa?.aborted).toBe(false)
  salida.abort()
  resolver(new Response(JSON.stringify({ plan: null })))
  await expect(pendiente).rejects.toThrow("Cancelada al salir")
  expect(activa?.aborted).toBe(true)
})

it("consulta la revisión por sesión con cancelación y distingue una pauta vigente de un servidor anterior", async () => {
  const id = molestia(0).sesionId
  const sesion = {
    agenda: {
      id,
      clienteId: molestia(0).clienteId,
      fechaOriginal: "2026-10-19",
      fechaActual: "2026-10-19",
      estado: "abierta",
      revision: 0,
    },
    revisionPrescripcion: 0,
    nombreCliente: "Rita",
    permiteAjuste: false,
    enviadoEn: null,
    revisadaEn: null,
  }
  const dato = { vista: "vigente", sesion }
  const antiguo = {
    ...sesion,
    prescripcion: {
      nombre: "Fuerza",
      ejercicios: [
        {
          id: molestia(1).id,
          ejercicioId: molestia(2).id,
          nombre: "Banca",
          indicaciones: null,
          series: [
            { id: molestia(3).id, tipoMedicion: "repeticiones", pesoKg: 50, repeticiones: 8 },
          ],
        },
      ],
    },
  }
  fetchMock
    .mockResolvedValueOnce(new Response(JSON.stringify(antiguo)))
    .mockResolvedValueOnce(new Response(JSON.stringify(dato)))
  const controlador = new AbortController()
  await expect(api.revision!(id, undefined, controlador.signal)).resolves.toEqual(antiguo)
  await expect(api.revision!(id, 0, controlador.signal)).resolves.toEqual(dato)
  expect(fetchMock).toHaveBeenCalledTimes(2)
  const [[primera], [segunda, opciones]] = fetchMock.mock.calls as [
    Parameters<typeof fetch>,
    Parameters<typeof fetch>,
  ]
  expect(new URL(String(primera)).search).toBe("?identificar=1")
  expect(new URL(String(segunda)).search).toBe("?identificar=1&revisionVista=0")
  expect(new URL(String(segunda)).pathname).toBe("/entrenamiento/sesiones/" + id)
  expect(new Headers(opciones?.headers).get("Prefer")).toBe("revision-entrenador")
  expect(opciones?.signal).toBeDefined()
})

describe("Confirmación del borrador de entrenamiento", () => {
  const sesionId = "10000000-0000-4000-8000-000000000001"
  const operacionId = "10000000-0000-4000-8000-000000000002"
  const acuse = {
    sesionId,
    operacionId,
    revision: 13,
    revisionPrescripcion: 3,
    actualizadoEn: "2026-10-28T10:00:00.000Z",
  }
  const editar = () => ({
    operacionId,
    revisionBorrador: 12,
    revisionPrescripcion: 3,
    registro: {
      notas: "Antes de la pausa",
      series: [
        {
          serieId: "10000000-0000-4000-8000-000000000003",
          tipoMedicion: "repeticiones" as const,
          pesoKg: 52.5,
          repeticiones: 9,
          hecha: true,
          rir: 0,
        },
      ],
    },
  })
  it("restaura la copia exacta que salió del teléfono aunque el deportista siga editando", async () => {
    const datos = editar()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(acuse)))
    const operacion = api.guardar(sesionId, datos)
    datos.registro.series[0]!.pesoKg = 55
    datos.registro.series[0]!.rir = 5
    datos.registro.notas = "Después de la pausa"
    const recibida = await operacion
    expect(recibida).toEqual({
      revision: 13,
      revisionPrescripcion: 3,
      actualizadoEn: acuse.actualizadoEn,
      registro: editar().registro,
    })
    const [ruta, opciones] = fetchMock.mock.calls[0]!
    expect(String(ruta)).toContain(`/entrenamiento/sesiones/${sesionId}/borrador`)
    expect(opciones?.method).toBe("PUT")
    expect(new Headers(opciones?.headers).get("Prefer")).toBe("confirmacion-borrador")
    expect(JSON.parse(String(opciones?.body))).toEqual(editar())
  })
  it("usa el documento confirmado por el servidor anterior sin otra petición", async () => {
    const anterior = {
      revision: 13,
      revisionPrescripcion: 3,
      actualizadoEn: acuse.actualizadoEn,
      registro: { ...editar().registro, notas: "Guardado" },
    }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(anterior)))
    await expect(api.guardar(sesionId, editar())).resolves.toEqual(anterior)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it.each([
    { sesionId: operacionId },
    { operacionId: sesionId },
    { revision: 12 },
    { revision: 14 },
    { revisionPrescripcion: 2 },
    { actualizadoEn: "ayer" },
    { operacionId: undefined },
    { registro: editar().registro },
  ])("no confirma una respuesta desfasada, incompleta o de otra petición %p", async (cambio) => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...acuse, ...cambio })))
    await expect(api.guardar(sesionId, editar())).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

it("pide la rutina del titular en la ruta habitual y sigue aceptando un plan sin sesiones", async () => {
  const clienteId = "10000000-0000-4000-8000-000000000001"
  const semana = "2026-12-21"
  const respuesta = { clienteId, semana, plan: null, sesiones: [] }
  const signal = new AbortController().signal
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(respuesta)))
  await expect(api.pautaSemanal!(clienteId, semana, signal)).resolves.toEqual(respuesta)
  const [ruta, opciones] = fetchMock.mock.calls[0]!
  expect(String(ruta)).toContain(`/entrenamiento/clientes/${clienteId}/plan?semana=${semana}`)
  expect(new Headers(opciones?.headers).get("Prefer")).toBe("pauta-semanal")
  expect(opciones?.signal?.aborted).toBe(false)
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ plan: null })))
  await expect(api.pautaSemanal!(clienteId, semana)).resolves.toEqual({ plan: null })
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it("al salir de la rutina se aborta la descarga que realmente está en curso", async () => {
  const control = new AbortController()
  let lista!: () => void
  const iniciada = new Promise<void>((resolve) => {
    lista = resolve
  })
  fetchMock.mockImplementationOnce(
    async (_ruta, opciones) =>
      new Promise<Response>((_si, no) => {
        opciones?.signal?.addEventListener("abort", () => no(new Error("Interrumpida")))
        lista()
      }),
  )
  const peticion = api.pautaSemanal!(
    "10000000-0000-4000-8000-000000000001",
    "2026-12-21",
    control.signal,
  )
  await iniciada
  control.abort()
  await expect(peticion).rejects.toThrow()
  expect(fetchMock.mock.calls[0]![1]?.signal?.aborted).toBe(true)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})
