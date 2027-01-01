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

import { servicioEnFrase } from "../reservas/agenda"
import { EnlaceCita, type AgendaPersonal } from "../reservas/cliente"
import { CuadriculaMes, DIAS, NavegacionMes } from "./mes-calendario"
import { Hoja } from "../componentes/hoja"
import { Aviso } from "../componentes/aviso"
import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Icono } from "../componentes/iconos"
import { crearEstilos, useTema } from "../tema"
import { useCalendarioMensual } from "./use-calendario-mensual"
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
  const mesActual = hoy.slice(0, 7)
  const [mes, setMes] = useState(mesActual)
  const [direccion, orientar] = useState(0)
  const [enFoco, enfocar] = useState(true)
  useFocusEffect(
    useCallback(() => {
      enfocar(true)
      return () => enfocar(false)
    }, []),
  )
  const [intento, setIntento] = useState(0)
  const [elegirDia, setElegirDia] = useState<string | null>(null)
  const [sinSesion, setSinSesion] = useState("")
  const { cargado, delCalendario, error } = useCalendarioMensual(
    expandido,
    mes,
    intento,
    cargarMes,
    agendaCliente?.leerMes,
  )
  const citas = (
    expandido
      ? delCalendario?.mes === mes
        ? delCalendario.filas
        : []
      : (agendaCliente?.citas ?? [])
  ).filter((c) => c.estado === "confirmada")
  const dias = DIAS.map((_, i) => sumarDias(semana, i))
  const delMes = cargarMes ? (cargado?.mes === mes ? cargado.sesiones : null) : sesiones
  const sinDatos = expandido && cargado?.mes === mes ? cargado.sinDatos : []
  const deCopia = expandido && cargado?.mes === mes && cargado.deCopia
  const visibles = expandido ? delMes : sesiones
  const inicioDe = (sesion: SesionCalendario): string =>
    empezadas[sesion.agenda.id] ?? sesion.empezadaEn ?? ""
  const cambiarMes = (paso: number): void => {
    setMes((anterior) => {
      const fecha = new Date(`${anterior}-01T00:00:00Z`)
      fecha.setUTCMonth(fecha.getUTCMonth() + paso)
      return fecha.toISOString().slice(0, 7)
    })
    orientar(paso)
    setSinSesion("")
  }
  const cerrar = (): void => {
    setElegirDia(null)
    setExpandido(false)
    setSinSesion("")
  }
  const dia = (fecha: string, alto?: number): React.JSX.Element => {
    const mensual = alto !== undefined
    const n = (new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7
    const delDia = (mensual ? (visibles ?? []) : sesiones).filter(
      (s) => s.agenda.fechaActual === fecha,
    )
    const citasDia = (mensual ? citas : (agendaCliente?.citas ?? [])).filter(
      (c) => c.fecha === fecha && c.estado === "confirmada",
    )
    const otros = deportes.filter((d) => d.dias.includes(n + 1))
    const pendientes = delDia.filter((s) => !s.enviadoEn)
    const enMarcha = pendientes.filter((s) => inicioDe(s))
    const destino = enMarcha[0] ?? pendientes[0] ?? delDia[0]
    const sinCargar = mensual && sinDatos.includes(lunesDeSemana(fecha))
    const varias = delDia.length > 1
    const elegir =
      citasDia.length > 1 ||
      (citasDia.length > 0 && destino) ||
      (varias && pendientes.length !== 1 && enMarcha.length !== 1)
    const verTodas = () => {
      setElegirDia(fecha)
      setSinSesion("")
    }
    const que = [
      ...delDia.map(
        (s) => `${s.nombre}${s.enviadoEn ? ", hecha" : inicioDe(s) ? ", en curso" : ", pendiente"}`,
      ),
      ...otros.map((d) => d.nombre),
      ...citasDia.map((c) => "cita de " + servicioEnFrase(c.servicio) + " a las " + c.horaInicio),
    ]
    return (
      <Pressable
        key={fecha}
        style={({ pressed }) => [
          s.dia,
          mensual && [s.diaMes, { minHeight: alto }, width < 372 && { minWidth: 36 }],
          sinCargar && s.sinCargar,
          pressed && s.pulsado,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${Platform.OS === "web" && !mensual ? DIAS[n] + "" + Number(fecha.slice(-2)) + ", " : ""}${fechaLegible(fecha)}${fecha === hoy ? ", hoy" : ""}: ${sinCargar ? "sin cargar" : que.length ? que.join(", ") : "descanso"}`}
        accessibilityHint={
          sinCargar
            ? undefined
            : varias && !elegir
              ? "Mantén pulsado para ver todas las sesiones del día"
              : `${delDia.length} ${delDia.length === 1 ? "sesión" : "sesiones"}`
        }
        onLongPress={varias && !elegir ? verTodas : undefined}
        onPress={() => {
          if (elegir) verTodas()
          else if (agendaCliente && citasDia[0]) agendaCliente.abrir(citasDia[0])
          else if (sinCargar) setSinSesion("Esa semana no se ha podido cargar. Reintenta el mes.")
          else if (destino) abrir(destino.agenda.id)
          else setSinSesion(`Sin sesión el ${fechaLegible(fecha)}`)
        }}
      >
        {!mensual && (
          <Text aria-hidden style={s.letra}>
            {DIAS[n]}
          </Text>
        )}
        <View style={[s.fecha, mensual && s.fechaMes, fecha === hoy && s.diaMarcado]}>
          <Text style={[s.numero, fecha === hoy && s.acento]}>{Number(fecha.slice(-2))}</Text>
        </View>
        <View style={[s.marcas, citasDia.length > 0 && delDia.length > 1 && s.marcasJuntas]}>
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
  const panelAbierto = expandido || elegirDia !== null
  const aviso = sinSesion !== "" && (
    <Text style={s.letra} accessibilityLiveRegion="polite">
      {sinSesion}
    </Text>
  )
  const accion =
    expandido && !elegirDia && mes !== mesActual ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Volver al mes de hoy"
        style={s.control}
        onPress={() => {
          orientar(mes < mesActual ? 1 : -1)
          setMes(mesActual)
          setSinSesion("")
        }}
      >
        <Text style={s.hoy}>Hoy</Text>
      </Pressable>
    ) : undefined
  return (
    <>
      <View
        style={s.calendario}
        aria-hidden={panelAbierto}
        importantForAccessibility={panelAbierto ? "no-hide-descendants" : "auto"}
      >
        <View style={s.cabecera}>
          <Text style={s.semanaTitulo} accessibilityRole="header">
            Tu semana
          </Text>
          <Pressable
            style={s.control}
            accessibilityRole="button"
            accessibilityLabel="Ver mes"
            accessibilityState={{ expanded: expandido }}
            onPress={() => {
              setMes(mesActual)
              orientar(0)
              setExpandido(true)
              setSinSesion("")
            }}
          >
            <Text style={s.enlace}>Ver mes</Text>
            <Icono nombre="plan" color={tema.textoTenue} tamano={18} />
          </Pressable>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={width < 372 && s.deBordeABorde}
          contentContainerStyle={[s.dias, width < 372 && s.diasJuntos]}
        >
          {dias.map((fecha) => dia(fecha))}
        </ScrollView>
        {!panelAbierto && aviso}
      </View>
      <Hoja
        visible={enFoco && panelAbierto}
        anchoMaximo={560}
        titulo={elegirDia ? fechaLegible(elegirDia) : "Calendario"}
        accionCabecera={accion}
        alCerrar={cerrar}
      >
        {elegirDia ? (
          <>
            {expandido && (
              <Pressable
                style={s.control}
                accessibilityRole="button"
                accessibilityLabel="Volver al mes"
                onPress={() => setElegirDia(null)}
              >
                <Icono nombre="atras" color={tema.acento} tamano={16} />
                <Text style={s.hoy}>Volver al mes</Text>
              </Pressable>
            )}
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
          </>
        ) : expandido ? (
          <>
            <NavegacionMes mes={mes} cambiar={cambiarMes} />
            <View style={s.cuerpoMes}>
              {error ? (
                <>
                  <AvisoDeError mensaje={error.texto} />
                  {error.reintentable && (
                    <BotonSecundario
                      texto="Reintentar mes"
                      onPress={() => setIntento((n) => n + 1)}
                    />
                  )}
                </>
              ) : visibles === null ? (
                <View accessible accessibilityRole="progressbar" accessibilityLabel="Cargando mes">
                  <GrupoEsqueletos>
                    <Esqueleto alto={300} />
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

                  <CuadriculaMes mes={mes} key={mes} direccion={direccion} dia={dia} />
                </View>
              )}
            </View>
            {!error && (
              <View style={s.leyenda} aria-hidden>
                <View style={s.estado}>
                  <MarcaDeSesion estado="pendiente" />
                  <Text style={s.letra}>Pendiente</Text>
                </View>
                <View style={s.estado}>
                  <MarcaDeSesion estado="enCurso" />
                  <Text style={s.letra}>En curso</Text>
                </View>
                <View style={s.estado}>
                  <MarcaDeSesion estado="hecha" />
                  <Text style={s.letra}>Hecha</Text>
                </View>
                {citas.length > 0 && (
                  <View style={s.estado}>
                    <View style={s.cita} />
                    <Text style={s.letra}>Cita</Text>
                  </View>
                )}
              </View>
            )}
            {delCalendario?.mes === mes && delCalendario.fallo && (
              <Text style={s.letra}>No se pudieron consultar las citas de este mes.</Text>
            )}
            {aviso}
          </>
        ) : null}
      </Hoja>
    </>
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
    hoy: { fontSize: 15, color: tema.acento, fontFamily: tema.fuenteSemi },
    estado: { flexDirection: "row", alignItems: "center", gap: 4 },
    cuerpoMes: { minHeight: 305, marginTop: 4 },
    leyenda: {
      borderTopWidth: 1,
      borderTopColor: tema.borde,
      marginTop: 8,
      paddingTop: 16,
      flexDirection: "row",
      justifyContent: "center",
      gap: 16,
      alignItems: "center",
      flexWrap: "wrap",
    },
    control: {
      minHeight: 44,
      paddingHorizontal: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    enlace: { color: tema.textoTenue, fontFamily: tema.fuenteSemi, fontSize: 13 },
    pulsado: { backgroundColor: tema.acentoSuave },
    marcasJuntas: { gap: 1 },
    fechaMes: { minHeight: 32, minWidth: 32 },
    dias: { flexGrow: 1, gap: 4 },
    diasJuntos: { gap: 0 },
    // Con el margen de la pantalla, siete días no llegan a los 44 px que pide un dedo.
    deBordeABorde: { marginHorizontal: -20 },
    dia: {
      flex: 1,
      minWidth: 44,
      minHeight: 72,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
    },
    diaMes: { gap: 0, borderRadius: 10 },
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
  }),
)
