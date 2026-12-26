import { useRef } from "react"
import { StyleSheet, Text, View } from "react-native"
import Svg, { Circle, Path } from "react-native-svg"
import type { ResumenUsuario } from "@alpha-omega/shared"
import { Aviso } from "../componentes/aviso"
import { GrupoEsqueletos, Esqueleto } from "../componentes/esqueleto"
import { Campo } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import type { Falta } from "../lib/errores"
import { alto, crearEstilos, radio, useTema } from "../tema"

export function EstadoAsignados({
  falta,
  actualizar,
}: {
  falta: Falta | null
  actualizar: () => void
}): React.JSX.Element {
  const s = useEstilos()
  if (falta)
    return (
      <Aviso
        tipo={falta.reintentable ? "conexion" : "error"}
        mensaje={falta.texto}
        alReintentar={falta.reintentable ? actualizar : undefined}
      />
    )
  return (
    <View
      accessible
      accessibilityLabel="Cargando tus clientes"
      accessibilityState={{ busy: true }}
      style={s.carga}
    >
      <GrupoEsqueletos>
        <Esqueleto alto={48} />
        {[0, 1, 2].map((n) => (
          <View key={n} style={s.fila}>
            <Esqueleto alto={42} ancho={42} radio={21} />
            <Esqueleto ancho={n === 1 ? "62%" : "45%"} alto={18} />
          </View>
        ))}
      </GrupoEsqueletos>
    </View>
  )
}

export function BuscarCliente({
  busqueda,
  cambiar,
}: {
  busqueda: string
  cambiar: (valor: string) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const campo = useRef<{ focus: () => void }>(null)
  return (
    <View style={s.buscador}>
      <Campo
        etiqueta="Buscar cliente"
        placeholder="Nombre, apellidos o correo"
        soloPlaceholder
        refCampo={campo}
        value={busqueda}
        onChangeText={cambiar}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="search"
        style={s.campo}
      />
      <View style={s.buscar} pointerEvents="none" aria-hidden>
        <Svg
          width={20}
          height={20}
          viewBox="0 0 24 24"
          fill="none"
          stroke={tema.textoTenue}
          strokeWidth={2}
        >
          <Circle cx="10" cy="10" r="7" />
          <Path d="M15 15 L21 21" strokeLinecap="round" />
        </Svg>
      </View>
      {busqueda !== "" && (
        <Pulsable
          style={s.borrar}
          accessibilityLabel="Borrar búsqueda"
          onPress={() => {
            cambiar("")
            campo.current?.focus()
          }}
        >
          <Svg
            width={20}
            height={20}
            viewBox="0 0 24 24"
            fill="none"
            stroke={tema.texto}
            strokeWidth={2}
            aria-hidden
          >
            <Path d="M6 6 L18 18 M6 18 L18 6" strokeLinecap="round" />
          </Svg>
        </Pulsable>
      )}
    </View>
  )
}

export function Iniciales({ cliente }: { cliente: ResumenUsuario }): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={[s.avatar, cliente.estado === "pendiente" && s.pendiente]} aria-hidden>
      <Text style={s.inicial} maxFontSizeMultiplier={1.3}>
        {cliente.nombre.trim()[0]}
        {cliente.apellidos?.trim()[0]}
      </Text>
    </View>
  )
}
const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    carga: { gap: 18 },
    fila: { flexDirection: "row", alignItems: "center", gap: 12 },
    buscador: { justifyContent: "center" },
    campo: { paddingLeft: 44, paddingRight: 46, borderRadius: radio.pastilla },
    buscar: { position: "absolute", left: 15 },
    borrar: {
      position: "absolute",
      right: 3,
      alignItems: "center",
      justifyContent: "center",
      width: alto.tactil,
      height: alto.tactil,
      borderRadius: radio.pastilla,
    },
    avatar: {
      height: 42,
      width: 42,
      borderRadius: 21,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.superficieAlta,
    },
    pendiente: { backgroundColor: tema.acentoSuave },
    inicial: {
      fontFamily: tema.fuenteBoton,
      textTransform: "uppercase",
      fontSize: 14,
      color: tema.texto,
    },
  }),
)
