import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { Platform, StyleSheet, Text, View } from "react-native"
import type {
  DeporteDelPlan,
  ListadoSesiones,
  PlanVigente,
  SesionProgramada,
} from "@alpha-omega/shared"

import { EnlaceCita, PrimeraSemana, type AgendaPersonal } from "../reservas/cliente"
import { Cascada } from "../componentes/entradas"
import { BotonSecundario } from "../componentes/formulario"
import { Hoja } from "../componentes/hoja"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { SitioGuardado } from "../componentes/sitio-guardado"
import { crearEstilos, useTema } from "../tema"
import { fechaLegible, hoyAgenda, lunesDeSemana, sumarDias } from "./fechas"
import { fechaCorta } from "./plan/modelo"
import { SesionAtrasada, TarjetaHoy } from "./hoy-toca"
import { SelectorDeSemana } from "./plan/selector-semana"
import { CalendarioHoy, type CargarMes } from "./calendario-hoy"
import { FechaSesion } from "./fecha-sesion"
import type { Rezagada } from "./use-rezagada"
import type { ApiEntrenamiento } from "./api"
import { EsqueletoEntrenamiento } from "./esqueleto-entrenamiento"

export function AgendaSemanal({
  semana,
  listado,
  cambiarSemana,
  abrir,
  resumenHoy,
  cargarMes,
  deportes = [],
  empezadas = {},
  api,
  actualizado,
  cargando = false,
  tienePlan,
  proximoPlan = null,
  verProximaSemana,
  agendaCliente,
  rezagada = null,
}: {
  semana: string
  listado: ListadoSesiones | null
  cambiarSemana?: (dias: number) => void
  abrir: (id: string) => void
  resumenHoy: boolean
  cargarMes?: CargarMes
  deportes?: DeporteDelPlan[]
  empezadas?: Record<string, string>
  api?: Pick<ApiEntrenamiento, "mover" | "cambios">
  actualizado?: (agenda?: SesionProgramada) => Promise<void>
  cargando?: boolean
  /** Si el cliente tiene plan vigente; sin saberlo (undefined) no se afirma nada. */
  tienePlan?: boolean
  /** Sin plan esta semana, el que empieza la que viene. */
  proximoPlan?: Pick<PlanVigente, "nombre" | "semanaInicial"> | null
  verProximaSemana?: () => void
  agendaCliente?: AgendaPersonal
  /** Lo que quedó sin hacer la semana pasada; solo si en esta no hay nada atrasado. */
  rezagada?: Rezagada | null
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const [moviendoId, setMoviendoId] = useState<string | null>(null)
  const abriendo = useRef(false)
  useFocusEffect(
    useCallback(() => {
      abriendo.current = false
    }, []),
  )
  const abrirSesion = (id: string): void => {
    if (abriendo.current) return
    abriendo.current = true
    abrir(id)
  }
  const hoy = hoyAgenda()
  const sesiones = listado?.sesiones ?? []
  const estaSemana = semana === lunesDeSemana(hoy)
  const empezada = sesiones
    .filter((sesion) => sesion.enviadoEn === null && empezadas[sesion.agenda.id])
    .sort((a, b) => (empezadas[b.agenda.id] ?? "").localeCompare(empezadas[a.agenda.id] ?? ""))[0]
  const atrasadas = sesiones
    .filter(
      (sesion) =>
        sesion.enviadoEn === null &&
        sesion.agenda.estado === "abierta" &&
        sesion.agenda.fechaActual < hoy,
    )
    .sort((a, b) => a.agenda.fechaActual.localeCompare(b.agenda.fechaActual))
  const sesionHoy =
    resumenHoy && estaSemana
      ? (empezada ??
        sesiones.find((s) => s.agenda.fechaActual === hoy && s.enviadoEn === null) ??
        sesiones.find((s) => s.agenda.fechaActual === hoy && s.enviadoEn !== null) ??
        atrasadas[0])
      : undefined
  const otraAtrasada = sesionHoy
    ? atrasadas.find((sesion) => sesion.agenda.id !== sesionHoy.agenda.id)
    : undefined
  const siguiente = sesiones
    .filter((sesion) => sesion.agenda.fechaActual > hoy && sesion.enviadoEn === null)
    .sort((a, b) => a.agenda.fechaActual.localeCompare(b.agenda.fechaActual))[0]
  // Sin sesión que ofrecer hay cuatro casos distintos: el plan empieza el lunes,
  // sin plan, sin saberlo todavía y descanso de verdad.
  const semanaVacia = listado?.total === 0
  const empieza = semanaVacia && tienePlan === false ? proximoPlan : null
  const vacio = empieza
    ? {
        titulo: "Empiezas el lunes",
        detalle: `${empieza.nombre} · ${fechaCorta(empieza.semanaInicial)}`,
      }
    : semanaVacia && tienePlan === false
      ? { titulo: "Aún no tienes plan", detalle: "Tu entrenador aún no te ha asignado uno." }
      : semanaVacia && tienePlan === undefined
        ? { titulo: "Sin sesiones esta semana", detalle: undefined }
        : { titulo: "Descanso", detalle: undefined }
  const moviendo = sesiones.find((sesion) => sesion.agenda.id === moviendoId)

  const siguienteCita = agendaCliente?.citas
    .filter(
      (c) => c.estado === "confirmada" && c.asistio === null && Date.parse(c.finEn) > Date.now(),
    )
    .sort((a, b) => a.inicioEn.localeCompare(b.inicioEn))[0]
  const mostrarCita =
    !sesionHoy && (siguienteCita?.fecha === hoy || (semanaVacia && tienePlan === false))
  if (resumenHoy && estaSemana)
    return (
      <View style={s.contenedor}>
        {cargando && (
          <>
            <EsqueletoEntrenamiento hoy />
            <SitioGuardado nombre="cita" cargando>
              {null}
            </SitioGuardado>
          </>
        )}
        {listado && (
          <>
            {agendaCliente && mostrarCita ? (
              <PrimeraSemana
                cita={empieza && siguienteCita?.fecha !== hoy ? undefined : siguienteCita}
                empieza={empieza ? vacio.detalle : undefined}
                agenda={agendaCliente}
              />
            ) : (
              <Cascada>
                <TarjetaHoy
                  sesion={sesionHoy}
                  semana={{
                    hechas: sesiones.filter((s) => s.enviadoEn !== null).length,
                    total: sesiones.length,
                  }}
                  sinSesion={vacio.titulo}
                  hoy={hoy}
                  abrir={abrirSesion}
                  empezada={sesionHoy?.agenda.id === empezada?.agenda.id}
                  pendienteDesde={
                    sesionHoy && sesionHoy.enviadoEn === null && sesionHoy.agenda.fechaActual < hoy
                      ? sesionHoy.agenda.fechaActual
                      : undefined
                  }
                  siguiente={
                    vacio.detalle ??
                    (siguiente
                      ? `${siguiente.agenda.fechaActual === sumarDias(hoy, 1) ? "Mañana" : fechaCorta(siguiente.agenda.fechaActual)} · ${siguiente.nombre}`
                      : undefined)
                  }
                />
              </Cascada>
            )}
            {agendaCliente && (!mostrarCita || (empieza && siguienteCita?.fecha !== hoy)) && (
              <SitioGuardado nombre="cita" cargando={agendaCliente.cargando === true}>
                {siguienteCita && <EnlaceCita cita={siguienteCita} abrir={agendaCliente.abrir} />}
              </SitioGuardado>
            )}
            {agendaCliente?.fallo && (
              <Text style={s.secundario}>No se pudieron consultar tus citas.</Text>
            )}
            {otraAtrasada ? (
              <SesionAtrasada sesion={otraAtrasada} abrir={abrirSesion} />
            ) : (
              rezagada &&
              atrasadas.length === 0 && (
                <SesionAtrasada
                  sesion={rezagada.sesion}
                  empezada={rezagada.empezada}
                  abrir={abrirSesion}
                />
              )
            )}
            <Cascada orden={2}>
              <CalendarioHoy
                agendaCliente={agendaCliente}
                semana={semana}
                hoy={hoy}
                sesiones={sesiones}
                deportes={deportes}
                abrir={abrirSesion}
                empezadas={empezadas}
                cargarMes={cargarMes}
              />
            </Cascada>
          </>
        )}
      </View>
    )

  return (
    <View style={s.contenedor}>
      {cambiarSemana && <SelectorDeSemana semana={semana} cambiarSemana={cambiarSemana} />}
      <View>
        {cargando && <EsqueletoEntrenamiento />}
        {listado?.total === 0 && <Text style={s.vacio}>Sin entrenamientos esta semana</Text>}
        {empieza && (
          <View style={s.proximo}>
            <Text style={s.secundario}>
              Tu plan empieza el lunes {fechaCorta(empieza.semanaInicial)}
            </Text>
            {verProximaSemana && (
              <BotonSecundario texto="Ver mi primera semana" onPress={verProximaSemana} />
            )}
          </View>
        )}
        {sesiones.length > 0 && (
          <View style={s.lista}>
            {sesiones.map((sesion, n) => {
              const enviada = sesion.enviadoEn !== null
              const enCurso = !enviada && Boolean(empezadas[sesion.agenda.id])
              const fecha = sesion.agenda.fechaActual
              return (
                <Cascada key={sesion.agenda.id} orden={n} style={[s.fila, n > 0 && s.separado]}>
                  <Pulsable
                    accessibilityRole="button"
                    accessibilityLabel={
                      Platform.OS === "web"
                        ? undefined
                        : `${enviada ? "Ver resumen de" : enCurso ? "Continuar" : "Empezar"} ${sesion.nombre}, ${fechaLegible(fecha)}, ${enviada ? "enviado" : enCurso ? "en curso" : "pendiente"}`
                    }
                    onPress={() => abrirSesion(sesion.agenda.id)}
                    style={s.renglon}
                  >
                    <View style={[s.fecha, fecha === hoy && s.fechaHoy]}>
                      <Text style={[s.secundario, fecha === hoy && s.acento]}>
                        {fechaLegible(fecha).split(",")[0]?.slice(0, 3)}
                      </Text>
                      <Text style={[s.numeroFecha, fecha === hoy && s.acento]}>
                        {Number(fecha.slice(-2))}
                      </Text>
                    </View>
                    <View style={s.informacion}>
                      <Text style={[s.nombre, enviada && s.enviada]}>{sesion.nombre}</Text>
                      <Text style={s.secundario}>
                        {enviada ? "Enviado" : enCurso ? "En curso" : "Pendiente"}
                      </Text>
                      {fecha !== sesion.agenda.fechaOriginal && (
                        <Text style={s.movido}>
                          Movido desde {fechaLegible(sesion.agenda.fechaOriginal)}
                        </Text>
                      )}
                    </View>
                    <Icono
                      nombre={enviada ? "hecho" : "adelante"}
                      color={enviada ? tema.exito : tema.textoTenue}
                      tamano={20}
                    />
                  </Pulsable>
                  {api && actualizado && !enviada && sesion.agenda.estado === "abierta" && (
                    <Pulsable
                      style={s.flecha}
                      accessibilityLabel={`Cambiar día de ${sesion.nombre}`}
                      onPress={() => setMoviendoId(sesion.agenda.id)}
                    >
                      <Icono nombre="plan" color={tema.textoTenue} tamano={20} />
                    </Pulsable>
                  )}
                </Cascada>
              )
            })}
          </View>
        )}
      </View>
      {api && actualizado && (
        <Hoja visible={Boolean(moviendo)} alCerrar={() => setMoviendoId(null)} titulo="Cambiar día">
          {moviendo && (
            <FechaSesion
              key={moviendo.agenda.id}
              agenda={moviendo.agenda}
              api={api}
              actualizado={actualizado}
              iniciarAbierta
              enHoja
              onTerminar={() => setMoviendoId(null)}
            />
          )}
        </Hoja>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    contenedor: { gap: 16 },
    fila: { flexDirection: "row", alignItems: "center", gap: 8 },
    secundario: { color: tema.textoTenue, fontSize: 13, fontFamily: tema.fuenteTexto },
    movido: { color: tema.aviso, fontSize: 13, fontFamily: tema.fuenteTexto },
    flecha: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
    },
    lista: { gap: 4 },
    renglon: {
      flex: 1,
      minHeight: 72,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 8,
    },
    separado: { borderTopWidth: 1, borderTopColor: tema.borde },
    informacion: { flex: 1, gap: 4 },
    nombre: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 17 },
    fecha: {
      width: 44,
      minHeight: 56,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: "transparent",
    },
    fechaHoy: { backgroundColor: tema.acentoSuave },
    numeroFecha: { fontFamily: tema.fuentePortada, fontSize: 22, color: tema.texto },
    acento: { color: tema.acento },
    enviada: { color: tema.textoSecundario },
    proximo: { gap: 4, marginTop: 10 },
    vacio: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 15 },
  }),
)
