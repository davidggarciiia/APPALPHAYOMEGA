import { useState } from "react"
import { Keyboard, Platform, StyleSheet, Text, View } from "react-native"
import { Aparicion } from "../componentes/aparicion"
import { FlechaDesplegable } from "../componentes/flecha-desplegable"
import { Hoja } from "../componentes/hoja"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio, useTema } from "../tema"
import type { SesionEditable } from "./editor-modelo"

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]

export function SelectorSesion({
  sesiones,
  seleccion,
  elegir,
  editando,
}: {
  editando: boolean
  sesiones: SesionEditable[]
  seleccion: number
  elegir: (indice: number) => void
}): React.JSX.Element {
  const [abierto, mostrar] = useState(false)
  const { tema } = useTema()
  const s = useEstilos()
  const sesion = sesiones[seleccion]!
  const texto = "Sesión " + (seleccion + 1) + " de " + sesiones.length
  const total = sesion.ejercicios.length
  const dia = DIAS[sesion.diaSemana - 1]!
  const nombre = editando
    ? dia + " · " + total + (total === 1 ? " ejercicio" : " ejercicios")
    : sesion.nombre.trim() || "Sin nombre"
  const referencia = editando ? texto : texto + " · " + dia.slice(0, 3)
  function ir(indice: number) {
    Keyboard.dismiss()
    mostrar(false)
    elegir(indice)
  }
  return (
    <>
      <View style={s.selector}>
        <Pulsable
          accessibilityLabel="Sesión anterior"
          disabled={seleccion === 0}
          onPress={() => ir(seleccion - 1)}
          style={s.flecha}
        >
          <Icono
            nombre="atras"
            tamano={20}
            color={seleccion === 0 ? tema.bordeFuerte : tema.acento}
          />
        </Pulsable>
        <Pulsable
          style={s.actual}
          accessibilityLabel={referencia + ", " + nombre + ". Elegir sesión"}
          accessibilityState={{ expanded: abierto }}
          aria-expanded={abierto}
          onPress={() => {
            Keyboard.dismiss()
            mostrar(true)
          }}
        >
          <Aparicion key={sesion.id} style={s.centro}>
            <Text style={s.contador}>
              {referencia}
              {Platform.OS === "web" ? " " : null}
            </Text>
            <Text numberOfLines={1} style={s.nombre}>
              {nombre}
            </Text>
          </Aparicion>
          <FlechaDesplegable abierta={abierto} />
        </Pulsable>
        <Pulsable
          accessibilityLabel="Sesión siguiente"
          disabled={seleccion === sesiones.length - 1}
          onPress={() => ir(seleccion + 1)}
          style={s.flecha}
        >
          <Icono
            nombre="adelante"
            tamano={20}
            color={seleccion === sesiones.length - 1 ? tema.bordeFuerte : tema.acento}
          />
        </Pulsable>
      </View>
      <Hoja
        visible={abierto}
        alCerrar={() => mostrar(false)}
        titulo="Elegir sesión"
        anchoMaximo={540}
      >
        {abierto &&
          sesiones.map((dia, i) => {
            const activa = i === seleccion
            const titulo = dia.nombre.trim() || "Sin nombre"
            const n = dia.ejercicios.length
            const detalle =
              DIAS[dia.diaSemana - 1] + " · " + n + (n === 1 ? " ejercicio" : " ejercicios")
            return (
              <Pulsable
                key={dia.id}
                accessibilityState={{ selected: activa }}
                accessibilityLabel={
                  Platform.OS === "web"
                    ? undefined
                    : "Sesión " + (i + 1) + " · " + titulo + ". " + detalle
                }
                onPress={() => ir(i)}
                style={[s.opcion, activa && s.activa]}
              >
                <Text style={s.numero}>{i + 1}</Text>
                <View style={s.descripcion}>
                  <Text style={s.nombre}>{titulo}</Text>
                  <Text style={s.detalle}>{detalle}</Text>
                </View>
                {activa && (
                  <Text aria-hidden style={s.numero}>
                    ✓
                  </Text>
                )}
              </Pulsable>
            )
          })}
      </Hoja>
    </>
  )
}
const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    selector: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: tema.superficie,
      borderRadius: radio.campo,
      borderWidth: 1,
      borderColor: tema.borde,
    },
    flecha: {
      justifyContent: "center",
      alignItems: "center",
      width: 46,
      borderRadius: radio.campo,
      alignSelf: "stretch",
    },
    actual: {
      flex: 1,
      minWidth: 0,
      gap: 4,
      paddingVertical: 9,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.campo,
    },
    centro: { flexShrink: 1, minWidth: 0, alignItems: "center", gap: 2 },
    contador: {
      ...tipo.secundario,
      ...tipo.cifras,
      color: tema.acento,
      fontFamily: tema.fuenteSemi,
    },
    nombre: { ...tipo.fila, color: tema.texto },
    descripcion: { flex: 1, gap: 3, minWidth: 0 },
    opcion: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 13,
      borderRadius: radio.campo,
    },
    activa: { backgroundColor: tema.acentoSuave },
    numero: { ...tipo.fila, ...tipo.cifras, color: tema.acento, width: 28, textAlign: "center" },
    detalle: { ...tipo.secundario, color: tema.textoTenue },
  }),
)
