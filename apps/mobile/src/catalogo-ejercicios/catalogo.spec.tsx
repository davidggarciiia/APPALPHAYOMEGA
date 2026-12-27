import { describe, it, jest } from "@jest/globals"
import { Dimensions } from "react-native"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { ListadoEjerciciosSchema, type ListadoEjercicios } from "@alpha-omega/shared"

import { ErrorDeRed } from "../lib/api"

import { crearApiDeCatalogo, type ApiDeCatalogo } from "./api"
import { Catalogo } from "./catalogo"
import { SelectorEjercicios } from "../entrenamiento-entrenador/selector-ejercicios"
import { catalogoEnMemoria, ejercicioDePrueba } from "./pruebas/catalogo-en-memoria"

const PRESS = ejercicioDePrueba("3f2b8c1e-4d5a-4f6b-8a9c-0d1e2f3a4b01", "Press de banca", "pecho", [
  "triceps",
])
const SENTADILLA = ejercicioDePrueba(
  "3f2b8c1e-4d5a-4f6b-8a9c-0d1e2f3a4b02",
  "Sentadilla",
  "cuadriceps",
  ["gluteos"],
)
const FONDOS = ejercicioDePrueba("3f2b8c1e-4d5a-4f6b-8a9c-0d1e2f3a4b03", "Fondos", "triceps", [
  "pecho",
])
const REMO = ejercicioDePrueba(
  "3f2b8c1e-4d5a-4f6b-8a9c-0d1e2f3a4b04",
  "Remo con barra",
  "espalda",
  [],
  "retirado",
)

function pintar(
  api: ApiDeCatalogo,
  acciones: { onNuevo?: () => void; onAbrir?: (id: string) => void } = {},
) {
  return render(
    <Catalogo
      api={api}
      onNuevo={acciones.onNuevo ?? jest.fn()}
      onAbrir={acciones.onAbrir ?? jest.fn()}
    />,
  )
}

