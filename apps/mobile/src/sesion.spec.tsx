import { Platform, Text, Pressable } from "react-native"
import { z } from "zod"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { ProveedorDeSesion, useSesion } from "./sesion"
import { despertarApi, ErrorDeRed, ErrorDeSesion, iniciarSesion, refrescarSesion } from "./lib/api"
import { borrarTokenRefresco, guardarTokenRefresco, leerTokenRefresco } from "./lib/almacen-seguro"
import { leerIdentidadLocal, leerLimpieza } from "./lib/sesion-local"
import { hayCambiosLocales } from "./entrenamiento/documento-local"
import { almacenDispositivo } from "./entrenamiento/almacen-dispositivo"
import { olvidarPrecargas } from "./entrenamiento/precargar-sesiones"

jest.mock("./lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("./lib/api", () => ({
  ...jest.requireActual("./lib/api"),
  refrescarSesion: jest.fn(),
  iniciarSesion: jest.fn(),
  despertarApi: jest.fn(),
  cerrarSesionEnServidor: jest.fn(async () => undefined),
}))
jest.mock("./lib/almacen-seguro", () => ({
  leerTokenRefresco: jest.fn(),
  borrarTokenRefresco: jest.fn(async () => undefined),
  guardarTokenRefresco: jest.fn(async () => undefined),
}))
jest.mock("./lib/sesion-local", () => ({
  marcarLimpieza: jest.fn(async () => undefined),
  leerLimpieza: jest.fn(async () => null),
  terminarLimpieza: jest.fn(async () => undefined),
  leerCuentaLocal: jest.fn(async () => "10000000-0000-4000-8000-000000000000"),
  leerIdentidadLocal: jest.fn(),
  guardarIdentidadLocal: jest.fn(async () => undefined),
  borrarIdentidadLocal: jest.fn(async () => undefined),
}))
jest.mock("./entrenamiento/documento-local", () => ({ hayCambiosLocales: jest.fn() }))
jest.mock("./entrenamiento/almacen-dispositivo", () => ({
  almacenDispositivo: { habilitar: jest.fn(), limpiar: jest.fn(async () => undefined) },
}))

jest.mock("./entrenamiento/precargar-sesiones", () => ({ olvidarPrecargas: jest.fn() }))

const local = {
  id: "10000000-0000-4000-8000-000000000000",
  nombre: "Cliente",
  rol: "cliente" as const,
}
function Visor(): React.JSX.Element {
  const { estado, salir } = useSesion()
  return (
    <>
      <Text>{estado.fase}</Text>
      <Pressable accessibilityRole="button" onPress={() => void salir()}>
        <Text>Salir</Text>
      </Pressable>
    </>
  )
}
function VisorEntrada(): React.JSX.Element {
  const { entrar } = useSesion()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => void entrar({ email: "otro@example.test", contrasena: "clave-de-prueba" })}
    >
      <Text>Entrar</Text>
    </Pressable>
  )
}
function VisorPeticion({ alTerminar }: { alTerminar?: () => void } = {}): React.JSX.Element {
  const { estado, pedir } = useSesion()
  return (
    <>
      <Text>{estado.fase}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          void pedir("/prueba", z.string())
            .catch(() => undefined)
            .finally(alTerminar)
        }
      >
        <Text>Pedir</Text>
      </Pressable>
    </>
  )
}
beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(refrescarSesion).mockReset()
  jest.mocked(iniciarSesion).mockReset()
  jest.mocked(leerTokenRefresco).mockResolvedValue("refresco")
  jest.mocked(leerIdentidadLocal).mockResolvedValue(local)
  jest.mocked(hayCambiosLocales).mockResolvedValue(false)
  jest.mocked(leerLimpieza).mockResolvedValue(null)
  jest.mocked(despertarApi).mockResolvedValue(false)
})

