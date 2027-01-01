import { useCallback, useMemo, useState } from "react"
import { useFocusEffect, useRouter } from "expo-router"
import { AppState, Platform, StyleSheet, Text, View } from "react-native"
import type { Reserva } from "@alpha-omega/shared"
import salida from "../../assets/salida.webp"
import { FotoPortada } from "../componentes/foto-portada"
import { BotonPrincipal } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { Icono } from "../componentes/iconos"
import { fechaLegible, hoyAgenda, lunesDeSemana, sumarDias } from "../entrenamiento/fechas"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearEstilos, ContextoTema, oscuro, useTema } from "../tema"
import { crearApiReservas } from "./api"
import { nombreServicio } from "./agenda"

export type CitaBreve = Pick<
  Reserva,
  | "id"
  | "fecha"
  | "estado"
  | "servicio"
  | "horaInicio"
  | "duracionMinutos"
  | "asistio"
  | "inicioEn"
  | "finEn"
>
export type AgendaPersonal = {
  citas: CitaBreve[]
  abrir: (cita: CitaBreve) => void
  verProgreso: () => void
  verPlan: () => void
  leerMes: (mes: string, signal?: AbortSignal) => Promise<CitaBreve[]>
  fallo?: boolean
  /** Aún no ha contestado el servidor. */
  cargando?: boolean
}

/** Una cita se consulta solo en línea y nunca genera una sesión de entrenamiento. */
export function useAgendaPersonal(
  pedir: PeticionAutenticada,
  clienteId?: string,
): AgendaPersonal | undefined {
  const api = useMemo(() => crearApiReservas(pedir), [pedir])
  const router = useRouter()
  const [agenda, guardar] = useState<{
    clienteId: string
    citas: CitaBreve[]
    fallo?: boolean
  } | null>(null)
  useFocusEffect(
    useCallback(() => {
      if (!clienteId) return
      let actual = 0
      let vigente = true
      let reloj: ReturnType<typeof setTimeout>
      let consultaActiva: AbortController | undefined
      const cargar = async () => {
        clearTimeout(reloj)
        const consulta = ++actual
        consultaActiva?.abort()
        consultaActiva = new AbortController()
        const hoy = hoyAgenda()
        try {
          const citas = await api.citas(
            { desde: lunesDeSemana(hoy), hasta: sumarDias(hoy, 30) },
            clienteId,
            consultaActiva.signal,
          )
          if (vigente && consulta === actual)
            guardar({ clienteId, citas: citas.filter((c) => c.estado === "confirmada") })
        } catch {
          if (vigente && consulta === actual) guardar({ clienteId, citas: [], fallo: true })
        } finally {
          if (vigente && consulta === actual) reloj = setTimeout(() => void cargar(), 120000)
        }
      }
      void cargar()
      const actividad = AppState.addEventListener("change", (estado) => {
        if (estado === "active") void cargar()
        else {
          actual++
          consultaActiva?.abort()
          clearTimeout(reloj)
        }
      })
      return () => {
        vigente = false
        consultaActiva?.abort()
        actividad.remove()
        clearTimeout(reloj)
      }
    }, [api, clienteId]),
  )
  const leerMes = useCallback(
    async (mes: string, signal?: AbortSignal) => {
      if (!clienteId) return []
      const desde = mes + "-01"
      const siguiente = new Date(desde + "T00:00:00Z")
      siguiente.setUTCMonth(siguiente.getUTCMonth() + 1)
      return (
        await api.citas(
          { desde, hasta: sumarDias(siguiente.toISOString().slice(0, 10), -1) },
          clienteId,
          signal,
        )
      ).filter((c) => c.estado === "confirmada")
    },
    [clienteId, api],
  )
  if (!clienteId) return undefined
  return {
    citas: agenda?.clienteId === clienteId ? agenda.citas : [],
    fallo: agenda?.clienteId === clienteId && agenda.fallo,
    cargando: agenda?.clienteId !== clienteId,
    abrir: (cita) =>
      router.push({ pathname: "/reservas", params: { fecha: cita.fecha, reservaId: cita.id } }),
    // Entre pestañas hermanas, dismissTo no hace nada.
    verProgreso: () => router.navigate("/progreso"),
    verPlan: () => router.navigate("/entrenamiento"),
    leerMes,
  }
}