describe("Catálogo de ejercicios", () => {
  it("consulta la técnica en la lista y abre la edición solo si se pide", async () => {
    const onAbrir = jest.fn()
    await pintar(catalogoEnMemoria([PRESS]), { onAbrir })
    await fireEvent.press(await screen.findByLabelText("Técnica de Press de banca"))
    expect(screen.getByText(PRESS.instrucciones!)).toBeOnTheScreen()
    expect(onAbrir).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByText("Editar ejercicio"))
    expect(onAbrir).toHaveBeenCalledWith(PRESS.id)
  })
  it("el selector también limita las búsquedas pegadas antes de validar el contrato", async () => {
    const rutas: string[] = []
    const api = crearApiDeCatalogo(async (ruta, esquema) => {
      rutas.push(ruta)
      return esquema.parse({ ejercicios: [], total: 0 })
    })
    await render(<SelectorEjercicios api={api} elegir={jest.fn()} />)
    await screen.findByText("No hay ejercicios publicados con esa búsqueda.")
    await fireEvent.changeText(
      screen.getByLabelText("Buscar ejercicio para añadir"),
      "a".repeat(121),
    )
    await waitFor(() => expect(rutas).toHaveLength(2))
    expect(new URL(rutas[1]!, "http://localhost").searchParams.get("buscar")).toBe("a".repeat(120))
  })
  it("recorta una búsqueda pegada al límite del contrato sin romper la pantalla", async () => {
    const rutas: string[] = []
    const api = crearApiDeCatalogo(async (ruta, esquema) => {
      rutas.push(ruta)
      return esquema.parse({ ejercicios: [], total: 0 })
    })
    await pintar(api)
    await screen.findByText(/Todavía no hay ejercicios/)
    await fireEvent.changeText(screen.getByLabelText("Buscar ejercicio"), "a".repeat(121))
    await waitFor(() => expect(rutas).toHaveLength(2))
    expect(new URL(rutas[1]!, "http://localhost").searchParams.get("buscar")).toBe("a".repeat(120))
    expect(screen.getByLabelText("Buscar ejercicio").props.maxLength).toBe(120)
  })

  it("avisa de que está cargando mientras el servidor no contesta", async () => {
    let contestar: (listado: ListadoEjercicios) => void = () => undefined
    const pendiente = new Promise<ListadoEjercicios>((resolver) => {
      contestar = resolver
    })
    await pintar({ ...catalogoEnMemoria(), buscar: () => pendiente })

    expect(screen.getByLabelText("Cargando los ejercicios")).toBeOnTheScreen()

    contestar(ListadoEjerciciosSchema.parse({ ejercicios: [PRESS], total: 1 }))
    await screen.findByRole("button", { name: "Press de banca. Pecho" })
    expect(screen.queryByLabelText("Cargando los ejercicios")).toBeNull()
  })

  it("enseña cada ejercicio con su grupo principal", async () => {
    await pintar(catalogoEnMemoria([PRESS, SENTADILLA]))

    await screen.findByRole("button", { name: "Press de banca. Pecho" })
    expect(screen.getByRole("button", { name: "Sentadilla. Cuádriceps" })).toBeOnTheScreen()
    expect(screen.getByText("Pecho · Tríceps")).toBeOnTheScreen()
  })

  it("dice que el catálogo está vacío en lugar de enseñar una lista en blanco", async () => {
    await pintar(catalogoEnMemoria([]))

    await screen.findByText(/Todavía no hay ejercicios/)
  })

  it("cuenta el fallo de red y vuelve a pedir la lista al reintentar", async () => {
    const api = catalogoEnMemoria([PRESS])
    const buscar = api.buscar
    let fallos = 1
    api.buscar = (filtros) =>
      fallos-- > 0 ? Promise.reject(new ErrorDeRed("sin cobertura")) : buscar(filtros)

    await pintar(api)

    await screen.findByText(/No hemos podido conectar/)
    expect(screen.getByRole("alert")).toHaveTextContent(/No hemos podido conectar/)
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
    await screen.findByRole("button", { name: "Press de banca. Pecho" })
  })

  it("busca por nombre cuando el entrenador deja de teclear", async () => {
    await pintar(catalogoEnMemoria([PRESS, SENTADILLA]))
    await screen.findByRole("button", { name: "Press de banca. Pecho" })

    await fireEvent.changeText(screen.getByLabelText("Buscar ejercicio"), "senta")

    // Sentadilla ya estaba a la vista: lo que prueba la búsqueda es que el press se va.
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Press de banca. Pecho" })).toBeNull()
    })
    expect(screen.getByRole("button", { name: "Sentadilla. Cuádriceps" })).toBeOnTheScreen()
  })

  it("distingue una búsqueda sin resultados de un catálogo vacío", async () => {
    await pintar(catalogoEnMemoria([PRESS]))
    await screen.findByRole("button", { name: "Press de banca. Pecho" })

    await fireEvent.changeText(screen.getByLabelText("Buscar ejercicio"), "remo")

    await screen.findByText(/Ningún ejercicio coincide/)
  })

  it("filtra por grupo muscular, sea principal o secundario", async () => {
    await pintar(catalogoEnMemoria([PRESS, SENTADILLA, FONDOS]))
    await screen.findByRole("button", { name: "Sentadilla. Cuádriceps" })

    await fireEvent.press(screen.getByRole("button", { name: "Filtrar por Pecho" }))

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Sentadilla. Cuádriceps" })).toBeNull()
    })
    expect(screen.getByRole("button", { name: "Press de banca. Pecho" })).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Fondos. Tríceps" })).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Filtrar por Pecho" })).toBeSelected()
  })

  it("titula la pantalla «Ejercicios»", async () => {
    await pintar(catalogoEnMemoria([PRESS]))

    expect(screen.getByRole("header", { name: "Ejercicios" })).toBeOnTheScreen()
    expect(screen.queryByText("CATÁLOGO")).toBeNull()
  })

  it("avisa cuando el servidor tiene más ejercicios de los que caben en la lista", async () => {
    await pintar(catalogoEnMemoria([PRESS, SENTADILLA], 140))

    await screen.findByText(/Mostrando 2 de 140/)
  })

  describe("paginación", () => {
    const todos = Array.from({ length: 120 }, (_, n) =>
      ejercicioDePrueba(
        `3f2b8c1e-4d5a-4f6b-8a9c-${String(n + 1000).padStart(12, "0")}`,
        `Ejercicio ${String(n + 1).padStart(3, "0")}`,
        "pecho",
      ),
    )

    it("pide la primera página de 50 y no corta el resto en silencio", async () => {
      const api = catalogoEnMemoria(todos)
      const buscar = jest.spyOn(api, "buscar")
      await pintar(api)

      await screen.findByText("Mostrando 50 de 120.")
      expect(buscar).toHaveBeenCalledWith(expect.objectContaining({ limite: 50 }))
      expect(screen.queryByText(/Busca por nombre para encontrar el resto/)).toBeNull()
    })

    it("«Cargar más» añade la página siguiente y desaparece al llegar al total", async () => {
      const api = catalogoEnMemoria(todos)
      const buscar = jest.spyOn(api, "buscar")
      await pintar(api)
      await screen.findByText("Mostrando 50 de 120.")

      await fireEvent.press(screen.getByRole("button", { name: "Cargar más ejercicios" }))
      await screen.findByText("Mostrando 100 de 120.")
      expect(buscar).toHaveBeenLastCalledWith(
        expect.objectContaining({ limite: 50, desplazamiento: 50 }),
      )

      await fireEvent.press(screen.getByRole("button", { name: "Cargar más ejercicios" }))
      await waitFor(() => {
        expect(screen.queryByRole("button", { name: "Cargar más ejercicios" })).toBeNull()
      })
      expect(screen.queryByText(/Mostrando/)).toBeNull()
    })

    it("pide la página siguiente al llegar al final de la lista", async () => {
      const api = catalogoEnMemoria(todos)
      const buscar = jest.spyOn(api, "buscar")
      await pintar(api)
      await screen.findByText("Mostrando 50 de 120.")

      await fireEvent(screen.getByTestId("lista-ejercicios"), "endReached")

      await screen.findByText("Mostrando 100 de 120.")
      expect(buscar).toHaveBeenCalledTimes(2)
    })

    it("avisa si falla una página y deja reintentar sin perder la lista", async () => {
      const api = catalogoEnMemoria(todos)
      const buscar = jest.spyOn(api, "buscar")
      await pintar(api)
      await screen.findByText("Mostrando 50 de 120.")
      buscar.mockRejectedValueOnce(new ErrorDeRed("sin cobertura"))

      await fireEvent.press(screen.getByRole("button", { name: "Cargar más ejercicios" }))
      await screen.findByText("No hemos podido cargar más ejercicios.")
      expect(screen.getByText("Mostrando 50 de 120.")).toBeOnTheScreen()

      await fireEvent.press(screen.getByRole("button", { name: "Reintentar cargar más" }))
      await screen.findByText("Mostrando 100 de 120.")
    })

    it("vuelve a la primera página al cambiar el filtro de grupo", async () => {
      const api = catalogoEnMemoria([...todos, SENTADILLA])
      const buscar = jest.spyOn(api, "buscar")
      await pintar(api)
      await screen.findByText("Mostrando 50 de 121.")

      await fireEvent.press(screen.getByRole("button", { name: "Filtrar por Cuádriceps" }))

      await waitFor(() => {
        expect(buscar).toHaveBeenLastCalledWith(
          expect.objectContaining({ grupo: "cuadriceps", limite: 50 }),
        )
      })
      await screen.findByRole("button", { name: "Sentadilla. Cuádriceps" })
      expect(screen.queryByText(/Mostrando/)).toBeNull()
    })
  })

  it("mantiene los controles de crear y ver retirados con el móvil en horizontal", async () => {
    const original = Dimensions.get("window")
    try {
      await act(() => Dimensions.set({ window: { ...original, width: 740, height: 360 } }))
      const onNuevo = jest.fn()
      await pintar(catalogoEnMemoria([PRESS, REMO]), { onNuevo })
      await screen.findByRole("button", { name: "Press de banca. Pecho" })
      await fireEvent.press(screen.getByRole("button", { name: "Crear un ejercicio nuevo" }))
      expect(onNuevo).toHaveBeenCalledTimes(1)
      await fireEvent.press(screen.getByRole("button", { name: "Ver los ejercicios retirados" }))
      expect(await screen.findByText("Remo con barra")).toBeOnTheScreen()
    } finally {
      await act(() => Dimensions.set({ window: original }))
    }
  })

  it("da acceso al alta y a la edición de un ejercicio", async () => {
    const onNuevo = jest.fn()
    const onAbrir = jest.fn()
    await pintar(catalogoEnMemoria([PRESS]), { onNuevo, onAbrir })

    await fireEvent.press(screen.getByRole("button", { name: "Crear un ejercicio nuevo" }))
    await fireEvent.press(await screen.findByRole("button", { name: "Press de banca. Pecho" }))

    expect(onNuevo).toHaveBeenCalledTimes(1)
    expect(onAbrir).toHaveBeenCalledWith(PRESS.id)
  })

  it("los ejercicios retirados no salen en la lista normal", async () => {
    await pintar(catalogoEnMemoria([PRESS, REMO]))

    await screen.findByRole("button", { name: "Press de banca. Pecho" })
    expect(screen.queryByText("Remo con barra")).toBeNull()
  })

  it("el entrenador puede pedir los retirados y los ve señalados", async () => {
    await pintar(catalogoEnMemoria([PRESS, REMO]))
    await screen.findByRole("button", { name: "Press de banca. Pecho" })

    await fireEvent.press(screen.getByRole("button", { name: "Ver los ejercicios retirados" }))

    await screen.findByRole("button", { name: "Remo con barra. Espalda. Retirado" })
    expect(screen.queryByText("Press de banca")).toBeNull()
    expect(screen.getByRole("button", { name: "Ver los ejercicios retirados" })).toBeSelected()
  })

  it("dice que no hay retirados en lugar de invitar a crear el primero", async () => {
    await pintar(catalogoEnMemoria([PRESS]))
    await screen.findByRole("button", { name: "Press de banca. Pecho" })

    await fireEvent.press(screen.getByRole("button", { name: "Ver los ejercicios retirados" }))

    await screen.findByText("No hay ejercicios retirados.")
  })
})

