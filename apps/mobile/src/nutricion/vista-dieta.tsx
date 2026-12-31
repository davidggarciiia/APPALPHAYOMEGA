import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native"
import type {
  Comida,
  ComidaRegistrada,
  DiaDeSeguimiento,
  DietaPublicada,
  DocumentoDieta,
  Suplemento,
} from "@alpha-omega/shared"
import type { ApiSeguimiento } from "../seguimiento/api"
import { BotonAtras } from "../entrenamiento/sesion/controles"
import { faltaDe } from "../lib/errores"
import { cambioDeSuplemento } from "./hoy-modelo"
import { HoyNutricion } from "./hoy-nutricion"
import type { AlmacenLocal } from "../entrenamiento/almacen-local"
import { diaDeAgenda, hoyAgenda, lunesDeSemana, sumarDias } from "../entrenamiento/fechas"
import { ErrorDeRed } from "../lib/http"
import { EstadoVacio } from "../componentes/estado-vacio"
import { AvisoDeError, BotonEnlace, BotonSecundario } from "../componentes/formulario"
import { Aviso } from "../componentes/aviso"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Pestanas } from "../componentes/piezas"
import { crearEstilos, oscuro } from "../tema"
import citricos from "../../assets/citricos.webp"
import { FotoPortada } from "../componentes/foto-portada"
import type { ApiNutricion } from "./api"
import { guardarCopia } from "./copia-local"
import { copiaTrasFallo, verificarTitular } from "./acceso-dieta"
import { useRelojDieta } from "./use-reloj-dieta"
import { DiaDieta } from "./dia-dieta"
import { ListaCompra } from "./lista-compra"

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const
const INICIALES = ["L", "M", "X", "J", "V", "S", "D"] as const

/** «Día de descanso» se repite siete veces en la tira: basta «Descanso». */
function nombreBreve(nombre: string): string {
  const breve = nombre.replace(/^d[ií]a (de )?/i, "")
  return breve.charAt(0).toLocaleUpperCase("es") + breve.slice(1)
}

