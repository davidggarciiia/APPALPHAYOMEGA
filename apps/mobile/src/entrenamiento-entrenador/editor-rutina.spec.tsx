import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { RutinaGuardadaSchema, type RutinaGuardada } from "@alpha-omega/shared"
import {
  catalogoEnMemoria,
  ejercicioDePrueba,
} from "../catalogo-ejercicios/pruebas/catalogo-en-memoria"
import type { ApiRutinas } from "./api-rutinas"
import { ErrorDePermiso, ErrorDelServidor } from "../lib/http"
import { EditorRutina } from "./editor-rutina"

jest.mock("expo-crypto", () => ({
  randomUUID: jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID,
}))

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))

jest.mock("expo-router/react-navigation", () => ({
  NavigationContext: jest.requireActual<typeof import("react")>("react").createContext(null),
  usePreventRemove: () => undefined,
}))

const PRESS = ejercicioDePrueba("10000000-0000-4000-8000-000000000001", "Press", "pecho")

const RUTINA: RutinaGuardada = RutinaGuardadaSchema.parse({
  id: "20000000-0000-4000-8000-000000000001",
  nombre: "Pierna",
  revision: 1,
  patron: {
    sesiones: [
      {
        id: "40000000-0000-4000-8000-000000000001",
        nombre: "Empuje",
        diaSemana: 1,
        ejercicios: [
          {
            id: "40000000-0000-4000-8000-000000000002",
            ejercicioId: PRESS.id,
            indicaciones: null,
            series: [
              {
                id: "40000000-0000-4000-8000-000000000003",
                pesoKg: null,
                tipoMedicion: "repeticiones",
                repeticiones: 8,
              },
            ],
          },
        ],
      },
    ],
  },
})

function api(leer: ApiRutinas["leer"]): ApiRutinas {
  return { listar: jest.fn(), leer, crear: jest.fn(), editar: jest.fn() }
}

it("mientras carga la rutina muestra un esqueleto y no un texto suelto", async () => {
  let resolver!: (rutina: RutinaGuardada) => void
  const leer = jest.fn(() => new Promise<RutinaGuardada>((resolve) => (resolver = resolve)))
  await render(
    <EditorRutina
      id={RUTINA.id}
      api={api(leer)}
      catalogo={catalogoEnMemoria([PRESS])}
      terminado={jest.fn()}
    />,
  )
  expect(screen.getByRole("progressbar", { name: "Cargando rutina" })).toBeOnTheScreen()
  expect(screen.queryByText("Cargando…")).toBeNull()
  expect(screen.queryByRole("button", { name: "Guardar rutina" })).toBeNull()

  await act(async () => resolver(RUTINA))
  expect(screen.queryByRole("progressbar")).toBeNull()
  expect(screen.getByLabelText("Nombre de la rutina")).toHaveDisplayValue("Pierna")
})

it("si falla la carga no finge que sigue cargando: avisa y ofrece recargar sin dejar guardar", async () => {
  const leer = jest.fn().mockRejectedValueOnce(new Error("Sin red")).mockResolvedValue(RUTINA)
  await render(
    <EditorRutina
      id={RUTINA.id}
      api={api(leer)}
      catalogo={catalogoEnMemoria([PRESS])}
      terminado={jest.fn()}
    />,
  )
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "No se pudo cargar la rutina. Reintenta.",
  )
  expect(screen.queryByRole("progressbar")).toBeNull()
  expect(screen.queryByRole("button", { name: "Guardar rutina" })).toBeNull()

  await fireEvent.press(screen.getByRole("button", { name: "Recargar rutina del servidor" }))
  expect(await screen.findByLabelText("Nombre de la rutina")).toHaveDisplayValue("Pierna")
  expect(screen.queryByRole("alert")).toBeNull()
})

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 18, left: 0 }),
}))

