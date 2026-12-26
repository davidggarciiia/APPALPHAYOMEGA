import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { FechaAgendaSchema, type CrearSolicitudFotos } from "@alpha-omega/shared"
import { BotonEnlace, BotonPrincipal, Campo } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { hoyAgenda, sumarDias } from "../entrenamiento/fechas"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { fechaDeFoto, fechaLocalFoto, normalizarFechaFoto } from "./estado-fotos"
import { VISTAS, VISTAS_ESTANDAR } from "./poses"

type Vistas = CrearSolicitudFotos["vistas"]

export function PedirFotos({
  pedir,
  ocupado,
  pendiente,
  cancelar,
  anteriores,
}: {
  pedir: (vistas: Vistas, fechaLimite: string | null, mensaje: string | null) => void
  ocupado: boolean
  pendiente: boolean
  cancelar: () => void
  anteriores?: Vistas
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const [vistas, elegir] = useState<Vistas>(["frente"])
  const [fecha, cambiarFecha] = useState("")
  const [mensaje, indicar] = useState("")
  const [error, avisar] = useState("")
  const bloqueado = ocupado || pendiente
  const hoy = hoyAgenda()
  const fechaValida = normalizarFechaFoto(fecha)
  const limite = fecha.trim() === "" ? null : fechaValida
  const enviar = () => {
    if (!vistas.length) return avisar("Elige al menos una vista.")
    if (limite !== null && !FechaAgendaSchema.safeParse(limite).success)
      return avisar("Escribe la fecha límite como AAAA-MM-DD o DD/MM/AAAA, o déjala vacía.")
    if (/[<>]/.test(mensaje)) return avisar("Escribe la indicación sin los signos < y >.")
    avisar("")
    pedir(vistas, limite, mensaje.trim() || null)
  }
  const plazos = [
    { texto: "Sin fecha", valor: "" },
    { texto: "Mañana", valor: sumarDias(hoy, 1) },
    { texto: "En 7 días", valor: sumarDias(hoy, 7) },
  ]
  return (
    <View style={s.formulario}>
      <View style={s.barra}>
        <Text style={s.titulo} accessibilityRole="header">
          Nueva solicitud
        </Text>
        {!pendiente && <BotonEnlace texto="Cancelar" deshabilitado={ocupado} onPress={cancelar} />}
      </View>
      <View style={s.barra}>
        <BotonEnlace
          texto="Las cuatro vistas"
          deshabilitado={bloqueado}
          onPress={() => elegir([...VISTAS_ESTANDAR])}
        />
        {anteriores && (
          <BotonEnlace
            texto="Repetir vistas"
            etiquetaAccesible="Repetir vistas de la última solicitud"
            deshabilitado={bloqueado}
            onPress={() => elegir([...anteriores])}
          />
        )}
      </View>
      <View style={s.vistas}>
        {VISTAS_ESTANDAR.map((v) => {
          const activa = vistas.includes(v)
          return (
            <Pulsable
              key={v}
              accessibilityRole="checkbox"
              aria-checked={activa}
              accessibilityLabel={VISTAS[v]}
              accessibilityState={{ checked: activa, disabled: bloqueado }}
              disabled={bloqueado}
              style={[s.vista, activa && s.activa]}
              onPress={() => {
                elegir(activa ? vistas.filter((x) => x !== v) : [...vistas, v])
                avisar("")
              }}
            >
              <View style={[s.casilla, activa && s.marcada]}>
                {activa && <Icono nombre="hecho" tamano={16} color={tema.sobreAcento} />}
              </View>
              <Text style={s.vistaTexto}>{VISTAS[v]}</Text>
            </Pulsable>
          )
        })}
      </View>
      <View style={s.campos}>
        <Campo
          etiqueta="Fecha límite (opcional)"
          value={fecha}
          editable={!bloqueado}
          maxLength={10}
          placeholder="DD/MM/AAAA"
          onChangeText={(t) => {
            cambiarFecha(t)
            avisar("")
          }}
        />
        <View style={s.barra}>
          {plazos.map((p) => (
            <Pulsable
              key={p.texto}
              style={[s.atajo, fechaValida === p.valor && s.activa]}
              disabled={bloqueado}
              accessibilityState={{ selected: fechaValida === p.valor }}
              onPress={() => {
                cambiarFecha(fechaLocalFoto(p.valor))
                avisar("")
              }}
            >
              <Text style={s.rotulo}>{p.texto}</Text>
            </Pulsable>
          ))}
        </View>
        {limite && FechaAgendaSchema.safeParse(limite).success && (
          <Text style={limite < hoy ? s.aviso : s.tenue} accessibilityLiveRegion="polite">
            {limite < hoy ? "La fecha ya ha pasado" : "Hasta el"} {fechaDeFoto(limite)}
          </Text>
        )}
        <Campo
          etiqueta="Indicación para el cliente (opcional)"
          value={mensaje}
          editable={!bloqueado}
          maxLength={200}
          multiline
          placeholder="Por ejemplo, usa el mismo fondo y la misma luz."
          onChangeText={(t) => {
            indicar(t)
            avisar("")
          }}
        />
      </View>
      {!!error && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {pendiente && (
        <Text style={s.tenue}>
          Reintenta para confirmar esta solicitud antes de pedir otras fotos.
        </Text>
      )}
      <BotonPrincipal
        texto={ocupado ? "Enviando…" : "Pedir fotos"}
        sinMargen
        ocupado={ocupado}
        onPress={enviar}
      />
    </View>
  )
}
const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    formulario: {
      gap: espacio[12],
      borderBottomWidth: 1,
      borderColor: tema.borde,
      paddingBottom: 16,
    },
    titulo: { ...tipo.fila, color: tema.texto },
    barra: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      columnGap: 4,
    },
    campos: { gap: 8 },
    vistas: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    vista: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      minHeight: 52,
      flexGrow: 1,
      flexBasis: "45%",
      padding: 10,
      borderWidth: 1,
      borderRadius: radio.campo,
      borderColor: tema.bordeFuerte,
    },
    vistaTexto: { ...tipo.cuerpo, color: tema.texto, flexShrink: 1 },
    casilla: {
      width: 18,
      height: 18,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 5,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
    },
    marcada: { backgroundColor: tema.boton, borderColor: tema.boton },
    activa: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    atajo: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.campo,
      paddingHorizontal: 9,
      borderWidth: 1,
      borderColor: "transparent",
    },
    rotulo: { ...tipo.secundario, color: tema.acento, fontFamily: tema.fuenteSemi },
    tenue: tipo.secundario,
    aviso: { ...tipo.secundario, color: tema.aviso },
    error: { ...tipo.cuerpo, color: tema.error },
  }),
)