it("al reiniciar termina una limpieza pendiente antes de renovar o habilitar acceso", async () => {
  jest.mocked(leerLimpieza).mockResolvedValue({ cuenta: local.id })
  await render(
    <ProveedorDeSesion>
      <Visor />
    </ProveedorDeSesion>,
  )
  await screen.findByText("fuera")
  expect(refrescarSesion).not.toHaveBeenCalled()
  expect(almacenDispositivo.limpiar).toHaveBeenCalledWith(local.id)
})
it("un fallo de red restaura acceso local de cliente y conserva la credencial", async () => {
  jest.mocked(refrescarSesion).mockRejectedValue(new ErrorDeRed("Sin red"))
  await render(
    <ProveedorDeSesion>
      <Visor />
    </ProveedorDeSesion>,
  )
  await screen.findByText("local")
  expect(borrarTokenRefresco).not.toHaveBeenCalled()
})
it("cuando el servidor en reposo contesta, entra solo y no insiste si vuelve a fallar", async () => {
  jest.mocked(leerIdentidadLocal).mockResolvedValue(null)
  jest
    .mocked(refrescarSesion)
    .mockRejectedValueOnce(new ErrorDeRed("Tarda"))
    .mockResolvedValueOnce({
      tokenAcceso: "acceso",
      tokenRefresco: "nuevo",
      usuario: { ...local, email: "cliente@example.test", consentimientoSaludEn: null },
    } as never)
  jest.mocked(despertarApi).mockResolvedValue(true)
  await render(
    <ProveedorDeSesion>
      <Visor />
    </ProveedorDeSesion>,
  )
  await screen.findByText("dentro")
  expect(refrescarSesion).toHaveBeenCalledTimes(2)
  await cleanup()

  jest.mocked(refrescarSesion).mockReset().mockRejectedValue(new ErrorDeRed("Sigue sin ir"))
  await render(
    <ProveedorDeSesion>
      <Visor />
    </ProveedorDeSesion>,
  )
  await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(2))
  await screen.findByText("fuera")
  await act(async () => new Promise((seguir) => setTimeout(seguir, 50)))
  expect(refrescarSesion).toHaveBeenCalledTimes(2)
})
it("un 401 confirmado no concede acceso local", async () => {
  jest.mocked(refrescarSesion).mockRejectedValue(new ErrorDeSesion("Revocada"))
  await render(
    <ProveedorDeSesion>
      <Visor />
    </ProveedorDeSesion>,
  )
  await screen.findByText("fuera")
  expect(borrarTokenRefresco).toHaveBeenCalled()
  expect(almacenDispositivo.limpiar).toHaveBeenCalledWith(local.id)
  // Sin esto, al volver a entrar no se prepararían las sesiones que se acaban de borrar.
  expect(olvidarPrecargas).toHaveBeenCalled()
})
it("permite cancelar la salida con cambios pendientes y limpia la cuenta al confirmar", async () => {
  jest.mocked(refrescarSesion).mockResolvedValue({
    usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
    tokenAcceso: "acceso",
    tokenRefresco: "nuevo",
  })
  jest.mocked(hayCambiosLocales).mockResolvedValue(true)
  await render(
    <ProveedorDeSesion>
      <Visor />
    </ProveedorDeSesion>,
  )
  await screen.findByText("dentro")
  await fireEvent.press(screen.getByRole("button", { name: "Salir" }))
  await fireEvent.press(await screen.findByRole("button", { name: "Seguir entrenando" }))
  expect(almacenDispositivo.limpiar).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Salir" }))
  await fireEvent.press(await screen.findByRole("button", { name: "Descartar y cerrar sesión" }))
  await screen.findByText("fuera")
  expect(almacenDispositivo.limpiar).toHaveBeenCalledWith(local.id)
})

