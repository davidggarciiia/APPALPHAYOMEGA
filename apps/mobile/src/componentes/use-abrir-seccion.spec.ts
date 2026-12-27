import { act, renderHook } from "@testing-library/react-native"
import { prepararSeccion } from "./preparar-seccion"
import { useAbrirSeccion } from "./use-abrir-seccion"

jest.mock("./preparar-seccion", () => ({ prepararSeccion: jest.fn() }))
const codigo = jest.mocked(prepararSeccion)
beforeEach(() => {
  jest.useFakeTimers()
  codigo.mockReset()
})
afterEach(() => jest.useRealTimers())

async function montar() {
  const ir = jest.fn()
  const vista = await renderHook(
    ({ ruta, cuenta }: { ruta: string; cuenta: string | null }) =>
      useAbrirSeccion(ruta, cuenta, ir),
    { initialProps: { ruta: "/", cuenta: "A" as string | null } },
  )
  return { ...vista, ir }
}
function entrega() {
  let listo!: (v?: unknown) => void
  const carga = new Promise<unknown>((resolver) => {
    listo = resolver
  })
  codigo.mockReturnValueOnce(carga)
  return listo
}

it("en nativo navega en el acto y respeta la sección ya abierta", async () => {
  const { result, ir } = await montar()
  await act(() => result.current.abrir("/"))
  expect(codigo).not.toHaveBeenCalled()
  expect(ir).not.toHaveBeenCalled()
  await act(() => result.current.abrir("/cartera"))
  expect(ir).toHaveBeenCalledWith("/cartera")
  expect(result.current.cargando).toBeNull()
})

it("en web solo navega al último destino y no duplica el mismo toque", async () => {
  const { result, ir } = await montar()
  const primera = entrega(),
    segunda = entrega()
  await act(() => {
    result.current.abrir("/cartera")
    result.current.abrir("/cartera")
  })
  expect(codigo).toHaveBeenCalledTimes(1)
  await act(async () => jest.advanceTimersByTimeAsync(159))
  expect(result.current.cargando).toBeNull()
  await act(async () => jest.advanceTimersByTimeAsync(1))
  expect(result.current.cargando).toBe("/cartera")
  await act(() => result.current.abrir("/catalogo"))
  expect(result.current.cargando).toBeNull()
  await act(async () => segunda())
  await act(async () => primera())
  expect(ir).toHaveBeenCalledTimes(1)
  expect(ir).toHaveBeenCalledWith("/catalogo")
})

it.each(["otro usuario", "salir", "otra ruta", "pestaña actual", "desmontar"])(
  "evita navegar tarde después de %s",
  async (opcion) => {
    const { result, ir, rerender, unmount } = await montar()
    const terminar = entrega()
    await act(() => result.current.abrir("/cartera"))
    await act(async () => jest.advanceTimersByTimeAsync(180))
    if (opcion === "salir") await rerender({ ruta: "/", cuenta: null })
    if (opcion === "otro usuario") await rerender({ ruta: "/", cuenta: "B" })
    if (opcion === "otra ruta") await rerender({ ruta: "/perfil", cuenta: "A" })
    if (opcion === "pestaña actual") await act(() => result.current.abrir("/"))
    if (opcion === "desmontar") await unmount()
    await act(async () => terminar())
    expect(ir).not.toHaveBeenCalled()
    if (opcion !== "desmontar") expect(result.current.cargando).toBeNull()
  },
)

it.each(["red", "límite", "código"])(
  "permite reintentar un fallo de %s sin salir de la vista actual",
  async (motivo) => {
    const { result, ir } = await montar()
    let tarde = () => {}
    if (motivo === "límite") tarde = entrega()
    if (motivo === "red") codigo.mockRejectedValueOnce(new Error("red"))
    if (motivo === "código")
      codigo.mockImplementationOnce(() => {
        throw new Error("archivo")
      })
    await act(async () => result.current.abrir("/rutinas"))
    await act(async () => jest.advanceTimersByTimeAsync(12001))
    expect(ir).not.toHaveBeenCalled()
    expect(result.current.reintentar).toBeDefined()
    const nueva = entrega()
    await act(() => result.current.reintentar?.())
    expect(result.current.reintentar).toBeUndefined()
    await act(async () => tarde())
    expect(ir).not.toHaveBeenCalled()
    await act(async () => nueva())
    expect(codigo).toHaveBeenCalledTimes(2)
    expect(ir).toHaveBeenCalledWith("/rutinas")
  },
)

