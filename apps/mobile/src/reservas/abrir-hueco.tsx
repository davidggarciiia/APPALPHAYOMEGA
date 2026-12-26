import { useState } from "react"
import { Text, View } from "react-native"
import { randomUUID } from "expo-crypto"
import { AbrirHuecosSchema, type AbrirHuecos } from "@alpha-omega/shared"
import { AvisoDeError, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { Chips } from "../entrenamiento/sesion/controles"
import { fechaLegible, sumarDias } from "../entrenamiento/fechas"
import { nombreServicio, type Servicio } from "./agenda"
import type { Operaciones } from "./operacion"
import { useEstilos } from "./estilos"

const SERVICIOS: Servicio[] = ["entrenoPersonal", "seguimiento"]
function horaValida(valor: string): string | null {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(valor.trim())
  if (!match || Number(match[1]) >= 24 || Number(match[2]) >= 60) return null
  return match[1]!.padStart(2, "0") + ":" + match[2]
}

export function AbrirHueco({
  fecha,
  api,
  ejecutar,
}: { fecha: string } & Operaciones): React.JSX.Element {
  const s = useEstilos()
  const [hora, setHora] = useState("")
  const [minutos, setMinutos] = useState("60")
  const [semanas, setSemanas] = useState("1")
  const [servicios, setServicios] = useState<Servicio[]>(["entrenoPersonal"])
  const [error, setError] = useState("")
  const [datos, revisar] = useState<AbrirHuecos | null>(null)
  const dia = fechaLegible(fecha) + " de " + fecha.slice(0, 4)
  const preparar = () => {
    const horaInicio = horaValida(hora)
    if (!horaInicio) return setError("Indica una hora válida, por ejemplo 09:30.")
    if (!/^\d+$/.test(minutos) || +minutos < 1 || +minutos > 480)
      return setError("La duración debe ser de 1 a 480 minutos.")
    if (!/^\d+$/.test(semanas) || +semanas < 1 || +semanas > 52)
      return setError("Elige entre 1 y 52 semanas.")
    if (!servicios.length) return setError("Elige al menos un servicio.")
    const resultado = AbrirHuecosSchema.safeParse({
      fecha,
      horaInicio,
      duracionMinutos: +minutos,
      semanas: +semanas,
      operacionId: randomUUID(),
      servicios,
    })
    if (!resultado.success) return setError("Revisa la fecha y el horario.")
    setError("")
    revisar(resultado.data)
  }
  if (datos) {
    const ultimo = sumarDias(fecha, 7 * (datos.semanas - 1))
    const varios = datos.semanas > 1
    return (
      <View style={s.grupo}>
        <Text style={s.etiqueta}>Hora de Madrid</Text>
        <Text style={s.titulo}>{datos.horaInicio}</Text>
        <Text style={s.nombre}>
          {dia} · {datos.duracionMinutos} min
        </Text>
        {varios && (
          <Text style={s.cuerpo}>
            Cada semana hasta el {fechaLegible(ultimo)} de {ultimo.slice(0, 4)}.
          </Text>
        )}
        <Text style={s.cuerpo}>{datos.servicios.map(nombreServicio).join(" · ")}</Text>
        <Text style={s.detalle}>Los huecos quedarán libres hasta que asignes una cita.</Text>
        <View>
          <BotonPrincipal
            texto={varios ? `Abrir ${datos.semanas} huecos` : "Confirmar apertura"}
            onPress={() =>
              ejecutar(
                () => api.abrir(datos),
                varios ? `${datos.semanas} huecos abiertos` : "Hueco abierto",
              )
            }
          />
          <BotonSecundario texto="Editar horario" onPress={() => revisar(null)} />
        </View>
      </View>
    )
  }
  return (
    <View style={s.grupo}>
      <Text style={s.nombre}>{dia}</Text>
      <View>
        <Campo
          etiqueta="Hora de inicio"
          placeholder="09:30"
          value={hora}
          onChangeText={setHora}
          maxLength={5}
          keyboardType="numbers-and-punctuation"
        />
        <Text style={s.detalle}>Hora de Madrid. Puedes escribir 0930 o 09:30.</Text>
      </View>
      <View style={s.fila}>
        <View style={s.relleno}>
          <Campo
            etiqueta="Duración (min)"
            keyboardType="number-pad"
            value={minutos}
            onChangeText={setMinutos}
            maxLength={3}
          />
        </View>
        <View style={s.relleno}>
          <Campo
            etiqueta="Semanas"
            keyboardType="number-pad"
            value={semanas}
            onChangeText={setSemanas}
            maxLength={2}
          />
        </View>
      </View>
      <Text style={s.detalle}>
        Una semana abre un solo hueco. Repite hasta 52 semanas a la misma hora.
      </Text>
      <Text style={s.nombre}>Servicios disponibles</Text>
      <Chips
        etiqueta="Servicios disponibles"
        varias
        opciones={SERVICIOS.map((valor) => ({ valor, texto: nombreServicio(valor) }))}
        elegidas={servicios}
        cambiar={setServicios}
      />
      {error !== "" && <AvisoDeError mensaje={error} />}
      <BotonPrincipal texto="Revisar horario" onPress={preparar} />
    </View>
  )
}