it("la técnica evita repetir el párrafo ya dividido en pasos y distingue los avisos", async () => {
  const pasos = ["Adopta la posición inicial.", "Regresa al inicio."]
  await pintar(
    catalogoEnMemoria([
      {
        ...PRESS,
        pasos,
        instrucciones: pasos.join(" "),
        evita: "Impulso excesivo.",
        consejos: [{ titulo: "Ajuste", texto: "Revisa el asiento." }],
      },
    ]),
  )
  await fireEvent.press(await screen.findByLabelText("Técnica de Press de banca"))
  expect(screen.queryByText(pasos.join(" "))).toBeNull()
  expect(screen.getByText("Adopta la posición inicial.")).toBeOnTheScreen()
  expect(screen.getByText("Regresa al inicio.")).toBeOnTheScreen()
  expect(screen.getByText("Impulso excesivo.")).toBeOnTheScreen()
  expect(screen.getByText("Revisa el asiento.")).toBeOnTheScreen()
})

it("el texto introductorio escrito por el entrenador se conserva si aporta otras indicaciones", async () => {
  await pintar(catalogoEnMemoria([{ ...PRESS, pasos: ["Adopta la posición inicial."] }]))
  await fireEvent.press(await screen.findByLabelText("Técnica de Press de banca"))
  expect(screen.getByText(PRESS.instrucciones)).toBeOnTheScreen()
  expect(screen.getByText("Adopta la posición inicial.")).toBeOnTheScreen()
})

