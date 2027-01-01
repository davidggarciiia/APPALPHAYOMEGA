import { useEffect, useState } from "react"
import { Text, View } from "react-native"
import { randomUUID } from "expo-crypto"
import type { HuecoDisponibilidad, ResumenUsuario, SaldoBonos } from "@alpha-omega/shared"
import {
  AvisoDeError,
  BotonDestructivo,
  BotonPrincipal,
  BotonSecundario,
  Campo,
} from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { Chips } from "../entrenamiento/sesion/controles"
import { fechaLegible } from "../entrenamiento/fechas"
import { faltaDe } from "../lib/errores"
import {
  creditosDe,
  creditosTexto,
  mesTexto,
  nombreCliente,
  nombreServicio,
  type Servicio,
} from "./agenda"
import type { Operaciones } from "./operacion"
import { useEstilos } from "./estilos"

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

function ElegirCliente({
  clientes,
  elegir,
}: {
  clientes: ResumenUsuario[]
  elegir: (persona: ResumenUsuario) => void
}) {
  const s = useEstilos()
  const [buscar, setBuscar] = useState("")
  const encontrados = clientes.filter((p) =>
    normalizar(nombreCliente(p) + " " + p.email).includes(normalizar(buscar.trim())),
  )
  return (
    <View style={s.grupo}>
      {clientes.length > 5 && (
        <View>
          <Campo
            etiqueta="Buscar cliente"
            value={buscar}
            onChangeText={setBuscar}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
      )}
      {clientes.length === 0 ? (
        <Text style={s.detalle}>Para asignar una cita, activa primero una cuenta de cliente.</Text>
      ) : encontrados.length === 0 ? (
        <Text style={s.detalle}>No encontramos a nadie con ese nombre o correo.</Text>
      ) : (
        <>
          {encontrados.slice(0, 20).map((p) => (
            <Pulsable key={p.id} style={s.bloque} onPress={() => elegir(p)}>
              <Text style={s.nombre}>{nombreCliente(p)}</Text>
              <Text style={s.detalle}>{p.email}</Text>
            </Pulsable>
          ))}
          {encontrados.length > 20 && (
            <Text style={s.detalle}>
              Se muestran los primeros 20. Escribe el nombre o correo para acotar.
            </Text>
          )}
        </>
      )}
    </View>
  )
}

