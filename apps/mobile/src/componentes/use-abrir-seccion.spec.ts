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
