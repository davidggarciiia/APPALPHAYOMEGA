import { useCallback, useRef, useState } from "react"
import {
  AppState,
  Platform,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from "react-native"
import { useFocusEffect } from "expo-router"
import type { ServicioConBono, SolicitudConCliente } from "@alpha-omega/shared"
import { fechaLegible, hoyAgenda, sumarDias } from "../entrenamiento/fechas"
import { BotonAtras } from "../entrenamiento/sesion/controles"
import { PantallaDeFormulario, AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { Actualizar } from "../componentes/actualizar"
import { Pulsable } from "../componentes/pulsable"
import { Icono } from "../componentes/iconos"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { faltaDe, type Falta } from "../lib/errores"
import { useTema } from "../tema"
import type { ApiReservas } from "./api"
import {
  creditosTexto,
  estadoCita,
  leerAgenda,
  mesTexto,
  nombreCliente,
  nombreServicio,
  semanaDe,
  type DatosAgenda,
  type Entrada,
} from "./agenda"
import { GestionBonos } from "./bonos"
import { Movimientos } from "./movimientos"
import { Hoja } from "../componentes/hoja"
import { HojaAgenda } from "./operacion"
import { AccionesCita } from "./acciones-cita"
import { AbrirHueco } from "./abrir-hueco"
import { Asignar } from "./asignar"
import { useEstilos } from "./estilos"
import type { ApiSolicitudes } from "../solicitudes/api"
import { MisEntrenos, PedirEntreno, useMisEntrenos, useProximasCitas } from "../solicitudes/cliente"
import {
  ResponderSolicitud,
  SolicitudesPendientes,
  useSolicitudes,
} from "../solicitudes/entrenador"
import { pedirTexto } from "../solicitudes/textos"

type Props = {
  api: ApiReservas
  solicitudes?: ApiSolicitudes
  entrenador: boolean
  clienteId?: string
  fechaInicial?: string
  reservaId?: string
  volver: () => void
}

/** Siete botones de 44 px y los márgenes de la pantalla. Por debajo, la cinta usa parte de ellos. */
const SIETE_DIAS = 7 * 44 + 40

function SelectorSemana({
  fecha,
  cambiar,
  filas,
}: {
  fecha: string
  cambiar: (dia: string) => void
  filas: Entrada[]
}) {
  const s = useEstilos()
  const { tema } = useTema()
  const { width } = useWindowDimensions()
  const { desde } = semanaDe(fecha)
  const cinta = useRef<ScrollViewInstance>(null)
  return (
    <View style={s.bloque}>
      <View style={s.entre}>
        <Pulsable
          style={s.accion}
          accessibilityLabel="Semana anterior"
          onPress={() => cambiar(sumarDias(fecha, -7))}
        >
          <Icono nombre="atras" color={tema.texto} tamano={20} />
        </Pulsable>
        <Text style={s.fecha}>{mesTexto(fecha.slice(0, 7))}</Text>
        <Pulsable
          style={s.accion}
          accessibilityLabel="Semana siguiente"
          onPress={() => cambiar(sumarDias(fecha, 7))}
        >
          <Icono nombre="adelante" color={tema.texto} tamano={20} />
        </Pulsable>
      </View>
      <ScrollView
        horizontal
        ref={cinta}
        style={width < SIETE_DIAS && s.aSangre}
        contentContainerStyle={s.dias}
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => {
          if (fecha > sumarDias(desde, 4)) cinta.current?.scrollToEnd({ animated: false })
        }}
      >
        {["L", "M", "X", "J", "V", "S", "D"].map((dia, i) => {
          const valor = sumarDias(desde, i)
          const seleccion = fecha === valor
          const diaTexto = dia + Number(valor.slice(-2))
          const delDia = filas.filter((f) => f.dato.fecha === valor)
          const citas = delDia.filter((f) => f.dato.estado === "confirmada").length
          const libres = delDia.filter((f) => f.tipo === "hueco").length
          return (
            <Pulsable
              key={valor}
              accessibilityLabel={`${Platform.OS === "web" ? diaTexto + " · " : ""}${fechaLegible(valor)}, ${citas === 1 ? "1 cita" : citas + " citas"}${libres ? ", " + (libres === 1 ? "1 hueco libre" : libres + " huecos libres") : ""}`}
              accessibilityState={{ selected: seleccion }}
              style={[s.botonDia, seleccion && s.activo]}
              onPress={() => cambiar(valor)}
            >
              <Text style={[s.dia, seleccion && s.sobre]}>{dia}</Text>
              <Text style={[s.numero, seleccion && s.sobre]}>{Number(valor.slice(-2))}</Text>
              <View
                style={[
                  s.punto,
                  citas > 0 ? s.conCita : libres > 0 && s.conHueco,
                  seleccion && s.seleccion,
                ]}
              />
            </Pulsable>
          )
        })}
      </ScrollView>
    </View>
  )
}

function Horario({
  entrada,
  datos,
  entrenador,
  resaltada,
}: {
  entrada: Entrada
  datos: DatosAgenda
  entrenador: boolean
  resaltada: boolean
}) {
  const s = useEstilos()
  const cita = entrada.tipo === "cita" ? entrada.dato : null
  const persona = cita && entrenador ? datos.personas.get(cita.clienteId) : null
  return (
    <View style={[s.horario, resaltada && s.actual]}>
      <View style={s.tiempo}>
        <Text style={[s.hora, cita?.estado === "cancelada" && s.cancelada]}>
          {entrada.dato.horaInicio}
        </Text>
        <Text style={s.detalle}>{entrada.dato.duracionMinutos} min</Text>
      </View>
      <View style={[s.bloque, s.relleno]}>
        {entrada.tipo === "cita" ? (
          <>
            <Text style={s.nombre}>
              {entrenador
                ? persona
                  ? nombreCliente(persona)
                  : "Cliente fuera de cartera"
                : nombreServicio(entrada.dato.servicio)}
            </Text>
            <Text style={s.detalleFuerte}>
              {entrenador
                ? nombreServicio(entrada.dato.servicio)
                : entrada.dato.servicio === "seguimiento"
                  ? `${entrada.dato.cantidadConsumida} min de seguimiento`
                  : "1 crédito"}
            </Text>
            <Text style={s.detalle}>{estadoCita(entrada.dato)}</Text>
          </>
        ) : (
          <>
            <Text style={s.nombre}>Hueco libre</Text>
            <Text style={s.detalle}>{entrada.dato.servicios.map(nombreServicio).join(" · ")}</Text>
          </>
        )}
      </View>
    </View>
  )
}

type Panel =
  | { tipo: "abrir" }
  | Entrada
  | { tipo: "saldo" }
  | { tipo: "movimientos" }
  | { tipo: "pedir"; servicios: ServicioConBono[] }
  | { tipo: "solicitud"; dato: SolicitudConCliente }

export function PantallaReservas({
  api,
  solicitudes,
  entrenador,
  clienteId,
  fechaInicial,
  reservaId,
  volver,
}: Props): React.JSX.Element {
  const s = useEstilos()
  const [fecha, fijarFecha] = useState(fechaInicial ?? hoyAgenda)
  const [semanal, fijarSemanal] = useState(!reservaId)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [mensaje, setMensaje] = useState("")
  const [intento, reintentar] = useState(0)
  const [datos, fijarDatos] = useState<DatosAgenda | null>(null)
  const [fallo, fijarFallo] = useState<Falta | null>(null)
  const [leyendo, fijarLeyendo] = useState(true)
  // De qué cuenta, cliente y semana son los datos a la vista: solo esos se conservan al releer.
  const mostrada = useRef<{ api: ApiReservas; clave: string } | null>(null)
  const { desde } = semanaDe(fecha)
  const recargar = () => {
    setPanel(null)
    setMensaje("")
    reintentar((n) => n + 1)
  }
  const revocar = useCallback((causa: unknown) => {
    setPanel(null)
    mostrada.current = null
    fijarDatos(null)
    fijarFallo(faltaDe(causa, "Acceso no disponible."))
  }, [])
  const completar = (texto: string) => {
    recargar()
    setMensaje(texto)
  }
  useFocusEffect(
    useCallback(() => {
      let vigente = true
      let version = 0
      const clave = `${desde}|${entrenador}|${clienteId ?? ""}`
      const cargar = async () => {
        const actual = ++version
        // Releer la misma semana no la vacía: la lista no salta ni se pierde el punto de lectura.
        if (mostrada.current?.api !== api || mostrada.current.clave !== clave) fijarDatos(null)
        fijarFallo(null)
        fijarLeyendo(true)
        try {
          const agenda = await leerAgenda(api, desde, entrenador, clienteId)
          if (vigente && actual === version) {
            mostrada.current = { api, clave }
            fijarDatos(agenda)
          }
        } catch (error) {
          if (vigente && actual === version) {
            setPanel(null)
            mostrada.current = null
            fijarDatos(null)
            fijarFallo(faltaDe(error, "No se pudo actualizar la agenda."))
          }
        } finally {
          if (vigente && actual === version) fijarLeyendo(false)
        }
      }
      void cargar()
      const suscripcion = AppState.addEventListener("change", (estado) => {
        if (estado === "active") void cargar()
      })
      return () => {
        vigente = false
        suscripcion.remove()
      }
    }, [api, desde, entrenador, clienteId, intento]),
  )
  const { lectura: mios, recargar: recargarMios } = useMisEntrenos(
    entrenador ? undefined : solicitudes,
    intento,
  )
  const misEntrenos = mios.fase === "listo" ? mios.datos : null
  const proximas = useProximasCitas(
    api,
    entrenador || !solicitudes ? undefined : clienteId,
    intento,
  )
  const porResponder = useSolicitudes(entrenador ? solicitudes : undefined, intento).filter(
    (s) => !clienteId || s.clienteId === clienteId,
  )
  const persona = entrenador && clienteId ? datos?.personas.get(clienteId) : undefined
  const filas = datos?.filas ?? []
  const visibles = filas.filter((f) => semanal || f.dato.fecha === fecha)
  const saldo = datos?.saldo
  const titulo = entrenador ? (clienteId ? "Citas y bonos" : "Agenda") : "Mis citas"
  return (
    <PantallaDeFormulario sinTarjeta>
      <View style={s.pagina}>
        <View style={s.entre}>
          <BotonAtras etiqueta="Volver" onPress={volver} />
          <View style={s.envoltura}>
            {(semanal || fecha !== hoyAgenda()) && (
              <Pulsable
                style={s.accion}
                onPress={() => {
                  fijarFecha(hoyAgenda())
                  fijarSemanal(false)
                }}
              >
                <Text style={s.enlace}>Hoy</Text>
              </Pulsable>
            )}
            <Actualizar etiqueta="Actualizar agenda" ocupado={leyendo} actualizar={recargar} />
          </View>
        </View>
        <View style={s.bloque}>
          {persona && <Text style={s.etiqueta}>{nombreCliente(persona)}</Text>}
          <Text style={s.titulo} accessibilityRole="header">
            {titulo}
          </Text>
          <Text style={s.detalle}>Hora de Madrid</Text>
        </View>
        <SelectorSemana
          fecha={fecha}
          filas={filas}
          cambiar={(dia) => {
            setMensaje("")
            fijarFecha(dia)
            fijarSemanal(false)
          }}
        />
        {mensaje !== "" && (
          <Text accessibilityLiveRegion="polite" style={s.exito}>
            {mensaje}
          </Text>
        )}
        {fallo ? (
          <View>
            <AvisoDeError mensaje={fallo.texto} />
            {fallo.reintentable && <BotonSecundario texto="Reintentar" onPress={recargar} />}
          </View>
        ) : !datos ? (
          <GrupoEsqueletos>
            <Esqueleto alto={115} />
            <Esqueleto alto={85} />
          </GrupoEsqueletos>
        ) : (
          <>
            {entrenador && (
              <View style={s.entre}>
                <Text style={[s.detalleFuerte, s.relleno]}>{fechaLegible(fecha)}</Text>
                <Pulsable
                  style={s.nuevo}
                  accessibilityLabel="Abrir hueco"
                  onPress={() => setPanel({ tipo: "abrir" })}
                >
                  <Text style={[s.nombre, s.sobre]}>Abrir hueco</Text>
                </Pulsable>
              </View>
            )}
            <SolicitudesPendientes
              solicitudes={porResponder}
              responder={(dato) => setPanel({ tipo: "solicitud", dato })}
            />
            {solicitudes && misEntrenos && (
              <MisEntrenos
                datos={misEntrenos}
                proximas={proximas}
                verDia={(dia) => {
                  setMensaje("")
                  fijarFecha(dia)
                  fijarSemanal(false)
                }}
                api={solicitudes}
                pedir={(servicios) => setPanel({ tipo: "pedir", servicios })}
                movimientos={() => setPanel({ tipo: "movimientos" })}
                cambiado={(texto) => {
                  setMensaje(texto)
                  recargarMios()
                }}
                respondida={completar}
              />
            )}
            {saldo && (!misEntrenos || saldo.seguimiento.activo) && (
              <View style={s.tarjeta}>
                <View style={s.enLinea}>
                  {!misEntrenos &&
                    saldo.saldos.map(({ servicio, creditos }) => (
                      <View key={servicio} style={s.bloque}>
                        <Text style={s.detalle}>{nombreServicio(servicio)}</Text>
                        <Text style={s.numero}>{creditosTexto(creditos)}</Text>
                      </View>
                    ))}
                  <View style={s.bloque}>
                    <Text style={s.detalle}>Seguimiento</Text>
                    <Text style={s.numero}>
                      {saldo.seguimiento.activo
                        ? saldo.seguimiento.minutosDisponibles + " min"
                        : "Inactivo"}
                    </Text>
                  </View>
                </View>
                {saldo.seguimiento.activo && (
                  <Text style={s.detalle}>Cupo de {mesTexto(saldo.seguimiento.mes)}</Text>
                )}
                {!misEntrenos && (
                  <>
                    <View style={s.division} />
                    <View style={s.envoltura}>
                      <Pulsable style={s.accion} onPress={() => setPanel({ tipo: "movimientos" })}>
                        <Text style={s.enlace}>Movimientos</Text>
                      </Pulsable>
                      {persona && (
                        <Pulsable style={s.accion} onPress={() => setPanel({ tipo: "saldo" })}>
                          <Text style={s.enlace}>Gestionar saldo</Text>
                        </Pulsable>
                      )}
                    </View>
                  </>
                )}
              </View>
            )}
            <View>
              <View style={s.entre}>
                <Text style={[s.seccion, s.relleno]}>
                  {semanal
                    ? desde === semanaDe(hoyAgenda()).desde
                      ? "Esta semana"
                      : "Semana del " + fechaLegible(desde)
                    : fechaLegible(fecha)}
                </Text>
                <Pulsable style={s.accion} onPress={() => fijarSemanal((v) => !v)}>
                  <Text style={s.enlace}>{semanal ? "Ver día" : "Ver semana"}</Text>
                </Pulsable>
              </View>
              {reservaId &&
                fechaInicial === fecha &&
                !filas.some((f) => f.dato.id === reservaId) && (
                  <Text style={s.aviso}>Esta cita ya no está disponible.</Text>
                )}
              {!visibles.length && (
                <View style={s.tarjeta}>
                  <Text style={s.nombre}>
                    {entrenador ? "Agenda libre" : "Sin citas en estas fechas"}
                  </Text>
                  <Text style={s.detalle}>
                    {entrenador
                      ? "No hay citas ni huecos abiertos en este periodo."
                      : misEntrenos?.bonos.some((b) => b.disponibles > 0)
                        ? "Pide una cita y tu entrenador te confirmará la hora."
                        : "Tu entrenador organiza las citas. Te avisaremos cuando tengas una nueva."}
                  </Text>
                </View>
              )}
              {visibles.map((entrada, i) => (
                <View key={entrada.tipo + entrada.dato.id}>
                  {semanal && visibles[i - 1]?.dato.fecha !== entrada.dato.fecha && (
                    <Text style={s.etiqueta}>{fechaLegible(entrada.dato.fecha)}</Text>
                  )}
                  {entrenador && entrada.dato.estado !== "cancelada" ? (
                    <Pulsable
                      onPress={() => setPanel(entrada)}
                      accessibilityLabel={
                        Platform.OS === "web"
                          ? undefined
                          : `Gestionar ${entrada.tipo} · ${entrada.dato.horaInicio} · ${fechaLegible(entrada.dato.fecha)}${entrada.tipo === "cita" ? " · " + (datos.personas.get(entrada.dato.clienteId)?.nombre ?? "Cliente") : ""}`
                      }
                    >
                      <View style={s.fila}>
                        <View style={s.relleno}>
                          <Horario
                            datos={datos}
                            entrada={entrada}
                            entrenador={entrenador}
                            resaltada={entrada.dato.id === reservaId}
                          />
                        </View>
                        <Text style={s.enlace}>
                          {entrada.tipo === "hueco" ? "Asignar" : "Gestionar"}
                        </Text>
                      </View>
                    </Pulsable>
                  ) : (
                    <Horario
                      datos={datos}
                      entrada={entrada}
                      entrenador={entrenador}
                      resaltada={entrada.dato.id === reservaId}
                    />
                  )}
                </View>
              ))}
            </View>
          </>
        )}
      </View>
      {panel?.tipo === "movimientos" && clienteId && datos && (
        <Hoja visible titulo="Movimientos" alCerrar={() => setPanel(null)}>
          <Movimientos api={api} clienteId={clienteId} revocar={revocar} />
        </Hoja>
      )}
      {panel?.tipo === "pedir" && solicitudes && (
        <HojaAgenda
          titulo={pedirTexto(panel.servicios)}
          cerrar={() => setPanel(null)}
          comprobar={recargar}
          completar={completar}
          revocar={revocar}
        >
          {(ejecutar) => (
            <PedirEntreno
              servicios={panel.servicios}
              api={solicitudes}
              ejecutar={ejecutar}
              cancelar={() => setPanel(null)}
            />
          )}
        </HojaAgenda>
      )}
      {panel && panel.tipo !== "movimientos" && panel.tipo !== "pedir" && entrenador && datos && (
        <HojaAgenda
          titulo={
            panel.tipo === "saldo"
              ? "Gestionar saldo"
              : panel.tipo === "solicitud"
                ? "Solicitud de cita"
                : panel.tipo === "abrir"
                  ? "Abrir hueco"
                  : panel.tipo === "hueco"
                    ? "Asignar cita"
                    : "Gestionar cita"
          }
          cerrar={() => setPanel(null)}
          comprobar={recargar}
          completar={completar}
          revocar={revocar}
        >
          {(ejecutar) =>
            panel.tipo === "saldo" ? (
              saldo && persona ? (
                <GestionBonos
                  saldo={saldo}
                  nombre={nombreCliente(persona)}
                  api={api}
                  ejecutar={ejecutar}
                />
              ) : (
                <Text style={s.aviso}>Esta cuenta ya no está disponible.</Text>
              )
            ) : panel.tipo === "solicitud" ? (
              solicitudes && (
                <ResponderSolicitud
                  solicitud={panel.dato}
                  personas={datos.personas}
                  api={api}
                  solicitudes={solicitudes}
                  ejecutar={ejecutar}
                />
              )
            ) : panel.tipo === "abrir" ? (
              <AbrirHueco fecha={fecha} api={api} ejecutar={ejecutar} />
            ) : panel.tipo === "hueco" ? (
              <Asignar
                hueco={panel.dato}
                personas={datos.personas}
                clienteId={clienteId}
                api={api}
                ejecutar={ejecutar}
                revocar={revocar}
              />
            ) : (
              <AccionesCita
                cita={panel.dato}
                nombre={
                  datos.personas.has(panel.dato.clienteId)
                    ? nombreCliente(datos.personas.get(panel.dato.clienteId)!)
                    : "Cliente fuera de cartera"
                }
                personas={datos.personas}
                api={api}
                ejecutar={ejecutar}
              />
            )
          }
        </HojaAgenda>
      )}
    </PantallaDeFormulario>
  )
}
