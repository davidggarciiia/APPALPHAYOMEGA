import { useEffect, useRef, useState } from "react"
import { usePreventRemove } from "expo-router/react-navigation"
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native"
import { z } from "zod"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import {
  AsignarPlanSchema,
  FechaAgendaSchema,
  type AsignarPlan,
  type Bloque,
  type CoincidenciasDePlan,
  type DeporteDelPlan,
  type Ejercicio,
  type FaseDeBloque,
  type PatronRutina,
  type PlanVigente,
  type RutinaGuardada,
  type SeccionDeSesion,
} from "@alpha-omega/shared"

import type { ApiDeCatalogo } from "../../catalogo-ejercicios/api"
import { useAccesoAFiguras } from "../../catalogo-ejercicios/figura-ejercicio"
import {
  AvisoDeError,
  BotonEnlace,
  BotonPrincipal,
  BotonSecundario,
} from "../../componentes/formulario"
import type { AlmacenLocal } from "../../entrenamiento/almacen-local"
import { almacenDispositivo } from "../../entrenamiento/almacen-dispositivo"
import type { ApiEntrenamiento } from "../../entrenamiento/api"
import { lunesDeSemana, sumarDias } from "../../entrenamiento/fechas"
import { duracionDeParte, fechaCorta, NOMBRES_DE_DIA } from "../../entrenamiento/plan/modelo"
import { Pestanas, Titulo } from "../../entrenamiento/plan/piezas"
import { cierreAlDesplazar } from "../../componentes/cierre-teclado"
import { VistaClientePlan } from "./vista-cliente"
import { BotonAtras, Dialogo, Enlace } from "../../entrenamiento/sesion/controles"
import { VerTecnica } from "../../entrenamiento/ver-tecnica"
import { AvisoDeshacer } from "../../componentes/aviso-deshacer"
import { Esqueleto, GrupoEsqueletos } from "../../componentes/esqueleto"
import { Icono } from "../../componentes/iconos"
import { Hoja } from "../../componentes/hoja"
import { ErrorDePeticion, ErrorDePermiso, ErrorDelServidor } from "../../lib/http"
import { conRecursoLocalExclusivo } from "../../lib/candado-local"
import { useEnvioUnico } from "../../lib/envio-unico"
import { crearEstilos, useTema } from "../../tema"
import type { ApiRutinas } from "../api-rutinas"
import { ListadoDeRutinas } from "../listado-rutinas"
import { SelectorEjercicios } from "../selector-ejercicios"
import {
  aSesionEnRutina,
  continuarPlan,
  desdeSesionEnRutina,
  duplicarDia,
  duplicarEjercicio,
  nuevoDia,
  nuevoEjercicio,
  resumenDeSeccion,
  type DiaDelConstructor,
  type EjercicioDelConstructor,
} from "./modelo"
import { EditorDeBloque, ListaDeSeccion } from "./partes"
import { PlanesCoincidentes, type Coexistencia } from "./planes-coincidentes"
import { SelectorDeLunes } from "./selector-lunes"
import { PanelEjercicio, TablaPrincipal } from "./tabla"
import { fichasDelPatron } from "../cargar-rutina"
import { BotonExportarRutina } from "../pdf/boton"
import { errorDeValidacion } from "./validacion"
import { AjustePrescripcion, type CampoPrescripcion } from "./ajuste-prescripcion"

/** La misma clave que el editor anterior: una asignación pendiente se recupera en ambos. */
const PendienteSchema = z.strictObject({
  solicitud: AsignarPlanSchema,
  nombres: z.record(z.string(), z.string()),
})

const esDia = (d: unknown): boolean =>
  typeof d === "object" &&
  d !== null &&
  typeof (d as DiaDelConstructor).id === "string" &&
  Array.isArray((d as DiaDelConstructor).ejercicios)

/**
 * El plan a medias, copiado al dispositivo mientras se edita: Android mata el
 * proceso en segundo plano y lo montado vivía solo en memoria. La versión permite
 * descartar una copia de otra forma de la app en lugar de romper al recuperarla.
 */
const BorradorSchema = z.object({
  v: z.literal(1),
  nombre: z.string(),
  semanaInicial: z.string(),
  semanas: z.string(),
  dias: z.array(z.custom<DiaDelConstructor>(esDia)).min(1),
  bloque: z.custom<Bloque>((b) => typeof b === "object" && b !== null),
})
type Borrador = z.infer<typeof BorradorSchema>

export type PlantillaDeExpediente = { expedienteId: string; plantilla: RutinaGuardada }
type InicioPrivado = {
  copia: Borrador
  recuperada: boolean
  otroBorrador: boolean
  plan: PlanVigente | null
}

async function planDePartida(
  api: ApiEntrenamiento,
  clienteId: string,
  signal: AbortSignal,
): Promise<PlanVigente | null> {
  const lunes = lunesDeSemana()
  const { plan } = await api.plan(clienteId, sumarDias(lunes, 7), signal)
  if (plan || signal.aborted) return plan
  return (await api.plan(clienteId, lunes, signal)).plan
}

const SECCIONES: Array<{ seccion: SeccionDeSesion; titulo: string }> = [
  { seccion: "calentamiento", titulo: "Calentamiento" },
  { seccion: "principal", titulo: "Parte principal" },
  { seccion: "circuito", titulo: "Circuito" },
  { seccion: "final", titulo: "Vuelta a la calma" },
]

const BLOQUE_VACIO: Bloque = { objetivos: [], fases: [], deportes: [], notas: [] }

type Retirada =
  | { tipo: "ejercicio"; indice: number; elemento: EjercicioDelConstructor; diaId: string }
  | { tipo: "fase"; indice: number; elemento: FaseDeBloque }
  | { tipo: "deporte"; indice: number; elemento: DeporteDelPlan }
  /** Una copia recién hecha: deshacer la quita (si no hay ejercicio, quita el día entero). */
  | { tipo: "copia"; mensaje: string; diaId: string; ejercicioId?: string }

type LugarDelMensaje = "cabecera" | "plantilla" | "pie"

function tieneBloque(bloque: Bloque): boolean {
  return (
    bloque.objetivos.length + bloque.fases.length + bloque.deportes.length + bloque.notas.length >
      0 || bloque.pasosDiarios !== undefined
  )
}

function sesionesDelBloque(plan: AsignarPlan): string {
  const total = plan.semanas * plan.patron.sesiones.length
  return total === 1 ? "1 sesión" : `${total} sesiones`
}

function nombresDeEjercicios(dias: DiaDelConstructor[]): Record<string, string> {
  return Object.fromEntries(dias.flatMap((d) => d.ejercicios.map((e) => [e.ejercicioId, e.nombre])))
}

/**
 * Constructor de planes del diseño: bloque y fases, días, otros deportes, cada
 * parte de la sesión con su tabla, el panel del ejercicio, «Ver como cliente»,
 * «Exportar rutina», «Guardar como plantilla» y «Publicar».
 */