export function PrimeraSemana({
  cita,
  empieza,
  agenda,
}: {
  cita?: CitaBreve
  /** Nombre y fecha del plan que empieza el lunes. */
  empieza?: string
  agenda: AgendaPersonal
}): React.JSX.Element {
  const s = useEstilos()
  const portada = cita
    ? {
        antetitulo: "Próxima cita",
        titulo: nombreServicio(cita.servicio),
        detalle: fechaDeCita(cita),
        accion: "Ver cita",
        abrir: () => agenda.abrir(cita),
      }
    : empieza
      ? {
          antetitulo: "Tu plan está listo",
          titulo: "Empiezas el lunes",
          detalle: empieza,
          accion: "Ver mi plan",
          abrir: agenda.verPlan,
        }
      : {
          antetitulo: "Tu progreso",
          titulo: "Punto de partida",
          detalle: "Aún no tienes plan. Ya puedes consultar tus medidas y revisiones.",
          accion: "Ver mi progreso",
          abrir: agenda.verProgreso,
        }
  return (
    <View style={s.portada}>
      <FotoPortada fuente={salida} />
      <View style={s.textos}>
        <Text style={s.antetitulo}>{portada.antetitulo}</Text>
        <Text style={s.titular} accessibilityRole="header">
          {portada.titulo}
        </Text>
        <Text style={s.subtitulo}>{portada.detalle}</Text>
      </View>
      <ContextoTema.Provider value={oscuro}>
        <View style={s.accion}>
          <BotonPrincipal
            texto={portada.accion}
            sinMargen
            acabado="marfil"
            flecha
            onPress={portada.abrir}
          />
        </View>
      </ContextoTema.Provider>
    </View>
  )
}

function fechaDeCita(cita: CitaBreve) {
  const hoy = hoyAgenda()
  return (
    (cita.fecha === hoy
      ? "Hoy"
      : cita.fecha === sumarDias(hoy, 1)
        ? "Mañana"
        : fechaLegible(cita.fecha)) +
    " · " +
    cita.horaInicio +
    " · " +
    cita.duracionMinutos +
    " min"
  )
}

export function EnlaceCita({
  cita,
  abrir,
}: {
  cita: CitaBreve
  abrir: (cita: CitaBreve) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  return (
    <Pulsable
      style={s.cita}
      accessibilityLabel={
        Platform.OS === "web"
          ? undefined
          : `Ver cita de ${nombreServicio(cita.servicio)}. ${fechaDeCita(cita)}`
      }
      onPress={() => abrir(cita)}
    >
      <Icono nombre="plan" color={tema.acento} tamano={21} />
      <View style={s.flexible}>
        <Text style={s.nombre}>{nombreServicio(cita.servicio)}</Text>
        <Text style={s.detalle}>{fechaDeCita(cita)}</Text>
      </View>
      <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
    </Pulsable>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    portada: {
      marginHorizontal: -20,
      padding: 20,
      backgroundColor: oscuro.tema.fondo,
      minHeight: 236,
      justifyContent: "flex-end",
      gap: 18,
    },
    textos: { gap: 8, maxWidth: 440 },
    antetitulo: { ...tipo.micro, color: "#FFF" },
    titular: {
      fontFamily: tema.fuentePortada,
      textTransform: "uppercase",
      fontSize: 42,
      lineHeight: 47,
      letterSpacing: -0.65,
      color: "#FFF",
    },
    subtitulo: { ...tipo.cuerpo, color: "#FFF", fontFamily: tema.fuenteSemi, maxWidth: 330 },
    accion: { alignSelf: "flex-start", minWidth: 140, maxWidth: "100%" },
    cita: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: tema.superficie,
      borderRadius: 16,
      padding: 16,
    },
    flexible: { flex: 1, minWidth: 0, gap: 3 },
    nombre: { ...tipo.fila, color: tema.texto },
    detalle: tipo.secundario,
  }),
)