function TiraDias({
  documento,
  dia,
  seleccionar,
}: {
  documento: DocumentoDieta
  dia: number
  seleccionar: (dia: number) => void
}): React.JSX.Element {
  const s = useEstilos()
  const tira = useRef<ScrollViewInstance>(null)
  const ancho = useRef(0)
  const centros = useRef<number[]>([])
  function centrar(indice: number): void {
    const centro = centros.current[indice]
    if (ancho.current && centro !== undefined)
      tira.current?.scrollTo({ x: Math.max(0, centro - ancho.current / 2), animated: false })
  }
  return (
    <ScrollView
      ref={tira}
      style={s.tira}
      onLayout={({ nativeEvent }) => {
        ancho.current = nativeEvent.layout.width
        centrar(dia)
      }}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.semana}
      accessibilityRole="tablist"
    >
      {INICIALES.map((inicial, n) => {
        const tipo = documento.tiposDeDia.find((t) => t.id === documento.semana[n])
        return (
          <Pressable
            key={n}
            onLayout={({ nativeEvent }) => {
              const { x, width } = nativeEvent.layout
              centros.current[n] = x + width / 2
              if (dia === n) centrar(n)
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: dia === n }}
            accessibilityLabel={
              Platform.OS === "web" ? undefined : `${DIAS[n]}: ${tipo?.nombre ?? "sin tipo"}`
            }
            aria-description={DIAS[n]}
            onPress={() => {
              centrar(n)
              seleccionar(n)
            }}
            style={[s.dia, dia === n && s.diaActivo]}
          >
            <Text style={[s.inicial, dia === n && s.inicialActiva]}>{inicial}</Text>
            <Text numberOfLines={1} style={s.tipoDia}>
              {tipo ? nombreBreve(tipo.nombre) : "—"}
            </Text>
            {dia === n && <View style={s.marcaDia} />}
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

/** 0 = lunes. La fecha es de calendario en Europe/Madrid, sin zona del teléfono. */
export function diaDeLaSemana(fecha: string): number {
  return (new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7
}

function fechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long" })
}

type Estado =
  | { fase: "cargando" }
  | { fase: "error"; mensaje: string }
  | {
      fase: "lista"
      dieta: DietaPublicada | null
      deNutricionista: boolean | null
      copiaDel: string | null
    }

/** «HH:MM» en la zona de la agenda. */
function horaActual(): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date())
}

/** Documento de una dieta publicada, con «Hoy» y «Semana». Lo usan cliente y profesional. */
export function DocumentoVisible({
  documento,
  diaInicial,
}: {
  documento: DocumentoDieta
  /** 0 = lunes. Si se indica y no es hoy, se abre en «Semana» con ese día elegido. */
  diaInicial?: number
}): React.JSX.Element {
  const s = useEstilos()
  const hoy = diaDeLaSemana(hoyAgenda())
  const [pestana, setPestana] = useState<"hoy" | "semana">(
    diaInicial !== undefined && diaInicial !== hoy ? "semana" : "hoy",
  )
  const [dia, setDia] = useState(diaInicial ?? hoy)
  const indice = pestana === "hoy" ? hoy : dia
  const tipo = documento.tiposDeDia.find((t) => t.id === documento.semana[indice])
  return (
    <View style={s.contenido}>
      <Pestanas
        opciones={[
          { valor: "hoy", texto: "Hoy" },
          { valor: "semana", texto: "Semana" },
        ]}
        activa={pestana}
        cambiar={setPestana}
      />
      {pestana === "semana" && <TiraDias documento={documento} dia={dia} seleccionar={setDia} />}
      <Text style={s.titulo} accessibilityRole="header">
        {pestana === "hoy" ? "Hoy" : DIAS[indice]} · {tipo?.nombre ?? "Sin pauta"}
      </Text>
      {tipo && <DiaDieta tipo={tipo} />}
      {documento.indicaciones.length > 0 && (
        <View style={s.pautas}>
          <View style={s.indicaciones}>
            {documento.indicaciones.map((indicacion, n) => (
              <View key={`${indicacion.titulo}-${n}`} style={s.indicacion}>
                <Text style={s.tituloIndicacion} accessibilityRole="header">
                  {indicacion.titulo}
                </Text>
                <Text style={s.textoIndicacion}>{indicacion.texto}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  )
}

type PropsVistaDieta = {
  clienteId: string
  cuenta: string
  api: ApiNutricion
  almacen: AlmacenLocal
  /** Para los suplementos del día. Sin él, la vista es de solo lectura. */
  seguimiento?: ApiSeguimiento
  abrirComida?: (comida: Comida, fecha: string) => void
}

/** La dieta vigente del cliente, con copia cifrada para leerla sin conexión. */
export function VistaDieta(props: PropsVistaDieta): React.JSX.Element {
  const { hoy, revision } = useRelojDieta("minuto")
  return (
    <VistaDietaDeCuenta
      key={JSON.stringify([props.cuenta, props.clienteId, hoy])}
      hoy={hoy}
      revision={revision}
      {...props}
    />
  )
}

function VistaDietaDeCuenta({
  hoy,
  revision,
  clienteId,
  cuenta,
  api,
  almacen,
  seguimiento,
  abrirComida,
}: PropsVistaDieta & { hoy: string; revision: number }): React.JSX.Element {
  const s = useEstilos()
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" })
  const [intento, setIntento] = useState(0)
  const [semana, setSemana] = useState(false)
  const [registradas, setRegistradas] = useState<ComidaRegistrada[] | null>(null)
  const [comidasLeidas, setComidasLeidas] = useState(false)
  const [comidaOcupada, setComidaOcupada] = useState<string | null>(null)
  const [reciente, setReciente] = useState<Comida | null>(null)
  const comidaGuardando = useRef(false)
  const versionComidas = useRef(0)
  // Los días que se pueden apuntar: los de esta semana hasta hoy y ayer, que el lunes es de la otra.
  const [dias, setDias] = useState<DiaDeSeguimiento[] | null>(null)
  const [aviso, setAviso] = useState("")
  const [guardandoSuplemento, setGuardandoSuplemento] = useState(false)
  const guardando = useRef(false)
  const versionDia = useRef(0)
  const colaCopia = useRef<Promise<void>>(Promise.resolve())
  const [fechaElegida, setFechaElegida] = useState<string | null>(null)
  const fecha = fechaElegida ?? hoy
  const diaVisible = diaDeLaSemana(fecha)
  const ayer = sumarDias(hoy, -1)
  const lunes = lunesDeSemana(hoy)
  const desde = ayer < lunes ? ayer : lunes
  const dia = dias?.find((d) => d.fecha === fecha) ?? null
  const diaCargado = dias !== null
  const elegirFecha = (nueva: string): void => {
    setFechaElegida(nueva)
    setReciente(null)
  }

  useFocusEffect(
    useCallback(() => {
      let vigente = true
      let versionCarga = 0
      const cancelacion = new AbortController()
      const cargar = async (): Promise<void> => {
        const version = ++versionCarga
        const actual = (): boolean => vigente && version === versionCarga
        // Sin vaciar lo ya mostrado: al recargar (foco, volver de segundo plano) las marcas
        // y los suplementos no pasan a «registro no disponible» mientras llega la respuesta.
        setAviso("")
        try {
          const { dieta, deNutricionista } = await api.vigente(clienteId, cancelacion.signal)
          if (!actual()) return
          verificarTitular(dieta, clienteId)
          setEstado({ fase: "lista", dieta, deNutricionista, copiaDel: null })
          setReciente(null)
          const lecturaDia = versionDia.current
          const lecturaComidas = versionComidas.current
          // Lo marcado estos días. Sin ello, la dieta se ve igual pero no se marca. Una lectura
          // anterior a un guardado, o que coincide con él, no pisa lo que acaba de guardarse.
          const vigenteComidas = (): boolean =>
            actual() && lecturaComidas === versionComidas.current && !comidaGuardando.current
          void api
            .comidas(clienteId, desde, hoy)
            .then(({ comidas }) => vigenteComidas() && setRegistradas(comidas))
            .catch(() => vigenteComidas() && setRegistradas(null))
            .finally(() => actual() && setComidasLeidas(true))
          void seguimiento
            ?.dias(clienteId, desde, hoy)
            .then(({ dias }) => {
              if (actual() && lecturaDia === versionDia.current && !guardando.current) setDias(dias)
            })
            .catch(() => {
              if (actual() && lecturaDia === versionDia.current && !guardando.current)
                setAviso("No se pudieron cargar tus registros. Revisa la conexión.")
            })
          // Si falla el guardado local, la dieta se sigue viendo: solo se pierde la copia.
          colaCopia.current = colaCopia.current
            .then(async () => {
              if (actual()) await guardarCopia(almacen, cuenta, dieta, deNutricionista)
            })
            .catch(() => undefined)
          await colaCopia.current
        } catch (error) {
          if (!actual()) return
          const copia = await copiaTrasFallo(error, almacen, cuenta, clienteId)
          if (!actual()) return
          setRegistradas(null)
          setComidasLeidas(true)
          setReciente(null)
          setEstado(
            copia
              ? {
                  fase: "lista",
                  dieta: copia.dieta,
                  deNutricionista: copia.deNutricionista ?? null,
                  copiaDel: copia.actualizadaEn,
                }
              : {
                  fase: "error",
                  mensaje:
                    error instanceof ErrorDeRed
                      ? "Necesitas conexión para descargar tu dieta la primera vez. Después podrás verla sin red."
                      : "No hemos podido cargar tu dieta.",
                },
          )
        }
      }
      void cargar()
      return () => {
        vigente = false
        cancelacion.abort()
      }
    }, [api, almacen, clienteId, cuenta, intento, seguimiento, desde, hoy, revision]),
  )

  if (estado.fase === "cargando") {
    return (
      <View
        style={s.contenido}
        accessibilityLabel="Cargando dieta"
        accessibilityState={{ busy: true }}
      >
        <GrupoEsqueletos>
          <View style={s.contenido}>
            <Esqueleto alto={248} radio={20} />
            {Array.from({ length: 5 }, (_, n) => (
              <Esqueleto key={n} alto={64} radio={14} />
            ))}
          </View>
        </GrupoEsqueletos>
      </View>
    )
  }
  if (estado.fase === "error") {
    return (
      <View style={s.contenido}>
        <AvisoDeError mensaje={estado.mensaje} />
        <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
      </View>
    )
  }
  const dieta = estado.dieta
  const tipoVisible = dieta?.documento.tiposDeDia.find(
    (t) => t.id === dieta.documento.semana[diaVisible],
  )
  const enLinea = estado.copiaDel === null
  // Antes de publicarla regía otra dieta: lo que se comió entonces no se apunta en esta.
  const sePuedeApuntar = (cual: string): boolean =>
    cual === hoy ||
    (dieta !== null && cual < hoy && cual >= diaDeAgenda(new Date(dieta.publicadaEn)))
  const apuntable = sePuedeApuntar(fecha)
  const tomarSuplemento = async (suplemento: Suplemento, tomado: boolean): Promise<void> => {
    if (!seguimiento || !diaCargado || guardando.current) return
    guardando.current = true
    // Invalida las lecturas anteriores y las que coincidan con el guardado.
    versionDia.current += 1
    setGuardandoSuplemento(true)
    setAviso("")
    try {
      const guardado = await seguimiento.cambiarDia(
        clienteId,
        fecha,
        cambioDeSuplemento(suplemento, tomado, dia),
      )
      setDias((previos) => [...(previos ?? []).filter((d) => d.fecha !== guardado.fecha), guardado])
    } catch (error) {
      setAviso(faltaDe(error, "No se pudo guardar el suplemento.").texto)
    } finally {
      versionDia.current += 1
      guardando.current = false
      setGuardandoSuplemento(false)
    }
  }
  const marcarComida = async (comida: Comida, hecha: boolean): Promise<void> => {
    if (!dieta || comidaGuardando.current) return
    const otras = (previas: ComidaRegistrada[] | null): ComidaRegistrada[] =>
      (previas ?? []).filter((r) => r.comidaId !== comida.id || r.fecha !== fecha)
    comidaGuardando.current = true
    versionComidas.current += 1
    setComidaOcupada(comida.id)
    setAviso("")
    try {
      if (hecha) {
        // Marcar como hecha no elige plato: la opción se elige al entrar en la comida.
        const registrada = await api.registrarComida(clienteId, fecha, comida.id, {
          dietaId: dieta.id,
          eleccion: { tipo: "hecha" },
        })
        setRegistradas((previas) => [...otras(previas), registrada])
        setReciente(comida)
      } else {
        await api.quitarComida(clienteId, fecha, comida.id)
        setRegistradas(otras)
        setReciente(null)
      }
    } catch (error) {
      setAviso(faltaDe(error, "No se pudo guardar la comida.").texto)
    } finally {
      versionComidas.current += 1
      comidaGuardando.current = false
      setComidaOcupada(null)
    }
  }
  return (
    <View style={s.contenido}>
      {estado.copiaDel !== null && (
        <Aviso
          mensaje={`Sin conexión · copia del ${fechaCorta(estado.copiaDel)}`}
          alReintentar={() => setIntento((n) => n + 1)}
        />
      )}
      {dieta && (
        <View style={s.portada}>
          <FotoPortada fuente={citricos} />
          <Text style={s.fechaPortada}>
            {semana
              ? "Plan semanal"
              : `${fecha === hoy ? "Hoy" : fecha === ayer ? "Ayer" : DIAS[diaVisible]} · ${tipoVisible?.nombre ?? "Sin pauta"}`}
          </Text>
          <View style={s.cabeceraPortada}>
            <Text accessibilityRole="header" aria-level={1} style={s.tituloPortada}>
              Nutrición
            </Text>
            <ListaCompra key={dieta.id} documento={dieta.documento} dia={diaVisible} />
          </View>
        </View>
      )}
      {dieta === null ? (
        <EstadoVacio
          icono="nutricion"
          titulo="Aún sin dieta"
          texto="Tu dieta aún no está publicada. Cuando tu profesional la publique aparecerá aquí."
        />
      ) : semana ? (
        <>
          <BotonAtras etiqueta="Volver a Nutrición" onPress={() => setSemana(false)} />
          <View>
            <Text style={s.nombre}>{dieta.documento.nombre}</Text>
            <Text style={s.tenue}>Publicada el {fechaCorta(dieta.publicadaEn)}</Text>
          </View>
          <DocumentoVisible documento={dieta.documento} diaInicial={diaVisible} />
        </>
      ) : (
        <>
          <TiraDias
            documento={dieta.documento}
            dia={diaVisible}
            seleccionar={(n) => elegirFecha(sumarDias(lunes, n))}
          />
          {aviso !== "" && <AvisoDeError mensaje={aviso} />}
          {guardandoSuplemento && (
            <Text style={s.tenue} accessibilityLiveRegion="polite">
              Guardando suplemento…
            </Text>
          )}
          {!apuntable ? (
            <View style={s.contenido}>
              {tipoVisible ? (
                <DiaDieta tipo={tipoVisible} />
              ) : (
                <Text style={s.tenue}>Sin pauta para este día</Text>
              )}
              <BotonSecundario texto="Ver la semana completa" onPress={() => setSemana(true)} />
            </View>
          ) : (
            <HoyNutricion
              documento={dieta.documento}
              deNutricionista={estado.deNutricionista}
              hoy={fecha}
              hora={horaActual()}
              pasado={fecha !== hoy}
              registradas={
                registradas?.filter((r) => r.dietaId === dieta.id && r.fecha === fecha) ?? null
              }
              cargandoRegistro={!comidasLeidas}
              dia={dia}
              diaCargado={diaCargado}
              puedeTomar={
                enLinea && seguimiento !== undefined && diaCargado && !guardandoSuplemento
              }
              puedeRegistrar={
                enLinea && registradas !== null && dieta.documento.registroComidas !== false
              }
              comidaOcupada={comidaOcupada}
              reciente={
                enLinea &&
                registradas?.some(
                  (r) => r.dietaId === dieta.id && r.fecha === fecha && r.comidaId === reciente?.id,
                )
                  ? reciente
                  : null
              }
              marcarComida={(comida, hecha) => void marcarComida(comida, hecha)}
              abrirComida={(comida) => (abrirComida ? abrirComida(comida, fecha) : setSemana(true))}
              tomarSuplemento={(suplemento, tomado) => void tomarSuplemento(suplemento, tomado)}
              verSemana={() => setSemana(true)}
            />
          )}
          {/* El lunes, el domingo de la tira es el que viene: ayer necesita su propio acceso. */}
          {ayer < lunes && fecha === hoy && sePuedeApuntar(ayer) && (
            <BotonEnlace texto="Apuntar lo de ayer" onPress={() => elegirFecha(ayer)} />
          )}
        </>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo: tipografia }) =>
  StyleSheet.create({
    contenido: { gap: 20 },
    portada: {
      minHeight: 154,
      marginHorizontal: -20,
      justifyContent: "flex-end",
      padding: 20,
      backgroundColor: oscuro.tema.fondo,
    },
    cabeceraPortada: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap",
    },
    tituloPortada: {
      ...tipografia.tituloPantalla,
      fontFamily: tema.fuentePortada,
      fontSize: 42,
      lineHeight: 52,
      color: oscuro.tema.texto,
    },
    fechaPortada: { ...tipografia.micro, color: oscuro.tema.texto, maxWidth: "66%" },
    tira: { marginHorizontal: -20 },
    semana: { flexDirection: "row", flexGrow: 1, gap: 2, paddingHorizontal: 8 },
    dia: {
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 44,
      minHeight: 60,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 5,
      gap: 4,
    },
    diaActivo: { backgroundColor: tema.acentoSuave },
    marcaDia: {
      position: "absolute",
      bottom: 0,
      height: 3,
      width: 24,
      backgroundColor: tema.acento,
    },
    inicial: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 16 },
    inicialActiva: { color: tema.acento },
    tipoDia: { maxWidth: 120, color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 12 },
    titulo: { ...tipografia.seccion, color: tema.texto },
    nombre: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 18 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
    pautas: { gap: 12 },
    indicaciones: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    indicacion: {
      flexGrow: 1,
      flexBasis: 160,
      borderLeftWidth: 2,
      borderLeftColor: tema.bordeDestacado,
      paddingHorizontal: 14,
      paddingVertical: 6,
      gap: 4,
    },
    tituloIndicacion: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 17 },
    textoIndicacion: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteTexto,
      fontSize: 15,
      lineHeight: 22,
    },
  }),
)
