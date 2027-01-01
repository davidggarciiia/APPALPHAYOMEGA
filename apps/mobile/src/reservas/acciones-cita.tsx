import { useState } from "react"
import { Text, View } from "react-native"
import type { Reserva, ResumenUsuario } from "@alpha-omega/shared"
import { BotonDestructivo, BotonSecundario } from "../componentes/formulario"
import { Chips } from "../entrenamiento/sesion/controles"
import { fechaLegible } from "../entrenamiento/fechas"
import { ElegirHorario } from "../solicitudes/elegir-horario"
import { HORAS } from "../solicitudes/textos"
import { creditosTexto, estadoCita, mesTexto, nombreServicio } from "./agenda"
import type { Operaciones } from "./operacion"
import { useEstilos } from "./estilos"

export function AccionesCita({
  cita,
  nombre,
  personas,
  api,
  ejecutar,
}: {
  cita: Reserva
  nombre: string
  personas: Map<string, ResumenUsuario>
} & Operaciones): React.JSX.Element {
  const s = useEstilos()
  const [cancelando, cancelar] = useState(false)
  const [moviendo, mover] = useState(false)
  const [opcion, seleccionar] = useState<"devolver" | "mantener" | null>(null)
  const cantidad =
    cita.servicio === "entrenoPersonal"
      ? creditosTexto(cita.cantidadConsumida)
      : cita.cantidadConsumida + " min"
  const asistencia = (asistio: boolean) =>
    ejecutar(() => api.asistencia(cita.id, asistio), "Asistencia actualizada")
  const empezada = Date.now() >= Date.parse(cita.inicioEn)
  return (
    <View style={s.grupo}>
      <Text style={s.etiqueta}>{nombreServicio(cita.servicio)}</Text>
      <Text style={s.seccion}>{nombre}</Text>
      <Text style={s.cuerpo}>
        {fechaLegible(cita.fecha)} · {cita.horaInicio} · {cita.duracionMinutos} min
      </Text>
      {cancelando ? (
        <View style={s.grupo}>
          <Text style={s.nombre}>¿Qué hacemos con el saldo?</Text>
          <Text style={s.detalle}>
            La hora volverá a quedar libre y el cliente recibirá un aviso. Esta decisión no se podrá
            cambiar.
          </Text>
          {cita.mesCupo && (
            <Text style={s.detalle}>
              La devolución suma minutos al cupo de {mesTexto(cita.mesCupo)}.
            </Text>
          )}
          <Chips
            etiqueta="Devolución"
            opciones={[
              { valor: "devolver", texto: "Devolver " + cantidad },
              { valor: "mantener", texto: "Mantener el consumo" },
            ]}
            elegidas={opcion ? [opcion] : []}
            cambiar={([valor]) => valor && seleccionar(valor)}
          />
          <BotonDestructivo
            texto="Confirmar cancelación"
            deshabilitado={!opcion}
            onPress={() =>
              opcion &&
              ejecutar(
                () => api.cancelar(cita.id, opcion === "devolver"),
                opcion === "devolver"
                  ? "Cita cancelada con devolución"
                  : "Cita cancelada sin devolución",
              )
            }
          />
          <BotonSecundario
            texto="Mantener cita"
            onPress={() => {
              seleccionar(null)
              cancelar(false)
            }}
          />
        </View>
      ) : moviendo ? (
        <View>
          <ElegirHorario
            api={api}
            personas={personas}
            fechaInicial={cita.fecha}
            horaInicial={cita.horaInicio}
            horas={HORAS.cualquiera}
            duracionFija={cita.duracionMinutos}
            salvo={cita.id}
            textoBoton="Guardar la nueva hora"
            confirmar={({ fecha, horaInicio }) =>
              ejecutar(
                () => api.mover(cita.id, { fecha, horaInicio }),
                `Cita cambiada al ${fechaLegible(fecha)} a las ${horaInicio}. ${nombre} recibirá el aviso.`,
              )
            }
          />
          <BotonSecundario texto="Dejarla como está" onPress={() => mover(false)} />
        </View>
      ) : (
        <>
          <Text style={s.detalle}>
            {estadoCita(cita)} · {cantidad}
          </Text>
          {cita.estado === "confirmada" && (
            <View>
              {empezada ? (
                <View style={s.fila}>
                  <View style={s.relleno}>
                    <BotonSecundario
                      texto="Asistió"
                      deshabilitado={cita.asistio === true}
                      onPress={() => asistencia(true)}
                    />
                  </View>
                  <View style={s.relleno}>
                    <BotonSecundario
                      texto="No asistió"
                      deshabilitado={cita.asistio === false}
                      onPress={() => asistencia(false)}
                    />
                  </View>
                </View>
              ) : (
                <Text style={s.detalle}>Podrás marcar la asistencia cuando empiece la cita.</Text>
              )}
              {cita.asistio === null && (
                <BotonSecundario texto="Cambiar día u hora" onPress={() => mover(true)} />
              )}
              <BotonDestructivo texto="Cancelar cita" onPress={() => cancelar(true)} />
            </View>
          )}
        </>
      )}
    </View>
  )
}
