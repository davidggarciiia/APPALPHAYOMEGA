import { useEffect, useRef, useState } from "react"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { Aparicion } from "../../componentes/aparicion"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { alturaRegistro } from "./altura-registro"
import { crearEstilos, marca } from "../../tema"

type Estado = "sinRed" | "comprobando" | "listo" | "pendiente" | "oculto"

/** Solo avisa al perder o recuperar la conexión. Un corte no desplaza la serie. */
export function ConexionRegistro({
  estado,
  reintentar,
}: {
  estado: Estado
  reintentar: () => void
}): React.JSX.Element | null {
  const s = useEstilos()
  const corta = alturaRegistro(useWindowDimensions()) === "minima"
  const huboCorte = useRef(false)
  const [recuperado, mostrar] = useState(false)
  useEffect(() => {
    if (estado === "sinRed" || estado === "comprobando") {
      huboCorte.current = true
      mostrar(false)
    } else if (estado === "oculto") {
      huboCorte.current = false
      mostrar(false)
    } else if (estado === "listo" && huboCorte.current) {
      huboCorte.current = false
      mostrar(true)
      const tiempo = setTimeout(() => mostrar(false), 2300)
      return () => clearTimeout(tiempo)
    } else mostrar(false)
  }, [estado])
  if (estado === "sinRed")
    return (
      <Aparicion style={s.lugar}>
        <Pulsable
          accessibilityLabel={
            Platform.OS === "web" ? undefined : "Sin conexión. Guardado aquí. Reintentar"
          }
          accessibilityLiveRegion="polite"
          accessibilityHint="Sincroniza los cambios sin terminar el entrenamiento"
          onPress={reintentar}
          style={[s.aviso, corta && s.apilado]}
        >
          <View style={[s.copia, corta && s.copiaCorta]}>
            <Text style={[s.titulo, corta && s.corto]}>Sin conexión</Text>
            <Text style={[s.detalle, corta && s.corto]}>Guardado aquí</Text>
          </View>
          <Text style={[s.accion, corta && s.corto]}>Reintentar</Text>
        </Pulsable>
      </Aparicion>
    )
  const ocupado = estado === "comprobando"
  if (!ocupado && (!recuperado || estado !== "listo")) return null
  return (
    <Aparicion key={estado} style={s.lugar}>
      <View style={[s.estado, corta && s.estadoCorto]} accessible accessibilityLiveRegion="polite">
        {!corta && (
          <Icono
            nombre={ocupado ? "reloj" : "hecho"}
            color={ocupado ? marca.luz : "#8FE3B2"}
            tamano={18}
          />
        )}
        <Text style={[s.titulo, !ocupado && s.correcto, corta && s.corto]}>
          {ocupado ? (corta ? "Guardando…" : "Sincronizando…") : "Sincronizado"}
        </Text>
      </View>
    </Aparicion>
  )
}
const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    lugar: { alignSelf: "flex-start", maxWidth: "100%" },
    aviso: {
      minHeight: 46,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 13,
      gap: 16,
      borderRadius: 14,
      backgroundColor: "rgba(11,12,14,0.96)",
      borderWidth: 1,
      borderColor: "rgba(245,208,117,0.50)",
    },
    copia: { flexShrink: 1, paddingVertical: 5 },
    apilado: {
      flexDirection: "column",
      gap: 0,
      paddingHorizontal: 3,
      paddingVertical: 3,
      borderRadius: 10,
      justifyContent: "center",
    },
    copiaCorta: { paddingVertical: 0, alignItems: "center" },
    corto: { fontSize: 12, lineHeight: 15, textAlign: "center" },
    estadoCorto: { paddingHorizontal: 4, minHeight: 32 },
    titulo: { fontFamily: tema.fuenteBoton, fontSize: 13, lineHeight: 17, color: "#FFFFFF" },
    detalle: { fontFamily: tema.fuenteSemi, fontSize: 12, lineHeight: 15, color: "#D6D6D9" },
    accion: { fontFamily: tema.fuenteBoton, fontSize: 13, color: marca.luz },
    estado: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      paddingHorizontal: 12,
      minHeight: 38,
      borderRadius: 16,
      backgroundColor: "rgba(11,12,14,0.96)",
    },
    correcto: { color: "#8FE3B2" },
  }),
)