describe("Técnica bajo demanda", () => {
  function ligeras() {
    const ejercicios = [PRESS, SENTADILLA].map(
      ({ id, nombre, grupoPrincipal, gruposSecundarios, estado }) => ({
        id,
        nombre,
        grupoPrincipal,
        gruposSecundarios,
        estado,
      }),
    )
    return { ejercicios, total: 2 }
  }
  it("consulta solo una ficha al abrirla y descarta la respuesta si se elige otra", async () => {
    let terminar!: (dato: typeof PRESS) => void
    const anterior = new Promise<typeof PRESS>((resolve) => {
      terminar = resolve
    })
    const leer = jest
      .fn<ApiDeCatalogo["leer"]>()
      .mockReturnValueOnce(anterior)
      .mockResolvedValueOnce({ ...SENTADILLA, instrucciones: "Segunda ficha de prueba." })
    await pintar({ ...catalogoEnMemoria(), indice: async () => ligeras(), leer })
    const press = await screen.findByLabelText("Técnica de Press de banca")
    expect(leer).not.toHaveBeenCalled()
    await fireEvent.press(press)
    expect(leer).toHaveBeenCalledWith(PRESS.id, expect.anything())
    expect(screen.getByText("Cargando técnica…")).toBeOnTheScreen()
    await fireEvent.press(screen.getByLabelText("Técnica de Sentadilla"))
    expect(leer.mock.calls[0]![1]?.aborted).toBe(true)
    await act(async () => {
      terminar(PRESS)
      await anterior
    })
    expect(await screen.findByText("Segunda ficha de prueba.")).toBeOnTheScreen()
    expect(screen.queryByText(PRESS.instrucciones!)).toBeNull()
    await fireEvent.press(screen.getByLabelText("Cerrar técnica de Sentadilla"))
    expect(leer.mock.calls[1]![1]?.aborted).toBe(true)
  })
  it("deja reintentar tras un fallo de red y no admite una ficha con otro id", async () => {
    const leer = jest
      .fn<ApiDeCatalogo["leer"]>()
      .mockRejectedValueOnce(new ErrorDeRed("Sin red"))
      .mockResolvedValueOnce(SENTADILLA)
      .mockResolvedValueOnce(PRESS)
    await pintar({ ...catalogoEnMemoria(), indice: async () => ligeras(), leer })
    await fireEvent.press(await screen.findByLabelText("Técnica de Press de banca"))
    await fireEvent.press(await screen.findByText("Reintentar técnica"))
    expect(screen.queryByText(SENTADILLA.instrucciones!)).toBeNull()
    await fireEvent.press(await screen.findByText("Reintentar técnica"))
    expect(await screen.findByText(PRESS.instrucciones!)).toBeOnTheScreen()
    expect(leer).toHaveBeenCalledTimes(3)
  })
})

