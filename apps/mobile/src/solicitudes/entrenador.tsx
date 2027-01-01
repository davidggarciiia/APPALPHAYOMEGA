import { useCallback, useState } from "react"
import { useFocusEffect } from "expo-router"
import { AppState, Linking, StyleSheet, Text, View } from "react-native"
import type { ResumenUsuario, SolicitudConCliente } from "@alpha-omega/shared"
import { BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import type { ApiReservas } from "../reservas/api"
import { nombreServicio } from "../reservas/agenda"
import { useEstilos as useEstilosAgenda } from "../reservas/estilos"
import type { Ejecutar } from "../reservas/operacion"
import { crearEstilos, espacio } from "../tema"
import type { ApiSolicitudes } from "./api"
import { ElegirHorario } from "./elegir-horario"
import { enlaceParaQuedar, HORAS, preferencia, sesionesTexto } from "./textos"

/** Si falla no se afirma nada: la agenda funciona igual sin esta sección. */
export function useSolicitudes(
  api: ApiSolicitudes | undefined,
  intento: number,
): SolicitudConCliente[] {
  const [solicitudes, guardar] = useState<SolicitudConCliente[]>([])
  useFocusEffect(
    useCallback(() => {
      if (!api) return
      let consulta: AbortController | undefined
      const cargar = (): void => {
        consulta?.abort()
        const actual = (consulta = new AbortController())
        api
          .pendientes(actual.signal)
          .then((lista) => {
            if (!actual.signal.aborted) guardar(lista.solicitudes)
          })
          .catch(() => undefined)
      }
      cargar()
      const actividad = AppState.addEventListener("change", (fase) => {
        if (fase === "active") cargar()
      })
      return () => {
        consulta?.abort()
        actividad.remove()
      }
      // `intento` no se lee: su cambio es la orden de volver a pedir.
    }, [api, intento]),
  )
  return solicitudes
}

export function SolicitudesPendientes({
  solicitudes,
  responder,
}: {
  solicitudes: SolicitudConCliente[]
  responder: (solicitud: SolicitudConCliente) => void
}): React.JSX.Element | null {
  const s = useEstilosAgenda()
  const propios = useEstilos()
  if (!solicitudes.length) return null
  return (
    <View style={s.tarjeta}>
      <Text style={s.nombre} accessibilityRole="header">
        {solicitudes.length === 1
          ? "1 cita por confirmar"
          : `${solicitudes.length} citas por confirmar`}
      </Text>
      {solicitudes.map((solicitud) => (
        <Pulsable
          key={solicitud.id}
          style={propios.solicitud}
          accessibilityLabel={`Responder a ${solicitud.nombre}, ${nombreServicio(solicitud.servicio)}, ${preferencia(solicitud)}`}
          onPress={() => responder(solicitud)}
        >
          <View style={[s.bloque, s.relleno]}>
            <Text style={s.nombre}>{solicitud.nombre}</Text>
            <Text style={s.detalleFuerte}>{nombreServicio(solicitud.servicio)}</Text>
            <Text style={s.detalle}>{preferencia(solicitud)}</Text>
            {solicitud.nota && (
              <Text style={s.detalle} numberOfLines={2}>
                «{solicitud.nota}»
              </Text>
            )}
          </View>
          <Text style={s.enlace}>Responder</Text>
        </Pulsable>
      ))}
    </View>
  )
}

export function ResponderSolicitud({
  solicitud,
  personas,
  api,
  solicitudes,
  ejecutar,
}: {
  solicitud: SolicitudConCliente
  personas: Map<string, ResumenUsuario>
  api: ApiReservas
  solicitudes: ApiSolicitudes
  ejecutar: Ejecutar
}): React.JSX.Element {
  const s = useEstilosAgenda()
  const [rechazando, rechazar] = useState(false)
  const [respuesta, setRespuesta] = useState("")
  const whatsapp = enlaceParaQuedar(solicitud)
  return (
    <View style={s.grupo}>
      <View style={s.bloque}>
        <Text style={s.etiqueta}>{nombreServicio(solicitud.servicio)}</Text>
        <Text style={s.seccion}>{solicitud.nombre}</Text>
        <Text style={s.cuerpo}>{preferencia(solicitud)}</Text>
        {solicitud.nota && <Text style={s.cuerpo}>«{solicitud.nota}»</Text>}
        <Text style={s.detalle}>
          {solicitud.disponibles === 0
            ? "No le queda saldo: añádelo antes de confirmar."
            : `Le ${solicitud.disponibles === 1 ? "queda" : "quedan"} ${sesionesTexto(solicitud.disponibles, solicitud.servicio)}.`}
        </Text>
      </View>
      {whatsapp ? (
        <BotonSecundario
          texto="Escribirle por WhatsApp"
          onPress={() => void Linking.openURL(whatsapp).catch(() => undefined)}
        />
      ) : (
        <Text style={s.detalle}>
          Para escribirle por WhatsApp desde aquí, añade su teléfono en su ficha.
        </Text>
      )}
      {rechazando ? (
        <View>
          <Campo
            etiqueta="Mensaje para el cliente (opcional)"
            placeholder="Ese día no puedo, ¿te viene bien el jueves?"
            value={respuesta}
            onChangeText={setRespuesta}
            maxLength={300}
            multiline
          />
          <BotonPrincipal
            texto="Enviar respuesta"
            onPress={() =>
              ejecutar(
                () => solicitudes.rechazar(solicitud.id, respuesta.trim() || null),
                "Respuesta enviada. No se ha descontado nada.",
              )
            }
          />
          <BotonSecundario texto="Volver a la hora" onPress={() => rechazar(false)} />
        </View>
      ) : (
        <View>
          <ElegirHorario
            api={api}
            personas={personas}
            fechaInicial={solicitud.fecha}
            horas={HORAS[solicitud.franja]}
            textoBoton="Confirmar cita"
            confirmar={(horario) =>
              ejecutar(
                () => solicitudes.aceptar(solicitud.id, horario),
                `Cita confirmada a las ${horario.horaInicio}. ${solicitud.nombre} recibirá el aviso.`,
              )
            }
          />
          <BotonSecundario texto="No puedo ese día" onPress={() => rechazar(true)} />
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    solicitud: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      paddingTop: espacio[12],
      borderTopWidth: 1,
      borderTopColor: tema.borde,
    },
  }),
)
