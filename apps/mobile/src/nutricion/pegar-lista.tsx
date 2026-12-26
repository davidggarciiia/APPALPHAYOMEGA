import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { AvisoDeError, BotonPrincipal, Campo } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, espacio } from "../tema"
import type { AlimentoEditable, GeneradorDeIds } from "./editor-modelo"
import { HojaNutricion } from "./hoja-nutricion"
import { leerAlimentos } from "./pegar-alimentos"

/** Sin permiso de portapapeles. El texto se pega en un campo normal y se
 * descarta al cerrar. Solo se añade al borrador tras confirmar la tabla. */
export function PegarLista({
  lista,
  cambiar,
  ids,
  prefijo,
  maximo,
}: {
  lista: AlimentoEditable[]
  cambiar: (lista: AlimentoEditable[]) => void
  ids: GeneradorDeIds
  prefijo: string
  maximo: number
}): React.JSX.Element | null {
  const s = useEstilos()
  const [texto, setTexto] = useState<string | null>(null)
  const existentes = lista.filter((a) => a.nombre.trim() || a.cantidad.trim())
  const plazas = maximo - existentes.length
  if (!plazas) return null
  const pendiente = texto === null ? null : leerAlimentos(texto, plazas)
  const cerrar = () => setTexto(null)
  return (
    <>
      <Pulsable
        accessibilityLabel={"Pegar lista — " + prefijo}
        style={s.enlace}
        onPress={() => setTexto("")}
      >
        <Text style={s.textoEnlace}>Pegar lista</Text>
      </Pulsable>
      {pendiente && (
        <HojaNutricion
          titulo="Añadir alimentos"
          cerrar={cerrar}
          etiquetaCierre="Cerrar lista de alimentos"
        >
          <Text style={s.titulo} accessibilityRole="header" aria-level={1}>
            {prefijo}
          </Text>
          <Text style={s.detalle}>
            Pega hasta {plazas} {plazas === 1 ? "fila" : "filas"} de una hoja de cálculo. La primera
            columna es el alimento y la segunda, opcional, es la cantidad.
          </Text>
          <Campo
            etiqueta="Lista de alimentos"
            value={texto ?? ""}
            onChangeText={setTexto}
            multiline
            autoCorrect={false}
            autoCapitalize="none"
            style={s.entrada}
            placeholder="Un alimento por línea"
          />
          <Text style={s.detalle}>
            También puedes escribir el alimento y su cantidad separados por punto y coma.
          </Text>
          {pendiente.estado === "error" && <AvisoDeError mensaje={pendiente.mensaje} />}
          {pendiente.estado === "lista" && (
            <>
              <Text style={s.leyenda} accessibilityLiveRegion="polite">
                Revisar · {pendiente.filas.length} de {plazas}
              </Text>
              <View>
                {pendiente.filas.map(({ nombre, cantidad }, n) => (
                  <View key={n} style={s.fila}>
                    <Text style={s.nombre}>{nombre}</Text>
                    <Text style={s.cantidad}>{cantidad || "—"}</Text>
                  </View>
                ))}
              </View>
              <BotonPrincipal
                texto={
                  "Añadir " +
                  pendiente.filas.length +
                  (pendiente.filas.length === 1 ? " alimento" : " alimentos")
                }
                onPress={() => {
                  cambiar([
                    ...existentes,
                    ...pendiente.filas.map((fila) => ({ ...fila, clave: ids() })),
                  ])
                  cerrar()
                }}
              />
            </>
          )}
        </HojaNutricion>
      )}
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    enlace: { justifyContent: "center", paddingHorizontal: espacio[12] },
    textoEnlace: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.acento },
    titulo: {
      ...tipo.tituloPantalla,
      fontFamily: tema.fuentePortada,
      color: tema.texto,
      lineHeight: 46,
    },
    detalle: tipo.secundario,
    entrada: { minHeight: 126, textAlignVertical: "top" },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      paddingVertical: espacio[12],
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: tema.borde,
    },
    nombre: { ...tipo.cuerpo, color: tema.texto, flex: 1 },
    cantidad: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.acento, maxWidth: "44%" },
    leyenda: { ...tipo.micro, color: tema.acento },
  }),
)