describe("edición segura de una rutina", () => {
  const boton = (name: string | RegExp) => screen.getByRole("button", { name })
  const campo = () => screen.getByLabelText("Nombre de la rutina")
  const sesion = () => screen.getByLabelText("Nombre de sesión")
  const preparar = async (llegada = RUTINA) => {
    const leer = jest.fn().mockResolvedValue(llegada)
    const crear = jest.fn().mockResolvedValue(RUTINA)
    const editar = jest.fn().mockResolvedValue(RUTINA)
    const terminado = jest.fn()
    const vista = await render(
      <EditorRutina
        id={RUTINA.id}
        api={{ ...api(leer), crear, editar }}
        catalogo={catalogoEnMemoria([PRESS])}
        terminado={terminado}
      />,
    )
    await screen.findByDisplayValue("Pierna")
    return { leer, crear, editar, terminado, vista }
  }
  it("pregunta antes de recargar una edición y si la red falla conserva el texto y la revisión", async () => {
    const { leer, editar, terminado } = await preparar()
    editar.mockRejectedValueOnce(new Error("red"))
    await fireEvent.changeText(campo(), "Plan local")
    await fireEvent.press(boton("Guardar rutina"))
    await fireEvent.press(boton("Recargar rutina del servidor"))
    expect(leer).toHaveBeenCalledTimes(1)
    await fireEvent.press(boton("Seguir editando"))
    expect(campo()).toHaveDisplayValue("Plan local")
    leer.mockRejectedValueOnce(new Error("sin conexión"))
    await fireEvent.press(boton("Recargar rutina del servidor"))
    await fireEvent.press(boton("Recargar y descartar"))
    expect(leer).toHaveBeenCalledTimes(2)
    expect(campo()).toHaveDisplayValue("Plan local")
    expect(await screen.findByRole("alert")).toHaveTextContent(/cambios/)
    await fireEvent.press(boton("Guardar rutina"))
    expect(editar).toHaveBeenLastCalledWith(
      RUTINA.id,
      expect.objectContaining({ nombre: "Plan local", revision: RUTINA.revision }),
    )
    expect(terminado).toHaveBeenCalledTimes(1)
  })
  it("recargar solo sustituye al llegar la respuesta correcta", async () => {
    const { leer, editar } = await preparar()
    editar.mockRejectedValueOnce(new ErrorDelServidor(409))
    await fireEvent.changeText(campo(), "Versión local")
    await fireEvent.press(boton("Guardar rutina"))
    let terminar!: (r: RutinaGuardada) => void
    leer.mockReturnValueOnce(
      new Promise((res) => {
        terminar = res
      }),
    )
    await fireEvent.press(boton("Recargar rutina del servidor"))
    await fireEvent.press(boton("Recargar y descartar"))
    expect(screen.getByDisplayValue("Versión local", { includeHiddenElements: true })).toBeTruthy()
    await act(async () => terminar({ ...RUTINA, nombre: "Versión actual", revision: 6 }))
    expect(campo()).toHaveDisplayValue("Versión actual")
    expect(screen.queryByRole("alert")).toBeNull()
    await fireEvent.changeText(campo(), "Mi edición")
    await fireEvent.press(boton("Guardar rutina"))
    expect(editar).toHaveBeenLastCalledWith(RUTINA.id, expect.objectContaining({ revision: 6 }))
  })
  it("si falla también el primer reintento no promete conservar cambios inexistentes", async () => {
    const leer = jest.fn().mockRejectedValue(new Error("sin red"))
    await render(
      <EditorRutina
        id={RUTINA.id}
        api={api(leer)}
        catalogo={catalogoEnMemoria([PRESS])}
        terminado={jest.fn()}
      />,
    )
    await fireEvent.press(
      await screen.findByRole("button", { name: "Recargar rutina del servidor" }),
    )
    expect(leer).toHaveBeenCalledTimes(2)
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo cargar la rutina. Reintenta.",
    )
    expect(screen.queryByRole("button", { name: "Guardar rutina" })).toBeNull()
  })
  it("no vuelve a publicar cuando la navegación tarda tras confirmar el guardado", async () => {
    const { editar, terminado } = await preparar()
    await fireEvent.changeText(campo(), "Fuerza")
    await fireEvent.press(boton("Guardar rutina"))
    expect(terminado).toHaveBeenCalledTimes(1)
    const pendiente = screen.queryByRole("button", { name: "Guardar rutina" })
    if (pendiente) await fireEvent.press(pendiente)
    expect(editar).toHaveBeenCalledTimes(1)
    expect(terminado).toHaveBeenCalledTimes(1)
  })
  it("el segundo toque de guardar no crea una copia al detectar un conflicto", async () => {
    const { editar, crear, terminado } = await preparar()
    editar.mockRejectedValueOnce(new ErrorDelServidor(409))
    await fireEvent.changeText(campo(), "Corrección")
    await fireEvent.changeText(sesion(), "Sesión local")
    await fireEvent.press(boton("Guardar rutina"))
    expect(screen.getByRole("alert")).toHaveTextContent(/ha cambiado/)
    expect(crear).not.toHaveBeenCalled()
    await fireEvent.press(boton("Guardar como copia"))
    expect(crear).not.toHaveBeenCalled()
    await act(async () => new Promise<void>((resolver) => setTimeout(resolver, 380)))
    await fireEvent.press(boton("Guardar como copia"))
    expect(crear).toHaveBeenCalledTimes(1)
    const datos = crear.mock.calls[0]![0]
    expect(datos.nombre).toBe("Corrección (copia)")
    const dia = datos.patron.sesiones[0]
    expect(dia.nombre).toBe("Sesión local")
    expect(dia.id).not.toBe(RUTINA.patron.sesiones[0]!.id)
    expect(dia.ejercicios[0].ejercicioId).toBe(PRESS.id)
    expect(editar).toHaveBeenCalledTimes(1)
    expect(terminado).toHaveBeenCalledTimes(1)
  })
  it("un fallo no vuelve a la primera sesión ni olvida la retirada pendiente de deshacer", async () => {
    const { editar } = await preparar()
    await fireEvent.press(boton("Duplicar sesión"))
    await fireEvent.changeText(sesion(), "Martes")
    await fireEvent.press(boton("Duplicar sesión"))
    await fireEvent.changeText(sesion(), "Miércoles")
    await fireEvent.press(boton(/Quitar esta sesión/))
    editar.mockRejectedValueOnce(new Error("sin red"))
    await fireEvent.press(boton("Guardar rutina"))
    expect(editar).toHaveBeenCalledTimes(1)
    expect(sesion()).toHaveDisplayValue("Martes")
    await fireEvent.press(boton("Deshacer retirada de sesión"))
    expect(sesion()).toHaveDisplayValue("Miércoles")
  })
  it("cancela la consulta al cerrar, aunque la primera respuesta aún no haya llegado", async () => {
    const leer = jest.fn().mockReturnValue(new Promise(() => undefined))
    const vista = await render(
      <EditorRutina
        id={RUTINA.id}
        api={api(leer)}
        catalogo={catalogoEnMemoria([PRESS])}
        terminado={jest.fn()}
      />,
    )
    const signal = leer.mock.calls[0]?.[1]
    expect(signal?.aborted).toBe(false)
    await vista.unmount()
    expect(signal?.aborted).toBe(true)
  })
  it("al perder el permiso oculta los datos y la exportación", async () => {
    const { editar } = await preparar()
    editar.mockRejectedValueOnce(new ErrorDePermiso())
    await fireEvent.changeText(campo(), "Nombre privado")
    await fireEvent.press(boton("Guardar rutina"))
    expect(screen.queryByDisplayValue("Nombre privado", { includeHiddenElements: true })).toBeNull()
    expect(screen.queryByRole("button", { name: "Exportar rutina" })).toBeNull()
    expect(screen.getByRole("alert")).toHaveTextContent(/permiso/)
    expect(screen.queryByRole("button", { name: /Recargar rutina/ })).toBeNull()
  })
})
