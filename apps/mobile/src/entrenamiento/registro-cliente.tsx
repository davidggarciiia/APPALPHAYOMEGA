import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { useFocusEffect } from "expo-router"
import { NavigationContext, usePreventRemove } from "expo-router/react-navigation"
import { randomUUID } from "expo-crypto"
import {
  AccessibilityInfo,
  AppState,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native"
import { ZodError } from "zod"
import type {
  Anterior,
  EjercicioPrescrito,
  ResultadoEntrenamiento,
  SesionCliente,
} from "@alpha-omega/shared"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { repetirEspaciando } from "../lib/repetir-espaciando"
import type { ApiEntrenamiento } from "./api"
import { almacenDispositivo } from "./almacen-dispositivo"
import { ErrorDeCopiaLocal } from "./almacen-local"
import { RegistroControl, type VistaSesion } from "./registro-control"
import {
  mejoraPersonal,
  registroParaEnviar,
  type EdicionRegistro,
  type PrescripcionConDistancia,
} from "./registro-modelo"
import {
  ajusteDeSerie,
  TablaSeries,
  type DeshacerSerie,
  type FocoSerie,
  type RecordPersonal,
} from "./tabla-series"
import { ConfirmacionSesion, PrescripcionVisible } from "./resultado"
import { VerTecnica } from "./ver-tecnica"
import { Dialogo, Enlace } from "./sesion/controles"
import {
  detalleDeCircuito,
  ejercicioParaRirFinal,
  porSecciones,
  proximaVez,
  type ContextoDeProgreso,
  segundosDeDescanso,
  tituloDeSeccion,
} from "./sesion/modelo"
import { usePantallaEncendida } from "./sesion/pantalla-encendida"
import { fechaLegible } from "./fechas"
import { RegistrarMolestiaPantalla, type LugarDeMolestia } from "./sesion/molestia"
import { EmpujeDeFranja, useEmpujeDeFranja } from "./sesion/franja"
import { CabeceraSesion, Descanso, DescansoLibre } from "./sesion/partes"
import { useAhora } from "./sesion/use-ahora"
import { ConexionRegistro } from "./sesion/conexion-registro"
import {
  ajustarDescanso,
  duracionDeSesion,
  elegirDescanso,
  empezarDescanso,
  iniciarTramo,
  MAXIMO_DESCANSO_LIBRE,
  segundosRestantes,
  SIN_DESCANSO,
} from "./sesion/tiempo"
import { RespuestasDelEntrenador } from "./sesion/respuestas"
import { useAccesoAFiguras } from "../catalogo-ejercicios/figura-ejercicio"
import { useCatalogo } from "../catalogo-ejercicios/use-catalogo"
import { AvisoDeError, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { crearEstilos, useTema } from "../tema"
import { SafeAreaView } from "react-native-safe-area-context"
import { Aviso } from "../componentes/aviso"
import { AvisoDeshacer } from "../componentes/aviso-deshacer"
import { BarraAjuste, type BorradorManual } from "../componentes/barra-ajuste"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Cascada } from "../componentes/entradas"
import { useMovimientoReducido } from "../componentes/movimiento"
import { textoDeAjustes } from "./plan/ajustes-fase"
import { pesosPorSerie, serieGuiada, serieParaReanudar } from "./sesion/guia-series"
import { CheckIn } from "./sesion/check-in"
import { modoDeRir } from "./sesion/campos-serie"
import { PreguntaRir } from "./sesion/pregunta-rir"
import { RegistroGuiado } from "./sesion/registro-guiado"
import { TablaDelBloque } from "./tabla-del-bloque"
import { Pulsable } from "../componentes/pulsable"
import { Icono } from "../componentes/iconos"
import {
  leerApoyo,
  leerHistorial,
  propuestasDeHoy,
  SIN_APOYO,
  SIN_HISTORIAL,
  type PropuestaDeRegistro,
} from "./apoyo-registro"
import { ejerciciosUnicos, type Historial } from "./historial-ejercicio"

type Serie = EdicionRegistro["series"][number]
type Fase = "sesion" | "molestia" | "checkin"

function ResumenDeProgreso({
  resultado,
  progreso,
}: {
  resultado: ResultadoEntrenamiento
  progreso: ContextoDeProgreso
}): React.JSX.Element | null {
  const e = useEstilos()
  const proximas = proximaVez(resultado.prescripcion, resultado, new Set(), {
    ...progreso,
    checkin: resultado.checkin,
  })
  if (!proximas.length) return null
  return (
    <View style={e.tituloBloque}>
      <Text accessibilityRole="header" style={e.nombreBloque}>
        La próxima vez
      </Text>
      {proximas.map((p) => (
        <Text style={e.texto} key={p.ejercicioId}>
          {p.nombre} · {p.texto}
        </Text>
      ))}
    </View>
  )
}

const ESPERA_HISTORIAL_MS = 1500

/** Volver del segundo plano o recibir otra revisión no abre otra sesión. */
function useHistorial(
  api: ApiEntrenamiento,
  cuenta: string,
  id: string,
  abierta: boolean,
  enviada: boolean,
): Historial | undefined {
  const [historial, guardar] = useState<{ cuenta: string; id: string; datos: Historial }>()
  const peticion = useRef<AbortController | null>(null)
  useEffect(() => {
    return () => {
      peticion.current?.abort()
      peticion.current = null
    }
  }, [cuenta, id, enviada])
  useEffect(() => {
    if (!abierta || peticion.current) return
    const control = new AbortController()
    peticion.current = control
    void leerHistorial(api, cuenta, id, control.signal)
      .catch(() => SIN_HISTORIAL)
      .then((datos) => {
        if (!control.signal.aborted) guardar({ cuenta, id, datos })
      })
  }, [api, cuenta, id, abierta])
  // Solo mientras está pendiente se espera para mostrar la propuesta general.
  return historial?.cuenta === cuenta && historial.id === id ? historial.datos : undefined
}

type Referencia = { anterior?: Anterior; propuesta?: PropuestaDeRegistro }

/** Una lectura tardía puede servir al ejercicio siguiente sin mover el que ya se ve. */
function useReferencias(
  clave: string | null,
  sesion: SesionCliente | undefined,
  apoyo: typeof SIN_APOYO | undefined,
  esperandoHistorial: boolean,
  progreso: ContextoDeProgreso,
  visibles: readonly EjercicioPrescrito[],
  registros: ReadonlyMap<string, Serie>,
  foco?: string,
): ReadonlyMap<string, Referencia> {
  const { historial, checkin } = progreso
  const turno = [clave, checkin?.sensacion, checkin?.molestia].join("/")
  const [fijas, fijar] = useState<{ turno: string; datos: Map<string, Referencia> }>()
  const referencias = useMemo(() => {
    const datos = new Map<string, Referencia>()
    if (!sesion || !clave) return datos
    const propuestas = esperandoHistorial
      ? undefined
      : propuestasDeHoy(sesion, apoyo ?? SIN_APOYO, historial, checkin)
    for (const { id } of sesion.prescripcion.ejercicios)
      datos.set(id, { anterior: apoyo?.anteriores.get(id), propuesta: propuestas?.get(id) })
    return datos
  }, [clave, sesion, apoyo, esperandoHistorial, historial, checkin])
  const actuales = fijas?.turno === turno ? fijas.datos : undefined
  useLayoutEffect(() => {
    if (!clave || !sesion || actuales?.size === referencias.size) return
    const nuevas = new Map(actuales)
    const enPantalla = new Set(visibles.map((e) => e.id))
    for (const ejercicio of sesion.prescripcion.ejercicios) {
      if (nuevas.has(ejercicio.id)) continue
      const referencia = referencias.get(ejercicio.id)!
      const iniciado =
        ejercicio.id === foco ||
        ejercicio.series.some((s) => {
          const real = registros.get(s.id)
          return real && (real.hecha || real.omitida || real.peso || real.valor || real.rir != null)
        })
      if (iniciado || (enPantalla.has(ejercicio.id) && apoyo && !esperandoHistorial))
        nuevas.set(ejercicio.id, referencia)
    }
    if (nuevas.size !== (actuales?.size ?? 0)) fijar({ turno, datos: nuevas })
  }, [
    clave,
    sesion,
    actuales,
    referencias,
    visibles,
    registros,
    foco,
    apoyo,
    esperandoHistorial,
    turno,
  ])
  return actuales ? new Map([...referencias, ...actuales]) : referencias
}

/** «Lunes, 21 nov»: la fecha de la sesión para el resumen final. */
function fechaDeSesion(fecha: string): string {
  const texto = fechaLegible(fecha)
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

const MENSAJES_DE_COPIA_LOCAL = {
  leer: "No se pudo leer la copia guardada en este dispositivo. La copia se conserva; reintenta para recuperarla.",
  guardar: "No se pudo guardar la sesión en este dispositivo. Reintenta antes de salir.",
} as const

function GuardarAntesDeNavegar({
  guardar,
  fallar,
  solicitar,
}: {
  guardar: () => Promise<void>
  fallar: (error: unknown) => void
  solicitar: (seguir: () => void) => void
}): null {
  const navigation = useContext(NavigationContext)!
  const ocupada = useRef(false)
  const [salida, setSalida] = useState<(() => void) | null>(null)
  usePreventRemove(salida === null, ({ data }) => {
    if (ocupada.current) return
    solicitar(() => {
      ocupada.current = true
      void guardar()
        .then(() => setSalida(() => () => navigation.dispatchSync(data.action)))
        .catch(fallar)
        .finally(() => {
          ocupada.current = false
        })
    })
  })
  useEffect(() => {
    if (!salida) return
    // dispatchSync procesa la salida antes de rearmar la guarda del SDK 58.
    salida()
    setSalida(null)
  }, [salida])
  return null
}

function PausaDeNavegacion(props: {
  guardar: () => Promise<void>
  fallar: (error: unknown) => void
  solicitar: (seguir: () => void) => void
}): React.JSX.Element | null {
  return useContext(NavigationContext) ? <GuardarAntesDeNavegar {...props} /> : null
}

/** Lo que se cuenta en enteros; los metros solo se nombran si la sesión los pauta. */
function magnitudes(prescripcion: PrescripcionConDistancia | undefined): string {
  const metros = prescripcion?.ejercicios.some((e) =>
    e.series.some((s) => s.tipoMedicion === "distancia"),
  )
  return metros ? "repeticiones, segundos y metros" : "repeticiones y segundos"
}

function RelojDeSesion({
  edicion,
  children,
}: {
  edicion: EdicionRegistro
  children: (duracion: ReturnType<typeof duracionDeSesion>) => React.JSX.Element
}): React.JSX.Element {
  const ahora = useAhora(
    Boolean(
      edicion.tramoActivoDesde || (edicion.inicio && edicion.tiempoActivoSegundos === undefined),
    ),
  )
  return children(duracionDeSesion(edicion, ahora))
}

function DescansoVivo({
  hasta,
  total,
  saltar,
  ajustar,
  animar,
}: {
  hasta: string
  total: number | null | undefined
  saltar: () => void
  ajustar: (segundos: -15 | 15) => void
  animar: boolean
}): React.JSX.Element | null {
  const ahora = useAhora(true, hasta)
  const restante = segundosRestantes(hasta, ahora)
  return (
    <Descanso
      restante={restante}
      total={total ?? restante}
      saltar={saltar}
      ajustar={ajustar}
      animar={animar}
    />
  )
}

function DescansoLibreVivo({
  desde,
  elegir,
  cerrar,
}: {
  desde: string
  elegir: (segundos: number) => void
  cerrar: () => void
}): React.JSX.Element {
  const inicio = Date.parse(desde)
  const ahora = useAhora(true, new Date(inicio + MAXIMO_DESCANSO_LIBRE * 1000).toISOString())
  return (
    <DescansoLibre
      transcurrido={Math.max(0, Math.floor((ahora - inicio) / 1000))}
      elegir={elegir}
      cerrar={cerrar}
    />
  )
}

type FocoDeSesion = FocoSerie & { ejercicioId: string; original?: string }
type BorradorDeSesion = BorradorManual & { foco: FocoDeSesion }

function EstadoGuardado({ control }: { control: RegistroControl }): React.JSX.Element {
  const e = useEstilos()
  const estado = useSyncExternalStore(
    control.suscribirGuardado,
    control.estadoGuardado,
    control.estadoGuardado,
  )
  return (
    <Text
      testID="estado-guardado"
      accessibilityLiveRegion={control.errorLocal ? "polite" : "none"}
      style={e.estadoOculto}
    >
      {estado}
    </Text>
  )
}

export function RegistroCliente({
  cuenta,
  id,
  api,
  salir,
  listo,
  vistaInicial = "tabla",
}: {
  vistaInicial?: "guiada" | "tabla"
  cuenta: string
  id: string
  api: ApiEntrenamiento
  /** Volver a la semana. El borrador ya está guardado en el dispositivo. */
  salir?: () => void
  listo?: () => void
}): React.JSX.Element {
  const e = useEstilos()
  const { tema } = useTema()
  const conGuia = vistaInicial === "guiada"
  const { height } = useWindowDimensions()
  const [control, setControl] = useState<RegistroControl | null>(null)
  const [vistaTabla, setVistaTabla] = useState<{
    ejercicioId: string
    serieId?: string
  } | null>(null)
  const [aislado, setAislado] = useState<string | null>(null)
  const [bloque, setBloque] = useState<number | null>(null)
  const lista = useRef<FlatList<EjercicioPrescrito>>(null)
  const interaccionBloques = useRef(false)
  const [, repintar] = useState(0)
  const [error, setError] = useState("")
  // Al marcar «Hecha» sin lo necesario el motivo sale junto a las series: el aviso
  // general queda al pie de la pantalla, normalmente fuera de la vista.
  const [errorSerie, setErrorSerie] = useState<{
    ejercicioId: string
    mensaje: string
    intento: number
  } | null>(null)
  const [intento, setIntento] = useState(0)
  const [enfocada, setEnfocada] = useState(false)
  // Solo se celebra el envío hecho en esta pantalla, no una sesión que ya estaba enviada.
  const [enviadaAqui, setEnviadaAqui] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  // Pasado un momento se ofrece salir: con mala cobertura no se espera mirando «Enviando».
  const [envioLento, setEnvioLento] = useState(false)
  useEffect(() => {
    if (!ocupado || !enviadaAqui) return
    const plazo = setTimeout(() => setEnvioLento(true), 600)
    return () => {
      clearTimeout(plazo)
      setEnvioLento(false)
    }
  }, [ocupado, enviadaAqui])
  const [fase, setFase] = useState<Fase>("sesion")
  const [dialogo, setDialogo] = useState<"terminar" | null>(null)
  const [salidaPendiente, setSalidaPendiente] = useState<(() => void) | null>(null)
  const [tecnica, setTecnica] = useState<EjercicioPrescrito | null>(null)
  const [apoyo, setApoyo] = useState<{
    clave: string
    datos: typeof SIN_APOYO
    limite: number
  } | null>(null)
  const [plazoCumplido, cumplirPlazo] = useState<string>()
  // Al aceptar un conjunto se pueden recuperar los kilos escritos antes del toque.
  const [elecciones, setElecciones] = useState(
    new Map<string, { descartada: boolean; propios: Map<string, string> }>(),
  )
  const [recordPersonal, setRecordPersonal] = useState<RecordPersonal | null>(null)
  const recordsCelebrados = useRef(new Set<string>())
  useEffect(() => {
    recordsCelebrados.current.clear()
    setElecciones(new Map())
    setRecordPersonal(null)
    setEnviadaAqui(false)
  }, [cuenta, id])
  useEffect(() => {
    if (!recordPersonal) return
    const plazo = setTimeout(() => setRecordPersonal(null), 4000)
    return () => clearTimeout(plazo)
  }, [recordPersonal])
  const [nota, setNota] = useState(false)
  const [ajusteValido, setAjusteValido] = useState(true)
  const [borradoresManuales, setBorradoresManuales] = useState<Record<string, BorradorDeSesion>>({})
  useEffect(() => setBorradoresManuales({}), [cuenta, id])
  const [lugarMolestia, setLugarMolestia] = useState<LugarDeMolestia>({
    ejercicioPrescritoId: null,
    ejercicio: null,
    serie: null,
  })
  const [foco, setFoco] = useState<FocoDeSesion | null>(null)
  const [deshacer, setDeshacer] = useState<
    (DeshacerSerie & { id: number; iniciadoEn: number }) | null
  >(null)
  // La guía se vuelve a montar al cambiar de ejercicio. El bloqueo sigue en la sesión.
  const ultimaPulsacion = useRef(-Infinity)
  const avisoId = useRef(0)
  const intentoSerie = useRef(0)
  const reducido = useMovimientoReducido()
  const franja = useEmpujeDeFranja()
  const [pausaMovimiento, setPausaMovimiento] = useState(false)
  const [mostrarDeshacer, setMostrarDeshacer] = useState(true)
  const turnosMovimiento = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => turnosMovimiento.current.forEach(clearTimeout), [])
  useEffect(() => {
    if (!reducido) return
    turnosMovimiento.current.forEach(clearTimeout)
    setPausaMovimiento(false)
    setMostrarDeshacer(true)
  }, [reducido])
  const antesDeSalir = useRef<((salir: () => void) => void) | null>(null)
  const salidaEnCurso = useRef(false)
  const registrarSalida = useCallback((preparar: ((salir: () => void) => void) | null) => {
    antesDeSalir.current = preparar
  }, [])
  const catalogo = useCatalogo()
  const acceso = useAccesoAFiguras()
  const disponible = control?.documento?.sesion
  const claveDeApoyo =
    disponible &&
    disponible.agenda.id === id &&
    disponible.agenda.clienteId === cuenta &&
    !disponible.enviadoEn
      ? [cuenta, id, disponible.agenda.fechaActual, disponible.revisionPrescripcion].join("/")
      : null
  const [pideRir, setPideRir] = useState<string | null>()
  const referenciasDeApoyo = apoyo?.clave === claveDeApoyo ? apoyo.datos : undefined
  const { anteriores, zonas } = referenciasDeApoyo ?? SIN_APOYO
  const historial = useHistorial(api, cuenta, id, claveDeApoyo !== null, !!disponible?.enviadoEn)
  const esperandoHistorial = historial === undefined && plazoCumplido !== claveDeApoyo
  useEffect(() => {
    if (!enfocada || !esperandoHistorial || apoyo?.clave !== claveDeApoyo) return
    const plazo = setTimeout(
      () => cumplirPlazo(apoyo.clave),
      Math.max(0, apoyo.limite - Date.now()),
    )
    return () => clearTimeout(plazo)
  }, [enfocada, esperandoHistorial, apoyo, claveDeApoyo])
  useEffect(() => {
    const sesion = control?.documento?.sesion
    if (!claveDeApoyo || !sesion) return
    const peticion = new AbortController()
    void leerApoyo(api, sesion, peticion.signal)
      .then((datos) => {
        if (!peticion.signal.aborted)
          setApoyo({ clave: claveDeApoyo, datos, limite: Date.now() + ESPERA_HISTORIAL_MS })
      })
      .catch(() => undefined)
    return () => peticion.abort()
  }, [api, control, claveDeApoyo])

  useFocusEffect(
    useCallback(() => {
      let vigente = true,
        comprobando = false,
        recuperando = true
      interaccionBloques.current = false
      setEnfocada(true)
      let sesionDeRecords: SesionCliente | undefined
      let sesionDeBloque: SesionCliente | undefined
      const c = new RegistroControl(cuenta, id, api, almacenDispositivo, randomUUID, () => {
        if (!vigente) return
        if (
          recuperando &&
          c.documento &&
          !interaccionBloques.current &&
          sesionDeBloque !== c.documento.sesion
        ) {
          const local = c.documento
          const grupos = porSecciones(local.sesion.prescripcion)
          const cerradas = new Set(
            local.edicion.series.filter((s) => s.hecha || s.omitida).map((s) => s.serieId),
          )
          const pendiente = grupos.findIndex((grupo) =>
            grupo.ejercicios.some((ejercicio) => ejercicio.series.some((s) => !cerradas.has(s.id))),
          )
          sesionDeBloque = local.sesion
          setBloque(pendiente < 0 ? Math.max(0, grupos.length - 1) : pendiente)
          const lista = grupos[pendiente < 0 ? grupos.length - 1 : pendiente]?.ejercicios
          // No saltes un bloque pendiente al recuperar el ejercicio elegido.
          const elegido =
            lista && (lista.length > 1 || conGuia)
              ? lista.find(
                  (e) =>
                    e.id === local.ejercicioElegidoId && e.series.some((s) => !cerradas.has(s.id)),
                )
              : undefined
          const primera =
            lista?.find((e) => e.series.some((s) => !cerradas.has(s.id))) ?? lista?.[0]
          const destino = elegido ?? (conGuia ? primera : undefined)
          setAislado(destino?.id ?? null)
          if (conGuia && destino) {
            const serieId = serieParaReanudar(destino, local.edicion.series)
            setVistaTabla(serieId ? { ejercicioId: destino.id, serieId } : null)
          }
        }
        if (recuperando && c.documento && sesionDeRecords !== c.documento.sesion) {
          // Recuperar cambia la sesión; editar conserva su identidad, incluso con disco lento.
          for (const serie of c.documento.edicion.series)
            if (serie.hecha) recordsCelebrados.current.add(serie.serieId)
          sesionDeRecords = c.documento.sesion
        }
        repintar((n) => n + 1)
      })
      setControl(c)
      setBloque(null)
      setVistaTabla(null)
      setError("")
      void c
        .abrir()
        .then(async () => {
          recuperando = false
          if (!vigente) return
          const local = c.documento
          for (const serie of local?.edicion.series ?? [])
            if (serie.hecha) recordsCelebrados.current.add(serie.serieId)
          if (
            vigente &&
            local &&
            // Volver a entrar ya dice que se sigue; una pausa puesta a mano se respeta.
            (!local.edicion.inicio || (local.pausaAlSalir && !local.edicion.tramoActivoDesde)) &&
            !local.resultado &&
            !local.intencionEnvio &&
            !local.envioPendiente &&
            !c.conflicto
          )
            await c.editar(iniciarTramo(local.edicion, new Date().toISOString()), {
              pausaAlSalir: false,
            })
        })
        .catch((fallo: unknown) => {
          recuperando = false
          if (vigente)
            setError(
              fallo instanceof ErrorDeCopiaLocal
                ? MENSAJES_DE_COPIA_LOCAL[fallo.operacion]
                : "No se pudo abrir la sesión. Necesitas conexión para descargarla por primera vez; si ya la tenías, reintenta para recuperar su copia local.",
            )
        })
      const sondeo = new AbortController()
      const comprobar = async (): Promise<void> => {
        if (
          comprobando ||
          !c.documento ||
          (AppState.currentState !== null && AppState.currentState !== "active")
        )
          return
        comprobando = true
        try {
          if (c.documento.intencionEnvio || c.documento.envioPendiente) {
            await c.enviar()
            if (vigente) await c.actualizar(sondeo.signal)
          } else await c.comprobar(sondeo.signal)
        } catch {
          /* La copia local se conserva; el estado permite un reintento explícito. */
        } finally {
          comprobando = false
        }
      }
      const temporizador = repetirEspaciando(
        () => void comprobar(),
        5000,
        () => !!(c.documento?.intencionEnvio || c.documento?.envioPendiente),
      )
      const actividad = AppState.addEventListener("change", (s) => {
        if (s !== "active") return
        void comprobar()
        temporizador.reiniciar()
      })
      return () => {
        vigente = false
        sondeo.abort()
        setEnfocada(false)
        // Blur de navegación pausa el entrenamiento; bloquear el teléfono no produce blur.
        void c
          .pausar(new Date().toISOString(), true)
          .catch(() => undefined)
          .finally(() => c.cerrar())
        temporizador.parar()
        actividad.remove()
      }
    }, [cuenta, id, api, intento, conGuia]),
  )

  const guardarVista = useCallback(
    (vista: Partial<VistaSesion>): void => {
      void control
        ?.guardarVista(vista)
        .catch(() => setError("No se pudo guardar la vista de esta sesión. Reintenta el guardado."))
    },
    [control],
  )
  const activarEnTabla = useCallback(
    (ejercicio: EjercicioPrescrito, serieId?: string): void => {
      interaccionBloques.current = true
      setVistaTabla({ ejercicioId: ejercicio.id, serieId })
      if (ejercicio.id !== control?.documento?.ejercicioElegidoId)
        guardarVista({ ejercicioElegidoId: ejercicio.id })
    },
    [control, guardarVista],
  )
  const documento = control?.documento
  const envioEnCurso = Boolean(documento?.intencionEnvio || documento?.envioPendiente)
  useEffect(() => {
    if (envioEnCurso) setEnviadaAqui(true)
  }, [envioEnCurso])
  const enPausa =
    !!documento &&
    documento.edicion.tiempoActivoSegundos !== undefined &&
    !documento.edicion.tramoActivoDesde
  // Con la sesión abierta, sin pausa ni envío, el móvil no debe apagar la pantalla.
  usePantallaEncendida(enfocada && !!documento && !documento.resultado && !envioEnCurso && !enPausa)
  const seriesActuales = documento?.edicion.series
  const porId = useMemo(
    () => new Map(seriesActuales?.map((fila) => [fila.serieId, fila])),
    [seriesActuales],
  )
  const prescripcionActual = documento?.sesion.prescripcion
  const grupos = useMemo(
    () => (prescripcionActual ? porSecciones(prescripcionActual) : []),
    [prescripcionActual],
  )
  const indiceBloque = Math.min(bloque ?? 0, Math.max(0, grupos.length - 1))
  const grupo = grupos[indiceBloque]
  const ejercicios = grupo?.ejercicios ?? []
  const indiceAislado = aislado === null ? -1 : ejercicios.findIndex((e) => e.id === aislado)
  const individual = ejercicios[indiceAislado]
  const pauta = documento?.resultado?.prescripcion ?? prescripcionActual
  const porEjercicio = useMemo(() => {
    if (!pauta || !historial?.size) return SIN_HISTORIAL
    return new Map(
      ejerciciosUnicos(pauta.ejercicios).flatMap(({ ejercicioId }) => {
        const sesiones = historial.get(ejercicioId)
        return sesiones ? [[ejercicioId, sesiones] as const] : []
      }),
    )
  }, [historial, pauta])
  const progreso = {
    hoy: disponible?.agenda.fechaActual ?? "",
    historial: porEjercicio,
    checkin: documento?.edicion.checkin,
  }
  const referencias = useReferencias(
    claveDeApoyo,
    disponible,
    referenciasDeApoyo,
    esperandoHistorial,
    progreso,
    individual ? [individual] : ejercicios,
    porId,
    foco?.ejercicioId,
  )
  const accion = async (operacion: () => Promise<void>): Promise<void> => {
    setOcupado(true)
    setError("")
    try {
      await operacion()
    } catch (e) {
      setError(
        e instanceof ZodError
          ? `Revisa los valores: ${magnitudes(documento?.sesion.prescripcion)} deben ser enteros positivos; completa el peso requerido antes de marcar la serie.`
          : e instanceof ErrorDeCopiaLocal
            ? MENSAJES_DE_COPIA_LOCAL[e.operacion]
            : "No se pudo confirmar la operación. Tu copia local se conserva. Reintenta cuando tengas conexión.",
      )
    } finally {
      setOcupado(false)
    }
  }

  if (!documento || !control || (bloque === null && !error))
    return (
      <SafeAreaView edges={["bottom"]} style={e.pantalla}>
        <View style={e.contenido}>
          {error ? (
            <>
              <AvisoDeError mensaje={error} />
              <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
              {salir && <BotonSecundario texto="Volver" onPress={salir} />}
            </>
          ) : (
            <>
              {/* En el sitio que tendrá en la sesión: al abrirse no salta nada. */}
              {salir && (
                <Pulsable accessibilityLabel="Volver" onPress={salir} style={e.volverAlCargar}>
                  <Icono nombre="atras" color={tema.texto} tamano={23} />
                </Pulsable>
              )}
              <GrupoEsqueletos>
                {[0, 1].map((n) => (
                  <View key={n} style={e.esqueleto}>
                    <Esqueleto ancho="65%" alto={24} />
                    {[0, 1, 2, 3].map((fila) => (
                      <Esqueleto key={fila} alto={52} />
                    ))}
                  </View>
                ))}
              </GrupoEsqueletos>
            </>
          )}
        </View>
      </SafeAreaView>
    )
  if (documento.resultado)
    return (
      <SafeAreaView edges={["bottom"]} style={e.pantalla}>
        <ScrollView contentContainerStyle={e.contenido} keyboardShouldPersistTaps="handled">
          <ConfirmacionSesion
            estado="enviado"
            nombre={documento.resultado.prescripcion.nombre}
            fecha={fechaDeSesion(documento.sesion.agenda.fechaActual)}
            celebrar={enviadaAqui}
            hechas={documento.resultado.series.filter((s) => s.hecha).length}
            total={documento.resultado.prescripcion.ejercicios.reduce(
              (total, ejercicio) => total + ejercicio.series.length,
              0,
            )}
            duracion={documento.resultado.tiempoActivoSegundos ?? null}
            salir={listo ?? salir}
          />
          <Cascada orden={enviadaAqui ? 3 : Infinity}>
            <PrescripcionVisible
              prescripcion={documento.resultado.prescripcion}
              resultado={documento.resultado}
            />
            {enviadaAqui && (
              <ResumenDeProgreso resultado={documento.resultado} progreso={progreso} />
            )}
          </Cascada>
          <RespuestasDelEntrenador cuenta={cuenta} sesionId={id} api={api} />
          {documento.respaldo && (
            <View>
              <AvisoDeError mensaje="La sesión ya está enviada. Conservamos aquí otra copia no enviada; el resultado del entrenador ya está cerrado." />
              {(documento.respaldosLocales ?? []).map((copia, indice) => (
                <BotonSecundario
                  key={indice}
                  texto={`Ver otra copia ${indice + 1}${copia.edicion.notas ? `: ${copia.edicion.notas.slice(0, 40)}` : ""}`}
                  onPress={() => void accion(() => control.elegirCopiaLocal(indice))}
                />
              ))}
              {documento.respaldo.prescripcion.ejercicios.flatMap((ejercicio) =>
                ejercicio.series.map((prescrita, i) => {
                  const serie = documento.respaldo?.edicion.series.find(
                    (s) => s.serieId === prescrita.id,
                  )
                  const unidad = { repeticiones: "rep", tiempo: "s", distancia: "m" }[
                    prescrita.tipoMedicion
                  ]
                  return (
                    <Text key={prescrita.id} style={e.texto}>
                      {`Copia · ${ejercicio.nombre} · serie ${i + 1}: ${serie?.valor || "—"} ${unidad}${serie?.peso ? ` · ${serie.peso} kg` : ""}`}
                    </Text>
                  )
                }),
              )}
              <Text style={e.texto}>{documento.respaldo.edicion.notas}</Text>
              <BotonSecundario
                texto="Descartar esta copia no enviada"
                onPress={() => void accion(() => control.descartarCopia())}
              />
            </View>
          )}
          {error !== "" && <AvisoDeError mensaje={error} />}
        </ScrollView>
      </SafeAreaView>
    )

  const { prescripcion } = documento.sesion
  const invalidos = Object.values(borradoresManuales)
    .filter((b) => b.invalido)
    .map((b) => b.foco)
  const incompleto = invalidos[0]
  const hayBorradoresInvalidos = Boolean(incompleto)
  const pausaDeNavegacion = (
    <PausaDeNavegacion
      solicitar={(seguir) => {
        if (hayBorradoresInvalidos) setError("Corrige el valor incompleto antes de salir.")
        else if (antesDeSalir.current) antesDeSalir.current(seguir)
        else if (documento.intencionEnvio || documento.envioPendiente)
          setSalidaPendiente(() => seguir)
        else seguir()
      }}
      guardar={async () => {
        await control.pausar(new Date().toISOString(), true)
        await control.reintentarGuardado()
      }}
      fallar={(fallo) =>
        setError(
          fallo instanceof ErrorDeCopiaLocal
            ? MENSAJES_DE_COPIA_LOCAL[fallo.operacion]
            : "No se pudo guardar la sesión antes de salir. Reintenta.",
        )
      }
    />
  )
  const edicion = documento.edicion
  const pausado = edicion.tiempoActivoSegundos !== undefined && !edicion.tramoActivoDesde
  const bloqueadoPorEnvio =
    ocupado ||
    control.conflicto ||
    documento.intencionEnvio != null ||
    documento.envioPendiente !== null
  const bloqueado = bloqueadoPorEnvio || pausado
  const seriesBloqueadas = bloqueado || !ajusteValido
  // En pausa las series se ven apagadas y tocar una ofrece continuar, no queda muerta.
  const enPausaVisible = pausado && !bloqueadoPorEnvio
  const reanudar = (): void =>
    void accion(() =>
      control.editar(iniciarTramo(control.documento!.edicion, new Date().toISOString())),
    )
  const pausar = (): void => {
    Keyboard.dismiss()
    setFoco(null)
    setDeshacer(null)
    void accion(() => control.pausar(new Date().toISOString()))
  }
  const cambiar = (nueva: EdicionRegistro, vista: Partial<VistaSesion> = {}): void => {
    interaccionBloques.current = true
    setError("")
    // Una copia antigua sin inicio también arranca al anotar.
    const conInicio = nueva.inicio ? nueva : iniciarTramo(nueva, new Date().toISOString())
    void control
      .editar(conInicio, vista)
      .catch(() =>
        setError(
          "No se pudo guardar en este dispositivo. Mantén esta pantalla abierta y reintenta el guardado.",
        ),
      )
  }
  const serie = (serieId: string, cambio: Partial<Serie>): boolean => {
    setErrorSerie(null)
    const pendiente = invalidos.find((p) => p.serieId === serieId)
    if (pendiente && (cambio.hecha || cambio.omitida)) {
      setFoco(pendiente)
      return false
    }
    const actual = control.documento!.edicion
    const anterior = actual.series.find((s) => s.serieId === serieId)
    const ejercicio = prescripcion.ejercicios.find((e) => e.series.some((s) => s.id === serieId))
    const nueva = {
      ...actual,
      series: actual.series.map((s) => (s.serieId === serieId ? { ...s, ...cambio } : s)),
    }
    let nuevoDescanso: Partial<VistaSesion> | undefined
    let mejora: string | null = null
    if (cambio.hecha) {
      try {
        const registro = registroParaEnviar(prescripcion, nueva)
        const registrada = registro.series.find((s) => s.serieId === serieId)
        if (!anterior?.hecha && !recordsCelebrados.current.has(serieId) && ejercicio && registrada)
          mejora = mejoraPersonal(registrada, anteriores.get(ejercicio.id)?.valores)
      } catch {
        const prescrita = ejercicio?.series.find((s) => s.id === serieId)
        const sinPeso =
          (ejercicio?.seccion ?? "principal") === "principal" &&
          ejercicio?.tipoCarga !== "sinCarga" &&
          (ejercicio?.tipoCarga === "conCargaExterna" || prescrita?.pesoKg != null) &&
          !nueva.series.find((s) => s.serieId === serieId)?.peso.trim()
        if (ejercicio)
          setErrorSerie({
            ejercicioId: ejercicio.id,
            mensaje: sinPeso ? "Falta el peso" : "Revisa los valores de la serie",
            intento: ++intentoSerie.current,
          })
        return false
      }
      // Tras una serie hecha empieza el descanso que prescribió el entrenador.
      const segundos = segundosDeDescanso(ejercicio?.descanso)
      if (!anterior?.hecha) {
        const sinPauta =
          !ejercicio?.descanso?.trim() && (ejercicio?.seccion ?? "principal") === "principal"
        const quedan = nueva.series.some((s) => !s.hecha && !s.omitida)
        if (segundos !== null) nuevoDescanso = empezarDescanso(segundos, serieId, Date.now())
        else if (sinPauta && quedan)
          // Sin pauta se repite lo que eligió en esta sesión o se cuenta lo que lleva.
          nuevoDescanso = empezarDescanso(
            control.documento!.descansoElegido ?? null,
            serieId,
            Date.now(),
          )
        else if (control.documento!.descansoDesde) nuevoDescanso = SIN_DESCANSO
      }
    }
    // Deshacer una serie hecha cancela el descanso que esa misma serie arrancó.
    const sinDescanso =
      cambio.hecha === false &&
      anterior?.hecha === true &&
      control.documento!.descansoSerieId === serieId
    if (cambio.hecha !== undefined || cambio.omitida) {
      if (mejora) recordsCelebrados.current.add(serieId)
      setRecordPersonal(mejora ? { serieId, mejora } : null)
    }
    const retener = ejercicioParaRirFinal(prescripcion, nueva, serieId)
    if ((cambio.hecha && !anterior?.hecha) || cambio.omitida) {
      turnosMovimiento.current.forEach(clearTimeout)
      if (guiada || reducido) {
        // La guía no tiene la animación de la tabla. Los cinco segundos son para deshacer.
        setPausaMovimiento(false)
        setMostrarDeshacer(true)
      } else {
        // Fila, recorrido y aviso se relevan; el descanso cuenta sin interpolar entre tanto.
        const espera = cambio.hecha ? 1100 : 0
        setPausaMovimiento(true)
        setMostrarDeshacer(false)
        turnosMovimiento.current = [
          setTimeout(() => setMostrarDeshacer(true), espera),
          setTimeout(() => setPausaMovimiento(false), espera + 220),
        ]
      }
    }
    cambiar(nueva, {
      ...nuevoDescanso,
      ...(sinDescanso && SIN_DESCANSO),
      ...(retener && { ejercicioElegidoId: retener }),
    })
    if (cambio.hecha || cambio.omitida) {
      Keyboard.dismiss()
      setFoco(null)
    }
    // La serie ya está guardada: el RIR se pide después, con el descanso en marcha.
    if (
      cambio.hecha &&
      !anterior?.hecha &&
      ejercicio &&
      modoDeRir(ejercicio) === "cadaSerie" &&
      ejercicio.series.find((s) => s.id === serieId)?.tipoMedicion === "repeticiones" &&
      nueva.series.find((s) => s.serieId === serieId)?.rir == null
    )
      setPideRir(serieId)
    return true
  }
  if (fase === "checkin") {
    return (
      <SafeAreaView edges={["bottom"]} style={[e.pantalla, e.contenido]}>
        {pausaDeNavegacion}
        <CheckIn
          nombre={prescripcion.nombre}
          volver={() => setFase("sesion")}
          empezar={(checkin) => {
            setElecciones(new Map())
            cambiar({ ...control.documento!.edicion, checkin })
            setFase("sesion")
          }}
        />
      </SafeAreaView>
    )
  }
  if (fase === "molestia") {
    return (
      <SafeAreaView edges={["bottom"]} style={e.pantalla}>
        <ScrollView contentContainerStyle={e.contenido} keyboardShouldPersistTaps="handled">
          {pausaDeNavegacion}
          <RegistrarMolestiaPantalla
            registrarSalida={registrarSalida}
            lugar={lugarMolestia}
            reloj={null}
            uuid={randomUUID}
            avisar={async (datos) => {
              await api.avisarMolestia(id, datos)
            }}
            volver={() => setFase("sesion")}
          />
        </ScrollView>
      </SafeAreaView>
    )
  }

  const enviar = (): void => {
    Keyboard.dismiss()
    setFoco(null)
    setDialogo(null)
    setEnviadaAqui(true)
    void accion(async () => {
      await control.pausar(new Date().toISOString())
      await control.enviar()
    })
  }
  const hechas = edicion.series.filter((serie) => serie.hecha).length
  const pendientes = edicion.series.filter((s) => !s.hecha && !s.omitida).length
  const terminar = (): void => {
    if (!ajusteValido || hayBorradoresInvalidos) return
    if (!edicion.series.some((s) => s.hecha)) {
      setError("Marca al menos una serie")
      return
    }
    try {
      registroParaEnviar(prescripcion, edicion)
      setError("")
      if (pendientes > 0) setDialogo("terminar")
      else enviar()
    } catch {
      setError("Revisa los valores escritos antes de terminar.")
    }
  }
  const guardarYSalir = (destino: (() => void) | undefined): void => {
    if (hayBorradoresInvalidos) {
      setError("Corrige el valor incompleto antes de salir.")
      return
    }
    if (salidaEnCurso.current) return
    salidaEnCurso.current = true
    void accion(async () => {
      await control.pausar(new Date().toISOString(), true)
      await control.reintentarGuardado()
      destino?.()
    }).finally(() => {
      salidaEnCurso.current = false
    })
  }
  const salirGuardando = (): void => guardarYSalir(salir)
  const avisos = (
    <>
      {control.errorLocal && (
        <>
          <AvisoDeError mensaje="No se pudo guardar. Tus datos siguen en el móvil." />
          <BotonSecundario
            texto="Reintentar guardado local"
            onPress={() => void accion(() => control.reintentarGuardado())}
          />
        </>
      )}
      {control.retirada && (
        <AvisoDeError mensaje="Tu entrenador ha cambiado esta sesión por otra, así que no se puede enviar. Lo que apuntaste sigue guardado en este móvil: enséñaselo." />
      )}
      {control.sinConsentimiento && (
        <AvisoDeError mensaje="Acepta el consentimiento de salud en tu perfil para enviar; conservas tu copia local." />
      )}
      {control.conflicto && (
        <View>
          <AvisoDeError
            mensaje={
              documento.conflictoLocal
                ? "Otra pestaña editó esta sesión. Ambas ediciones siguen guardadas: puedes continuar con la actual o recuperar la copia."
                : "Hay otra versión de esta sesión. Puedes cargarla conservando una copia de lo que has escrito."
            }
          />
          <BotonSecundario
            texto={
              documento.conflictoLocal
                ? "Continuar con esta edición"
                : "Recuperar versión del servidor"
            }
            onPress={() =>
              void accion(() =>
                documento.conflictoLocal
                  ? control.continuarEdicionLocal()
                  : control.recuperarServidor(),
              )
            }
            ocupado={ocupado}
          />
        </View>
      )}
      {documento.respaldo && (
        <View>
          {(documento.respaldosLocales ?? []).map((copia, indice) => (
            <BotonSecundario
              key={indice}
              texto={`Ver otra copia ${indice + 1}${copia.edicion.notas ? `: ${copia.edicion.notas.slice(0, 40)}` : ""}`}
              onPress={() => void accion(() => control.elegirCopiaLocal(indice))}
            />
          ))}
          <Text style={e.nota}>
            Tu copia anterior sigue guardada. Al recuperarla se aplican las series que aún conservan
            la misma unidad y admiten la carga registrada. Las demás quedan pendientes.
          </Text>
          <BotonSecundario
            texto="Recuperar mi copia anterior"
            onPress={() => void accion(() => control.recuperarCopia())}
            ocupado={ocupado}
          />
        </View>
      )}
    </>
  )
  const comprometido = documento.envioPendiente?.registro ?? documento.intencionEnvio?.registro
  // Un envío en marcha no está «pendiente»: solo lo estará si falla o no hay red.
  const enviando = ocupado && enviadaAqui && !envioLento && !control.sinRed && !control.errorLocal
  if (comprometido)
    return (
      <SafeAreaView edges={["bottom"]} style={e.pantalla}>
        <ScrollView contentContainerStyle={e.contenido} keyboardShouldPersistTaps="handled">
          {pausaDeNavegacion}
          {enviando ? (
            <ConfirmacionSesion
              estado="enviando"
              nombre={prescripcion.nombre}
              fecha={fechaDeSesion(documento.sesion.agenda.fechaActual)}
              hechas={comprometido.series.filter((s) => s.hecha).length}
              total={comprometido.series.length}
              duracion={comprometido.tiempoActivoSegundos ?? null}
            />
          ) : control.errorLocal || control.guardando > 0 ? (
            <View>
              <Text accessibilityRole="header" style={e.titulo}>
                ENVÍO PENDIENTE
              </Text>
              <BotonSecundario
                texto="Reintentar ahora"
                ocupado={ocupado}
                onPress={() => void accion(() => control.enviar())}
              />
            </View>
          ) : (
            <ConfirmacionSesion
              estado="guardado"
              nombre={prescripcion.nombre}
              fecha={fechaDeSesion(documento.sesion.agenda.fechaActual)}
              hechas={comprometido.series.filter((s) => s.hecha).length}
              total={prescripcion.ejercicios.reduce(
                (total, ejercicio) => total + ejercicio.series.length,
                0,
              )}
              duracion={comprometido.tiempoActivoSegundos ?? null}
              salir={() => guardarYSalir(listo ?? salir)}
              reintentar={() => void accion(() => control.enviar())}
              ocupado={ocupado}
            />
          )}
          {avisos}
          {!enviando && <PrescripcionVisible prescripcion={prescripcion} registro={comprometido} />}
          {error !== "" && !control.sinRed && !control.retirada && <AvisoDeError mensaje={error} />}
        </ScrollView>
        <Dialogo
          visible={salidaPendiente !== null}
          titulo="¿Salir de la sesión?"
          texto="El envío sigue pendiente; conservas tu copia local."
          confirmar="Salir"
          cancelar="Seguir aquí"
          alConfirmar={() => {
            const seguir = salidaPendiente
            setSalidaPendiente(null)
            seguir?.()
          }}
          alCancelar={() => setSalidaPendiente(null)}
        />
      </SafeAreaView>
    )
  const ejercicioEnFoco = foco && prescripcion.ejercicios.find((e) => e.id === foco.ejercicioId)
  const realEnFoco = foco && edicion.series.find((s) => s.serieId === foco.serieId)
  const guiada = conGuia && !!individual
  const actualTabla =
    conGuia && !guiada
      ? (ejercicios.find((ej) => ej.id === vistaTabla?.ejercicioId) ?? ejercicios[0])
      : undefined
  const anterioresDelBloque = grupos
    .slice(0, indiceBloque)
    .reduce((n, g) => n + g.ejercicios.length, 0)
  const numeroTabla = actualTabla ? anterioresDelBloque + ejercicios.indexOf(actualTabla) + 1 : 0
  // En la lista, la acción inferior lleva a la primera serie pendiente.
  // Se mantiene la navegación entre bloques y la salida de la cabecera.
  const enLista = !individual && ejercicios.length > 1 && grupos.length === 1
  const pendientesIds = enLista
    ? new Set(edicion.series.filter((s) => !s.hecha && !s.omitida).map((s) => s.serieId))
    : null
  const siguienteEjercicio = individual
    ? ejercicios[indiceAislado + 1]
    : pendientesIds
      ? ejercicios.find((ejercicio) =>
          ejercicio.series.some((serie) => pendientesIds.has(serie.id)),
        )
      : undefined
  const enfocarEjercicio = (ejercicio?: EjercicioPrescrito): void => {
    interaccionBloques.current = true
    Keyboard.dismiss()
    setFoco(null)
    const elegido = ejercicio?.id ?? null
    setAislado(elegido)
    if (elegido !== documento.ejercicioElegidoId) guardarVista({ ejercicioElegidoId: elegido })
    lista.current?.scrollToOffset({ offset: 0, animated: false })
    AccessibilityInfo.announceForAccessibility(ejercicio?.nombre ?? "Vista de bloque")
  }
  const tituloGrupo = grupo ? tituloDeSeccion(grupo.seccion, prescripcion.circuito) : ""
  const detalleGrupo =
    grupo?.seccion === "circuito" ? detalleDeCircuito(prescripcion.circuito) : null
  const cambiarBloque = (indice: number): void => {
    interaccionBloques.current = true
    Keyboard.dismiss()
    setFoco(null)
    setErrorSerie(null)
    setVistaTabla(null)
    setAislado(null)
    if (documento.ejercicioElegidoId) guardarVista({ ejercicioElegidoId: null })
    setBloque(indice)
    lista.current?.scrollToOffset({ offset: 0, animated: false })
    const destino = grupos[indice]
    if (destino)
      AccessibilityInfo.announceForAccessibility(
        `Bloque ${indice + 1} de ${grupos.length}, ${tituloDeSeccion(destino.seccion, prescripcion.circuito)}${destino.seccion === "circuito" && detalleDeCircuito(prescripcion.circuito) ? `, ${detalleDeCircuito(prescripcion.circuito)}` : ""}`,
      )
  }
  const porCorregir =
    incompleto && (foco?.serieId !== incompleto.serieId || foco.celda !== incompleto.celda)
      ? prescripcion.ejercicios.find((e) => e.id === incompleto.ejercicioId)
      : null
  const posCorregir = porCorregir?.series.findIndex((s) => s.id === incompleto?.serieId) ?? -1
  const ajuste =
    ejercicioEnFoco && realEnFoco && foco
      ? ajusteDeSerie(
          ejercicioEnFoco,
          realEnFoco,
          foco.celda,
          serieGuiada(
            ejercicioEnFoco,
            porId,
            foco.serieId,
            referencias.get(ejercicioEnFoco.id)?.anterior,
            prescripcion.fase?.ajustes.factorCarga,
            referencias.get(ejercicioEnFoco.id)?.propuesta,
            elecciones.get(ejercicioEnFoco.id)?.descartada,
          )?.sugerencia,
        )
      : null
  const sinRir = pideRir ? porId.get(pideRir) : undefined
  const ejercicioSinRir =
    sinRir?.hecha && sinRir.rir == null
      ? prescripcion.ejercicios.find((e) => e.series.some((s) => s.id === sinRir.serieId))
      : undefined
  const avisoDeshacer = deshacer && mostrarDeshacer && (
    <AvisoDeshacer
      key={deshacer.id}
      id={deshacer.id}
      mensaje={deshacer.mensaje}
      detalle={deshacer.detalle?.(edicion.series)}
      alDeshacer={() => {
        setDeshacer(null)
        deshacer.deshacer()
      }}
      alExpirar={() => setDeshacer(null)}
      iniciadoEn={deshacer.iniciadoEn}
      animar={!ajuste}
      animarPlazo={guiada}
    />
  )
  const abrirMolestia = (ejercicio: EjercicioPrescrito): void => {
    const indice = ejercicio.series.findIndex((s) => {
      const real = edicion.series.find((r) => r.serieId === s.id)
      return !real?.hecha && !real?.omitida
    })
    Keyboard.dismiss()
    setFoco(null)
    setLugarMolestia({
      ejercicioPrescritoId: ejercicio.id,
      ejercicio: ejercicio.nombre,
      serie: indice < 0 ? null : indice + 1,
    })
    setFase("molestia")
  }
  const conexionOculta =
    control.errorLocal || control.sinConsentimiento || control.conflicto || control.retirada
  const conexion = conexionOculta
    ? "oculto"
    : control.reintentando
      ? "comprobando"
      : control.sinRed
        ? "sinRed"
        : documento.pendiente || documento.secuencia > documento.sincronizada
          ? "pendiente"
          : "listo"
  const reintentarRed = (): void => {
    if (control.reintentando) return
    void control.comprobar().catch(() => {
      // Cada fallo ya tiene un aviso específico y los controles siguen disponibles.
      if (
        !control.sinRed &&
        !control.conflicto &&
        !control.sinConsentimiento &&
        !control.errorLocal
      )
        setError("Revisa los valores de la serie antes de sincronizar.")
    })
  }
  const notaDeSesion = prescripcion.nota ? (
    <View
      accessible
      accessibilityLabel={`Nota del entrenador: ${prescripcion.nota}`}
      style={e.notaEntrenador}
    >
      <Text style={e.etiquetaNota}>NOTA DEL ENTRENADOR</Text>
      <Text style={e.textoNota}>{prescripcion.nota}</Text>
    </View>
  ) : null
  // En la guía se lee al empezar; después queda en «Más opciones» y deja sitio al peso.
  const notaArriba = !guiada || individual?.id === grupos[0]?.ejercicios[0]?.id
  const cabeceraLista = (
    <View
      style={[
        e.bloques,
        (pausado ||
          control.errorLocal ||
          (!guiada && (control.sinRed || control.reintentando)) ||
          control.sinConsentimiento ||
          control.conflicto ||
          documento.respaldo) &&
          e.finBloque,
      ]}
    >
      {enPausaVisible && (
        <View style={e.pausa}>
          <Text accessibilityLiveRegion="polite" style={e.textoPausa}>
            Entrenamiento en pausa. Continúa para anotar tus series.
          </Text>
          <BotonPrincipal texto="Continuar entrenamiento" onPress={reanudar} sinMargen />
        </View>
      )}
      <EstadoGuardado control={control} />
      {!guiada && (conexion === "sinRed" || conexion === "comprobando") && (
        <Aviso
          mensaje="Sin conexión. Conservas tu copia local."
          alReintentar={reintentarRed}
          reintentando={control.reintentando}
        />
      )}
      {avisos}
      {notaArriba && notaDeSesion}
      {!individual && pendientes > 0 && !edicion.series.some((serie) => serie.omitida) && (
        <Text style={e.pista}>Para omitir una serie, mantén pulsada su casilla.</Text>
      )}
      {prescripcion.fase && textoDeAjustes(prescripcion.fase.ajustes) && (
        <Text style={e.nota}>
          {prescripcion.fase.nombre} · {textoDeAjustes(prescripcion.fase.ajustes)}
        </Text>
      )}
    </View>
  )
  const pieLista = (
    <View style={e.bloques}>
      {!bloqueado &&
        !edicion.checkin &&
        !edicion.series.some((s) => s.hecha || s.omitida || s.peso || s.valor || s.rir != null) && (
          <Enlace texto="Contar cómo llegas hoy" onPress={() => setFase("checkin")} />
        )}
      {!notaArriba && notaDeSesion}
      <Enlace texto="Añadir nota" onPress={() => setNota(!nota)} />
      {(nota || edicion.notas !== "") && (
        <Campo
          etiqueta="Nota para tu entrenador"
          value={edicion.notas}
          editable={!bloqueado}
          onChangeText={(notas) => cambiar({ ...control.documento!.edicion, notas })}
          multiline
          maxLength={2000}
        />
      )}
    </View>
  )
  const avisarSerie = (aviso: DeshacerSerie): void =>
    setDeshacer({ ...aviso, id: ++avisoId.current, iniciadoEn: Date.now() })
  const abrirTabla = (ejercicio: EjercicioPrescrito, serieId?: string): void => {
    Keyboard.dismiss()
    setFoco(null)
    activarEnTabla(ejercicio, serieId)
    setAislado(null)
    AccessibilityInfo.announceForAccessibility("Tabla del bloque. " + ejercicio.nombre)
  }
  const tabla = (ejercicio: EjercicioPrescrito, etiqueta?: string): React.JSX.Element => {
    const referencia = referencias.get(ejercicio.id)
    const pesos = pesosPorSerie(
      ejercicio,
      porId,
      referencia?.propuesta,
      elecciones.get(ejercicio.id)?.descartada,
    )
    // Solo la vista de la tabla recibe las sugerencias. El registro conserva la pauta original.
    const visible = pesos.size
      ? {
          ...ejercicio,
          series: ejercicio.series.map((s) => ({ ...s, pesoKg: pesos.get(s.id) ?? s.pesoKg })),
        }
      : ejercicio
    return (
      <TablaSeries
        individual={!!individual}
        ejercicio={visible}
        etiquetaEjercicio={etiqueta}
        enCurso={vistaTabla?.ejercicioId === ejercicio.id ? vistaTabla.serieId : null}
        series={edicion.series}
        indiceSeries={porId}
        bloqueado={bloqueadoPorEnvio || !ajusteValido}
        pausado={enPausaVisible}
        reanudar={reanudar}
        cambiar={(id, cambio) => {
          if (actualTabla && (actualTabla.id !== ejercicio.id || vistaTabla?.serieId !== id))
            activarEnTabla(ejercicio, id)
          return serie(id, cambio)
        }}
        anterior={referencia?.anterior}
        propuesta={referencia?.propuesta}
        factorCarga={prescripcion.fase?.ajustes.factorCarga}
        recordPersonal={recordPersonal}
        recordsCelebrados={recordsCelebrados.current}
        verTecnica={() => setTecnica(ejercicio)}
        verMolestia={() => abrirMolestia(ejercicio)}
        enfocada={foco?.ejercicioId === ejercicio.id ? foco : null}
        enfocar={(serieId, celda) => {
          interaccionBloques.current = true
          if (actualTabla && (actualTabla.id !== ejercicio.id || vistaTabla?.serieId !== serieId))
            activarEnTabla(ejercicio, serieId)
          setFoco({ ejercicioId: ejercicio.id, serieId, celda })
        }}
        avisarDeshacer={avisarSerie}
        error={errorSerie?.ejercicioId === ejercicio.id ? errorSerie.mensaje : undefined}
        intentoError={errorSerie?.intento}
      />
    )
  }
  const alternarPesos = (ejercicio: EjercicioPrescrito, aceptar: boolean): void => {
    const propios = aceptar
      ? new Map<string, string>()
      : (elecciones.get(ejercicio.id)?.propios ?? new Map<string, string>())
    if (aceptar) {
      for (const { id } of ejercicio.series) {
        const real = porId.get(id)
        if (real?.peso && !real.hecha && !real.omitida) propios.set(id, real.peso)
      }
    }
    setElecciones(new Map(elecciones).set(ejercicio.id, { descartada: !aceptar, propios }))
    if (!propios.size) return
    // Las sugerencias siguen siendo virtuales hasta registrar cada serie.
    cambiar({
      ...edicion,
      series: edicion.series.map((s) =>
        propios.has(s.serieId) && !s.hecha && !s.omitida
          ? { ...s, peso: aceptar ? "" : propios.get(s.serieId)! }
          : s,
      ),
    })
  }
  const seleccionar = (ejercicio: EjercicioPrescrito): void => {
    const destino = grupos.findIndex((g) => g.ejercicios.some((e) => e.id === ejercicio.id))
    if (destino < 0) return
    setBloque(destino)
    setVistaTabla(null)
    setErrorSerie(null)
    enfocarEjercicio(ejercicio)
  }
  return (
    <SafeAreaView edges={["bottom"]} style={[e.pantalla, conGuia && e.centrada]}>
      {pausaDeNavegacion}
      <View style={guiada ? e.cabeceraSimple : e.cabecera}>
        <RelojDeSesion edicion={edicion}>
          {({ segundos }) => (
            <CabeceraSesion
              simple={guiada}
              hechas={hechas}
              total={edicion.series.length}
              segundos={segundos}
              enPausa={pausado}
              alternarPausa={pausado ? reanudar : edicion.tramoActivoDesde ? pausar : undefined}
              bloquearPausa={bloqueadoPorEnvio || !ajusteValido || hayBorradoresInvalidos}
              salir={individual && !guiada ? () => enfocarEjercicio() : salir && salirGuardando}
              etiquetaVolver={individual && !guiada ? "Volver al bloque" : undefined}
              terminar={terminar}
              ocupado={ocupado}
              deshabilitado={seriesBloqueadas || hayBorradoresInvalidos}
              demoraProgreso={420}
              mostrarProgreso={guiada || grupos.length === 1}
            />
          )}
        </RelojDeSesion>
        {grupo && !guiada && (
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={`Bloque ${indiceBloque + 1} de ${grupos.length}, ${tituloGrupo}${detalleGrupo ? `, ${detalleGrupo}` : ""}`}
            style={e.tituloBloque}
          >
            <Text style={e.nombreBloque}>{tituloGrupo}</Text>
            {detalleGrupo && <Text style={e.detalleBloque}>{detalleGrupo}</Text>}
            {grupos.length > 1 && (
              <View style={e.pasos}>
                {grupos.map((g, i) => (
                  <View key={g.seccion} style={[e.paso, i === indiceBloque && e.pasoActual]} />
                ))}
              </View>
            )}
          </View>
        )}
        {error !== "" && <AvisoDeError mensaje={error} />}
        {incompleto && porCorregir && posCorregir >= 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Vuelve al valor incompleto para poder terminar la sesión"
            style={e.correccion}
            onPress={() => {
              const indice = grupos.findIndex((g) =>
                g.ejercicios.some((e) => e.id === porCorregir.id),
              )
              if (indice < 0) return
              cambiarBloque(indice)
              if (conGuia || grupos[indice]!.ejercicios.length > 1) setAislado(porCorregir.id)
              setError("")
              setFoco(incompleto)
            }}
          >
            <Text
              style={e.accionModo}
            >{`Corregir ${porCorregir.nombre} · serie ${posCorregir + 1}`}</Text>
          </Pressable>
        )}
        <EmpujeDeFranja value={franja.empujar}>
          {documento.descansoHasta && (
            <DescansoVivo
              hasta={documento.descansoHasta}
              total={documento.descansoTotal}
              animar={!pausaMovimiento}
              saltar={() => guardarVista(SIN_DESCANSO)}
              ajustar={(delta) =>
                guardarVista(ajustarDescanso(control.documento!, delta, Date.now()))
              }
            />
          )}
          {!documento.descansoHasta && documento.descansoDesde && !enPausaVisible && (
            <DescansoLibreVivo
              desde={documento.descansoDesde}
              elegir={(segundos) =>
                guardarVista({
                  ...elegirDescanso(control.documento!, segundos),
                  descansoElegido: segundos,
                })
              }
              cerrar={() => guardarVista(SIN_DESCANSO)}
            />
          )}
        </EmpujeDeFranja>
      </View>
      {guiada && individual ? (
        <RegistroGuiado
          ultimaPulsacion={ultimaPulsacion}
          key={individual.id}
          ejercicio={individual}
          grupos={grupos}
          prescripcion={prescripcion}
          series={edicion.series}
          indiceSeries={porId}
          zonas={zonas}
          anterior={referencias.get(individual.id)?.anterior}
          propuesta={referencias.get(individual.id)?.propuesta}
          progreso={progreso}
          descartada={elecciones.get(individual.id)?.descartada}
          alternarPesos={(aceptar) => alternarPesos(individual, aceptar)}
          recordPersonal={recordPersonal}
          bloqueado={seriesBloqueadas}
          noTerminar={hayBorradoresInvalidos}
          porCorregir={invalidos.filter((f) => f.ejercicioId === individual.id)}
          foco={foco?.ejercicioId === individual.id ? foco : null}
          seleccionar={seleccionar}
          serieInicial={vistaTabla?.ejercicioId === individual.id ? vistaTabla.serieId : undefined}
          tabla={(id) => abrirTabla(individual, id)}
          cambiar={serie}
          enfocar={(nuevo) => {
            interaccionBloques.current = true
            if (!nuevo) return setFoco(null)
            const real = edicion.series.find((r) => r.serieId === nuevo.serieId)
            const previo = borradoresManuales[`${nuevo.serieId}-${nuevo.celda}`]?.foco
            setFoco(
              previo ?? {
                ...nuevo,
                ejercicioId: individual.id,
                original: nuevo.celda === "peso" ? real?.peso : real?.valor,
              },
            )
          }}
          avisar={avisarSerie}
          deshacer={!ajuste && avisoDeshacer}
          terminar={terminar}
          quitarDescanso={
            documento.descansoHasta || documento.descansoDesde
              ? () => guardarVista(SIN_DESCANSO)
              : undefined
          }
          verTecnica={() => setTecnica(individual)}
          verMolestia={() => abrirMolestia(individual)}
          error={errorSerie?.ejercicioId === individual.id ? errorSerie.mensaje : undefined}
          conexion={<ConexionRegistro estado={conexion} reintentar={reintentarRed} />}
          cabecera={cabeceraLista}
          pie={pieLista}
          desplazamiento={franja.estilo}
        />
      ) : actualTabla ? (
        <TablaDelBloque
          key={grupo?.seccion}
          ejercicios={ejercicios}
          actual={actualTabla}
          anteriores={anterioresDelBloque}
          total={prescripcion.ejercicios.length}
          porId={porId}
          elegir={activarEnTabla}
          enfocar={enfocarEjercicio}
          cabecera={cabeceraLista}
          pie={pieLista}
          tabla={tabla}
        />
      ) : (
        <FlatList
          ref={lista}
          testID="lista-sesion"
          data={individual ? [individual] : ejercicios}
          keyExtractor={(ejercicio) => ejercicio.id}
          initialNumToRender={4}
          maxToRenderPerBatch={3}
          windowSize={5}
          removeClippedSubviews={false}
          contentContainerStyle={[e.contenido, e.lista]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={cierreAlDesplazar}
          automaticallyAdjustKeyboardInsets
          ListHeaderComponent={cabeceraLista}
          renderItem={({ item: ejercicio, index }) => {
            return (
              <View key={ejercicio.id} testID="series-del-ejercicio" style={e.finBloque}>
                {(conGuia || ejercicios.length > 1) && (
                  <View style={e.modo}>
                    <Text style={e.indice}>
                      EJERCICIO {(individual ? indiceAislado : index) + 1} / {ejercicios.length}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        individual ? "Ver todo el bloque" : "Enfocar " + ejercicio.nombre
                      }
                      onPress={() => enfocarEjercicio(individual ? undefined : ejercicio)}
                      style={e.alternar}
                    >
                      <Text style={e.accionModo}>
                        {individual ? "Ver todo el bloque" : "Enfocar"}
                      </Text>
                    </Pressable>
                  </View>
                )}
                {tabla(ejercicio)}
              </View>
            )
          }}
          ListFooterComponent={pieLista}
        />
      )}
      {ajuste && foco && (
        <BarraAjuste
          key={`${foco.serieId}-${foco.celda}`}
          {...ajuste}
          iniciarManual={guiada}
          alVaciar={foco.celda === "rir" ? () => serie(foco.serieId, { rir: null }) : undefined}
          integrada
          margenInferior={8}
          encabezado={
            ejercicioEnFoco && (
              <Text style={e.contextoAjuste} numberOfLines={2}>
                {`${ejercicioEnFoco.nombre} · serie ${ejercicioEnFoco.series.findIndex((s) => s.id === foco.serieId) + 1}`}
              </Text>
            )
          }
          encima={avisoDeshacer}
          deshabilitado={bloqueado}
          alCambiarValidez={setAjusteValido}
          borradorInicial={borradoresManuales[`${foco.serieId}-${foco.celda}`]}
          alCambiarBorrador={(borrador) => {
            interaccionBloques.current = true
            // Las entradas válidas ya se guardan al escribir. Evita recuperar un valor anterior tras usar ±.
            if (guiada && borrador && !borrador.invalido) borrador = null
            // No guardes un prefijo ("5" al intentar escribir "52,5") si el texto queda incompleto.
            if (guiada && borrador?.invalido && foco.original !== undefined && realEnFoco) {
              const campo = foco.celda === "peso" ? "peso" : "valor"
              if (realEnFoco[campo] !== foco.original)
                serie(foco.serieId, { [campo]: foco.original })
            }
            const clave = `${foco.serieId}-${foco.celda}`
            setBorradoresManuales((anteriores) => {
              if (
                borrador &&
                anteriores[clave]?.texto === borrador.texto &&
                anteriores[clave]?.invalido === borrador.invalido
              )
                return anteriores
              if (!borrador && !anteriores[clave]) return anteriores
              const nuevos = { ...anteriores }
              if (borrador) nuevos[clave] = { ...borrador, foco }
              else delete nuevos[clave]
              return nuevos
            })
          }}
          alListo={() => setFoco(null)}
          cambiar={(valor) =>
            serie(
              foco.serieId,
              foco.celda === "peso"
                ? { peso: String(valor).replace(".", ",") }
                : foco.celda === "cantidad"
                  ? { valor: String(valor) }
                  : { rir: valor },
            )
          }
        />
      )}
      {actualTabla && (!ajuste || height >= 550) && (
        <View style={[e.pie, e.pieTabla]}>
          {indiceBloque > 0 && (
            <Pulsable
              style={e.alternar}
              accessibilityLabel="Bloque anterior"
              onPress={() => cambiarBloque(indiceBloque - 1)}
            >
              <Icono nombre="atras" tamano={20} color={tema.texto} />
            </Pulsable>
          )}
          <View style={e.accionPie}>
            <BotonPrincipal
              texto={`Volver al ejercicio ${numeroTabla}`}
              etiquetaAccesible={`Volver al ejercicio ${numeroTabla}, ${actualTabla.nombre}`}
              sinMargen
              onPress={() => enfocarEjercicio(actualTabla)}
            />
          </View>
          {indiceBloque < grupos.length - 1 && (
            <Pulsable
              style={e.alternar}
              accessibilityLabel="Bloque siguiente"
              onPress={() => cambiarBloque(indiceBloque + 1)}
            >
              <Icono nombre="adelante" tamano={20} color={tema.texto} />
            </Pulsable>
          )}
        </View>
      )}
      {!actualTabla && !guiada && (!ajuste || height >= 550) && (
        <View style={e.pie}>
          {individual && indiceAislado > 0 ? (
            <Enlace
              texto="Anterior"
              onPress={() => enfocarEjercicio(ejercicios[indiceAislado - 1])}
            />
          ) : (
            indiceBloque > 0 && (
              <Enlace texto="Anterior" onPress={() => cambiarBloque(indiceBloque - 1)} />
            )
          )}
          <View style={e.accionPie}>
            <BotonPrincipal
              texto={
                siguienteEjercicio
                  ? enLista
                    ? "Enfocar · " + siguienteEjercicio.nombre
                    : "Siguiente ejercicio"
                  : indiceBloque < grupos.length - 1
                    ? "Siguiente"
                    : "Terminar"
              }
              onPress={() =>
                siguienteEjercicio
                  ? enfocarEjercicio(siguienteEjercicio)
                  : indiceBloque < grupos.length - 1
                    ? cambiarBloque(indiceBloque + 1)
                    : terminar()
              }
              deshabilitado={
                !siguienteEjercicio &&
                indiceBloque === grupos.length - 1 &&
                (seriesBloqueadas || hayBorradoresInvalidos)
              }
              ocupado={ocupado}
              sinMargen
            />
          </View>
        </View>
      )}
      {!guiada && avisoDeshacer && !ajuste && <View style={e.deshacer}>{avisoDeshacer}</View>}
      {tecnica && (
        <VerTecnica
          cuenta={cuenta}
          ejercicioId={tecnica.ejercicioId}
          nombre={tecnica.nombre}
          leer={catalogo.leer}
          almacen={almacenDispositivo}
          acceso={acceso}
          cerrar={() => setTecnica(null)}
        />
      )}
      {pideRir !== undefined && (
        <PreguntaRir
          numero={
            ejercicioSinRir ? ejercicioSinRir.series.findIndex((s) => s.id === pideRir) + 1 : null
          }
          ejercicio={ejercicioSinRir}
          elegir={(rir) => {
            setPideRir(null)
            if (sinRir) serie(sinRir.serieId, { rir })
          }}
          cerrar={() => setPideRir(null)}
        />
      )}
      <Dialogo
        visible={dialogo === "terminar"}
        titulo="¿Terminar ya?"
        texto={`Quedan ${pendientes} series sin hacer.`}
        confirmar="Terminar y enviar"
        cancelar="Seguir entrenando"
        ocupado={ocupado}
        alConfirmar={enviar}
        alCancelar={() => setDialogo(null)}
      />
    </SafeAreaView>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    pantalla: { flex: 1 },
    centrada: { alignSelf: "center", width: "100%", maxWidth: 650 },
    modo: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap",
      borderTopColor: tema.borde,
      borderTopWidth: 1,
      paddingTop: 6,
      marginBottom: 6,
    },
    indice: { ...tipo.micro, color: tema.textoTenue },
    correccion: {
      minHeight: 44,
      backgroundColor: tema.acentoSuave,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      justifyContent: "center",
    },
    accionModo: { ...tipo.fila, fontSize: 14, color: tema.acento },
    alternar: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10 },
    cabecera: { paddingHorizontal: 20 },
    cabeceraSimple: { paddingHorizontal: 10 },
    tituloBloque: { gap: 8, paddingVertical: 6 },
    nombreBloque: { ...tipo.titulo, color: tema.texto },
    detalleBloque: { ...tipo.secundario, marginTop: -4 },
    pasos: { flexDirection: "row", gap: 6 },
    paso: { flex: 1, height: 4, borderRadius: 2, backgroundColor: tema.borde },
    pasoActual: { backgroundColor: tema.acento },
    pie: {
      backgroundColor: tema.cabecera,
      borderTopWidth: 1,
      borderTopColor: tema.borde,
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    accionPie: { flex: 1 },
    pieTabla: { gap: 6, paddingHorizontal: 12, alignItems: "center" },
    contenido: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 24 },
    volverAlCargar: {
      width: 44,
      height: 44,
      marginLeft: -22,
      marginTop: -3,
      alignItems: "center",
      justifyContent: "center",
    },
    lista: { gap: 0 },
    contextoAjuste: { ...tipo.secundario, color: tema.textoSecundario, textAlign: "center" },
    bloques: { gap: 26 },
    finBloque: { marginBottom: 26 },
    esqueleto: { gap: 8, marginBottom: 26 },
    estadoOculto: { height: 0, opacity: 0, position: "absolute" },
    deshacer: { marginHorizontal: 20, marginBottom: 20 },
    texto: { color: tema.texto, fontFamily: tema.fuenteTexto, fontSize: 15, lineHeight: 21 },
    titulo: { color: tema.acento, fontFamily: tema.fuenteTitulo, fontSize: 34, lineHeight: 38 },
    pausa: { gap: 12 },
    textoPausa: { color: tema.aviso, fontFamily: tema.fuenteSemi, fontSize: 14, lineHeight: 20 },
    notaEntrenador: { gap: 4, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: tema.acento },
    etiquetaNota: { ...tipo.micro, color: tema.textoTenue },
    textoNota: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteTexto,
      fontSize: 14,
      lineHeight: 20,
    },
    pista: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 12, lineHeight: 16 },
    nota: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 14, lineHeight: 20 },
  }),
)
