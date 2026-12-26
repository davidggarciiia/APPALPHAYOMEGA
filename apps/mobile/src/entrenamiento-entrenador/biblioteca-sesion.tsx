import { useState } from "react"
import { Keyboard, StyleSheet, Text, View } from "react-native"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { Hoja } from "../componentes/hoja"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio } from "../tema"
import { agregarEjercicio, moverEjercicio, type SesionEditable } from "./editor-modelo"
import { SelectorEjercicios } from "./selector-ejercicios"

/** La plantilla y el ajuste puntual comparten la misma biblioteca paginada que el plan. */
export function BibliotecaSesion({
  catalogo,
  valor,
  cambiar,
}: {
  catalogo: ApiDeCatalogo
  valor: SesionEditable
  cambiar: (valor: SesionEditable) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [visible, abrir] = useState(false)
  const [mapa, verMapa] = useState(false)
  const completa = valor.ejercicios.length >= 40
  return (
    <>
      {completa ? (
        <Text style={s.limite} accessibilityLiveRegion="polite">
          Sesión completa · 40 ejercicios
        </Text>
      ) : (
        <Pulsable
          style={s.boton}
          accessibilityLabel="Añadir ejercicios"
          accessibilityState={{ expanded: visible }}
          aria-expanded={visible}
          onPress={() => {
            Keyboard.dismiss()
            abrir(true)
          }}
        >
          <Text style={s.texto}>+ Añadir ejercicios</Text>
        </Pulsable>
      )}
      <Hoja
        listaPropia
        visible={visible}
        titulo={mapa ? "Mapa muscular" : "Añadir ejercicios"}
        alCerrar={() => (mapa ? verMapa(false) : abrir(false))}
      >
        {visible && (
          <View style={s.biblioteca}>
            <SelectorEjercicios
              api={catalogo}
              edicion={{
                mapa: { visible: mapa, mostrar: verMapa },
                destino: valor.nombre.trim(),
                ejercicios: valor.ejercicios,
                quitar: (id) =>
                  cambiar({ ...valor, ejercicios: valor.ejercicios.filter((e) => e.id !== id) }),
                mover: (id, direccion) => {
                  const indice = valor.ejercicios.findIndex((e) => e.id === id)
                  if (indice >= 0) cambiar(moverEjercicio(valor, indice, direccion))
                },
              }}
              elegir={(e) => {
                if (!completa) cambiar(agregarEjercicio(valor, e))
              }}
              alTerminar={() => abrir(false)}
            />
          </View>
        )}
      </Hoja>
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    biblioteca: { flex: 1, minHeight: 0 },
    boton: {
      minHeight: 50,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: tema.acentoSuave,
      borderRadius: radio.campo,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    texto: { fontFamily: tema.fuenteBoton, fontSize: 16, color: tema.acento, textAlign: "center" },
    limite: { ...tipo.secundario },
  }),
)
