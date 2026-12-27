import { memo } from "react"
import { Platform, Pressable, StyleSheet, Text, View } from "react-native"
import type { ApiDeCatalogo, EntradaCatalogo } from "../catalogo-ejercicios/api"
import { ETIQUETA_DE_GRUPO } from "../catalogo-ejercicios/grupos"
import { MiniaturaEjercicio } from "../catalogo-ejercicios/miniatura-ejercicio"
import { TecnicaEnLista } from "../catalogo-ejercicios/tecnica-en-lista"
import { ConfirmarSeleccion } from "../componentes/confirmar-seleccion"
import { Icono } from "../componentes/iconos"
import { alto, crearEstilos, radio, useTema } from "../tema"

export const FilaSelector = memo(function FilaSelector({
  indice,
  pendiente,
  ejercicio,
  leer,
  alMedir,
  veces,
  existente,
  completa,
  abierta,
  alternar,
  anadir,
}: {
  ejercicio: EntradaCatalogo
  leer: ApiDeCatalogo["leer"]
  veces: number
  existente: boolean
  completa: boolean
  alMedir: (id: string) => void
  abierta: boolean
  indice: number
  pendiente: boolean
  alternar: (id: string, indice: number) => void
  anadir: (ejercicio: EntradaCatalogo) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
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
          disabled={completa || pendiente}
          onPress={() => anadir(ejercicio)}
          style={({ pressed }) => [
            s.anadir,
            pressed && s.presionado,
            (completa || pendiente) && s.completa,
          ]}
        >
          <View aria-hidden>
            <MiniaturaEjercicio nombre={nombre} grupo={ejercicio.grupoPrincipal} compacta />
            <View style={[s.mas, veces > 0 && s.elegido]}>
              {veces > 0 ? (
                <ConfirmarSeleccion key={veces}>
                  <Icono nombre="hecho" tamano={14} color={tema.sobreAcento} />
                </ConfirmarSeleccion>
              ) : (
                <>
                  <View style={s.signo} />
                  <View style={[s.signo, s.vertical]} />
                </>
              )}
            </View>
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
          style={({ pressed }) => [s.tecnica, pressed && s.presionado, pendiente && s.completa]}
          accessibilityRole="button"
          accessibilityLabel={(abierta ? "Cerrar técnica de " : "Técnica de ") + nombre}
          accessibilityState={{ expanded: abierta }}
          aria-expanded={abierta}
          disabled={pendiente}
          onPress={() => alternar(ejercicio.id, indice)}
        >
          <Text style={s.enlace}>{abierta ? "Cerrar" : "Técnica"}</Text>
        </Pressable>
      </View>
      {abierta && (
        <View style={s.detalle}>
          <TecnicaEnLista ejercicio={ejercicio} leer={leer} alMedir={alMedir} />
        </View>
      )}
    </View>
  )
})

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
      position: "absolute",
      bottom: -3,
      right: -3,
      width: 21,
      height: 21,
      borderWidth: 1,
      borderColor: tema.fondo,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: radio.pastilla,
      backgroundColor: tema.superficieAlta,
    },
    signo: {
      position: "absolute",
      width: 10,
      height: 2,
      borderRadius: 2,
      backgroundColor: tema.texto,
    },
    vertical: { transform: [{ rotate: "90deg" }] },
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