it("dos pestañas no reemplazan el refresco vigente con una respuesta anterior", async () => {
  const plataformaAnterior = Platform.OS
  Object.defineProperty(Platform, "OS", { value: "web", configurable: true })
  let cola = Promise.resolve()
  Object.defineProperty(globalThis.navigator, "locks", {
    configurable: true,
    value: {
      request: (_nombre: string, _opciones: unknown, accion: () => Promise<unknown>) => {
        const siguiente = cola.then(accion)
        cola = siguiente.then(
          () => undefined,
          () => undefined,
        )
        return siguiente
      },
    },
  })
  try {
    let guardado = "refresco"
    let resolverPrimera: (sesion: Awaited<ReturnType<typeof refrescarSesion>>) => void = () =>
      undefined
    jest.mocked(leerTokenRefresco).mockImplementation(async () => guardado)
    jest
      .mocked(refrescarSesion)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolverPrimera = resolve
          }),
      )
      .mockImplementationOnce(async (token) => {
        expect(token).toBe("refresco-A")
        return {
          usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
          tokenAcceso: "acceso-B",
          tokenRefresco: "refresco-B",
        }
      })
    jest.mocked(guardarTokenRefresco).mockImplementation(async (token) => {
      guardado = token
    })

    await render(
      <>
        <ProveedorDeSesion>
          <Visor />
        </ProveedorDeSesion>
        <ProveedorDeSesion>
          <Visor />
        </ProveedorDeSesion>
      </>,
    )
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1))

    resolverPrimera({
      usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
      tokenAcceso: "acceso-A",
      tokenRefresco: "refresco-A",
    })
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(guardarTokenRefresco).toHaveBeenCalledTimes(2))
    expect(guardado).toBe("refresco-B")
  } finally {
    Object.defineProperty(Platform, "OS", { value: plataformaAnterior, configurable: true })
    Reflect.deleteProperty(globalThis.navigator, "locks")
  }
})

it("un cambio de cuenta en otra pestaña invalida el acceso local sin borrar la nueva sesión", async () => {
  const plataformaAnterior = Platform.OS
  Object.defineProperty(Platform, "OS", { value: "web", configurable: true })
  let avisar: ((evento: { key: string; newValue: string | null }) => void) | null = null
  const agregarAnterior = globalThis.addEventListener
  const quitarAnterior = globalThis.removeEventListener
  Object.defineProperty(globalThis, "addEventListener", {
    configurable: true,
    value: (tipo: string, receptor: typeof avisar) => {
      if (tipo === "storage") avisar = receptor
    },
  })
  Object.defineProperty(globalThis, "removeEventListener", {
    configurable: true,
    value: () => undefined,
  })
  Object.defineProperty(globalThis.navigator, "locks", {
    configurable: true,
    value: {
      request: (_nombre: string, _opciones: unknown, accion: () => Promise<unknown>) => accion(),
    },
  })
  jest.mocked(refrescarSesion).mockResolvedValue({
    usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
    tokenAcceso: "acceso",
    tokenRefresco: "nuevo",
  })
  try {
    await render(
      <ProveedorDeSesion>
        <Visor />
      </ProveedorDeSesion>,
    )
    await screen.findByText("dentro")
    expect(avisar).not.toBeNull()
    await act(async () => {
      avisar?.({ key: "alpha_omega_cuenta", newValue: "20000000-0000-4000-8000-000000000000" })
    })
    await screen.findByText("fuera")
    expect(borrarTokenRefresco).not.toHaveBeenCalled()
  } finally {
    cleanup()
    Object.defineProperty(Platform, "OS", { value: plataformaAnterior, configurable: true })
    Reflect.deleteProperty(globalThis.navigator, "locks")
    Object.defineProperty(globalThis, "addEventListener", {
      value: agregarAnterior,
      configurable: true,
    })
    Object.defineProperty(globalThis, "removeEventListener", {
      value: quitarAnterior,
      configurable: true,
    })
  }
})