function Seleccion({
  cliente,
  hueco,
  api,
  ejecutar,
  revocar,
}: {
  cliente: ResumenUsuario
  hueco: HuecoDisponibilidad
  revocar: (causa: unknown) => void
} & Operaciones) {
  const s = useEstilos()
  const [servicio, elegir] = useState<Servicio | null>(
    hueco.servicios.length === 1 ? hueco.servicios[0]! : null,
  )
  const [saldo, guardar] = useState<SaldoBonos | null>(null)
  const [error, setError] = useState("")
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    let vigente = true
    setError("")
    void api
      .saldo(cliente.id)
      .then((actual) => {
        if (vigente) guardar(actual)
      })
      .catch((e) => {
        if (!vigente) return
        const fallo = faltaDe(e, "No se pudo consultar el saldo.")
        if (!fallo.reintentable) revocar(e)
        else setError(fallo.texto)
      })
    return () => {
      vigente = false
    }
  }, [api, cliente.id, intento, revocar])
  if (error)
    return (
      <View>
        <AvisoDeError mensaje={error} />
        <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
      </View>
    )
  if (!saldo) return <Text style={s.detalle}>Consultando saldo…</Text>
  const mes = hueco.fecha.slice(0, 7)
  const disponible = saldo.seguimiento
  /** Nulo si lo que se gasta son minutos de seguimiento. */
  const creditos = servicio && servicio !== "seguimiento" ? creditosDe(saldo, servicio) : null
  const falta = !servicio
    ? ""
    : creditos !== null
      ? creditos < 1
        ? "Necesita un crédito. Carga el bono desde su ficha."
        : ""
      : !disponible.activo
        ? "Activa el seguimiento desde la ficha del cliente."
        : hueco.duracionMinutos > 120 ||
            (disponible.mes === mes && disponible.minutosDisponibles < hueco.duracionMinutos)
          ? "No hay suficientes minutos de seguimiento para este hueco."
          : ""
  const confirmar = () => {
    if (!servicio || falta) return
    const datos = { operacionId: randomUUID(), clienteId: cliente.id, huecoId: hueco.id, servicio }
    ejecutar(() => api.asignar(datos), "Cita confirmada para " + nombreCliente(cliente))
  }
  return (
    <View style={s.grupo}>
      <Text style={s.nombre}>Servicio</Text>
      <Chips
        etiqueta="Servicio"
        opciones={hueco.servicios.map((valor) => ({ valor, texto: nombreServicio(valor) }))}
        elegidas={servicio ? [servicio] : []}
        cambiar={([valor]) => valor && elegir(valor)}
      />
      {servicio && (
        <View style={s.tarjeta}>
          <Text style={s.nombre}>
            {creditos === null ? hueco.duracionMinutos + " min de " + mesTexto(mes) : "1 crédito"}
          </Text>
          <Text style={s.detalle}>
            {creditos !== null
              ? "Saldo actual · " + creditosTexto(creditos)
              : disponible.mes === mes
                ? `Disponibles · ${disponible.minutosDisponibles} min`
                : "Se comprobará el cupo del mes de la cita al confirmar."}
          </Text>
          {falta !== "" ? (
            <AvisoDeError mensaje={falta} />
          ) : (
            <Text style={s.detalle}>Se descontará al confirmar. El cliente recibirá un aviso.</Text>
          )}
        </View>
      )}
      <BotonPrincipal
        texto="Confirmar cita"
        deshabilitado={!servicio || !!falta}
        onPress={confirmar}
      />
    </View>
  )
}

export function Asignar({
  hueco,
  personas,
  clienteId,
  api,
  ejecutar,
  revocar,
}: {
  hueco: HuecoDisponibilidad
  personas: Map<string, ResumenUsuario>
  clienteId?: string
  revocar: (causa: unknown) => void
} & Operaciones): React.JSX.Element {
  const s = useEstilos()
  const [id, elegir] = useState(clienteId)
  const [cerrando, cerrar] = useState(false)
  const persona = id ? personas.get(id) : undefined
  return (
    <View style={s.grupo}>
      <Text style={s.seccion}>
        {fechaLegible(hueco.fecha)} · {hueco.horaInicio}
      </Text>
      <Text style={s.detalle}>{hueco.duracionMinutos} min · Hora de Madrid</Text>
      {cerrando ? (
        <View>
          <Text style={s.cuerpo}>
            Este hueco dejará de estar disponible. Los demás horarios de la serie se conservarán.
          </Text>
          <BotonDestructivo
            texto="Confirmar cierre"
            onPress={() => ejecutar(() => api.cerrar(hueco.id), "Hueco cerrado")}
          />
          <BotonSecundario texto="Mantener abierto" onPress={() => cerrar(false)} />
        </View>
      ) : (
        <>
          {persona ? (
            <View style={s.grupo}>
              <View style={s.entre}>
                <Text style={[s.nombre, s.relleno]}>{nombreCliente(persona)}</Text>
                {!clienteId && (
                  <Pulsable style={s.accion} onPress={() => elegir(undefined)}>
                    <Text style={s.enlace}>Cambiar cliente</Text>
                  </Pulsable>
                )}
              </View>
              <Seleccion
                key={persona.id}
                cliente={persona}
                hueco={hueco}
                api={api}
                ejecutar={ejecutar}
                revocar={revocar}
              />
            </View>
          ) : clienteId ? (
            <Text style={s.aviso}>El cliente no está activo en tu cartera.</Text>
          ) : (
            <ElegirCliente clientes={Array.from(personas.values())} elegir={(p) => elegir(p.id)} />
          )}
          <BotonDestructivo texto="Cerrar hueco" onPress={() => cerrar(true)} />
        </>
      )}
    </View>
  )
}
