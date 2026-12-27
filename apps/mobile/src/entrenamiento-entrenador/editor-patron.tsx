import { memo, useState } from "react"
import { Text, View, StyleSheet } from "react-native"
import { randomUUID } from "expo-crypto"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { FlechaDesplegable } from "../componentes/flecha-desplegable"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio } from "../tema"
import { nuevaSesion, type SesionEditable } from "./editor-modelo"
import { copiarSesion, diaParaCopia, nombreDeCopia } from "./reutilizar-rutina"
import { SelectorSesion } from "./selector-sesion"
import { EditorSesion } from "./editor-sesion"

export const EditorPatron = memo(function EditorPatron({
  sesiones,
  cambiar,
  catalogo,
}: {
  sesiones: SesionEditable[]
  cambiar: (s: SesionEditable[]) => void
  catalogo: ApiDeCatalogo
}): React.JSX.Element {
  const s = useEstilos()
  const [indice, setIndice] = useState(0)
  const [abierta, editarDatos] = useState(false)
  const mostrarDatos = sesiones.length === 1 || abierta
  const [retirada, recordar] = useState<{ sesion: SesionEditable; indice: number } | null>(null)
  const seleccion = Math.min(indice, sesiones.length - 1)
  const sesion = sesiones[seleccion]!
  const editar = (nueva: SesionEditable): void =>
    cambiar(sesiones.map((s, i) => (i === seleccion ? nueva : s)))

  function anadir(duplicar: boolean): void {
    if (sesiones.length >= 14) return
    const nueva = duplicar ? copiarSesion(sesion, randomUUID) : nuevaSesion()
    nueva.diaSemana = diaParaCopia(sesiones, sesion.diaSemana)
    if (duplicar) nueva.nombre = nombreDeCopia(sesion.nombre)
    cambiar([...sesiones, nueva])
    setIndice(sesiones.length)
    editarDatos(true)
  }
  return (
    <View style={s.editor}>
      {sesiones.length > 1 && (
        <SelectorSesion
          sesiones={sesiones}
          seleccion={seleccion}
          elegir={setIndice}
          editando={mostrarDatos}
        />
      )}
      <View style={s.acciones}>
        {sesiones.length === 1 ? (
          <Text style={s.cuenta}>Sesión 1</Text>
        ) : (
          <Pulsable
            style={s.desplegar}
            accessibilityLabel="Nombre y día de la sesión"
            accessibilityState={{ expanded: abierta }}
            aria-expanded={abierta}
            onPress={() => editarDatos(!abierta)}
          >
            <Text style={s.enlace}>Nombre y día</Text>
            <FlechaDesplegable abierta={abierta} />
          </Pulsable>
        )}
        {sesiones.length < 14 && (
          <>
            <Pulsable
              style={s.accion}
              accessibilityLabel="Añadir otra sesión"
              onPress={() => anadir(false)}
            >
              <Text style={s.enlace}>Otra sesión</Text>
            </Pulsable>
            <Pulsable
              style={s.accion}
              accessibilityLabel="Duplicar sesión"
              onPress={() => anadir(true)}
            >
              <Text style={s.enlace}>Duplicar</Text>
            </Pulsable>
          </>
        )}
      </View>
      {retirada && sesiones.length < 14 && (
        <View style={s.aviso}>
          <Text style={s.texto}>{retirada.sesion.nombre.trim() || "Sesión"} · retirada</Text>
          <Pulsable
            style={s.accion}
            accessibilityLabel="Deshacer retirada de sesión"
            onPress={() => {
              const copia = [...sesiones]
              const posicion = Math.min(retirada.indice, copia.length)
              copia.splice(posicion, 0, retirada.sesion)
              cambiar(copia)
              setIndice(posicion)
              editarDatos(true)
              recordar(null)
            }}
          >
            <Text style={s.enlace}>Deshacer</Text>
          </Pulsable>
        </View>
      )}
      <EditorSesion
        key={sesion.id}
        valor={sesion}
        cambiar={editar}
        catalogo={catalogo}
        mostrarDatos={mostrarDatos}
        pieDatos={
          sesiones.length > 1 && mostrarDatos ? (
            <Pulsable
              style={[s.accion, { alignSelf: "flex-start" }]}
              accessibilityLabel="Quitar esta sesión del plan"
              onPress={() => {
                recordar({ sesion, indice: seleccion })
                cambiar(sesiones.filter((_, i) => i !== seleccion))
                setIndice(Math.max(0, seleccion - 1))
              }}
            >
              <Text style={s.quitar}>Quitar esta sesión</Text>
            </Pulsable>
          ) : undefined
        }
      />
    </View>
  )
})

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    editor: { gap: 4 },
    desplegar: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
    cuenta: { ...tipo.secundario, color: tema.textoTenue },
    texto: { fontFamily: tema.fuenteSemi, color: tema.texto, fontSize: 14, flexShrink: 1 },
    acciones: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: 10,
      justifyContent: "space-between",
    },
    accion: { justifyContent: "center" },
    enlace: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
    quitar: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.error },
    aviso: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      backgroundColor: tema.acentoSuave,
      borderRadius: radio.campo,
      paddingHorizontal: 12,
    },
  }),
)