it("el inicio de sesión espera a la renovación de otra pestaña", async () => {
  const plataformaAnterior = Platform.OS
  Object.defineProperty(Platform, "OS", { value: "web", configurable: true })
  let cola = Promise.resolve()
  Object.defineProperty(globalThis.navigator, "locks", {
    configurable: true,
    value: {
      request: (_nombre: string, _opciones: unknown, accion: () => Promise<unknown>) => {
        const siguiente = cola.then(accion)
        cola = siguiente.then(
          () => undefined,
          () => undefined,
        )
        return siguiente
      },
    },
  })
  let resolverPrimera: (sesion: Awaited<ReturnType<typeof refrescarSesion>>) => void = () =>
    undefined
  jest.mocked(refrescarSesion).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolverPrimera = resolve
      }),
  )
  jest.mocked(iniciarSesion).mockResolvedValue({
    usuario: {
      ...local,
      id: "20000000-0000-4000-8000-000000000000",
      email: "otro@example.test",
      apellidos: null,
      estado: "activo",
    },
    tokenAcceso: "acceso-otro",
    tokenRefresco: "refresco-otro",
  })
  try {
    await render(
      <>
        <ProveedorDeSesion>
          <Visor />
        </ProveedorDeSesion>
        <ProveedorDeSesion>
          <VisorEntrada />
        </ProveedorDeSesion>
      </>,
    )
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1))
    await fireEvent.press(screen.getByRole("button", { name: "Entrar" }))
    expect(iniciarSesion).not.toHaveBeenCalled()

    resolverPrimera({
      usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
      tokenAcceso: "acceso",
      tokenRefresco: "refresco-nuevo",
    })
    await waitFor(() => expect(iniciarSesion).toHaveBeenCalledTimes(1))
  } finally {
    Object.defineProperty(Platform, "OS", { value: plataformaAnterior, configurable: true })
    Reflect.deleteProperty(globalThis.navigator, "locks")
  }
})

it("el cierre de sesión espera a una renovación en curso antes de borrar la credencial", async () => {
  const plataformaAnterior = Platform.OS
  Object.defineProperty(Platform, "OS", { value: "web", configurable: true })
  let cola = Promise.resolve()
  Object.defineProperty(globalThis.navigator, "locks", {
    configurable: true,
    value: {
      request: (_nombre: string, _opciones: unknown, accion: () => Promise<unknown>) => {
        const siguiente = cola.then(accion)
        cola = siguiente.then(
          () => undefined,
          () => undefined,
        )
        return siguiente
      },
    },
  })
  let guardado: string | null = "refresco"
  jest.mocked(leerTokenRefresco).mockImplementation(async () => guardado)
  jest.mocked(guardarTokenRefresco).mockImplementation(async (token) => {
    guardado = token
  })
  jest.mocked(borrarTokenRefresco).mockImplementation(async () => {
    guardado = null
  })
  let resolverSegunda: (sesion: Awaited<ReturnType<typeof refrescarSesion>>) => void = () =>
    undefined
  jest
    .mocked(refrescarSesion)
    .mockResolvedValueOnce({
      usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
      tokenAcceso: "acceso-A",
      tokenRefresco: "refresco-A",
    })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolverSegunda = resolve
        }),
    )
  try {
    await render(
      <>
        <ProveedorDeSesion>
          <Visor />
        </ProveedorDeSesion>
        <ProveedorDeSesion>
          <Visor />
        </ProveedorDeSesion>
      </>,
    )
    await screen.findByText("dentro")
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(2))
    const salirPrimera = screen.getAllByRole("button", { name: "Salir" })[0]
    if (!salirPrimera) throw new Error("Falta el botón de la primera pestaña")
    await fireEvent.press(salirPrimera)
    expect(borrarTokenRefresco).not.toHaveBeenCalled()

    resolverSegunda({
      usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
      tokenAcceso: "acceso-B",
      tokenRefresco: "refresco-B",
    })
    await waitFor(() => expect(borrarTokenRefresco).toHaveBeenCalledTimes(1))
    expect(guardado).toBeNull()
  } finally {
    Object.defineProperty(Platform, "OS", { value: plataformaAnterior, configurable: true })
    Reflect.deleteProperty(globalThis.navigator, "locks")
  }
})

