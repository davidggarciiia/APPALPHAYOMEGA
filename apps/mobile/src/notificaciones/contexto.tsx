import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { usePathname, useRouter } from "expo-router"
import { AppState, StyleSheet, Text } from "react-native"
import type { ListadoAvisosReserva, ListadoAvisosSeguimiento } from "@alpha-omega/shared"
import { Actualizar } from "../componentes/actualizar"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { useEntrenamiento } from "../entrenamiento/use-entrenamiento"
import { ErrorDePermiso, ErrorDeSesion, ErrorDelServidor } from "../lib/http"
import { useValoraciones } from "../seguimiento/use-valoraciones"
import { useSesion } from "../sesion"
import { radio, crearEstilos, useTema } from "../tema"
import { marcarLeidas } from "./lecturas"
import {
  contadorEntrenador,
  cargarNotificaciones,
  contadoresEntrenamiento,
  ResumenInterrumpido,
  type BuzonCliente,
} from "./cargar"

/** Una carga reciente sirve: volver a la bandeja o a primer plano no repite la cartera entera. */
const VIGENCIA_MS = 20_000

type Buzon = {
  clientes: BuzonCliente[] | null
  sinLeer: number
  accesoRevocado: (causa: unknown) => boolean
  actualizarReservas: (clienteId: string, listado: ListadoAvisosReserva) => void
  cargando: boolean
  error: string
  recargar: () => void
  /** Marca todas las pendientes, incluidas las páginas anteriores. */
  marcarTodoLeido: () => Promise<void>
  marcando: boolean
  errorMarcar: string
  confirmarEntrenamiento: (clienteId: string, novedadId: string) => void
  confirmarSeguimiento: (clienteId: string, listado: ListadoAvisosSeguimiento) => void
}
const Contexto = createContext<Buzon | null>(null)

/** Lo que queda sin leer entre todos los clientes cargados, sin contar las revisiones antiguas. */
export function totalSinLeer(clientes: BuzonCliente[] | null): number {
  return (
    clientes?.reduce(
      (total, cliente) =>
        total +
        contadoresEntrenamiento(cliente.entrenamiento).sinLeer +
        cliente.seguimiento.sinLeer +
        (cliente.reservas?.sinLeer ?? 0),
      0,
    ) ?? 0
  )
}
export const useNotificaciones = (): Buzon | null => useContext(Contexto)

