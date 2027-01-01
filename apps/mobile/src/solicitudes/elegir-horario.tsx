import { useEffect, useState } from "react"
import { Text, View } from "react-native"
import { DIAS_PARA_PEDIR_ENTRENO, type Reserva, type ResumenUsuario } from "@alpha-omega/shared"
import { AvisoDeError, BotonPrincipal, Campo } from "../componentes/formulario"
import { Chips } from "../entrenamiento/sesion/controles"
import { ahoraAgenda, fechaLegible, hoyAgenda } from "../entrenamiento/fechas"
import { nombreCliente } from "../reservas/agenda"
import type { ApiReservas } from "../reservas/api"
import { useEstilos } from "../reservas/estilos"
import { horaValida } from "../reservas/hora"
import { ElegirDia } from "./elegir-dia"

/** Hasta donde puede pedir un cliente, o dos semanas más allá de la cita que se está moviendo. */
const diasDesde = (hoy: string, fecha: string): number =>
  Math.max(DIAS_PARA_PEDIR_ENTRENO, (Date.parse(fecha) - Date.parse(hoy)) / 86_400_000 + 14) + 1

const aMinutos = (hora: string): number => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3))

/**
 * Día y hora de una cita, con lo que ya hay ese día a la vista. Las horas ocupadas no se ofrecen;
 * si la lectura falla se dice, y la API sigue impidiendo el solape.
 */
export function ElegirHorario({
  api,
  personas,
  fechaInicial,
  horaInicial = "",
  horas,
  duracionFija,
  salvo,
  textoBoton,
  confirmar,
}: {
  api: ApiReservas
  personas: Map<string, ResumenUsuario>
  fechaInicial: string
  horaInicial?: string
  horas: string[]
  /** Al mover una cita su duración no cambia. */
  duracionFija?: number
  /** La cita que se mueve no se estorba a sí misma. */
  salvo?: string
  textoBoton: string
  confirmar: (horario: { fecha: string; horaInicio: string; duracionMinutos: number }) => void
}): React.JSX.Element {
  const s = useEstilos()
  const hoy = hoyAgenda()
  const [fecha, setFecha] = useState(fechaInicial < hoy ? hoy : fechaInicial)
  const [hora, setHora] = useState(horaInicial)
  const [minutos, setMinutos] = useState(String(duracionFija ?? 60))
  const [error, setError] = useState("")
  const [dia, setDia] = useState<{ fecha: string; citas: Reserva[] | null } | null>(null)
  useEffect(() => {
    const consulta = new AbortController()
    api
      .citas({ desde: fecha, hasta: fecha }, undefined, consulta.signal)
      .then((citas) => {
        if (!consulta.signal.aborted)
          setDia({
            fecha,
            citas: citas
              .filter((c) => c.estado === "confirmada" && c.id !== salvo)
              .sort((a, b) => a.inicioEn.localeCompare(b.inicioEn)),
          })
      })
      .catch(() => {
        if (!consulta.signal.aborted) setDia({ fecha, citas: null })
      })
    return () => consulta.abort()
  }, [api, fecha, salvo])
  const leido = dia?.fecha === fecha ? dia : null
  const citas = leido?.citas ?? []
  const duracion = /^\d+$/.test(minutos) ? Number(minutos) : 0
  const ocupada = (inicio: string): Reserva | undefined =>
    citas.find(
      (c) =>
        aMinutos(inicio) < aMinutos(c.horaInicio) + c.duracionMinutos &&
        aMinutos(c.horaInicio) < aMinutos(inicio) + duracion,
    )
  const pasada = (inicio: string): boolean => fecha === hoy && inicio <= ahoraAgenda()
  const libres = horas.filter((h) => !ocupada(h) && !pasada(h))
  const enviar = (): void => {
    const horaInicio = horaValida(hora)
    if (!horaInicio) return setError("Indica una hora válida, por ejemplo 18:30.")
    if (duracion < 1 || duracion > 480) return setError("La duración debe ser de 1 a 480 minutos.")
    if (pasada(horaInicio)) return setError("Esa hora ya ha pasado. Elige otra.")
    const choque = ocupada(horaInicio)
    if (choque) return setError(`A esa hora ya tienes otra cita, a las ${choque.horaInicio}.`)
    setError("")
    confirmar({ fecha, horaInicio, duracionMinutos: duracion })
  }
  return (
    <View style={s.grupo}>
      <ElegirDia
        desde={hoy}
        dias={diasDesde(hoy, fechaInicial)}
        elegido={fecha}
        elegir={setFecha}
      />
      <View style={s.bloque} accessibilityLiveRegion="polite">
        <Text style={s.nombre}>{fechaLegible(fecha)}</Text>
        <Text style={s.detalle}>
          {!leido
            ? "Mirando tu agenda…"
            : leido.citas === null
              ? "No se pudo leer tu agenda de ese día."
              : citas.length === 0
                ? `Ese día no tienes ninguna ${salvo ? "otra " : ""}cita.`
                : "Ya tienes: " +
                  citas
                    .map((c) => {
                      const persona = personas.get(c.clienteId)
                      return c.horaInicio + (persona ? ` ${nombreCliente(persona)}` : "")
                    })
                    .join(" · ")}
        </Text>
      </View>
      {libres.length > 0 && (
        <Chips
          etiqueta="Hora"
          opciones={libres.map((valor) => ({ valor, texto: valor }))}
          elegidas={[hora]}
          cambiar={([valor]) => valor && setHora(valor)}
        />
      )}
      <View style={s.fila}>
        <View style={s.relleno}>
          <Campo
            etiqueta="Hora de inicio"
            placeholder="18:30"
            value={hora}
            onChangeText={setHora}
            maxLength={5}
            keyboardType="numbers-and-punctuation"
          />
        </View>
        {duracionFija === undefined && (
          <View style={s.relleno}>
            <Campo
              etiqueta="Duración (min)"
              keyboardType="number-pad"
              value={minutos}
              onChangeText={setMinutos}
              maxLength={3}
            />
          </View>
        )}
      </View>
      {error !== "" && <AvisoDeError mensaje={error} />}
      <BotonPrincipal texto={textoBoton} onPress={enviar} />
    </View>
  )
}