it("una pestaña atrasada no adopta ni borra la cuenta nueva aunque no reciba el evento storage", async () => {
  const plataformaAnterior = Platform.OS
  const almacenamientoAnterior = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
  const valores = new Map<string, string>()
  Object.defineProperty(Platform, "OS", { value: "web", configurable: true })
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (clave: string) => valores.get(clave) ?? null,
      setItem: (clave: string, valor: string) => {
        valores.set(clave, valor)
      },
      removeItem: (clave: string) => {
        valores.delete(clave)
      },
    },
  })
  Object.defineProperty(globalThis.navigator, "locks", {
    configurable: true,
    value: {
      request: (_nombre: string, _opciones: unknown, accion: () => Promise<unknown>) => accion(),
    },
  })
  let guardado = "refresco-viejo"
  jest.mocked(leerTokenRefresco).mockImplementation(async () => guardado)
  jest.mocked(guardarTokenRefresco).mockImplementation(async (token) => {
    guardado = token
  })
  jest
    .mocked(refrescarSesion)
    .mockResolvedValueOnce({
      usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
      tokenAcceso: "acceso-viejo",
      tokenRefresco: "refresco-vigente",
    })
    .mockResolvedValueOnce({
      usuario: {
        ...local,
        id: "20000000-0000-4000-8000-000000000000",
        email: "otro@example.test",
        apellidos: null,
        estado: "activo",
      },
      tokenAcceso: "acceso-otro",
      tokenRefresco: "refresco-otro-rotado",
    })
  const fetchMock = jest.spyOn(globalThis, "fetch")
  fetchMock.mockResolvedValue(new Response(null, { status: 401 }))
  try {
    await render(
      <ProveedorDeSesion>
        <VisorPeticion />
      </ProveedorDeSesion>,
    )
    await screen.findByText("dentro")
    valores.set("alpha_omega_cuenta", "20000000-0000-4000-8000-000000000000")
    guardado = "refresco-otro"
    await fireEvent.press(screen.getByRole("button", { name: "Pedir" }))
    await screen.findByText("fuera")
    expect(refrescarSesion).toHaveBeenCalledTimes(1)
    expect(borrarTokenRefresco).not.toHaveBeenCalled()
    expect(guardado).toBe("refresco-otro")
  } finally {
    cleanup()
    fetchMock.mockRestore()
    Object.defineProperty(Platform, "OS", { value: plataformaAnterior, configurable: true })
    Reflect.deleteProperty(globalThis.navigator, "locks")
    if (almacenamientoAnterior)
      Object.defineProperty(globalThis, "localStorage", almacenamientoAnterior)
    else Reflect.deleteProperty(globalThis, "localStorage")
  }
})

