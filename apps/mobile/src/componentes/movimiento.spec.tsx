import { act, renderHook } from "@testing-library/react-native"
import { AccessibilityInfo, type LayoutChangeEvent } from "react-native"
import { cancelAnimation, withTiming } from "react-native-reanimated"

import { useSubrayado } from "./subrayado"
import { useCambioNumerico } from "./transiciones"
import { ANGULO, useDestello, useEstadoMovimiento, useMovimientoReducido } from "./movimiento"

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual<typeof import("react")>("react")
  const base = jest.requireActual("react-native-reanimated/mock")
  return {
    ...base,
    useSharedValue: (valor: number) => React.useState(() => ({ value: valor }))[0],
    // Deja el barrido en su primer fotograma para poder observar quién sigue visible.
    withTiming: jest.fn(() => 0),
    cancelAnimation: jest.fn(),
    useAnimatedStyle: (calcular: () => object) => calcular,
  }
})

let cambiar: (reducido: boolean) => void
beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false)
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((_evento, oyente) => {
    cambiar = oyente as unknown as (reducido: boolean) => void
    return { remove: jest.fn() } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>
  })
})
afterEach(() => jest.restoreAllMocks())

it("conserva el ángulo de la marca en los destellos", () => {
  expect(ANGULO).toBe(20)
})

it("comparte una consulta y un oyente del sistema entre todas las animaciones montadas", async () => {
  const { result, unmount } = await renderHook(() => [
    useEstadoMovimiento(),
    useMovimientoReducido(),
    useDestello(200),
  ])
  expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalledTimes(1)
  expect(AccessibilityInfo.addEventListener).toHaveBeenCalledTimes(1)
  expect(result.current[0]).toEqual({ reducido: false, listo: true })
  await act(() => cambiar(true))
  expect(result.current[0]).toEqual({ reducido: true, listo: true })
  expect(result.current[1]).toBe(true)
  const suscripcion = jest.mocked(AccessibilityInfo.addEventListener).mock.results[0]!.value
  await unmount()
  expect(suscripcion.remove).toHaveBeenCalledTimes(1)
})

it("mantiene la vista quieta si falla la lectura inicial del ajuste", async () => {
  jest
    .mocked(AccessibilityInfo.isReduceMotionEnabled)
    .mockRejectedValueOnce(new Error("No disponible"))
  const { result } = await renderHook(useEstadoMovimiento)
  expect(result.current).toEqual({ listo: true, reducido: true })
  await act(() => cambiar(false))
  expect(result.current.reducido).toBe(false)
})

it("un cambio del sistema gana a una consulta inicial que termina tarde", async () => {
  let resolver!: (valor: boolean) => void
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockReturnValue(
    new Promise((r) => {
      resolver = r
    }),
  )
  const { result } = await renderHook(useMovimientoReducido)
  expect(result.current).toBe(true)
  await act(() => cambiar(true))
  await act(() => resolver(false))
  expect(result.current).toBe(true)
})

it("solo mantiene visible el último destello entre componentes", async () => {
  const { result } = await renderHook(() => [useDestello(200), useDestello(300)])
  const primero = result.current[0]!
  const segundo = result.current[1]!
  const estilo = (destello: typeof primero) =>
    (destello.estilo as unknown as () => { opacity: number; transform: object[] })()
  await act(() => primero.disparar())
  expect(estilo(primero).opacity).toBe(0.75)
  await act(() => segundo.disparar())
  expect(estilo(primero).opacity).toBe(0)
  expect(estilo(segundo).opacity).toBe(0.75)
  expect(estilo(segundo).transform).toContainEqual({ skewX: "-20deg" })
  expect(cancelAnimation).toHaveBeenCalled()
})

it("cancela el destello activo al activar movimiento reducido y no admite otro", async () => {
  const { result } = await renderHook(() => useDestello(200))
  await act(() => result.current.disparar())
  await act(() => cambiar(true))
  jest.mocked(withTiming).mockClear()
  await act(() => result.current.disparar())
  const estilo = (result.current.estilo as unknown as () => { opacity: number })()
  expect(estilo.opacity).toBe(0)
  expect(withTiming).not.toHaveBeenCalled()
})

it("el barrido sigue la anchura compartida que cambia tras medir sin pedir otro render", async () => {
  const ancho = { value: 100 } as import("react-native-reanimated").SharedValue<number>
  const { result } = await renderHook(() => useDestello(ancho))
  const estilo = () =>
    (result.current.estilo as unknown as () => { transform: { translateX?: number }[] })()
  expect(estilo().transform[0]?.translateX).toBe(144)
  ancho.value = 220
  expect(estilo().transform[0]?.translateX).toBe(264)
})

it("el subrayado no atraviesa dos filas ni anima la primera medida o una rotación", async () => {
  const { result, rerender } = await renderHook((id: string) => useSubrayado(id), {
    initialProps: "primera",
  })
  const medir = (id: string, x: number, y: number) =>
    result.current.medir(id, {
      nativeEvent: { layout: { x, y, width: 84, height: 48 } },
    } as LayoutChangeEvent)
  jest.mocked(withTiming).mockClear()
  await act(() => {
    medir("primera", 0, 0)
    medir("segunda", 90, 0)
    medir("tercera", 0, 54)
  })
  expect(withTiming).not.toHaveBeenCalled()
  await rerender("segunda")
  expect(withTiming).toHaveBeenLastCalledWith(100, expect.objectContaining({ duration: 220 }))
  jest.mocked(withTiming).mockClear()
  await rerender("tercera")
  await act(() => medir("tercera", 180, 0))
  expect(withTiming).not.toHaveBeenCalled()
  await act(() => cambiar(true))
  await rerender("primera")
  expect(result.current.estatico).toBe(true)
  expect(result.current.linea).toBeNull()
  expect(withTiming).not.toHaveBeenCalled()
})

it("el cambio de cifra se detiene durante el ajuste rápido y con movimiento reducido", async () => {
  let instante = 5000
  jest.spyOn(Date, "now").mockImplementation(() => instante)
  const { rerender } = await renderHook((n: number) => useCambioNumerico(n), { initialProps: 20 })
  jest.mocked(withTiming).mockClear()
  await rerender(22.5)
  expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 170 }))
  jest.mocked(withTiming).mockClear()
  instante += 60
  await rerender(25)
  expect(withTiming).not.toHaveBeenCalled()
  instante += 300
  await rerender(22.5)
  expect(withTiming).toHaveBeenCalledTimes(1)
  await act(() => cambiar(true))
  instante += 300
  await rerender(20)
  expect(withTiming).toHaveBeenCalledTimes(1)
  expect(cancelAnimation).toHaveBeenCalled()
})