export function ConstructorPlan({
  clienteId,
  cuentaId,
  nombreCliente,
  origen,
  almacen,
  api,
  catalogo,
  rutinas,
  nuevoId,
  terminado,
  volver,
}: {
  clienteId: string
  cuentaId: string
  nombreCliente: string
  origen?: PlantillaDeExpediente
  almacen: AlmacenLocal
  api: ApiEntrenamiento
  catalogo: ApiDeCatalogo
  rutinas: ApiRutinas
  nuevoId: () => string
  terminado: () => void
  volver: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const semanaEstrecha = width < 372 || fontScale > 1.25
  const ancho = width >= 1000
  const acceso = useAccesoAFiguras()
  const fichas = useRef<Record<string, Ejercicio>>({})
  const [nombre, setNombre] = useState("")
  const [semanaInicial, setSemanaInicial] = useState(() => sumarDias(lunesDeSemana(), 7))
  const [semanas, setSemanas] = useState("6")
  const [dias, setDias] = useState<DiaDelConstructor[]>(() => [nuevoDia(nuevoId, 1)])
  const [activo, setActivo] = useState<string>(() => dias[0]!.id)
  const [bloque, setBloque] = useState<Bloque>(BLOQUE_VACIO)
  const [elegido, setElegido] = useState<string | null>(null)
  const [hojaEjercicio, setHojaEjercicio] = useState(false)
  const [datosBloque, setDatosBloque] = useState(false)
  const [datosDia, setDatosDia] = useState(false)
  const [ajustando, setAjustando] = useState<{ id: string; campo: CampoPrescripcion } | null>(null)
  const [ajusteValido, setAjusteValido] = useState(true)
  const [anadiendo, setAnadiendo] = useState<SeccionDeSesion | null>(null)
  // Una reapertura durante la animación de cierre inicia otra selección.
  const [mapaAbierto, mostrarMapa] = useState(false)
  const [aperturaSelector, cambiarAperturaSelector] = useState(0)
  const [plantillas, setPlantillas] = useState(false)
  const [cargandoPlantilla, mostrarCarga] = useState<string | null>(null)
  const [otrasPartes, verPartes] = useState(false)
  const operacionPlantilla = useRef<AbortController | null>(null)
  useEffect(() => () => operacionPlantilla.current?.abort(), [])
  /** Plantilla elegida sobre un plan ya empezado: se pregunta antes de sustituirlo. */
  const [sustituyendoPor, setSustituyendoPor] = useState<RutinaGuardada | null>(null)
  /** «Quitar día» con ejercicios: elimina todo lo del día, así que se pregunta antes. */
  const [quitandoDia, setQuitandoDia] = useState(false)
  const [retirada, setRetirada] = useState<Retirada | null>(null)
  const retiradaId = useRef(0)
  const retiradaInicio = useRef(0)
  const retiradaDeshecha = useRef<Retirada | null>(null)
  const [comoCliente, setComoCliente] = useState(false)
  const [confirmando, setConfirmando] = useState<AsignarPlan | null>(null)
  /** Lo que el cliente ya tiene en esas semanas; null si no se pudo comprobar. */
  const [coinciden, setCoinciden] = useState<CoincidenciasDePlan["planes"] | null>([])
  const [coexistencia, setCoexistencia] = useState<Coexistencia | null>(null)
  const [comprobando, setComprobando] = useState(false)
  const comprobacion = useRef<AbortController | null>(null)
  useEffect(() => () => comprobacion.current?.abort(), [])
  /** El plan publicado del que se puede partir, y si ya se ha hecho. */
  const [publicado, setPublicado] = useState<PlanVigente | null>(null)
  const [partiendo, setPartiendo] = useState(false)
  const [tecnica, setTecnica] = useState<EjercicioDelConstructor | null>(null)
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [lugarDelMensaje, setLugarDelMensaje] = useState<LugarDelMensaje>("cabecera")
  const [guardandoPlantilla, setGuardandoPlantilla] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [pendiente, setPendiente] = useState<AsignarPlan | null>(null)
  const [recuperado, setRecuperado] = useState(false)
  const [errorRecuperacion, setErrorRecuperacion] = useState("")
  const [intentoRecuperacion, setIntentoRecuperacion] = useState(0)
  const [saliendo, setSaliendo] = useState(false)
  const [salidaAutorizada, setSalidaAutorizada] = useState(false)
  const salida = useRef<(() => void) | null>(null)
  const versionInicial = useRef({ nombre, semanaInicial, semanas, dias, bloque })
  // Las listas se actualizan de forma inmutable: sus referencias detectan cambios sin serializarlas.
  const sinCambios =
    nombre === versionInicial.current.nombre &&
    semanaInicial === versionInicial.current.semanaInicial &&
    semanas === versionInicial.current.semanas &&
    dias === versionInicial.current.dias &&
    bloque === versionInicial.current.bloque
  const enCurso = useRef(false)
  const clave = `plan-${clienteId}`
  const claveGeneral = `borrador-plan-${clienteId}`
  // El acceso desde un expediente tiene su propio autoguardado. Cerrar esta copia
  // o descartar sus cambios nunca debe borrar el borrador general de la ficha.
  const claveBorrador = origen
    ? `borrador-expediente-${clienteId}-${origen.expedienteId}-${origen.plantilla.id}-${origen.plantilla.revision}`
    : claveGeneral
  const [inicioPrivado, elegirInicio] = useState<InicioPrivado | null>(null)
  const copiaAlAbrir = useRef<Borrador | null>(null)
  const ultimaCopia = useRef<Borrador | null>(null)
  const publicacionRecuperada = useRef(false)
  /** Copia de una sesión anterior pendiente de decidir: recuperarla o empezar de cero. */
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const sinGuardar = pendiente === null && !sinCambios && !salidaAutorizada

  useEffect(() => {
    if (!retirada) return
    const id = setTimeout(() => setRetirada(null), 5000)
    return () => clearTimeout(id)
  }, [retirada])

  usePreventRemove(sinGuardar, ({ repeat }) => {
    salida.current = repeat
    setSaliendo(true)
  })
  useEffect(() => {
    if (Platform.OS !== "web" || !sinGuardar) return
    const impedir = (evento: BeforeUnloadEvent): void => {
      evento.preventDefault()
      evento.returnValue = ""
    }
    globalThis.addEventListener("beforeunload", impedir)
    return () => globalThis.removeEventListener("beforeunload", impedir)
  }, [sinGuardar])
  useEffect(() => {
    if (!salidaAutorizada) return
    const continuar = salida.current
    salida.current = null
    continuar?.()
  }, [salidaAutorizada])
  const pedirSalida = (): void => {
    if (sinCambios) volver()
    else {
      salida.current = volver
      setSaliendo(true)
    }
  }

  // Una asignación que no llegó a confirmarse se recupera con su misma operación.
  useEffect(() => {
    const control = new AbortController()
    const { signal } = control
    setRecuperado(false)
    setErrorRecuperacion("")
    void almacen
      .leer(cuentaId, clave, PendienteSchema)
      .then(async (guardado) => {
        if (signal.aborted) return
        if (origen) {
          if (guardado) {
            setErrorRecuperacion(
              "Hay una publicación sin confirmar. Revisa el plan pendiente desde la ficha antes de preparar otra semana.",
            )
            return
          }
          const [anterior, general, plan] = await Promise.all([
            almacen.leer(cuentaId, claveBorrador, BorradorSchema),
            almacen.leer(cuentaId, claveGeneral, BorradorSchema),
            planDePartida(api, clienteId, signal),
          ])
          if (signal.aborted) return
          let copia = anterior
          if (!copia) {
            const { nombre, patron } = origen.plantilla
            const datos = await fichasDelPatron(patron, catalogo, {}, signal)
            if (signal.aborted) return
            fichas.current = datos.fichas
            copia = {
              v: 1,
              nombre,
              semanaInicial: sumarDias(lunesDeSemana(), 7),
              semanas: "1",
              dias: patron.sesiones.map((s) => desdeSesionEnRutina(s, datos.nombres, datos.fichas)),
              bloque: BLOQUE_VACIO,
            }
            if (datos.retirados.length)
              setError(
                `Sustituye los ejercicios retirados antes de publicar: ${datos.retirados.join(", ")}`,
              )
          }
          copiaAlAbrir.current = anterior
          ultimaCopia.current = anterior
          if (anterior || general || plan)
            elegirInicio({ copia, recuperada: !!anterior, otroBorrador: !!general, plan })
          else recuperarBorrador(copia)
          setRecuperado(true)
          return
        }
        setRecuperado(true)
        if (!guardado) {
          // Sin publicación pendiente: puede haber un plan a medias de antes de que se cerrase la app.
          void almacen
            .leer(cuentaId, claveBorrador, BorradorSchema)
            .then((copia) => {
              if (!signal.aborted && copia) setBorrador(copia)
            })
            .catch(() => undefined)
          return
        }
        const { solicitud, nombres } = guardado
        publicacionRecuperada.current = true
        const recuperados = solicitud.patron.sesiones.map((s) => desdeSesionEnRutina(s, nombres))
        setNombre(solicitud.nombre)
        setSemanaInicial(solicitud.semanaInicial)
        setSemanas(String(solicitud.semanas))
        setDias(recuperados)
        setActivo(recuperados[0]?.id ?? "")
        setBloque(solicitud.bloque ?? BLOQUE_VACIO)
        setPendiente(solicitud)
        setAviso("Hay una publicación sin confirmar: reintenta y no se duplicará.")
      })
      .catch(() => {
        if (!signal.aborted)
          setErrorRecuperacion(
            origen
              ? "No se pudo abrir la plantilla o comprobar los planes y borradores. Reintenta sin perder tus cambios."
              : "No se pudo recuperar la publicación pendiente. Reintenta antes de crear otro plan.",
          )
      })
    return () => control.abort()
  }, [
    almacen,
    cuentaId,
    clave,
    claveBorrador,
    claveGeneral,
    intentoRecuperacion,
    origen,
    api,
    catalogo,
    clienteId,
  ])

  // El plan que cubra el lunes siguiente o, si acaba antes, el de esta semana.
  useEffect(() => {
    if (origen) return
    const control = new AbortController()
    void planDePartida(api, clienteId, control.signal)
      .then((base) => {
        if (!control.signal.aborted) setPublicado(base)
      })
      .catch(() => undefined) // Es un atajo: sin él se sigue pudiendo crear el plan.
    return () => control.abort()
  }, [api, clienteId, origen])

  const actualizarCopia = async (siguiente: Borrador | null): Promise<boolean> => {
    const escribir = () =>
      siguiente
        ? almacen.guardar(cuentaId, claveBorrador, siguiente)
        : almacen.borrar(cuentaId, claveBorrador)
    // Al reintentar desde la ficha, la publicación puede proceder de otro
    // editor. El borrador general no pertenece necesariamente a esa operación.
    if (!origen && !publicacionRecuperada.current) {
      await escribir()
      return true
    }
    // Dos pestañas pueden abrir el mismo enlace. Comprobar y escribir bajo el
    // mismo candado también al salir, para no retirar una versión ajena.
    return conRecursoLocalExclusivo(`ao-${cuentaId}-${claveBorrador}`, async () => {
      const actual = await almacen.leer(cuentaId, claveBorrador, BorradorSchema)
      if (JSON.stringify(actual) !== JSON.stringify(ultimaCopia.current)) return false
      await escribir()
      ultimaCopia.current = siguiente
      return true
    })
  }

  // Autoguardado: sin esperar a «Publicar». Mientras haya una copia anterior sin decidir
  // no se pisa, para que no se pierda si el entrenador cierra sin recuperarla.
  useEffect(() => {
    if (!recuperado || pendiente !== null || salidaAutorizada || borrador !== null || sinCambios)
      return
    const id = setTimeout(() => {
      void actualizarCopia({ v: 1, nombre, semanaInicial, semanas, dias, bloque })
        .then((guardada) => {
          if (!guardada)
            setError(
              "Otra pantalla ha cambiado esta copia. Para conservar tu edición, guárdala como plantilla antes de salir.",
            )
        })
        .catch(() => {
          if (origen)
            setError(
              "No se pudo guardar la copia en el dispositivo. Guarda la edición como plantilla antes de salir.",
            )
        })
    }, 800)
    return () => clearTimeout(id)
  }, [
    nombre,
    semanaInicial,
    semanas,
    dias,
    bloque,
    sinCambios,
    recuperado,
    pendiente,
    salidaAutorizada,
    borrador,
  ])
  // Al descartar una edición de la copia privada se recupera la versión que se abrió.
  useEffect(() => {
    if (!salidaAutorizada) return
    void actualizarCopia(copiaAlAbrir.current).catch(() => undefined)
  }, [salidaAutorizada])
  const recuperarBorrador = (copia: Borrador): void => {
    setRetirada(null)
    setNombre(copia.nombre)
    setSemanaInicial(copia.semanaInicial)
    setSemanas(copia.semanas)
    setDias(copia.dias)
    setActivo(copia.dias[0]!.id)
    setBloque(copia.bloque)
    setBorrador(null)
  }
  const descartarBorrador = (): void => {
    void almacen.borrar(cuentaId, claveBorrador).catch(() => undefined)
    setBorrador(null)
  }

  const dia = dias.find((d) => d.id === activo) ?? dias[0]!
  const cambiarDia = (cambio: Partial<DiaDelConstructor>): void =>
    setDias((todos) => todos.map((d) => (d.id === dia.id ? { ...d, ...cambio } : d)))
  const cambiarEjercicio = (id: string, cambio: Partial<EjercicioDelConstructor>): void =>
    cambiarDia({ ejercicios: dia.ejercicios.map((e) => (e.id === id ? { ...e, ...cambio } : e)) })
  const quitarDia = (): void => {
    setRetirada(null)
    setAjustando(null)
    setHojaEjercicio(false)
    const resto = dias.filter((d) => d.id !== dia.id)
    setDias(resto)
    setActivo(resto[0]!.id)
  }
  const quitar = (id: string): void => {
    const indice = dia.ejercicios.findIndex((e) => e.id === id)
    const elemento = dia.ejercicios[indice]
    if (!elemento) return
    retiradaId.current++
    retiradaInicio.current = Date.now()
    setRetirada({ tipo: "ejercicio", indice, elemento, diaId: dia.id })
    cambiarDia({ ejercicios: dia.ejercicios.filter((e) => e.id !== id) })
    if (elegido === id) setElegido(null)
    setAjustando(null)
  }
  const duplicarElegido = (id: string): void => {
    const indice = dia.ejercicios.findIndex((e) => e.id === id)
    const original = dia.ejercicios[indice]
    if (!original) return
    const copia = duplicarEjercicio(original, nuevoId)
    retiradaId.current++
    retiradaInicio.current = Date.now()
    setRetirada({
      tipo: "copia",
      mensaje: `Copia de ${original.nombre} añadida`,
      diaId: dia.id,
      ejercicioId: copia.id,
    })
    cambiarDia({
      ejercicios: [
        ...dia.ejercicios.slice(0, indice + 1),
        copia,
        ...dia.ejercicios.slice(indice + 1),
      ],
    })
    setAjustando(null)
    setHojaEjercicio(false)
    setElegido(copia.id)
  }
  const duplicarDelDia = (): void => {
    const libre = [1, 2, 3, 4, 5, 6, 7].find((n) => !dias.some((d) => d.diaSemana === n))
    if (libre === undefined) return
    const copia = duplicarDia(dia, nuevoId, libre)
    retiradaId.current++
    retiradaInicio.current = Date.now()
    setRetirada({
      tipo: "copia",
      mensaje: `Día «${dia.nombre || "sin nombre"}» duplicado`,
      diaId: copia.id,
    })
    setDias((todos) => [...todos, copia])
    setActivo(copia.id)
    setElegido(null)
    setAnadiendo(null)
    setAjustando(null)
    setHojaEjercicio(false)
  }
  const quitarFase = (indice: number): void => {
    retiradaId.current++
    retiradaInicio.current = Date.now()
    const elemento = bloque.fases[indice]!
    setRetirada(
      elemento.nombre.trim() || elemento.detalle?.trim() || elemento.ajustes !== undefined
        ? { tipo: "fase", indice, elemento }
        : null,
    )
    setBloque((actual) => ({ ...actual, fases: actual.fases.filter((_, n) => n !== indice) }))
  }
  const quitarDeporte = (indice: number): void => {
    retiradaId.current++
    retiradaInicio.current = Date.now()
    const elemento = bloque.deportes[indice]!
    setRetirada(elemento.nombre.trim() ? { tipo: "deporte", indice, elemento } : null)
    setBloque((actual) => ({ ...actual, deportes: actual.deportes.filter((_, n) => n !== indice) }))
  }
  const deshacer = (): void => {
    if (!retirada || retiradaDeshecha.current === retirada) return
    retiradaDeshecha.current = retirada
    if (retirada.tipo === "copia") {
      const { diaId, ejercicioId } = retirada
      if (ejercicioId !== undefined) {
        setDias((actuales) =>
          actuales.map((d) =>
            d.id === diaId
              ? { ...d, ejercicios: d.ejercicios.filter((e) => e.id !== ejercicioId) }
              : d,
          ),
        )
        if (elegido === ejercicioId) setElegido(null)
        setAjustando(null)
      } else if (dias.some((d) => d.id === diaId) && dias.length > 1) {
        const resto = dias.filter((d) => d.id !== diaId)
        setDias(resto)
        if (activo === diaId) setActivo(resto[0]!.id)
        setAjustando(null)
      }
      setRetirada(null)
      return
    }
    const { indice } = retirada
    // Insertar en el estado actual conserva lo editado desde la retirada.
    if (retirada.tipo === "ejercicio") {
      const ejercicio = retirada.elemento
      setDias((actuales) =>
        actuales.map((d) =>
          d.id === retirada.diaId
            ? {
                ...d,
                ejercicios: [
                  ...d.ejercicios.slice(0, indice),
                  ejercicio,
                  ...d.ejercicios.slice(indice),
                ],
              }
            : d,
        ),
      )
    } else if (retirada.tipo === "fase") {
      const fase = retirada.elemento
      setBloque((actual) => ({
        ...actual,
        fases: [...actual.fases.slice(0, indice), fase, ...actual.fases.slice(indice)],
      }))
    } else {
      const deporte = retirada.elemento
      setBloque((actual) => ({
        ...actual,
        deportes: [...actual.deportes.slice(0, indice), deporte, ...actual.deportes.slice(indice)],
      }))
    }
    setRetirada(null)
  }
  const barraDeshacer = retirada && (
    <AvisoDeshacer
      key={retiradaId.current}
      mensaje={
        retirada.tipo === "fase"
          ? `Fase «${retirada.elemento.nombre || "Sin nombre"}» quitada`
          : retirada.tipo === "copia"
            ? retirada.mensaje
            : `${retirada.elemento.nombre} quitado`
      }
      alDeshacer={deshacer}
      id={retiradaId.current}
      iniciadoEn={retiradaInicio.current}
      alExpirar={() => setRetirada(null)}
      animar={!ajustando && !datosBloque && !hojaEjercicio}
    />
  )
  const mover = (id: string, desplazamiento: number): void => {
    const lista = [...dia.ejercicios]
    const i = lista.findIndex((e) => e.id === id)
    const seccion = lista[i]?.seccion
    let j = i + desplazamiento
    while (j >= 0 && j < lista.length && lista[j]!.seccion !== seccion) j += desplazamiento
    if (i < 0 || j < 0 || j >= lista.length) return
    ;[lista[i], lista[j]] = [lista[j]!, lista[i]!]
    cambiarDia({ ejercicios: lista })
  }
  const ejercicioElegido = dia.ejercicios.find((e) => e.id === elegido) ?? null
  const ejercicioAjustado = dia.ejercicios.find((e) => e.id === ajustando?.id) ?? null
  const abrirEjercicio = (id: string): void => {
    setAjustando(null)
    setElegido(id)
    setHojaEjercicio(true)
  }

  const sesionesDelPlan = (): AsignarPlan["patron"]["sesiones"] =>
    dias.map((d) => {
      try {
        return aSesionEnRutina(d, nuevoId)
      } catch (fallo) {
        setActivo(d.id)
        if (fallo instanceof z.ZodError) {
          const ruta = fallo.issues[0]?.path ?? []
          const indice = ruta[0] === "ejercicios" && typeof ruta[1] === "number" ? ruta[1] : null
          const ejercicio = indice === null ? undefined : d.ejercicios[indice]
          setElegido(ejercicio?.id ?? null)
          const errorDelCampo = new z.ZodError(
            fallo.issues.map((issue) => ({
              ...issue,
              path: ejercicio ? issue.path.slice(2) : issue.path,
            })),
          )
          throw new Error(
            `${NOMBRES_DE_DIA[d.diaSemana - 1]} · ${d.nombre || "Sin nombre"}${ejercicio ? ` · ${ejercicio.nombre}` : ""} · ${errorDeValidacion(errorDelCampo)}`,
          )
        }
        throw new Error(
          `${NOMBRES_DE_DIA[d.diaSemana - 1]} · ${d.nombre || "Sin nombre"}: ${fallo instanceof Error ? fallo.message : "Revisa este día."}`,
        )
      }
    })

  const construir = (operacionId: string): AsignarPlan => {
    const sesiones = sesionesDelPlan()
    const repetidos = sesiones.map((s) => s.diaSemana)
    if (new Set(repetidos).size !== repetidos.length)
      throw new Error("Hay dos días en el mismo día de la semana.")
    return AsignarPlanSchema.parse({
      operacionId,
      nombre: nombre.trim() || sesiones[0]!.nombre,
      semanaInicial,
      semanas: Number(semanas),
      patron: { sesiones },
      ...(tieneBloque(bloque) && { bloque }),
    })
  }

  /** Con el diálogo ya abierto: el plan no se puede editar mientras se consulta. */
  const comprobar = async ({ semanaInicial: desde, semanas: total }: AsignarPlan) => {
    comprobacion.current?.abort()
    setCoinciden([])
    setCoexistencia(partiendo ? "sustituir" : null)
    if (!api.coincidencias) return
    const control = new AbortController()
    comprobacion.current = control
    setComprobando(true)
    const planes = await api.coincidencias(clienteId, desde, total, control.signal).then(
      (respuesta) => respuesta.planes,
      () => null,
    )
    if (control.signal.aborted) return
    setCoinciden(planes)
    setComprobando(false)
  }
  const cancelarPublicacion = (): void => {
    comprobacion.current?.abort()
    setComprobando(false)
    setConfirmando(null)
  }

  const preparar = (lugar: LugarDelMensaje = "cabecera"): void => {
    if (!ajusteValido) return
    setAjustando(null)
    setLugarDelMensaje(lugar)
    setError("")
    try {
      const solicitud = pendiente ?? construir(nuevoId())
      setConfirmando(solicitud)
      // Una publicación pendiente ya lleva su elección y puede estar aplicada.
      if (pendiente === null) void comprobar(solicitud)
    } catch (e) {
      setError(
        e instanceof z.ZodError
          ? errorDeValidacion(e)
          : e instanceof Error
            ? e.message
            : "Revisa el plan.",
      )
    }
  }

  const previsualizar = (): void => {
    if (!ajusteValido) return
    setAjustando(null)
    setLugarDelMensaje("cabecera")
    try {
      construir(nuevoId())
      setComoCliente(true)
      setError("")
    } catch {
      setError("Revisa el plan antes de previsualizar: el lunes y los objetivos deben ser válidos.")
    }
  }

  const publicar = async (solicitud: AsignarPlan): Promise<void> => {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(true)
    setError("")
    try {
      await conRecursoLocalExclusivo(`ao-publicacion-${cuentaId}-${clienteId}`, async () => {
        const guardado = await almacen.leer(cuentaId, clave, PendienteSchema)
        if (guardado && guardado.solicitud.operacionId !== solicitud.operacionId) {
          if (!origen) {
            publicacionRecuperada.current = true
            setPendiente(guardado.solicitud)
          }
          setConfirmando(null)
          setError("Hay otra publicación pendiente. Confirma el plan guardado antes de crear otro.")
          return
        }
        await almacen.guardar(cuentaId, clave, {
          solicitud,
          nombres: nombresDeEjercicios(dias),
        })
        setPendiente(solicitud)
        await api.asignar(clienteId, solicitud)
        await almacen.borrar(cuentaId, clave)
        setConfirmando(null)
        copiaAlAbrir.current = null
        salida.current = terminado
        setSalidaAutorizada(true)
      })
    } catch (fallo) {
      setConfirmando(null)
      setError(
        fallo instanceof ErrorDePeticion
          ? fallo.message
          : "No se pudo confirmar la publicación. Reintenta: se conserva la misma operación para no duplicarla.",
      )
      if (
        fallo instanceof ErrorDePermiso ||
        (fallo instanceof ErrorDelServidor &&
          fallo.codigo >= 400 &&
          fallo.codigo < 500 &&
          fallo.codigo !== 401)
      ) {
        try {
          await almacen.borrar(cuentaId, clave)
          setPendiente(null)
        } catch {
          setError("No se pudo limpiar la publicación pendiente. Reintenta antes de editar.")
        }
      }
    } finally {
      enCurso.current = false
      setOcupado(false)
    }
  }

  const guardarPlantilla = useEnvioUnico(async (): Promise<void> => {
    if (!ajusteValido) return
    setLugarDelMensaje("plantilla")
    setGuardandoPlantilla(true)
    setError("")
    setAviso("")
    try {
      const sesiones = sesionesDelPlan()
      await rutinas.crear({ nombre: nombre.trim() || sesiones[0]!.nombre, patron: { sesiones } })
      setAviso("Guardado como plantilla en Rutinas.")
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof z.ZodError)
          ? e.message
          : "No se pudo guardar la plantilla.",
      )
    } finally {
      setGuardandoPlantilla(false)
    }
  })

  const cerrarPlantillas = (): void => {
    operacionPlantilla.current?.abort()
    operacionPlantilla.current = null
    mostrarCarga(null)
    setPlantillas(false)
  }

  const elegirPlantilla = async (
    rutina: Pick<RutinaGuardada, "nombre"> & { patron?: PatronRutina },
    plan?: PlanVigente,
  ): Promise<void> => {
    if (operacionPlantilla.current) return
    const operacion = new AbortController()
    operacionPlantilla.current = operacion
    setLugarDelMensaje("cabecera")
    setPlantillas(true)
    mostrarCarga(rutina.nombre)
    setError("")
    setAviso("")
    try {
      const patron = rutina.patron ?? (await api.leerPlan!(plan!.id, operacion.signal)).patron
      const {
        nombres,
        retirados,
        fichas: guardadas,
      } = await fichasDelPatron(patron, catalogo, {}, operacion.signal)
      if (operacion.signal.aborted) return
      fichas.current = guardadas
      const cargados = patron.sesiones.map((s) => desdeSesionEnRutina(s, nombres, guardadas))
      setPartiendo(plan !== undefined)
      if (plan) {
        const resto = continuarPlan(plan, semanaInicial)
        setSemanas(String(resto.semanas))
        setBloque(resto.bloque ?? BLOQUE_VACIO)
        setAviso(
          resto.transcurridas > 0
            ? `Tienes el plan desde su semana ${resto.transcurridas + 1}. Los ajustes hechos en sesiones sueltas no se copian.`
            : "Tienes el plan completo. Los ajustes hechos en sesiones sueltas no se copian.",
        )
      }
      setDias(cargados)
      setRetirada(null)
      setElegido(null)
      setActivo(cargados[0]?.id ?? "")
      setNombre(rutina.nombre)
      if (retirados.length > 0)
        setError(`Sustituye los ejercicios retirados antes de publicar: ${retirados.join(", ")}`)
    } catch {
      if (!operacion.signal.aborted)
        setError(
          plan
            ? "No se pudo cargar el plan. Reintenta con conexión."
            : "No se pudo cargar la rutina. Reintenta con conexión.",
        )
    } finally {
      if (operacionPlantilla.current === operacion && !operacion.signal.aborted) {
        operacionPlantilla.current = null
        mostrarCarga(null)
        setPlantillas(false)
      }
    }
  }

  const abrirBiblioteca = (seccion: SeccionDeSesion) => {
    setAjustando(null)
    mostrarMapa(false)
    cambiarAperturaSelector((n) => n + 1)
    setAnadiendo(seccion)
  }
  const conEjercicios = dias.some((d) => d.ejercicios.length > 0)

  const libres = [1, 2, 3, 4, 5, 6, 7].filter((n) => !dias.some((d) => d.diaSemana === n))
  const seccionesVisibles = SECCIONES.filter(
    (s) =>
      s.seccion === "principal" ||
      dia.ejercicios.some((e) => e.seccion === s.seccion) ||
      (retirada?.tipo === "ejercicio" &&
        retirada.diaId === dia.id &&
        retirada.elemento.seccion === s.seccion) ||
      anadiendo === s.seccion,
  )
  const faltan = SECCIONES.filter((s) => !seccionesVisibles.includes(s))

  const panel = ejercicioElegido !== null && (
    <PanelEjercicio
      key={ejercicioElegido.id}
      ejercicio={ejercicioElegido}
      nombreCliente={nombreCliente}
      cambiar={cambiarEjercicio}
      verTecnica={() => {
        setHojaEjercicio(false)
        setTecnica(ejercicioElegido)
      }}
      duplicar={() => duplicarElegido(ejercicioElegido.id)}
      alListo={() => setHojaEjercicio(false)}
      alCambiarValidez={setAjusteValido}
    />
  )

  const mensaje = (
    <>
      {aviso !== "" && <Text style={s.aviso}>{aviso}</Text>}
      {error !== "" && <AvisoDeError mensaje={error} />}
    </>
  )

  if (!recuperado)
    return (
      <View style={s.contenido}>
        <BotonAtras etiqueta="Volver a la ficha" onPress={volver} />
        {errorRecuperacion ? (
          <>
            <AvisoDeError mensaje={errorRecuperacion} />
            <BotonSecundario
              texto="Reintentar recuperación"
              onPress={() => setIntentoRecuperacion((n) => n + 1)}
            />
          </>
        ) : (
          <GrupoEsqueletos>
            <View
              style={s.carga}
              accessibilityLabel="Cargando plan"
              accessibilityRole="progressbar"
            >
              <Esqueleto alto={44} />
              {[0, 1, 2, 3].map((n) => (
                <Esqueleto key={n} alto={72} />
              ))}
            </View>
          </GrupoEsqueletos>
        )}
      </View>
    )

  if (inicioPrivado && origen)
    return (
      <ScrollView contentContainerStyle={s.contenido}>
        <BotonAtras etiqueta="Volver a la ficha" onPress={volver} />
        <Text style={s.cliente}>{nombreCliente}</Text>
        <Titulo>{origen.plantilla.nombre}</Titulo>
        {inicioPrivado.plan && (
          <Text style={s.tenue}>El plan publicado «{inicioPrivado.plan.nombre}» se conserva.</Text>
        )}
        {inicioPrivado.otroBorrador && (
          <Text style={s.tenue}>Tu otro borrador seguirá guardado en este dispositivo.</Text>
        )}
        <Text style={s.aviso}>
          {inicioPrivado.recuperada
            ? "Ya tienes una copia privada de esta plantilla con cambios sin publicar."
            : "Puedes preparar una semana en una copia privada. El cliente no verá los cambios hasta que publiques."}
        </Text>
        <BotonPrincipal
          texto={inicioPrivado.recuperada ? "Retomar copia privada" : "Preparar una semana aparte"}
          onPress={() => {
            recuperarBorrador(inicioPrivado.copia)
            elegirInicio(null)
          }}
        />
        <BotonSecundario texto="Volver sin cambios" onPress={volver} />
      </ScrollView>
    )

  if (pendiente !== null) {
    return (
      <View style={s.contenido}>
        <BotonAtras etiqueta="Volver a la ficha" onPress={volver} />
        <Titulo>{pendiente.nombre}</Titulo>
        <Text style={s.aviso}>
          La publicación está pendiente de confirmar. Reintenta el plan guardado antes de editar: se
          conservan todas sus sesiones y series.
        </Text>
        {error !== "" && <AvisoDeError mensaje={error} />}
        <BotonPrincipal
          texto="Reintentar publicación"
          onPress={() => preparar()}
          deshabilitado={ocupado}
        />
        <Dialogo
          visible={confirmando !== null}
          titulo="¿Publicar el plan?"
          texto={`${sesionesDelBloque(pendiente)} de ${pendiente.nombre}.${pendiente.sustituir ? " Sustituye lo que falte del plan anterior." : ""}`}
          confirmar={ocupado ? "Publicando…" : "Publicar plan"}
          cancelar="Cancelar"
          ocupado={ocupado}
          alConfirmar={() => confirmando && void publicar(confirmando)}
          alCancelar={() => setConfirmando(null)}
        />
      </View>
    )
  }

  const BotonPublicar = conEjercicios ? BotonPrincipal : BotonSecundario
  const inicio = FechaAgendaSchema.safeParse(semanaInicial).success
    ? `empieza el ${fechaCorta(semanaInicial)}`
    : "fecha de inicio pendiente"
  const datosVisibles = `${nombreCliente} · ${inicio} · ${semanas || "?"} ${semanas === "1" ? "semana" : "semanas"}`
  return (
    <KeyboardAvoidingView
      style={s.raiz}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      enabled={ajustando === null}
    >
      <ScrollView
        testID="scroll-del-plan"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={cierreAlDesplazar}
        contentContainerStyle={[s.contenido, ajustando !== null && s.conAjuste]}
      >
        <View style={s.barraSuperior}>
          <BotonAtras etiqueta="Volver a la ficha" onPress={pedirSalida} />
          <View style={s.persona}>
            <Text style={s.cliente} numberOfLines={2}>
              {nombreCliente}
            </Text>
            {!sinCambios && <Text style={s.sinPublicar}>Sin publicar</Text>}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Usar plantilla"
            disabled={!ajusteValido || guardandoPlantilla}
            onPress={() => {
              setAjustando(null)
              setPlantillas(true)
            }}
            style={[s.plantillas, (!ajusteValido || guardandoPlantilla) && s.apagado]}
          >
            <Icono nombre="ejercicios" color={tema.acento} tamano={19} />
            <Text style={s.textoEnlace}>Usar plantilla</Text>
          </Pressable>
        </View>
        <View style={s.cabecera}>
          <View style={s.textos}>
            <TextInput
              accessibilityLabel="Nombre del bloque"
              value={nombre}
              onChangeText={setNombre}
              placeholder="Nombre del bloque"
              placeholderTextColor={tema.marcador}
              maxLength={120}
              style={s.titulo}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                Platform.OS === "web"
                  ? `Editar datos del bloque · ${datosVisibles}`
                  : "Editar datos del bloque"
              }
              accessibilityHint="Fecha de inicio, semanas y fases"
              onPress={() => {
                setAjustando(null)
                setDatosBloque(true)
              }}
              style={s.metadatos}
            >
              <Icono nombre="plan" color={tema.textoTenue} tamano={18} />
              <Text style={[s.tenue, s.flex]}>
                {inicio.charAt(0).toUpperCase() + inicio.slice(1)} · {semanas || "?"}{" "}
                {semanas === "1" ? "semana" : "semanas"}
              </Text>
              <Icono nombre="adelante" color={tema.acento} tamano={18} />
            </Pressable>
          </View>
        </View>
        {borrador && (
          <View style={s.recuperacion}>
            <Text style={s.aviso}>
              Tienes un plan sin publicar guardado en este dispositivo. ¿Quieres seguir con él?
            </Text>
            <BotonSecundario
              texto="Recuperar mi plan"
              onPress={() => recuperarBorrador(borrador)}
            />
            <BotonSecundario texto="Empezar de cero" onPress={descartarBorrador} />
          </View>
        )}

        {publicado && api.leerPlan && !borrador && sinCambios && (
          <View style={s.partida}>
            <View style={s.flex}>
              <Text style={s.cliente}>{publicado.nombre}</Text>
              <Text style={s.tenue}>
                Plan publicado hasta el{" "}
                {fechaCorta(sumarDias(publicado.semanaInicial, publicado.semanas * 7 - 1))}
              </Text>
            </View>
            <Enlace
              texto="Partir de él"
              etiqueta={`Partir del plan ${publicado.nombre}`}
              onPress={() => void elegirPlantilla({ nombre: publicado.nombre }, publicado)}
            />
          </View>
        )}

        <Hoja
          visible={plantillas}
          alCerrar={cerrarPlantillas}
          titulo={cargandoPlantilla === null ? "Usar plantilla" : "Cargando"}
        >
          {cargandoPlantilla !== null ? (
            <View style={s.carga}>
              <Text style={s.cliente} accessibilityLiveRegion="polite">
                Cargando {cargandoPlantilla}…
              </Text>
              <Esqueleto alto={72} />
              <BotonSecundario texto="Cancelar carga" onPress={cerrarPlantillas} sinMargen />
            </View>
          ) : (
            <ListadoDeRutinas
              api={rutinas}
              elegir={(r) => {
                if (sinCambios) void elegirPlantilla(r)
                else {
                  setPlantillas(false)
                  setSustituyendoPor(r)
                }
              }}
            />
          )}
        </Hoja>

        <Hoja
          visible={datosBloque}
          alCerrar={() => setDatosBloque(false)}
          titulo="Datos del bloque"
        >
          <View style={s.datosHoja}>
            <View style={s.datos}>
              <View style={[s.dato, s.datoAncho]}>
                <Text style={s.tenue}>Lunes de inicio</Text>
                <SelectorDeLunes valor={semanaInicial} cambiar={setSemanaInicial} />
              </View>
              <View style={s.dato}>
                <Text style={s.tenue}>Semanas</Text>
                <TextInput
                  accessibilityLabel="Número de semanas"
                  value={semanas}
                  onChangeText={setSemanas}
                  keyboardType="number-pad"
                  maxLength={2}
                  style={[s.campo, s.corto]}
                />
              </View>
            </View>
            <EditorDeBloque
              bloque={bloque}
              semanas={Number(semanas) || 1}
              cambiar={setBloque}
              quitarFase={quitarFase}
              quitarDeporte={quitarDeporte}
              avisoFases={retirada?.tipo === "fase" ? barraDeshacer : null}
              avisoDeportes={retirada?.tipo === "deporte" ? barraDeshacer : null}
            />
            <BotonSecundario texto="Listo" onPress={() => setDatosBloque(false)} sinMargen />
          </View>
        </Hoja>

        <View style={s.diasFila}>
          <View style={s.flex}>
            <Pestanas
              variante="pil"
              compactas
              opciones={[...dias]
                .sort((a, b) => a.diaSemana - b.diaSemana)
                .map((d) => {
                  const diaCorto = NOMBRES_DE_DIA[d.diaSemana - 1]!.slice(0, 3).replace(/^./, (c) =>
                    c.toUpperCase(),
                  )
                  return {
                    valor: d.id,
                    texto: `${diaCorto} · ${d.nombre || "Sin nombre"}`,
                    textoCorto: diaCorto,
                  }
                })}
              activa={dia.id}
              cambiar={(id) => {
                setActivo(id)
                setElegido(null)
                setAnadiendo(null)
                setAjustando(null)
                setHojaEjercicio(false)
              }}
            />
          </View>
          {libres.length > 0 && (
            <Enlace
              texto="+ Día"
              etiqueta="Añadir día"
              onPress={() => {
                const nuevo = nuevoDia(nuevoId, libres[0]!)
                setDias((todos) => [...todos, nuevo])
                setActivo(nuevo.id)
                setElegido(null)
                setAjustando(null)
              }}
            />
          )}
        </View>

        <View style={s.diaCabecera}>
          <TextInput
            accessibilityLabel="Nombre del día"
            value={dia.nombre}
            onChangeText={(v) => cambiarDia({ nombre: v })}
            placeholder="Nombre del día"
            placeholderTextColor={tema.marcador}
            maxLength={120}
            style={[s.campo, s.nombreDia]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Editar datos del día"
            style={s.editarDia}
            onPress={() => {
              setAjustando(null)
              setDatosDia(true)
            }}
          >
            <Text style={s.textoEditar}>···</Text>
          </Pressable>
        </View>
        <Hoja visible={datosDia} alCerrar={() => setDatosDia(false)} titulo="Datos del día">
          <View style={s.ajustesDia}>
            <View style={s.grupoDatos}>
              <Text style={s.etiquetaDatos}>Día de la semana</Text>
              <View
                testID="selector-dia-semana"
                style={[s.semana, semanaEstrecha && s.semanaEstrecha]}
                accessibilityRole="radiogroup"
                accessibilityLabel="Día de la semana"
              >
                {NOMBRES_DE_DIA.map((nombre, i) => {
                  const n = i + 1
                  const ocupadoPorOtro = dias.some((d) => d.diaSemana === n && d.id !== dia.id)
                  const elegidoDia = dia.diaSemana === n
                  return (
                    <Pressable
                      key={nombre}
                      accessibilityRole="radio"
                      aria-checked={elegidoDia}
                      accessibilityState={{ checked: elegidoDia, disabled: ocupadoPorOtro }}
                      accessibilityLabel={nombre}
                      disabled={ocupadoPorOtro}
                      onPress={() => cambiarDia({ diaSemana: n })}
                      style={[
                        s.diaSemana,
                        semanaEstrecha && s.diaAncho,
                        elegidoDia && s.diaElegido,
                        ocupadoPorOtro && s.apagado,
                      ]}
                    >
                      <Text style={[s.textoDia, elegidoDia && s.textoDiaElegido]}>
                        {nombre.slice(0, 3)}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
            <View style={s.grupoDatos}>
              <Text style={s.etiquetaDatos}>Minutos por bloque</Text>
              <View style={s.datos}>
                {(["calentamiento", "fuerza", "cardio", "calma"] as const).map((parte) => (
                  <View key={parte} style={[s.dato, s.minutos]}>
                    <Text style={s.tenue}>
                      {parte === "calentamiento"
                        ? "Calentar"
                        : parte[0]!.toUpperCase() + parte.slice(1)}
                    </Text>
                    <TextInput
                      accessibilityLabel={`Minutos de ${parte}`}
                      value={dia.partes[parte]}
                      onChangeText={(v) => cambiarDia({ partes: { ...dia.partes, [parte]: v } })}
                      placeholder="—"
                      placeholderTextColor={tema.marcador}
                      maxLength={20}
                      style={s.campo}
                    />
                  </View>
                ))}
              </View>
            </View>
            <View style={s.grupoDatos}>
              <Text style={s.etiquetaDatos}>Nota para el cliente</Text>
              <TextInput
                accessibilityLabel="Nota del día para el cliente"
                value={dia.nota}
                onChangeText={(v) => cambiarDia({ nota: v })}
                placeholder="Opcional"
                placeholderTextColor={tema.marcador}
                maxLength={300}
                multiline
                style={[s.campo, s.notaDelDia]}
              />
            </View>
            <BotonSecundario texto="Listo" onPress={() => setDatosDia(false)} sinMargen />
          </View>
        </Hoja>
        {(dias.length > 1 || dia.ejercicios.length > 0) && (
          <View style={s.accionesDia}>
            {libres.length > 0 && <Enlace texto="Duplicar día" onPress={duplicarDelDia} />}
            {dias.length > 1 && (
              <Enlace
                texto="Quitar día"
                onPress={() => (dia.ejercicios.length === 0 ? quitarDia() : setQuitandoDia(true))}
              />
            )}
          </View>
        )}

        <View style={s.cuerpo}>
          <View style={s.flex}>
            {seccionesVisibles.map(({ seccion, titulo }) => {
              const ejercicios = dia.ejercicios.filter((e) => e.seccion === seccion)
              const minutos =
                dia.partes[
                  seccion === "calentamiento"
                    ? "calentamiento"
                    : seccion === "circuito"
                      ? "cardio"
                      : "calma"
                ]
              const resumen =
                seccion === "principal"
                  ? `${ejercicios.reduce((total, e) => total + (Number(e.series) || 0), 0)} series`
                  : minutos
                    ? duracionDeParte(minutos)
                    : resumenDeSeccion(dia, seccion)
              return (
                <View key={seccion} style={s.seccion}>
                  <Titulo estilo={s.tituloSeccion} derecha={resumen}>
                    {seccion === "circuito" ? dia.circuito.nombre || titulo : titulo}
                  </Titulo>
                  {seccion === "circuito" && (
                    <View style={s.datos}>
                      <TextInput
                        accessibilityLabel="Nombre del circuito"
                        value={dia.circuito.nombre}
                        onChangeText={(v) =>
                          cambiarDia({ circuito: { ...dia.circuito, nombre: v } })
                        }
                        placeholder="Core"
                        placeholderTextColor={tema.marcador}
                        maxLength={30}
                        style={[s.campo, s.flex]}
                      />
                      <TextInput
                        accessibilityLabel="Vueltas del circuito"
                        value={dia.circuito.vueltas}
                        onChangeText={(v) =>
                          cambiarDia({ circuito: { ...dia.circuito, vueltas: v } })
                        }
                        placeholder="2"
                        placeholderTextColor={tema.marcador}
                        keyboardType="number-pad"
                        maxLength={2}
                        style={[s.campo, s.corto]}
                      />
                      <TextInput
                        accessibilityLabel="Descanso entre vueltas"
                        value={dia.circuito.descanso}
                        onChangeText={(v) =>
                          cambiarDia({ circuito: { ...dia.circuito, descanso: v } })
                        }
                        placeholder="60–90 s"
                        placeholderTextColor={tema.marcador}
                        maxLength={30}
                        style={[s.campo, s.flex]}
                      />
                    </View>
                  )}
                  {seccion === "principal" ? (
                    <TablaPrincipal
                      ejercicios={ejercicios}
                      elegido={elegido}
                      elegir={abrirEjercicio}
                      cambiar={cambiarEjercicio}
                      ajustar={(id, campo) => {
                        setElegido(id)
                        setAjustando({ id, campo })
                      }}
                      quitar={quitar}
                      mover={mover}
                      ancha={ancho}
                    />
                  ) : (
                    <ListaDeSeccion
                      ejercicios={ejercicios}
                      elegido={elegido}
                      elegir={abrirEjercicio}
                      cambiar={cambiarEjercicio}
                      quitar={quitar}
                    />
                  )}
                  <Pressable
                    style={s.agregar}
                    accessibilityRole="button"
                    accessibilityLabel="Añadir ejercicio"
                    onPress={() => abrirBiblioteca(seccion)}
                  >
                    <Text style={s.textoEnlace}>+ Añadir ejercicio</Text>
                  </Pressable>
                </View>
              )
            })}
            {faltan.length > 0 && (
              <View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: otrasPartes }}
                  aria-expanded={otrasPartes}
                  onPress={() => verPartes(!otrasPartes)}
                  style={s.filaOtras}
                >
                  <Text style={[s.cliente, s.flex]}>Otras partes de la sesión</Text>
                  <View style={{ transform: [{ rotate: otrasPartes ? "-90deg" : "90deg" }] }}>
                    <Icono nombre="adelante" color={tema.acento} tamano={18} />
                  </View>
                </Pressable>
                {otrasPartes &&
                  faltan.map(({ seccion, titulo }) => (
                    <Enlace
                      key={seccion}
                      texto={`Añadir ${titulo.toLowerCase()}`}
                      onPress={() => abrirBiblioteca(seccion)}
                    />
                  ))}
              </View>
            )}
          </View>
        </View>
        {conEjercicios && (
          <View testID="acciones-del-dia" style={s.compartir}>
            <BotonEnlace
              texto={guardandoPlantilla ? "Guardando plantilla…" : "Guardar como plantilla"}
              ocupado={guardandoPlantilla}
              deshabilitado={!ajusteValido}
              onPress={guardarPlantilla}
            />
            {lugarDelMensaje === "plantilla" && mensaje}
            <BotonExportarRutina
              deshabilitado={!ajusteValido}
              preparar={async (signal) => {
                const { nombre, patron, semanas, semanaInicial, bloque } = construir(nuevoId())
                // En una recuperación sin cobertura siguen disponibles las dosis y nombres locales.
                const tecnicas = await fichasDelPatron(
                  patron,
                  catalogo,
                  fichas.current,
                  signal,
                ).then(
                  (r) => r.fichas,
                  () => fichas.current,
                )
                return {
                  nombre,
                  patron,
                  nombres: nombresDeEjercicios(dias),
                  fichas: tecnicas,
                  plan: { cliente: nombreCliente, semanas, semanaInicial, bloque },
                }
              }}
            />
          </View>
        )}
      </ScrollView>
      <View testID="pie-del-plan" style={s.pie}>
        <Svg pointerEvents="none" style={s.degradadoPie} width="100%" height={20}>
          <Defs>
            <LinearGradient id="fondo-plan" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={tema.fondo} stopOpacity={0} />
              <Stop offset="1" stopColor={tema.fondo} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={20} fill="url(#fondo-plan)" />
        </Svg>
        {(retirada?.tipo === "ejercicio" || retirada?.tipo === "copia") &&
          ajustando === null &&
          barraDeshacer}
        {lugarDelMensaje !== "plantilla" && mensaje}
        <View style={s.botones}>
          <View style={s.boton}>
            <BotonSecundario
              texto="Ver como cliente"
              onPress={previsualizar}
              deshabilitado={!ajusteValido}
              compacto
              sinMargen
            />
          </View>
          <View style={s.boton}>
            <BotonPublicar
              texto="Publicar"
              onPress={() => preparar("pie")}
              deshabilitado={guardandoPlantilla || !ajusteValido}
              compacto
              sinMargen
            />
          </View>
        </View>
      </View>
      {ajustando && ejercicioAjustado && (
        <AjustePrescripcion
          key={`${ajustando.id}-${ajustando.campo}`}
          ejercicio={ejercicioAjustado}
          campo={ajustando.campo}
          cambiar={cambiarEjercicio}
          cerrar={() => setAjustando(null)}
          alCambiarValidez={setAjusteValido}
          margenInferior={96}
          aviso={
            retirada?.tipo === "ejercicio" || retirada?.tipo === "copia" ? barraDeshacer : null
          }
        />
      )}
      <Hoja
        visible={hojaEjercicio && ejercicioElegido !== null}
        alCerrar={() => setHojaEjercicio(false)}
        titulo="Editar ejercicio"
      >
        {panel}
      </Hoja>
      <Hoja
        listaPropia
        visible={anadiendo !== null}
        alCerrar={() => (mapaAbierto ? mostrarMapa(false) : setAnadiendo(null))}
        titulo={mapaAbierto ? "Mapa muscular" : "Ejercicios"}
      >
        {anadiendo !== null && (
          <View style={s.biblioteca}>
            <SelectorEjercicios
              key={aperturaSelector}
              api={catalogo}
              edicion={{
                mapa: { visible: mapaAbierto, mostrar: mostrarMapa },
                destino: [dia.nombre.trim(), SECCIONES.find((s) => s.seccion === anadiendo)?.titulo]
                  .filter(Boolean)
                  .join(" · "),
                ejercicios: dia.ejercicios,
                quitar: (id) =>
                  cambiarDia({ ejercicios: dia.ejercicios.filter((e) => e.id !== id) }),
                mover,
              }}
              // Varios seguidos sin cerrar la hoja: cada uno se suma al estado actual.
              elegir={(e) => {
                if ("instrucciones" in e) fichas.current[e.id] = e
                const nuevo = nuevoEjercicio(e, anadiendo, nuevoId)
                const diaId = dia.id
                setDias((todos) =>
                  todos.map((d) =>
                    d.id === diaId && d.ejercicios.length < 40
                      ? { ...d, ejercicios: [...d.ejercicios, nuevo] }
                      : d,
                  ),
                )
              }}
              alTerminar={() => setAnadiendo(null)}
            />
          </View>
        )}
      </Hoja>

      {comoCliente && (
        <VistaClientePlan
          nombreCliente={nombreCliente}
          clienteId={clienteId}
          dias={dias}
          semanaInicial={semanaInicial}
          semanas={Number(semanas)}
          bloque={bloque}
          nuevoId={nuevoId}
          leer={catalogo.leer}
          fichas={fichas.current}
          cerrar={() => setComoCliente(false)}
        />
      )}

      <Dialogo
        visible={confirmando !== null}
        titulo="¿Publicar el plan?"
        texto={
          confirmando
            ? `${nombreCliente} verá el plan en su app desde el ${fechaCorta(confirmando.semanaInicial)}. Incluye ${sesionesDelBloque(confirmando)} en ${confirmando.semanas} ${confirmando.semanas === 1 ? "semana" : "semanas"}.${coinciden === null ? " No se ha podido comprobar si ya tiene sesiones en esas fechas. Las que tenga se conservan." : ""}`
            : ""
        }
        confirmar={ocupado ? "Publicando…" : "Publicar plan"}
        cancelar="Cancelar"
        ocupado={ocupado}
        incompleto={comprobando || (!!coinciden?.length && coexistencia === null)}
        alConfirmar={() =>
          confirmando &&
          void publicar(
            coinciden?.length && coexistencia === "sustituir"
              ? { ...confirmando, sustituir: true }
              : confirmando,
          )
        }
        alCancelar={cancelarPublicacion}
      >
        {comprobando && (
          <Text style={s.tenue} accessibilityLiveRegion="polite">
            Comprobando si ya tiene sesiones en esas fechas…
          </Text>
        )}
        {!!coinciden?.length && (
          <PlanesCoincidentes
            planes={coinciden}
            elegida={coexistencia}
            elegir={setCoexistencia}
            deshabilitado={ocupado}
          />
        )}
      </Dialogo>
      <Dialogo
        visible={quitandoDia}
        titulo="¿Quitar este día?"
        texto={`Se eliminan los ${dia.ejercicios.length} ejercicios de «${dia.nombre || "Sin nombre"}». No se puede deshacer.`}
        confirmar="Quitar este día"
        cancelar="Conservarlo"
        peligro
        alConfirmar={() => {
          setQuitandoDia(false)
          quitarDia()
        }}
        alCancelar={() => setQuitandoDia(false)}
      />
      <Dialogo
        visible={sustituyendoPor !== null}
        titulo="¿Sustituir lo que has montado?"
        texto="Cargar la plantilla reemplaza los días y ejercicios que llevas montados. No se puede deshacer."
        confirmar="Sustituir por la plantilla"
        cancelar="Conservar lo mío"
        peligro
        alConfirmar={() => {
          const plantilla = sustituyendoPor
          setSustituyendoPor(null)
          if (plantilla) void elegirPlantilla(plantilla)
        }}
        alCancelar={() => setSustituyendoPor(null)}
      />
      <Dialogo
        visible={saliendo}
        titulo="¿Salir sin guardar el plan?"
        texto="Los cambios de este plan todavía no se han publicado. Si sales ahora se perderán."
        confirmar="Salir sin guardar"
        cancelar="Seguir editando"
        ocupado={ocupado}
        alConfirmar={() => {
          setSaliendo(false)
          setSalidaAutorizada(true)
        }}
        alCancelar={() => {
          salida.current = null
          setSaliendo(false)
        }}
      />
      {tecnica && (
        <VerTecnica
          cuenta={cuentaId}
          ejercicioId={tecnica.ejercicioId}
          nombre={tecnica.nombre}
          leer={catalogo.leer}
          almacen={almacenDispositivo}
          acceso={acceso}
          cerrar={() => setTecnica(null)}
        />
      )}
    </KeyboardAvoidingView>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    raiz: { flex: 1 },
    flex: { flex: 1 },
    contenido: {
      gap: 12,
      padding: 16,
      paddingTop: 8,
      width: "100%",
      maxWidth: 1000,
      alignSelf: "center",
    },
    conAjuste: { paddingBottom: 230 },
    barraSuperior: { flexDirection: "row", alignItems: "center", gap: 10 },
    persona: { flex: 1, minWidth: 0 },
    cliente: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 15 },
    sinPublicar: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 12 },
    plantillas: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      maxWidth: "50%",
      paddingHorizontal: 9,
      borderRadius: 12,
      backgroundColor: tema.acentoSuave,
    },
    textoEnlace: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 14, flexShrink: 1 },
    agregar: {
      minHeight: 49,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 13,
      backgroundColor: tema.acentoSuave,
      borderWidth: 1,
      borderColor: tema.borde,
    },
    filaOtras: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
    compartir: { gap: 8, paddingTop: 4, borderTopWidth: 1, borderTopColor: tema.borde },
    cabecera: { gap: 4 },
    textos: { gap: 0 },
    metadatos: { minHeight: 44, flexDirection: "row", gap: 8, alignItems: "center" },
    datosHoja: { gap: 24 },
    biblioteca: { flex: 1, minHeight: 0 },
    carga: { gap: 16 },
    titulo: {
      color: tema.texto,
      fontFamily: tema.fuentePortada,
      fontSize: 28,
      lineHeight: 36,
      minHeight: 44,
      textTransform: "uppercase",
      paddingVertical: 2,
    },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
    botones: { flexDirection: "row", gap: 8, width: "100%" },
    boton: { flex: 1, minWidth: 0 },
    recuperacion: { gap: 8 },
    partida: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingLeft: 14,
      paddingRight: 6,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: tema.superficie,
    },
    aviso: {
      backgroundColor: tema.exitoSuave,
      color: tema.texto,
      borderRadius: 12,
      padding: 12,
      fontFamily: tema.fuenteBoton,
    },
    datos: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 12 },
    dato: { gap: 4 },
    datoAncho: { width: "100%" },
    campo: {
      minHeight: 52,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      backgroundColor: tema.superficie,
      color: tema.texto,
      fontFamily: tema.fuenteTexto,
      fontSize: 15,
      paddingHorizontal: 12,
    },
    corto: { width: 72, textAlign: "center" },
    diasFila: { flexDirection: "row", alignItems: "center", gap: 12 },
    diaCabecera: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 12 },
    nombreDia: { flex: 1, minWidth: 0, fontFamily: tema.fuenteBoton },
    editarDia: { width: 44, minHeight: 44, justifyContent: "center", alignItems: "center" },
    textoEditar: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 24 },
    ajustesDia: { gap: 20 },
    grupoDatos: { gap: 10 },
    etiquetaDatos: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 15 },
    minutos: { flexBasis: "45%", flexGrow: 1, minWidth: 96 },
    notaDelDia: { paddingVertical: 12, textAlignVertical: "top" },
    semana: { flexDirection: "row", gap: 4 },
    semanaEstrecha: { flexWrap: "wrap", gap: 8 },
    diaAncho: { flexBasis: "22%", minWidth: 44 },
    diaSemana: {
      flexGrow: 1,
      flexBasis: 44,
      minWidth: 44,
      minHeight: 44,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      alignItems: "center",
      justifyContent: "center",
    },
    diaElegido: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    apagado: { opacity: 0.35 },
    textoDia: {
      textTransform: "capitalize",
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 14,
    },
    textoDiaElegido: { color: tema.acento },
    accionesDia: { flexDirection: "row", flexWrap: "wrap", gap: 20, justifyContent: "flex-end" },
    pie: {
      gap: 12,
      padding: 20,
      paddingTop: 12,
      backgroundColor: tema.fondo,
    },
    degradadoPie: { position: "absolute", top: -20, left: 0, right: 0 },
    cuerpo: { gap: 20 },
    tituloSeccion: {
      fontFamily: tema.fuenteTitulo,
      fontSize: 20,
      lineHeight: 24,
      textTransform: "uppercase",
    },
    seccion: { gap: 10, marginTop: 8 },
  }),
)
