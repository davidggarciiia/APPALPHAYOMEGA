import { StyleSheet, Text, View } from "react-native"
import { Chips } from "../entrenamiento/sesion/controles"
import { crearEstilos } from "../tema"

export type FechasComposicion = { desde?: string; hasta: string; aislada: boolean; varias: boolean }
export function FechasDeComposicion({
  fechas,
  anterior,
  cambiar,
}: {
  fechas: FechasComposicion[]
  anterior: boolean
  cambiar: (anterior: boolean) => void
}): React.JSX.Element {
  const s = useEstilos()
  const primera = fechas[0]!
  const comunes = fechas.every((f) => f.desde === primera.desde && f.hasta === primera.hasta)
  return (
    <View style={s.grupo}>
      <Text accessibilityRole="header" style={s.titulo}>
        Composición
      </Text>
      {fechas.some((f) => f.varias) && (
        <Chips
          etiqueta="Periodo de comparación"
          opciones={[
            { valor: "inicio", texto: "Desde el inicio" },
            { valor: "anterior", texto: "Desde la anterior" },
          ]}
          elegidas={[anterior ? "anterior" : "inicio"]}
          cambiar={([op]) => cambiar(op === "anterior")}
        />
      )}
      {comunes ? (
        <View style={s.leyenda} accessibilityLiveRegion="polite">
          {primera.desde && (
            <View style={s.lado}>
              <View style={[s.marca, s.inicial]} />
              <Text style={s.fecha}>{primera.desde}</Text>
            </View>
          )}
          <View style={s.lado}>
            <View style={[s.marca, s.actual]} />
            <Text style={s.fecha}>{primera.hasta}</Text>
          </View>
        </View>
      ) : null}
      <Text style={s.ayuda}>
        {comunes && !primera.desde && fechas.every((f) => f.aislada)
          ? "Una toma por medida. "
          : comunes && primera.desde === primera.hasta
            ? "Dos tomas del mismo día. "
            : !comunes
              ? "Cada medida indica sus fechas. "
              : ""}
        Toca una medida para ver su historial.
      </Text>
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: 10, marginBottom: 14, marginTop: 10 },
    titulo: { ...tipo.tituloPantalla, color: tema.texto },
    leyenda: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: 20,
      rowGap: 8,
    },
    lado: { flexDirection: "row", gap: 7, alignItems: "center" },
    marca: { width: 18, height: 5, borderRadius: 6 },
    inicial: { backgroundColor: tema.bordeFuerte },
    actual: { backgroundColor: tema.acento },
    fecha: { ...tipo.secundario, color: tema.texto, fontFamily: tema.fuenteSemi },
    ayuda: tipo.secundario,
  }),
)