export function ProveedorNotificaciones({ children }: { children: ReactNode }): React.JSX.Element {
  const { estado, pedir } = useSesion()
  const api = useEntrenamiento()
  const seguimiento = useValoraciones()
  const ruta = usePathname()
  const usuario = estado.fase === "dentro" ? estado.usuario : null
  const [soloContador, setSoloContador] = useState<number | null>(null)
  const [clientes, setClientes] = useState<BuzonCliente[] | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [intento, setIntento] = useState(0)
  const [marcando, setMarcando] = useState(false)
  const [errorMarcar, setErrorMarcar] = useState("")
  const ultimoToque = useRef(-Infinity)
  const lecturaActual = useRef<AbortController | null>(null)
  useEffect(() => () => lecturaActual.current?.abort(), [usuario?.id, usuario?.rol])
  const ultimaCarga = useRef(0)
  const enCurso = useRef<"contador" | "bandeja" | null>(null)
  const consulta = useRef(0)
  const cargaActual = useRef<AbortController | null>(null)
  const anterior = useRef(ruta)
  const recargar = useCallback(() => setIntento((n) => n + 1), [])
  /** Para los avisos automáticos (volver a la bandeja, a primer plano): no repite una carga reciente ni una en curso. */
  const recargarSiHaceFalta = useCallback(() => {
    if (enCurso.current || Date.now() - ultimaCarga.current < VIGENCIA_MS) return
    recargar()
  }, [recargar])
  // El proveedor se remonta por id y rol. Una edición puramente visual
  // del perfil no invalida toda la bandeja ni reinicia una lectura activa.
  const actual = useEffectEvent(() => ({ cuenta: usuario, hayDatos: clientes !== null }))
  useEffect(() => {
    const { cuenta, hayDatos } = actual()
    if (!cuenta) return
    const propia = ++consulta.current
    const controlador = new AbortController()
    cargaActual.current = controlador
    setCargando(true)
    const ligera = cuenta.rol === "entrenador" && anterior.current !== "/notificaciones"
    enCurso.current = ligera ? "contador" : "bandeja"
    const cargar = async () => {
      if (ligera) {
        const contador = await contadorEntrenador(pedir, controlador.signal)
        if (contador !== null) return { contador, buzones: null }
      }
      const buzones = await cargarNotificaciones(
        cuenta,
        pedir,
        api,
        seguimiento,
        controlador.signal,
      )
      return { contador: null, buzones }
    }
    void cargar()
      .then(({ contador, buzones }) => {
        if (propia !== consulta.current) return
        ultimaCarga.current = Date.now()
        setSoloContador(contador)
        setClientes(buzones)
        setError("")
      })
      .catch((causa: unknown) => {
        if (propia !== consulta.current) return
        ultimaCarga.current = 0
        if (hayDatos && causa instanceof ResumenInterrumpido) {
          setError("Sin actualizar. Se muestran los últimos avisos disponibles.")
          return
        }
        setSoloContador(null)
        setClientes(null)
        setError(
          causa instanceof ErrorDePermiso || causa instanceof ErrorDeSesion
            ? "Ya no tienes permiso para consultar estos avisos."
            : "No se pudieron cargar las notificaciones.",
        )
      })
      .finally(() => {
        if (propia === consulta.current) {
          enCurso.current = null
          setCargando(false)
        }
      })
    return () => {
      consulta.current += 1
      enCurso.current = null
      controlador.abort()
    }
  }, [usuario?.id, usuario?.rol, pedir, api, seguimiento, intento])
  useEffect(() => {
    if (ruta === "/notificaciones" && anterior.current !== ruta) {
      // La campana no sustituye al detalle, aunque la consulta sea reciente o esté en curso.
      if (usuario?.rol === "entrenador" && (clientes === null || enCurso.current === "contador"))
        recargar()
      else recargarSiHaceFalta()
    }
    if (
      anterior.current === "/notificaciones" &&
      ruta !== anterior.current &&
      usuario?.rol === "entrenador" &&
      enCurso.current === "bandeja"
    ) {
      consulta.current += 1
      cargaActual.current?.abort()
      enCurso.current = null
      ultimaCarga.current = 0
      setCargando(false)
    }
    anterior.current = ruta
  }, [ruta, usuario, clientes, recargar, recargarSiHaceFalta])
  useEffect(() => {
    let previa = AppState.currentState
    const escucha = AppState.addEventListener("change", (actual) => {
      if (actual === "active" && previa !== "active") recargarSiHaceFalta()
      previa = actual
    })
    return () => escucha.remove()
  }, [recargarSiHaceFalta])
  const cancelarCarga = useCallback((): void => {
    consulta.current += 1
    cargaActual.current?.abort()
    enCurso.current = null
    setCargando(false)
  }, [])
  const accesoRevocado = useCallback(
    (causa: unknown): boolean => {
      if (!(causa instanceof ErrorDePermiso || causa instanceof ErrorDeSesion)) return false
      cancelarCarga()
      lecturaActual.current?.abort()
      ultimaCarga.current = 0
      setSoloContador(null)
      setClientes(null)
      setMarcando(false)
      setErrorMarcar("")
      setError("Ya no tienes permiso para consultar estos avisos.")
      return true
    },
    [cancelarCarga],
  )
  const actualizarReservas = (clienteId: string, listado: ListadoAvisosReserva): void => {
    if (usuario?.rol !== "cliente" || clienteId !== usuario.id) return
    cancelarCarga()
    setClientes(
      (actual) =>
        actual?.map((cliente) =>
          cliente.id === clienteId ? { ...cliente, reservas: listado } : cliente,
        ) ?? null,
    )
  }
  const confirmarEntrenamiento = (clienteId: string, novedadId: string): void => {
    cancelarCarga()
    setClientes(
      (actual) =>
        actual?.map((cliente) => {
          if (
            cliente.id !== clienteId ||
            cliente.entrenamiento.novedades.some((n) => n.id === novedadId && n.leidaEn)
          )
            return cliente
          return {
            ...cliente,
            entrenamiento: {
              ...cliente.entrenamiento,
              sinLeer: Math.max(0, cliente.entrenamiento.sinLeer - 1),
              novedades: cliente.entrenamiento.novedades.map((n) =>
                n.id === novedadId ? { ...n, leidaEn: new Date().toISOString() } : n,
              ),
            },
          }
        }) ?? null,
    )
  }
  const confirmarSeguimiento = (clienteId: string, listado: ListadoAvisosSeguimiento): void => {
    cancelarCarga()
    setClientes(
      (actual) =>
        actual?.map((cliente) =>
          cliente.id === clienteId
            ? {
                ...cliente,
                seguimiento:
                  cliente.seguimiento.total === undefined
                    ? listado
                    : { ...listado, total: listado.avisos.length },
              }
            : cliente,
        ) ?? null,
    )
  }
  const marcarTodoLeido = async (): Promise<void> => {
    if (
      error ||
      lecturaActual.current ||
      Date.now() - ultimoToque.current < 350 ||
      !clientes ||
      cargando ||
      clientes.some((c) => c.reservas === null)
    )
      return
    ultimoToque.current = Date.now()
    const lectura = new AbortController()
    lecturaActual.current = lectura
    setMarcando(true)
    setErrorMarcar("")
    try {
      await marcarLeidas(clientes, pedir, api, seguimiento, lectura.signal)
    } catch (causa) {
      if (!lectura.signal.aborted && !accesoRevocado(causa))
        setErrorMarcar(
          causa instanceof ErrorDelServidor && causa.codigo === 409
            ? "La bandeja ha cambiado. Revisa los avisos antes de volver a marcarlos."
            : "No se han podido marcar todas como leídas. Inténtalo de nuevo.",
        )
    } finally {
      lecturaActual.current = null
      if (!lectura.signal.aborted) {
        setMarcando(false)
        recargar()
      }
    }
  }
  return (
    <Contexto.Provider
      value={{
        clientes,
        sinLeer: soloContador ?? totalSinLeer(clientes),
        actualizarReservas,
        accesoRevocado,
        cargando,
        error,
        recargar,
        marcarTodoLeido,
        marcando,
        errorMarcar,
        confirmarEntrenamiento,
        confirmarSeguimiento,
      }}
    >
      {children}
    </Contexto.Provider>
  )
}

