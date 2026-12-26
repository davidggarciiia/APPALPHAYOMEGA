import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { Dialogo } from "../componentes/dialogo"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, espacio, radio } from "../tema"
import { CopiarComidas } from "./copiar-comidas"
import { Accion } from "./editor-comida"
import {
  cambiarTipo,
  duplicarTipo,
  nuevoTipo,
  quitarTipo,
  type DietaEditable,
  type GeneradorDeIds,
  type TipoEditable,
} from "./editor-modelo"
import { EditorTipo } from "./editor-tipo"
import { copiarEntreTipos, diasDelTipo } from "./semana-editor"

export function EditorTipos({
  dieta,
  ids,
  cambiar,
}: {
  dieta: DietaEditable
  ids: GeneradorDeIds
  cambiar: (d: DietaEditable) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [activo, setActivo] = useState<string | null>(null)
  const [quitar, setQuitar] = useState<TipoEditable | null>(null)
  const seleccionado = dieta.tipos.find((t) => t.id === activo) ?? dieta.tipos[0]!
  const varios = dieta.tipos.length > 2
  const puedeCrear = dieta.tipos.length < 7
  const agregar = (d: DietaEditable) => {
    setActivo(d.tipos.at(-1)!.id)
    cambiar(d)
  }
  return (
    <View style={s.grupo}>
      {varios && (
        <View style={s.lista}>
          {dieta.tipos.map((tipo, i) => {
            const elegido = tipo.id === seleccionado.id
            const nombre = tipo.nombre || "Tipo " + (i + 1)
            return (
              <Pulsable
                key={tipo.id}
                accessibilityLabel={`Editar ${nombre}`}
                accessibilityState={{ selected: elegido }}
                onPress={() => setActivo(tipo.id)}
                style={[s.selector, elegido && s.seleccion]}
              >
                <Text style={elegido ? s.activo : s.inactivo}>{nombre}</Text>
              </Pulsable>
            )
          })}
        </View>
      )}
      {(varios ? [seleccionado] : dieta.tipos).map((tipo) => (
        <EditorTipo
          key={tipo.id}
          valor={tipo}
          ids={ids}
          dias={dieta.tipos.length > 1 ? diasDelTipo(dieta.semana, tipo.id) : undefined}
          cambiar={(nuevo) => cambiar(cambiarTipo(dieta, tipo.id, () => nuevo))}
          duplicar={puedeCrear ? () => agregar(duplicarTipo(dieta, tipo.id, ids)) : null}
          quitar={dieta.tipos.length > 1 ? () => setQuitar(tipo) : null}
          copiar={
            <CopiarComidas
              tipos={dieta.tipos}
              destino={tipo}
              alCopiar={(sel) => cambiar(copiarEntreTipos(dieta, tipo.id, sel, ids))}
            />
          }
        />
      ))}
      <Accion
        texto="+ Tipo de día"
        deshabilitado={!puedeCrear}
        onPress={() => agregar({ ...dieta, tipos: [...dieta.tipos, nuevoTipo(ids)] })}
      />
      <Dialogo
        visible={quitar !== null}
        titulo={`¿Quitar ${quitar?.nombre || "este tipo de día"}?`}
        texto="Perderás sus comidas y objetivos. Tendrás que reasignar los días que lo usan antes de guardar."
        confirmar="Quitar tipo"
        cancelar="Conservar"
        peligro
        alCancelar={() => setQuitar(null)}
        alConfirmar={() => {
          if (quitar) cambiar(quitarTipo(dieta, quitar.id))
          setQuitar(null)
        }}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: espacio[12] },
    lista: { flexDirection: "row", flexWrap: "wrap", gap: espacio[8] },
    selector: {
      justifyContent: "center",
      backgroundColor: tema.superficieAlta,
      borderRadius: radio.campo,
      paddingHorizontal: espacio[12],
      paddingVertical: espacio[8],
      maxWidth: "100%",
    },
    seleccion: { backgroundColor: tema.boton },
    activo: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.sobreAcento },
    inactivo: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.texto },
  }),
)