describe("Entrada directa al catálogo", () => {
  it("cancela una petición al primer cambio de texto y confirma sin esperar ni repetir", async () => {
    let resolver!: (r: ListadoEjercicios) => void
    const anterior = new Promise<ListadoEjercicios>((r) => {
      resolver = r
    })
    const indice = jest
      .fn<NonNullable<ApiDeCatalogo["indice"]>>()
      .mockReturnValueOnce(anterior)
      .mockResolvedValueOnce({ ejercicios: [PRESS], total: 1 })
    await pintar({ ...catalogoEnMemoria(), indice })
    const campo = screen.getByLabelText("Buscar ejercicio")
    await fireEvent.changeText(campo, " press ")
    expect(indice.mock.calls[0]![1]?.aborted).toBe(true)
    await fireEvent(campo, "submitEditing")
    expect(indice).toHaveBeenCalledTimes(2)
    expect(indice).toHaveBeenLastCalledWith(
      expect.objectContaining({ buscar: "press" }),
      expect.anything(),
    )
    await act(async () => resolver({ ejercicios: [SENTADILLA], total: 1 }))
    expect(screen.getByText("Press de banca")).toBeOnTheScreen()
    expect(screen.queryByText("Sentadilla")).toBeNull()
  })
  it("borra el texto sin perder el grupo y permite salir del filtro local", async () => {
    const api = catalogoEnMemoria([PRESS, SENTADILLA])
    await pintar(api)
    await screen.findByText("Press de banca")
    const campo = screen.getByLabelText("Buscar ejercicio")
    await fireEvent.changeText(campo, "senta")
    await fireEvent.press(screen.getByLabelText("Filtrar por Pecho"))
    await fireEvent.press(await screen.findByText("Buscar en todos los grupos"))
    expect(campo.props.value).toBe("senta")
    expect(await screen.findByText("Sentadilla")).toBeOnTheScreen()
    await fireEvent.press(screen.getByLabelText("Filtrar por Pecho"))
    await fireEvent.press(screen.getByLabelText("Borrar búsqueda"))
    expect(await screen.findByText("Press de banca")).toBeOnTheScreen()
    expect(campo.props.value).toBe("")
    expect(screen.queryByText("Sentadilla")).toBeNull()
    await fireEvent.press(screen.getByLabelText("Quitar filtro de Pecho"))
    expect(await screen.findByText("Sentadilla")).toBeOnTheScreen()
  })
})
