import { useCallback, useState } from "react"
import { useFocusEffect } from "expo-router"
import {
  Platform,
  useWindowDimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import type { DeporteDelPlan, ListadoSesiones } from "@alpha-omega/shared"

import { EnlaceCita, type AgendaPersonal, type CitaBreve } from "../reservas/cliente"
import { Hoja } from "../componentes/hoja"
import { Aviso } from "../componentes/aviso"
import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Icono } from "../componentes/iconos"
import { crearEstilos, useTema } from "../tema"
import { faltaDe, type Falta } from "../lib/errores"
import { fechaLegible, lunesDeSemana, sumarDias } from "./fechas"

export type SesionCalendario = ListadoSesiones["sesiones"][number] & { empezadaEn?: string }
type Sesiones = SesionCalendario[]
/** Un mes puede llegar entero o con semanas que no se pudieron cargar. */
export type ResultadoMes = {
  sesiones: Sesiones
  /** Lunes de las semanas sin datos: ni de la red ni de la copia local. */
  sinDatos?: string[]
  /** Alguna semana viene de la última copia guardada en el dispositivo. */
  deCopia?: boolean
}
export type CargarMes = (mes: string, signal?: AbortSignal) => Promise<Sesiones | ResultadoMes>
const DIAS = ["L", "M", "X", "J", "V", "S", "D"]