export function ActualizarAvisos(): React.JSX.Element | null {
  const buzon = useNotificaciones()
  if (!buzon) return null
  return (
    <Actualizar
      etiqueta="Actualizar notificaciones"
      ocupado={buzon.cargando || buzon.marcando}
      actualizar={buzon.recargar}
    />
  )
}

export function BotonNotificaciones({ abrir }: { abrir?: () => void }): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const buzon = useNotificaciones()
  const router = useRouter()
  if (!buzon) return null
  const sinLeer = buzon.sinLeer
  return (
    <Pulsable
      style={s.boton}
      accessibilityLabel={`Notificaciones${sinLeer > 0 ? `, ${sinLeer} sin leer` : ""}`}
      accessibilityHint={buzon.error || "Abrir notificaciones"}
      onPress={abrir ?? (() => router.push("/notificaciones"))}
    >
      <Icono nombre="notificaciones" color={tema.texto} />
      {sinLeer > 0 && (
        <Text testID="contador-notificaciones" style={s.numero} aria-hidden>
          {sinLeer > 99 ? "99+" : sinLeer}
        </Text>
      )}
    </Pulsable>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    boton: {
      minWidth: 44,
      minHeight: 44,
      borderRadius: radio.campo,
      alignItems: "center",
      justifyContent: "center",
    },
    numero: {
      position: "absolute",
      right: 0,
      top: 0,
      color: tema.sobreAcento,
      backgroundColor: tema.boton,
      borderRadius: radio.pastilla,
      paddingHorizontal: 4,
      fontFamily: tema.fuenteSemi,
      fontSize: 11,
      lineHeight: 18,
      minWidth: 18,
      textAlign: "center",
      fontVariant: ["tabular-nums"],
    },
  }),
)
