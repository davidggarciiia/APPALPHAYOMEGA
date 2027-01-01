import { useState } from "react"
import { Text, View } from "react-native"
import { randomUUID } from "expo-crypto"
import { ServicioConBonoSchema, type SaldoBonos, type ServicioConBono } from "@alpha-omega/shared"
import { AvisoDeError, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { Chips } from "../entrenamiento/sesion/controles"
import { creditosDe, creditosTexto, mesTexto, nombreServicio } from "./agenda"
import type { Operaciones } from "./operacion"
import { useEstilos } from "./estilos"

type Paso = "carga" | "ajuste" | "seguimiento"
function Creditos({
  saldo,
  nombre,
  paso,
  volver,
  api,
  ejecutar,
}: {
  saldo: SaldoBonos
  nombre: string
  paso: "carga" | "ajuste"
  volver: () => void
} & Operaciones) {
  const s = useEstilos()
  const [servicio, setServicio] = useState<ServicioConBono>("entrenoPersonal")
  const [cantidad, setCantidad] = useState("")
  const [signo, setSigno] = useState<"sumar" | "restar" | null>(null)
  const [nota, setNota] = useState("")
  const [confirmado, confirmar] = useState(false)
  const [error, setError] = useState("")
  const [resumen, revisar] = useState(false)
  const carga = paso === "carga"
  const valor = Number(cantidad) * (signo === "restar" ? -1 : 1)
  const actual = creditosDe(saldo, servicio)
  const preparar = () => {
    if (!carga && !signo) return setError("Indica si necesitas sumar o restar créditos.")
    if (!/^\d+$/.test(cantidad) || Math.abs(valor) < 1 || Math.abs(valor) > 1000000)
      return setError("Indica entre 1 y 1.000.000 de créditos enteros.")
    if (actual + valor < 0) return setError("El ajuste dejaría un saldo negativo.")
    if (!carga && !nota.trim()) return setError("Indica el motivo del ajuste.")
    if (carga && !confirmado) return
    setError("")
    revisar(true)
  }
  const enviar = () => {
    const datos = { operacionId: randomUUID(), servicio, creditos: valor }
    if (carga)
      ejecutar(
        () => api.cargar(saldo.clienteId, { ...datos, nota: nota.trim() || null }),
        "Bono cargado",
      )
    else
      ejecutar(
        () => api.ajustar(saldo.clienteId, { ...datos, motivo: nota.trim() }),
        "Ajuste registrado",
      )
  }
  return (
    <View style={s.grupo}>
      <Text style={s.etiqueta}>{carga ? "Cargar bono" : "Ajustar créditos"}</Text>
      <Text style={s.seccion}>{nombre}</Text>
      {resumen ? (
        <View style={s.grupo}>
          <View style={s.tarjeta}>
            <Text style={s.detalle}>{nombreServicio(servicio)} · saldo previsto</Text>
            <Text style={s.hora}>
              {actual} → {creditosTexto(actual + valor)}
            </Text>
            {nota.trim() !== "" && <Text style={s.cuerpo}>{nota.trim()}</Text>}
          </View>
          <Text style={s.detalle}>
            El cliente podrá ver el movimiento. La app no procesa pagos.
          </Text>
          <View>
            <BotonPrincipal
              texto={carga ? "Confirmar carga" : "Confirmar ajuste"}
              onPress={enviar}
            />
            <BotonSecundario texto="Editar" onPress={() => revisar(false)} />
          </View>
        </View>
      ) : (
        <>
          <Chips
            etiqueta="Servicio"
            opciones={ServicioConBonoSchema.options.map((valor) => ({
              valor,
              texto: nombreServicio(valor),
            }))}
            elegidas={[servicio]}
            cambiar={([op]) => op && setServicio(op)}
          />
          <Text style={s.detalle}>Saldo actual · {creditosTexto(actual)}</Text>
          {!carga && (
            <Chips
              etiqueta="Tipo de ajuste"
              opciones={[
                { valor: "sumar", texto: "Sumar" },
                { valor: "restar", texto: "Restar" },
              ]}
              elegidas={signo ? [signo] : []}
              cambiar={([op]) => op && setSigno(op)}
            />
          )}
          <View>
            <Campo
              etiqueta="Créditos"
              value={cantidad}
              onChangeText={setCantidad}
              maxLength={7}
              keyboardType="number-pad"
            />
            <Campo
              etiqueta={carga ? "Nota (opcional)" : "Motivo"}
              value={nota}
              onChangeText={setNota}
              maxLength={1000}
              multiline
            />
            <Text style={s.detalle}>Visible para el cliente en sus movimientos.</Text>
          </View>
          {carga && (
            <Pulsable
              accessibilityRole="checkbox"
              aria-checked={confirmado}
              accessibilityState={{ checked: confirmado }}
              accessibilityLabel="Cobro recibido fuera de la app"
              onPress={() => confirmar(!confirmado)}
              style={s.fila}
            >
              <View style={[s.check, confirmado && s.activo]}>
                <Text aria-hidden style={[s.nombre, s.sobre]}>
                  {confirmado ? "✓" : ""}
                </Text>
              </View>
              <Text style={[s.cuerpo, s.relleno]}>Cobro recibido fuera de la app</Text>
            </Pulsable>
          )}
          {error !== "" && <AvisoDeError mensaje={error} />}
          <View>
            <BotonPrincipal
              texto={carga ? "Revisar carga" : "Revisar ajuste"}
              deshabilitado={carga && !confirmado}
              onPress={preparar}
            />
            <BotonSecundario texto="Volver a bonos" onPress={volver} />
          </View>
        </>
      )}
    </View>
  )
}

export function GestionBonos({
  saldo,
  nombre,
  api,
  ejecutar,
}: { saldo: SaldoBonos; nombre: string } & Operaciones): React.JSX.Element {
  const s = useEstilos()
  const [paso, elegir] = useState<Paso | null>(null)
  const activo = saldo.seguimiento.activo
  const cambio = activo ? "Desactivar seguimiento" : "Activar seguimiento"
  if (paso === "ajuste" || paso === "carga")
    return (
      <Creditos
        saldo={saldo}
        nombre={nombre}
        paso={paso}
        volver={() => elegir(null)}
        api={api}
        ejecutar={ejecutar}
      />
    )
  return (
    <View style={s.grupo}>
      <Text style={s.seccion}>{nombre}</Text>
      {paso === "seguimiento" ? (
        <>
          <Text style={s.nombre}>{cambio}</Text>
          <Text style={s.cuerpo}>
            {activo
              ? "No podrás asignar nuevas citas de seguimiento. Las citas ya confirmadas se conservan."
              : "Habilita hasta 120 minutos de seguimiento al mes. Las citas consumen minutos del mes en que tienen lugar."}
          </Text>
          <Text style={s.detalle}>Los créditos de sus bonos se mantienen.</Text>
          <View>
            <BotonPrincipal
              texto={activo ? "Confirmar desactivación" : "Confirmar activación"}
              onPress={() =>
                ejecutar(
                  () => api.seguimiento(saldo.clienteId, !activo),
                  activo ? "Seguimiento desactivado" : "Seguimiento activado",
                )
              }
            />
            <BotonSecundario texto="Volver a bonos" onPress={() => elegir(null)} />
          </View>
        </>
      ) : (
        <>
          <View>
            <View style={s.enLinea}>
              {saldo.saldos.map(({ servicio, creditos }) => (
                <View key={servicio}>
                  <Text style={s.etiqueta}>{nombreServicio(servicio)}</Text>
                  <Text style={s.hora}>{creditosTexto(creditos)}</Text>
                </View>
              ))}
            </View>
            <BotonPrincipal texto="Cargar bono" onPress={() => elegir("carga")} />
            <BotonSecundario texto="Ajustar créditos" onPress={() => elegir("ajuste")} />
          </View>
          <View style={s.division} />
          <View>
            <Text style={s.etiqueta}>Seguimiento</Text>
            <Text style={s.hora}>
              {activo ? saldo.seguimiento.minutosDisponibles + " min" : "Inactivo"}
            </Text>
            <Text style={s.detalle}>
              {activo
                ? "Disponibles en " + mesTexto(saldo.seguimiento.mes)
                : "120 minutos al mes al activarlo."}
            </Text>
            <BotonSecundario texto={cambio} onPress={() => elegir("seguimiento")} />
          </View>
        </>
      )}
    </View>
  )
}
