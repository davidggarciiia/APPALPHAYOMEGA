import { repetirEspaciando } from "./repetir-espaciando"

describe("repetirEspaciando", () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it("empieza rápido, se espacia hasta un minuto y gasta mucho menos en una hora", () => {
    const leer = jest.fn()
    const sondeo = repetirEspaciando(leer, 5_000)
    jest.advanceTimersByTime(120_000)
    expect(leer).toHaveBeenCalledTimes(24)
    jest.advanceTimersByTime(58 * 60_000)
    // A ritmo fijo serían 720.
    expect(leer.mock.calls.length).toBeLessThan(90)
    leer.mockClear()
    jest.advanceTimersByTime(60_000)
    expect(leer).toHaveBeenCalledTimes(1)
    sondeo.parar()
  })

  it("vuelve al ritmo rápido al reiniciar y no lee más al parar", () => {
    const leer = jest.fn()
    const sondeo = repetirEspaciando(leer, 5_000)
    jest.advanceTimersByTime(20 * 60_000)
    sondeo.reiniciar()
    leer.mockClear()
    jest.advanceTimersByTime(10_000)
    expect(leer).toHaveBeenCalledTimes(2)
    sondeo.parar()
    jest.advanceTimersByTime(600_000)
    expect(leer).toHaveBeenCalledTimes(2)
  })

  it("no se espacia mientras queda algo por enviar", () => {
    const leer = jest.fn()
    let pendiente = true
    const sondeo = repetirEspaciando(leer, 5_000, () => pendiente)
    jest.advanceTimersByTime(600_000)
    expect(leer).toHaveBeenCalledTimes(120)
    pendiente = false
    leer.mockClear()
    jest.advanceTimersByTime(600_000)
    expect(leer.mock.calls.length).toBeLessThan(15)
    sondeo.parar()
  })

  it("respeta un ritmo ya lento", () => {
    const leer = jest.fn()
    const sondeo = repetirEspaciando(leer, 60_000)
    jest.advanceTimersByTime(600_000)
    expect(leer).toHaveBeenCalledTimes(10)
    sondeo.parar()
  })
})
