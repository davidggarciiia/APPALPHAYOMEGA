import { useCallback, useState } from "react"
import { useFocusEffect, type Href } from "expo-router"
import { AppState, StyleSheet, Text, View } from "react-native"
import { randomUUID } from "expo-crypto"
import {
  DIAS_PARA_PEDIR_ENTRENO,
  type FranjaEntreno,
  type MisBonos,
  type Reserva,
  type ServicioConBono,
  type SolicitudEntreno,
} from "@alpha-omega/shared"
import { Aparicion } from "../componentes/aparicion"
import { AvisoDeError, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { useRefrescoDePantalla } from "../componentes/refresco-pantalla"
import { SitioGuardado } from "../componentes/sitio-guardado"
import { Chips } from "../entrenamiento/sesion/controles"
import { fechaLegible, hoyAgenda, sumarDias } from "../entrenamiento/fechas"
import { faltaDe } from "../lib/errores"
import { ErrorDePeticion } from "../lib/http"
import type { ApiReservas } from "../reservas/api"
import { nombreServicio } from "../reservas/agenda"
import { useEstilos as useEstilosAgenda } from "../reservas/estilos"
import type { Ejecutar } from "../reservas/operacion"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import type { ApiSolicitudes } from "./api"
import { ElegirDia } from "./elegir-dia"
import { FRANJA, pedirTexto, preferencia, puedePedir, solicitudesVivas, teQuedan } from "./textos"

export type LecturaEntrenos =
  { fase: "cargando" } | { fase: "listo"; datos: MisBonos } | { fase: "fallo" }

/** Lee al entrar en la pantalla y cada vez que la app vuelve a primer plano. */
function useAlEntrar(leer: (signal: AbortSignal) => void): void {
  useFocusEffect(
    useCallback(() => {
      let consulta: AbortController | undefined
      const cargar = (): void => {
        consulta?.abort()
        consulta = new AbortController()
        leer(consulta.signal)
      }
      cargar()
      const actividad = AppState.addEventListener("change", (fase) => {
        if (fase === "active") cargar()
      })
      return () => {
        consulta?.abort()
        actividad.remove()
      }
    }, [leer]),
  )
}

/** Sin `api` no se consulta: el entrenador no tiene citas propias que pedir. */
export function useMisEntrenos(
  api: ApiSolicitudes | undefined,
  intento = 0,
): { lectura: LecturaEntrenos; recargar: () => void } {
  const [lectura, guardar] = useState<LecturaEntrenos>({ fase: "cargando" })
  const [vuelta, recargar] = useState(0)
  useAlEntrar(
    useCallback(
      (signal) => {
        api
          ?.mias(signal)
          .then((datos) => {
            if (!signal.aborted) guardar({ fase: "listo", datos })
          })
          .catch(() => {
            // Lo último que se leyó sigue sirviendo; sin nada leído, la pantalla se apaña sin esto.
            if (!signal.aborted)
              guardar((anterior) => (anterior.fase === "listo" ? anterior : { fase: "fallo" }))
          })
      },
      // `intento` y `vuelta` no se leen: su cambio es la orden de volver a pedir.
      [api, intento, vuelta],
    ),
  )
  return { lectura, recargar: () => recargar((n) => n + 1) }
}

/** Las confirmadas de aquí en adelante: la semana que se está viendo puede no tenerlas. */
export function useProximasCitas(
  api: ApiReservas,
  clienteId: string | undefined,
  intento: number,
): Reserva[] {
  const [citas, guardar] = useState<Reserva[]>([])
  useAlEntrar(
    useCallback(
      (signal) => {
        if (!clienteId) return
        const hoy = hoyAgenda()
        api
          .citas({ desde: hoy, hasta: sumarDias(hoy, 90) }, clienteId, signal)
          .then((todas) => {
            if (!signal.aborted)
              guardar(
                todas
                  .filter(
                    (c) =>
                      c.estado === "confirmada" &&
                      c.servicio !== "seguimiento" &&
                      Date.parse(c.finEn) > Date.now(),
                  )
                  .sort((a, b) => a.inicioEn.localeCompare(b.inicioEn)),
              )
          })
          .catch(() => undefined)
      },
      // `intento` no se lee: su cambio es la orden de volver a pedir.
      [api, clienteId, intento],
    ),
  )
  return citas
}

/** En el Inicio, para que nadie tenga que recordarle que le quedan sesiones. */
export function EntrenosEnInicio({
  api,
  abrir,
}: {
  api: ApiSolicitudes
  abrir: (ruta: Href) => void
}): React.JSX.Element {
  const { lectura, recargar } = useMisEntrenos(api)
  useRefrescoDePantalla(recargar)
  return (
    <SitioGuardado nombre="entrenos" cargando={lectura.fase === "cargando"}>
      {lectura.fase === "listo" ? tarjetaDeEntrenos(lectura.datos, abrir) : null}
    </SitioGuardado>
  )
}

function tarjetaDeEntrenos(datos: MisBonos, abrir: (ruta: Href) => void): React.JSX.Element | null {
  const quedan = teQuedan(datos)
  const vivas = solicitudesVivas(datos.solicitudes, hoyAgenda())
  const pendientes = vivas.filter((x) => x.estado === "pendiente").length
  if (!quedan && vivas.length === 0) return null
  const detalle =
    pendientes > 0
      ? pendientes === 1
        ? "Has pedido una cita. Falta que tu entrenador la confirme."
        : `Has pedido ${pendientes} citas. Falta que tu entrenador las confirme.`
      : vivas.length > 0
        ? "Tu entrenador ha respondido a tu solicitud."
        : "Pide el día que te venga bien."
  return <TarjetaDeEntrenos titulo={quedan ?? "Tus citas"} detalle={detalle} abrir={abrir} />
}

function TarjetaDeEntrenos({
  titulo,
  detalle,
  abrir,
}: {
  titulo: string
  detalle: string
  abrir: (ruta: Href) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <Aparicion>
      <Pulsable
        style={s.inicio}
        accessibilityHint="Abre tus citas"
        onPress={() => abrir("/reservas")}
      >
        <Icono nombre="plan" color={tema.acento} tamano={22} />
        <View style={s.textos}>
          <Text style={s.nombre}>{titulo}</Text>
          <Text style={s.detalle}>{detalle}</Text>
        </View>
        <Icono nombre="adelante" color={tema.acento} tamano={20} />
      </Pulsable>
    </Aparicion>
  )
}

export function MisEntrenos({
  datos,
  proximas,
  verDia,
  api,
  pedir,
  movimientos,
  cambiado,
  respondida,
}: {
  datos: MisBonos
  proximas: Reserva[]
  verDia: (fecha: string) => void
  api: ApiSolicitudes
  pedir: (servicios: ServicioConBono[]) => void
  movimientos: () => void
  cambiado: (mensaje: string) => void
  /** El entrenador se adelantó: puede haber una cita nueva, así que se lee todo otra vez. */
  respondida: (mensaje: string) => void
}): React.JSX.Element {
  const s = useEstilosAgenda()
  const propios = useEstilos()
  const [ocupada, ocupar] = useState("")
  const [error, setError] = useState("")
  const vivas = solicitudesVivas(datos.solicitudes, hoyAgenda())
  const servicios = puedePedir(datos)
  const retirar = async ({ id }: SolicitudEntreno): Promise<void> => {
    ocupar(id)
    setError("")
    try {
      await api.retirar(id)
      cambiado("Solicitud retirada")
    } catch (causa) {
      if (causa instanceof ErrorDePeticion) return respondida(causa.message)
      setError(faltaDe(causa, "No se pudo retirar la solicitud.").texto)
    } finally {
      ocupar("")
    }
  }
  return (
    <View style={s.tarjeta}>
      <Text style={s.nombre}>Tus sesiones</Text>
      <View style={propios.bonos}>
        {datos.bonos.map(({ servicio, disponibles, esteMes }) => (
          <View key={servicio} style={propios.bono}>
            <Text style={s.detalleFuerte}>{nombreServicio(servicio)}</Text>
            <View style={propios.quedan}>
              <Text style={propios.cifra}>{disponibles}</Text>
              <Text style={s.detalle}>{disponibles === 1 ? "te queda" : "te quedan"}</Text>
            </View>
            <Text style={s.detalle}>
              {esteMes} {esteMes === 1 ? "usado" : "usados"} este mes
            </Text>
          </View>
        ))}
      </View>
      {proximas.slice(0, 3).map((cita) => (
        <Pulsable key={cita.id} style={propios.solicitud} onPress={() => verDia(cita.fecha)}>
          <View style={[s.bloque, s.relleno]}>
            <Text style={s.nombre}>
              {fechaLegible(cita.fecha)} · {cita.horaInicio}
            </Text>
            <Text style={s.detalle}>{nombreServicio(cita.servicio)}</Text>
            <Text style={propios.confirmado}>Confirmada</Text>
          </View>
          <Text style={s.enlace}>Ver</Text>
        </Pulsable>
      ))}
      {vivas.map((solicitud) => (
        <View key={solicitud.id} style={propios.solicitud}>
          <View style={[s.bloque, s.relleno]}>
            <Text style={s.nombre}>{preferencia(solicitud)}</Text>
            <Text style={s.detalle}>{nombreServicio(solicitud.servicio)}</Text>
            {solicitud.estado === "pendiente" ? (
              <Text style={s.detalle}>Pendiente de que tu entrenador la confirme</Text>
            ) : (
              <>
                <Text style={s.detalle}>Tu entrenador no puede ese día</Text>
                {solicitud.respuesta && <Text style={s.cuerpo}>«{solicitud.respuesta}»</Text>}
              </>
            )}
          </View>
          {solicitud.estado === "pendiente" && (
            <Pulsable
              style={s.accion}
              disabled={ocupada !== ""}
              accessibilityLabel={`Retirar la solicitud del ${preferencia(solicitud)}`}
              onPress={() => void retirar(solicitud)}
            >
              <Text style={s.enlace}>{ocupada === solicitud.id ? "Retirando…" : "Retirar"}</Text>
            </Pulsable>
          )}
        </View>
      ))}
      {error !== "" && <AvisoDeError mensaje={error} />}
      {servicios.length > 0 ? (
        <View style={propios.boton}>
          <BotonPrincipal
            texto={pedirTexto(servicios)}
            sinMargen
            onPress={() => pedir(servicios)}
          />
        </View>
      ) : (
        <Text style={s.detalle}>
          {datos.bonos.every((b) => b.disponibles === 0)
            ? "Cuando tu entrenador añada más a tu plan podrás pedirlas aquí."
            : "Ya has pedido todas las que te quedan."}
        </Text>
      )}
      <Pulsable style={[s.accion, propios.movimientos]} onPress={movimientos}>
        <Text style={s.enlace}>Movimientos</Text>
      </Pulsable>
    </View>
  )
}

const FRANJAS = ["manana", "mediodia", "tarde", "cualquiera"] as const

/** Un toque en el día y otro en enviar: el resto es opcional. */
export function PedirEntreno({
  servicios,
  api,
  ejecutar,
  cancelar,
}: {
  /** Los que tienen saldo sin pedir. Solo se pregunta si hay más de uno. */
  servicios: ServicioConBono[]
  api: ApiSolicitudes
  ejecutar: Ejecutar
  cancelar: () => void
}): React.JSX.Element {
  const s = useEstilosAgenda()
  const [servicio, setServicio] = useState(servicios[0]!)
  const [fecha, setFecha] = useState<string | null>(null)
  const [franja, setFranja] = useState<FranjaEntreno>("cualquiera")
  const [nota, setNota] = useState("")
  const enviar = (): void => {
    if (!fecha) return
    const datos = { operacionId: randomUUID(), servicio, fecha, franja, nota: nota.trim() || null }
    ejecutar(() => api.pedir(datos), "Solicitud enviada. Te avisaremos cuando esté confirmada.")
  }
  return (
    <View style={s.grupo}>
      {servicios.length > 1 && (
        <>
          <Text style={s.nombre}>¿Qué necesitas?</Text>
          <Chips<ServicioConBono>
            etiqueta="Servicio"
            opciones={servicios.map((valor) => ({ valor, texto: nombreServicio(valor) }))}
            elegidas={[servicio]}
            cambiar={([valor]) => valor && setServicio(valor)}
          />
        </>
      )}
      <Text style={s.nombre}>¿Qué día te viene bien?</Text>
      <ElegirDia
        desde={sumarDias(hoyAgenda(), 1)}
        dias={DIAS_PARA_PEDIR_ENTRENO}
        elegido={fecha}
        elegir={setFecha}
      />
      <Text style={s.nombre}>¿A qué hora?</Text>
      <Chips<FranjaEntreno>
        etiqueta="Momento del día"
        opciones={FRANJAS.map((valor) => ({ valor, texto: FRANJA[valor] }))}
        elegidas={[franja]}
        cambiar={([valor]) => valor && setFranja(valor)}
      />
      <View>
        <Campo
          etiqueta="Nota para tu entrenador (opcional)"
          placeholder="Por ejemplo: a partir de las 19:00"
          value={nota}
          onChangeText={setNota}
          maxLength={300}
          multiline
        />
      </View>
      <Text style={s.detalle}>
        Es una solicitud: tu entrenador te la confirma con la hora exacta. Hasta entonces no se
        descuenta nada.
      </Text>
      <View>
        <BotonPrincipal
          texto={fecha ? "Enviar solicitud" : "Elige un día"}
          deshabilitado={!fecha}
          onPress={enviar}
        />
        <BotonSecundario texto="Ahora no" onPress={cancelar} />
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    inicio: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      minHeight: 64,
      paddingVertical: espacio[12],
      paddingHorizontal: espacio[16],
      borderRadius: radio.tarjetaInterna,
      borderWidth: 1,
      borderColor: tema.bordeDestacado,
      backgroundColor: tema.acentoSuave,
    },
    textos: { flex: 1, minWidth: 0, gap: 2 },
    nombre: { ...tipo.fila, color: tema.texto },
    detalle: { ...tipo.secundario, color: tema.textoSecundario },
    bonos: { flexDirection: "row", flexWrap: "wrap", gap: espacio[16] },
    bono: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
    quedan: { flexDirection: "row", alignItems: "baseline", gap: espacio[8] },
    cifra: {
      ...tipo.cifras,
      color: tema.texto,
      fontFamily: tema.fuenteDeporte,
      fontSize: 44,
      lineHeight: 48,
    },
    solicitud: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      paddingTop: espacio[12],
      borderTopWidth: 1,
      borderTopColor: tema.borde,
    },
    confirmado: { ...tipo.secundario, color: tema.exito },
    boton: { marginTop: espacio[8] },
    movimientos: { alignSelf: "flex-start", paddingHorizontal: 0 },
  }),
)