it.each([local.id, "20000000-0000-4000-8000-000000000000"])(
  "un segundo 401 tardío conserva la credencial rotada de la cuenta %s",
  async (cuentaCompartida) => {
    const plataformaAnterior = Platform.OS
    const almacenamientoAnterior = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
    const valores = new Map<string, string>()
    Object.defineProperty(Platform, "OS", { value: "web", configurable: true })
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (clave: string) => valores.get(clave) ?? null,
        setItem: (clave: string, valor: string) => {
          valores.set(clave, valor)
        },
        removeItem: (clave: string) => {
          valores.delete(clave)
        },
      },
    })
    Object.defineProperty(globalThis.navigator, "locks", {
      configurable: true,
      value: {
        request: (_nombre: string, _opciones: unknown, accion: () => Promise<unknown>) => accion(),
      },
    })
    let guardado = "refresco-viejo"
    jest.mocked(leerTokenRefresco).mockImplementation(async () => guardado)
    jest.mocked(guardarTokenRefresco).mockImplementation(async (token) => {
      guardado = token
    })
    jest.mocked(refrescarSesion).mockResolvedValue({
      usuario: { ...local, email: "cliente@example.test", apellidos: null, estado: "activo" },
      tokenAcceso: "acceso",
      tokenRefresco: "refresco-vigente",
    })
    let resolverRespuesta: (respuesta: Response) => void = () => undefined
    const fetchMock = jest.spyOn(globalThis, "fetch")
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 })).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolverRespuesta = resolve
        }),
    )
    let terminar: () => void = () => undefined
    const terminada = new Promise<void>((resolve) => {
      terminar = resolve
    })
    try {
      await render(
        <ProveedorDeSesion>
          <VisorPeticion alTerminar={terminar} />
        </ProveedorDeSesion>,
      )
      await screen.findByText("dentro")
      expect(valores.get("alpha_omega_cuenta")).toBe(local.id)
      await fireEvent.press(screen.getByRole("button", { name: "Pedir" }))
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
      valores.set("alpha_omega_cuenta", cuentaCompartida)
      guardado = "refresco-otro"
      await act(async () => {
        resolverRespuesta(new Response(null, { status: 401 }))
        await terminada
      })
      expect(borrarTokenRefresco).not.toHaveBeenCalled()
      expect(almacenDispositivo.limpiar).not.toHaveBeenCalled()
      expect(guardado).toBe("refresco-otro")
    } finally {
      cleanup()
      fetchMock.mockRestore()
      Object.defineProperty(Platform, "OS", { value: plataformaAnterior, configurable: true })
      Reflect.deleteProperty(globalThis.navigator, "locks")
      if (almacenamientoAnterior)
        Object.defineProperty(globalThis, "localStorage", almacenamientoAnterior)
      else Reflect.deleteProperty(globalThis, "localStorage")
    }
  },
)

it("una edición confirmada actualiza el nombre de la cuenta activa y mantiene el transporte", async () => {
  const datos = {
    usuario: {
      ...local,
      email: "cliente@example.test",
      apellidos: null,
      estado: "activo" as const,
    },
    tokenAcceso: "acceso",
    tokenRefresco: "nuevo",
  }
  jest.mocked(refrescarSesion).mockResolvedValue(datos)
  let sesion: ReturnType<typeof useSesion> | undefined
  function NombreDeCuenta() {
    const actual = useSesion()
    sesion = actual
    return (
      <Text>
        {actual.estado.fase === "dentro"
          ? [actual.estado.usuario.nombre, actual.estado.usuario.apellidos]
              .filter(Boolean)
              .join(" ")
          : actual.estado.fase}
      </Text>
    )
  }
  await render(
    <ProveedorDeSesion>
      <NombreDeCuenta />
    </ProveedorDeSesion>,
  )
  await screen.findByText("Cliente")
  const transporte = sesion!.pedir
  const renombrar = sesion!.actualizarNombre
  await act(async () => renombrar({ id: "otro", nombre: "No corresponde", apellidos: null }))
  expect(screen.getByText("Cliente")).toBeOnTheScreen()
  await act(async () => renombrar({ id: local.id, nombre: "Andrea", apellidos: "Marín" }))
  expect(screen.getByText("Andrea Marín")).toBeOnTheScreen()
  expect(sesion!.pedir).toBe(transporte)
  expect(sesion!.estado).toMatchObject({
    usuario: { rol: local.rol, email: datos.usuario.email, nombre: "Andrea" },
    tokenAcceso: datos.tokenAcceso,
  })
  expect(guardarTokenRefresco).toHaveBeenCalledTimes(1)
  await act(async () => sesion!.salir())
  await screen.findByText("fuera")
  jest
    .mocked(iniciarSesion)
    .mockResolvedValue({ ...datos, usuario: { ...datos.usuario, nombre: "Nuevo acceso" } })
  await act(async () =>
    sesion!.entrar({ email: datos.usuario.email, contrasena: "clave de prueba" }),
  )
  await act(async () => renombrar({ id: local.id, nombre: "Respuesta anterior", apellidos: null }))
  expect(screen.getByText("Nuevo acceso")).toBeOnTheScreen()
})
