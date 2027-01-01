import { useCallback, useRef, useState } from "react"
import { useFocusEffect, useRouter } from "expo-router"
import { Platform, StyleSheet, Text, View } from "react-native"
import type { AvisoReserva, ListadoAvisosReserva } from "@alpha-omega/shared"
import { AvisoDeError, BotonEnlace } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { nombreServicio } from "../reservas/agenda"
import { useSesion } from "../sesion"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { consultarAvisosReserva, leerAvisoReserva } from "./reservas"

const mes = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" })
const fecha = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

export function AvisosReservas({
  clienteId,
  listado,
  actualizar,
  accesoRevocado,
  bloqueado,
}: {
  clienteId: string
  listado: ListadoAvisosReserva
  actualizar: (clienteId: string, listado: ListadoAvisosReserva) => void
  accesoRevocado: (causa: unknown) => boolean
  bloqueado: boolean
}): React.JSX.Element | null {
  const { pedir } = useSesion()
  const { tema } = useTema()
  const router = useRouter()
  const s = useEstilos()
  const [ocupado, setOcupado] = useState("")
  const [error, setError] = useState("")
  const peticion = useRef<AbortController | null>(null)
  useFocusEffect(
    useCallback(() => {
      setOcupado("")
      setError("")
      return () => {
        peticion.current?.abort()
        peticion.current = null
      }
    }, [clienteId, listado]),
  )

  const abrir = async (aviso: AvisoReserva): Promise<void> => {
    if (peticion.current || bloqueado || aviso.clienteId !== clienteId) return
    const actual = new AbortController()
    peticion.current = actual
    setOcupado(aviso.id)
    setError("")
    try {
      if (!aviso.leidaEn) {
        const leido = await leerAvisoReserva(pedir, aviso)
        if (actual.signal.aborted) return
        actualizar(clienteId, {
          ...listado,
          sinLeer: Math.max(0, listado.sinLeer - 1),
          avisos: listado.avisos.map((item) => (item.id === aviso.id ? leido : item)),
        })
      }
    } catch (causa) {
      if (actual.signal.aborted || accesoRevocado(causa)) return
      setError("No se pudo guardar la lectura. Puedes volver a intentarlo.")
    } finally {
      if (!actual.signal.aborted) {
        peticion.current = null
        setOcupado("")
      }
    }
    if (!actual.signal.aborted)
      router.push({
        pathname: "/reservas",
        params: { fecha: aviso.fecha, reservaId: aviso.reservaId },
      })
  }

  const mas = async (): Promise<void> => {
    if (peticion.current || bloqueado) return
    const actual = new AbortController()
    peticion.current = actual
    setOcupado("mas")
    setError("")
    try {
      const pagina = await consultarAvisosReserva(
        pedir,
        clienteId,
        listado.avisos.length,
        actual.signal,
      )
      if (actual.signal.aborted) return
      const vistos = new Set(listado.avisos.map((a) => a.id))
      const nuevos = pagina.avisos.filter((a) => !vistos.has(a.id))
      if (!nuevos.length && listado.avisos.length < pagina.total) throw new Error("Sin avance")
      actualizar(clienteId, { ...pagina, avisos: [...listado.avisos, ...nuevos] })
    } catch (causa) {
      if (!actual.signal.aborted && !accesoRevocado(causa))
        setError("No se pudieron cargar más citas. Actualiza la bandeja e inténtalo de nuevo.")
    } finally {
      if (!actual.signal.aborted) {
        peticion.current = null
        setOcupado("")
      }
    }
  }

  if (!listado.avisos.length) return null
  return (
    <View style={s.grupo}>
      <Text accessibilityRole="header" style={s.seccion}>
        Reservas
      </Text>
      {error !== "" && <AvisoDeError mensaje={error} />}
      <View style={s.tarjeta}>
        {listado.avisos.map((aviso, indice) => {
          const dia = new Date(`${aviso.fecha}T00:00:00Z`)
          const mesCorto = mes.format(dia).replace(".", "").toUpperCase()
          const cancelada = aviso.tipo === "cancelada"
          const titulo = {
            asignada: "Reserva confirmada",
            cambiada: "Tu reserva cambia de hora",
            cancelada: "Reserva cancelada",
          }[aviso.tipo]
          const servicio = nombreServicio(aviso.servicio)
          const hora = `${aviso.horaInicio} · ${aviso.duracionMinutos} min`
          return (
            <Pulsable
              key={aviso.id}
              accessibilityLabel={
                Platform.OS === "web"
                  ? undefined
                  : `${titulo}, ${servicio}, ${fecha.format(dia)}, ${hora}${aviso.leidaEn ? "" : ", sin leer"}`
              }
              accessibilityHint="Ver en mi agenda"
              accessibilityState={{ busy: ocupado === aviso.id }}
              disabled={bloqueado || !!ocupado}
              style={[s.fila, indice > 0 && s.separada]}
              onPress={() => void abrir(aviso)}
            >
              <View style={s.fecha}>
                <Text style={s.dia}>{dia.getUTCDate()}</Text>
                <Text style={s.mes}>{mesCorto}</Text>
              </View>
              <View style={s.detalle}>
                <View style={s.estado}>
                  {!aviso.leidaEn && <View style={s.indicador} />}
                  <Text style={[s.titulo, cancelada && s.cancelada]}>{titulo}</Text>
                </View>
                <Text style={s.servicio}>{servicio}</Text>
                <Text style={s.hora}>{hora}</Text>
                {Platform.OS === "web" && (
                  <Text style={s.lectura}>
                    {dia.getUTCFullYear()}
                    {aviso.leidaEn ? "" : ", sin leer"}
                  </Text>
                )}
              </View>
              <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
            </Pulsable>
          )
        })}
        {listado.avisos.length < listado.total && (
          <BotonEnlace
            texto="Ver más reservas"
            ocupado={ocupado === "mas"}
            deshabilitado={bloqueado || !!ocupado}
            onPress={() => void mas()}
          />
        )}
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: espacio[8] },
    seccion: { ...tipo.fila, color: tema.texto },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      paddingHorizontal: espacio[16],
    },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      paddingVertical: espacio[16],
    },
    separada: { borderTopWidth: 1, borderTopColor: tema.borde },
    lectura: { position: "absolute", left: -10000, width: 1, height: 1, overflow: "hidden" },
    fecha: {
      alignItems: "center",
      minWidth: 44,
      paddingRight: espacio[12],
      borderRightWidth: 1,
      borderRightColor: tema.borde,
    },
    mes: {
      ...tipo.secundario,
      fontFamily: tema.fuenteSemi,
      fontSize: 12,
      letterSpacing: 1,
      color: tema.textoTenue,
    },
    dia: { ...tipo.titulo, ...tipo.cifras, color: tema.texto, fontSize: 25, lineHeight: 30 },
    detalle: { flex: 1, minWidth: 0, gap: 2 },
    estado: { flexDirection: "row", gap: espacio[8], alignItems: "center" },
    indicador: { width: 8, height: 8, backgroundColor: tema.acento, borderRadius: 2 },
    titulo: { ...tipo.cuerpo, color: tema.texto, fontFamily: tema.fuenteSemi, flexShrink: 1 },
    cancelada: { color: tema.error },
    servicio: { ...tipo.secundario, color: tema.textoTenue },
    hora: { ...tipo.secundario, ...tipo.cifras, color: tema.textoTenue },
  }),
)