const detalle = (id: string) => ({ pathname: "/entrenador/cliente/[id]" as const, params: { id } })

it("prepara el módulo sin enviar los parámetros y mantiene Atrás al abrir una ficha", async () => {
  const seccion = jest.fn(),
    apilar = jest.fn()
  const { result } = await renderHook(() => useAbrirSeccion("/cartera", "cuenta", seccion, apilar))
  const fin = entrega()
  await act(() => {
    result.current.detalle(detalle("a"))
    result.current.detalle(detalle("a"))
  })
  expect(codigo).toHaveBeenCalledTimes(1)
  expect(codigo).toHaveBeenCalledWith("/entrenador/cliente/[id]")
  expect(apilar).not.toHaveBeenCalled()
  await act(async () => jest.advanceTimersByTimeAsync(170))
  expect(result.current.esDetalle).toBe(true)
  expect(result.current.cargando).toEqual(detalle("a"))
  await act(async () => fin())
  expect(apilar).toHaveBeenCalledWith(detalle("a"))
  expect(seccion).not.toHaveBeenCalled()
})

it("entre dos clientes, una respuesta lenta no abre el primero", async () => {
  const apilar = jest.fn()
  const { result } = await renderHook(() => useAbrirSeccion("/", "cuenta", jest.fn(), apilar))
  const primero = entrega(),
    segundo = entrega()
  await act(() => {
    result.current.detalle(detalle("alba"))
    result.current.detalle(detalle("nora"))
  })
  await act(async () => segundo())
  await act(async () => primero())
  expect(apilar).toHaveBeenCalledTimes(1)
  expect(apilar).toHaveBeenCalledWith(detalle("nora"))
})

it("al cancelar, al cambiar de sección o al cerrar la cuenta descarta una apertura pendiente", async () => {
  const apilar = jest.fn(),
    seccion = jest.fn()
  const { result, rerender } = await renderHook(
    ({ cuenta }: { cuenta: string | null }) => useAbrirSeccion("/", cuenta, seccion, apilar),
    { initialProps: { cuenta: "una" as string | null } },
  )
  for (const accion of ["cancelar", "seccion", "cuenta"]) {
    const fin = entrega()
    await act(() => result.current.detalle(detalle("alba")))
    await act(async () => jest.advanceTimersByTimeAsync(300))
    if (accion === "cancelar") await act(() => result.current.cancelar())
    if (accion === "seccion") await act(() => result.current.abrir("/catalogo"))
    if (accion === "cuenta") await rerender({ cuenta: null })
    await act(async () => fin())
    expect(result.current.cargando).toBeNull()
  }
  expect(seccion).toHaveBeenCalledTimes(1)
  expect(apilar).not.toHaveBeenCalled()
})

it("al reintentar un detalle conserva el cliente y la forma de navegar", async () => {
  const apilar = jest.fn(),
    seccion = jest.fn()
  const { result } = await renderHook(() => useAbrirSeccion("/", "cuenta", seccion, apilar))
  codigo.mockRejectedValueOnce(new Error("sin conexión"))
  await act(async () => result.current.detalle(detalle("bea")))
  expect(result.current.reintentar).toBeDefined()
  await act(() => result.current.reintentar?.())
  expect(apilar).toHaveBeenCalledWith(detalle("bea"))
  expect(seccion).not.toHaveBeenCalled()
})

it("no cambia los enlaces de las pantallas anteriores al entrar en un detalle", async () => {
  const apilar = jest.fn(),
    seccion = jest.fn()
  const { result, rerender } = await renderHook(
    ({ ruta }: { ruta: string }) => useAbrirSeccion(ruta, "cuenta", seccion, apilar),
    { initialProps: { ruta: "/" } },
  )
  const enlace = result.current.detalle
  await rerender({ ruta: "/cartera" })
  expect(result.current.detalle).toBe(enlace)
  await act(() => result.current.abrir("/cartera"))
  expect(seccion).not.toHaveBeenCalled()
  await act(() => result.current.abrir("/"))
  expect(seccion).toHaveBeenCalledWith("/")
})