export function CalendarioHoy({
  semana,
  hoy,
  sesiones,
  deportes,
  abrir,
  empezadas,
  cargarMes,
  agendaCliente,
}: {
  semana: string
  hoy: string
  sesiones: Sesiones
  deportes: DeporteDelPlan[]
  abrir: (id: string) => void
  empezadas: Record<string, string>
  cargarMes?: CargarMes
  agendaCliente?: AgendaPersonal
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { width } = useWindowDimensions()
  const [expandido, setExpandido] = useState(false)
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const [cargado, setCargado] = useState<{
    mes: string
    sesiones: Sesiones
    sinDatos: string[]
    deCopia: boolean
  } | null>(null)
  const [error, setError] = useState<Falta | null>(null)
  const [intento, setIntento] = useState(0)
  const [elegirDia, setElegirDia] = useState<string | null>(null)
  const [delCalendario, guardarCitas] = useState<{
    mes: string
    filas: CitaBreve[]
    fallo: boolean
  } | null>(null)
  const leerMes = agendaCliente?.leerMes
  const [sinSesion, setSinSesion] = useState("")
  useFocusEffect(
    useCallback(() => {
      if (!expandido || !cargarMes) return
      let vigente = true
      setError(null)
      setCargado(null)
      setSinSesion("")
      const peticion = new AbortController()
      cargarMes(mes, peticion.signal).then(
        (resultado) => {
          if (!vigente) return
          const completo = Array.isArray(resultado) ? { sesiones: resultado } : resultado
          setCargado({
            mes,
            sesiones: completo.sesiones,
            sinDatos: completo.sinDatos ?? [],
            deCopia: completo.deCopia ?? false,
          })
        },
        (error) => {
          if (vigente) setError(faltaDe(error, "No se pudo cargar el mes."))
        },
      )
      return () => {
        vigente = false
        peticion.abort()
      }
    }, [expandido, mes, cargarMes, intento]),
  )
  useFocusEffect(
    useCallback(() => {
      if (!expandido || !leerMes) return
      let vigente = true
      guardarCitas(null)
      void leerMes(mes).then(
        (filas) => {
          if (vigente) guardarCitas({ mes, filas, fallo: false })
        },
        () => {
          if (vigente) guardarCitas({ mes, filas: [], fallo: true })
        },
      )
      return () => {
        vigente = false
      }
    }, [expandido, mes, leerMes, intento]),
  )
  const citas = (
    expandido
      ? delCalendario?.mes === mes
        ? delCalendario.filas
        : []
      : (agendaCliente?.citas ?? [])
  ).filter((c) => c.estado === "confirmada")
  const inicio = `${mes}-01`
  const siguiente = new Date(`${inicio}T00:00:00Z`)
  siguiente.setUTCMonth(siguiente.getUTCMonth() + 1)
  const fin = siguiente.toISOString().slice(0, 10)
  const dias = expandido
    ? Array.from({ length: Number(sumarDias(fin, -1).slice(-2)) }, (_, i) => sumarDias(inicio, i))
    : DIAS.map((_, i) => sumarDias(semana, i))
  const delMes = cargarMes ? (cargado?.mes === mes ? cargado.sesiones : null) : sesiones
  const sinDatos = expandido && cargado?.mes === mes ? cargado.sinDatos : []
  const deCopia = expandido && cargado?.mes === mes && cargado.deCopia
  const visibles = expandido ? delMes : sesiones
  const inicioDe = (sesion: SesionCalendario): string =>
    empezadas[sesion.agenda.id] ?? sesion.empezadaEn ?? ""
  const cambiarMes = (paso: number): void => {
    const fecha = new Date(`${inicio}T00:00:00Z`)
    fecha.setUTCMonth(fecha.getUTCMonth() + paso)
    setMes(fecha.toISOString().slice(0, 7))
    setSinSesion("")
  }
  const dia = (fecha: string): React.JSX.Element => {
    const n = (new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7
    const delDia = (visibles ?? []).filter((s) => s.agenda.fechaActual === fecha)
    const citasDia = citas.filter((c) => c.fecha === fecha)
    const otros = deportes.filter((d) => d.dias.includes(n + 1))
    const destino =
      delDia
        .filter((s) => s.enviadoEn === null)
        .sort((a, b) => inicioDe(b).localeCompare(inicioDe(a)))[0] ?? delDia[0]
    const sinCargar = sinDatos.includes(lunesDeSemana(fecha))
    const que = [
      ...delDia.map(
        (s) => `${s.nombre}${s.enviadoEn ? ", hecha" : inicioDe(s) ? ", en curso" : ", pendiente"}`,
      ),
      ...otros.map((d) => d.nombre),
      ...citasDia.map(
        (c) =>
          "cita de " +
          (c.servicio === "entrenoPersonal" ? "entreno personal" : "seguimiento") +
          " a las " +
          c.horaInicio,
      ),
    ]
    return (
      <Pressable
        key={fecha}
        style={[
          s.dia,
          width < 372 && { minWidth: 36 },
          expandido && s.diaMes,
          sinCargar && s.sinCargar,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${Platform.OS === "web" && !expandido ? DIAS[n] + "" + Number(fecha.slice(-2)) + ", " : ""}${fechaLegible(fecha)}${fecha === hoy ? ", hoy" : ""}: ${sinCargar ? "sin cargar" : que.length ? que.join(", ") : "descanso"}`}
        accessibilityHint={
          sinCargar ? undefined : `${delDia.length} ${delDia.length === 1 ? "sesión" : "sesiones"}`
        }
        onPress={() => {
          if (citasDia.length > 1 || (citasDia.length > 0 && destino)) setElegirDia(fecha)
          else if (agendaCliente && citasDia[0]) agendaCliente.abrir(citasDia[0])
          else if (sinCargar) setSinSesion("Esa semana no se ha podido cargar. Reintenta el mes.")
          else if (destino) abrir(destino.agenda.id)
          else setSinSesion(`Sin sesión el ${fechaLegible(fecha)}`)
        }}
      >
        {!expandido && (
          <Text aria-hidden style={s.letra}>
            {DIAS[n]}
          </Text>
        )}
        <View style={[s.fecha, fecha === hoy && s.diaMarcado]}>
          <Text style={[s.numero, fecha === hoy && s.acento]}>{Number(fecha.slice(-2))}</Text>
        </View>
        <View style={s.marcas}>
          {citasDia.length > 0 && <View style={s.cita} />}
          {delDia.slice(0, 2).map((sesion) => (
            <MarcaDeSesion
              key={sesion.agenda.id}
              estado={sesion.enviadoEn ? "hecha" : inicioDe(sesion) ? "enCurso" : "pendiente"}
            />
          ))}
          {otros.slice(0, Math.max(0, 2 - delDia.length)).map((d) => (
            <View key={d.nombre} style={[s.marca, s.marcaHueca]} />
          ))}
        </View>
      </Pressable>
    )
  }
  return (
    <View style={s.calendario}>
      <View style={s.cabecera}>
        {!expandido && (
          <Text style={s.semanaTitulo} accessibilityRole="header">
            Tu semana
          </Text>
        )}
        {expandido && (
          <Text style={s.mes} accessibilityRole="header">
            {new Intl.DateTimeFormat("es-ES", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            }).format(new Date(`${inicio}T00:00:00Z`))}
          </Text>
        )}
        <Pressable
          style={s.control}
          accessibilityRole="button"
          accessibilityLabel={expandido ? "Ver semana" : "Ver mes"}
          accessibilityState={{ expanded: expandido }}
          onPress={() => {
            setExpandido(!expandido)
            setSinSesion("")
          }}
        >
          <Text style={s.enlace}>{expandido ? "Ver semana" : "Ver mes"}</Text>
          <Icono nombre="plan" color={tema.textoTenue} tamano={18} />
        </Pressable>
      </View>
      {expandido ? (
        <>
          <View style={s.navegacion}>
            {([-1, 1] as const).map((paso) => (
              <Pressable
                key={paso}
                style={s.flecha}
                accessibilityRole="button"
                accessibilityLabel={paso < 0 ? "Mes anterior" : "Mes siguiente"}
                onPress={() => cambiarMes(paso)}
              >
                <Icono
                  nombre={paso < 0 ? "atras" : "adelante"}
                  color={tema.textoTenue}
                  tamano={20}
                />
              </Pressable>
            ))}
          </View>
          {error ? (
            <>
              <AvisoDeError mensaje={error.texto} />
              {error.reintentable && (
                <BotonSecundario texto="Reintentar mes" onPress={() => setIntento((n) => n + 1)} />
              )}
            </>
          ) : visibles === null ? (
            <View accessible accessibilityRole="progressbar" accessibilityLabel="Cargando mes">
              <GrupoEsqueletos>
                <Esqueleto alto={264} />
              </GrupoEsqueletos>
            </View>
          ) : (
            <View>
              {sinDatos.length > 0 && (
                <>
                  <AvisoDeError mensaje="No se han podido cargar todas las semanas del mes." />
                  <BotonSecundario
                    texto="Reintentar mes"
                    onPress={() => setIntento((n) => n + 1)}
                  />
                </>
              )}
              {sinDatos.length === 0 && deCopia && (
                <Aviso
                  mensaje="Sin conexión: parte del mes es de la última copia guardada."
                  tipo="conexion"
                />
              )}
              <View style={s.semana}>
                {DIAS.map((d, i) => (
                  <Text key={i} style={[s.letra, s.celdaLetra]}>
                    {d}
                  </Text>
                ))}
              </View>
              <View style={s.cuadricula}>
                {Array.from(
                  { length: (new Date(`${inicio}T00:00:00Z`).getUTCDay() + 6) % 7 },
                  (_, i) => (
                    <View key={`vacio-${i}`} style={s.hueco} />
                  ),
                )}
                {dias.map(dia)}
              </View>
            </View>
          )}
        </>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.dias}
        >
          {dias.map(dia)}
        </ScrollView>
      )}
      {expandido && delCalendario?.mes === mes && delCalendario.fallo && (
        <Text style={s.letra}>No se pudieron consultar las citas de este mes.</Text>
      )}
      {elegirDia && (
        <Hoja visible titulo={fechaLegible(elegirDia)} alCerrar={() => setElegirDia(null)}>
          <View style={s.opcionesDia}>
            {agendaCliente &&
              citas
                .filter((c) => c.fecha === elegirDia)
                .map((c) => (
                  <EnlaceCita
                    key={c.id}
                    cita={c}
                    abrir={(cita) => {
                      setElegirDia(null)
                      agendaCliente.abrir(cita)
                    }}
                  />
                ))}
            {(visibles ?? [])
              .filter((s) => s.agenda.fechaActual === elegirDia)
              .map((sesion) => (
                <BotonSecundario
                  key={sesion.agenda.id}
                  texto={"Abrir " + sesion.nombre}
                  onPress={() => {
                    setElegirDia(null)
                    abrir(sesion.agenda.id)
                  }}
                />
              ))}
          </View>
        </Hoja>
      )}
      {sinSesion !== "" && (
        <Text style={s.letra} accessibilityLiveRegion="polite">
          {sinSesion}
        </Text>
      )}
    </View>
  )
}

type EstadoMarca = "hecha" | "enCurso" | "pendiente"

/**
 * Cada estado tiene su propia forma además de su color: visto de un vistazo o
 * sin distinguir colores, hecha es un visto, en curso un triángulo y pendiente
 * un círculo vacío.
 */
function MarcaDeSesion({ estado }: { estado: EstadoMarca }): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <View
      testID={`marca-${estado === "enCurso" ? "en-curso" : estado}`}
      style={s.marcaSesion}
      aria-hidden
    >
      {estado === "hecha" ? (
        <Icono nombre="hecho" color={tema.exito} tamano={12} />
      ) : estado === "enCurso" ? (
        <Icono nombre="reproducir" color={tema.acento} tamano={10} />
      ) : (
        <View style={s.circuloPendiente} />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    semanaTitulo: {
      flex: 1,
      ...tipo.seccion,
      color: tema.texto,
    },
    calendario: { gap: 8 },
    cabecera: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end" },
    mes: {
      flex: 1,
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontSize: 17,
      textTransform: "capitalize",
    },
    control: {
      minHeight: 44,
      paddingHorizontal: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    enlace: { color: tema.textoTenue, fontFamily: tema.fuenteSemi, fontSize: 13 },
    navegacion: { flexDirection: "row", justifyContent: "space-between" },
    flecha: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    dias: { flexGrow: 1, gap: 4 },
    dia: {
      flex: 1,
      minWidth: 44,
      minHeight: 72,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
    },
    diaMes: { flex: 0, width: "14.285714%", minHeight: 52, borderRadius: 10 },
    fecha: {
      minWidth: 36,
      minHeight: 36,
      borderRadius: 24,
      justifyContent: "center",
      alignItems: "center",
    },
    diaMarcado: { backgroundColor: tema.boton },
    letra: { fontSize: 13, color: tema.textoTenue, fontFamily: tema.fuenteTexto },
    numero: {
      fontSize: 16,
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontVariant: ["tabular-nums"],
    },
    marcas: { height: 12, flexDirection: "row", alignItems: "center", gap: 4 },
    marcaSesion: { width: 14, height: 12, alignItems: "center", justifyContent: "center" },
    circuloPendiente: {
      width: 9,
      height: 9,
      borderRadius: 5,
      borderWidth: 2,
      borderColor: tema.acento,
    },
    sinCargar: { opacity: 0.45 },
    marca: { width: 14, height: 4, borderRadius: 2 },
    cita: {
      width: 7,
      height: 7,
      borderWidth: 1.5,
      borderColor: tema.acento,
      transform: [{ rotate: "45deg" }],
    },
    opcionesDia: { gap: 10 },
    marcaHueca: { borderWidth: 1.5, borderColor: tema.naranja },
    acento: { color: tema.sobreAcento },
    semana: { flexDirection: "row", paddingVertical: 8 },
    celdaLetra: { width: "14.285714%", textAlign: "center" },
    cuadricula: { flexDirection: "row", flexWrap: "wrap" },
    hueco: { width: "14.285714%", minHeight: 52 },
  }),
)
