import { Platform, Pressable, StyleSheet, Text, View } from "react-native"
import type { Ejercicio } from "@alpha-omega/shared"
import { ETIQUETA_DE_GRUPO } from "../catalogo-ejercicios/grupos"
import { TecnicaEjercicio } from "../catalogo-ejercicios/tecnica-ejercicio"
import { alto, crearEstilos, radio } from "../tema"

export function FilaSelector({
  ejercicio,
  veces,
  existente,
  completa,
  abierta,
  alternar,
  anadir,
}: {
  ejercicio: Ejercicio
  veces: number
  existente: boolean
  completa: boolean
  abierta: boolean
  alternar: () => void
  anadir: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const nombre = ejercicio.nombre
  const grupo = ETIQUETA_DE_GRUPO[ejercicio.grupoPrincipal]
  const marca =
    veces > 0 ? (veces === 1 ? "✓ Añadido" : `✓ ×${veces}`) : existente ? "Ya en la sesión" : null
  return (
    <View style={s.contorno}>
      <View style={s.fila}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            Platform.OS === "web"
              ? ["Añadir", nombre, grupo, marca].filter(Boolean).join(" ")
              : `Añadir ${nombre}`
          }
          accessibilityHint={`Grupo: ${grupo}`}
          accessibilityValue={marca ? { text: veces > 0 ? `Añadido ${veces}` : marca } : undefined}
          disabled={completa}
          onPress={anadir}
          style={({ pressed }) => [s.anadir, pressed && s.presionado, completa && s.completa]}
        >
          <View style={[s.mas, veces > 0 && s.elegido]} aria-hidden>
            <View style={[s.signo, veces > 0 && s.signoElegido]} />
            <View style={[s.signo, s.vertical, veces > 0 && s.signoElegido]} />
          </View>
          <View style={s.datos}>
            <Text style={s.nombre}>
              {nombre}
              {Platform.OS === "web" ? " " : null}
            </Text>
            <View style={s.meta}>
              <Text style={s.grupo}>
                {grupo}
                {Platform.OS === "web" && marca ? " " : null}
              </Text>
              {marca && <Text style={s.marca}>{marca}</Text>}
            </View>
          </View>
        </Pressable>
        <Pressable
          style={({ pressed }) => [s.tecnica, pressed && s.presionado]}
          accessibilityRole="button"
          accessibilityLabel={(abierta ? "Cerrar técnica de " : "Técnica de ") + nombre}
          accessibilityState={{ expanded: abierta }}
          aria-expanded={abierta}
          onPress={alternar}
        >
          <Text style={s.enlace}>{abierta ? "Cerrar" : "Técnica"}</Text>
        </Pressable>
      </View>
      {abierta && (
        <View style={s.detalle}>
          <TecnicaEjercicio ejercicio={ejercicio} />
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contorno: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: tema.borde },
    fila: { flexDirection: "row", alignItems: "center", gap: 8 },
    anadir: {
      flex: 1,
      minWidth: 0,
      minHeight: 70,
      paddingVertical: 10,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    mas: {
      width: 32,
      height: 32,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: radio.pastilla,
      backgroundColor: tema.superficieAlta,
    },
    signo: {
      position: "absolute",
      width: 12,
      height: 2,
      borderRadius: 2,
      backgroundColor: tema.texto,
    },
    vertical: { transform: [{ rotate: "90deg" }] },
    signoElegido: { backgroundColor: tema.sobreAcento },
    elegido: { backgroundColor: tema.boton },
    presionado: { opacity: 0.68 },
    completa: { opacity: 0.62 },
    datos: { flex: 1, minWidth: 0, gap: 3 },
    nombre: { ...tipo.fila, fontSize: 16, color: tema.texto },
    meta: { flexDirection: "row", flexWrap: "wrap", columnGap: 7 },
    grupo: { ...tipo.secundario },
    marca: { color: tema.acento, fontFamily: tema.fuenteSemi, fontSize: 13 },
    tecnica: {
      minWidth: alto.tactil,
      minHeight: alto.tactil,
      justifyContent: "center",
      alignItems: "center",
      maxWidth: "38%",
    },
    enlace: { fontFamily: tema.fuenteSemi, fontSize: 13, color: tema.acento },
    detalle: {
      backgroundColor: tema.hundido,
      padding: 14,
      borderRadius: radio.tarjetaInterna,
      marginBottom: 12,
    },
  }),
)
