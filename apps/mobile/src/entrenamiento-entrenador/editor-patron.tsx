import { useState } from "react"
import { Text, View, ScrollView, StyleSheet } from "react-native"
import { randomUUID } from "expo-crypto"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio } from "../tema"
import { agregarEjercicio, nuevaSesion, type SesionEditable } from "./editor-modelo"
import { copiarSesion, diaParaCopia, nombreDeCopia } from "./reutilizar-rutina"
import { EditorSesion } from "./editor-sesion"
import { SelectorEjercicios } from "./selector-ejercicios"

export function EditorPatron({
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
  }
  return (
    <View style={s.editor}>
      <Text style={s.cuenta} accessibilityLiveRegion="polite">
        Sesión {seleccion + 1} de {sesiones.length}
      </Text>
      {sesiones.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.lista}
        >
          {sesiones.map((dia, i) => {
            const activo = i === seleccion
            const nombre = `Sesión ${i + 1}${dia.nombre ? ` · ${dia.nombre}` : ""}`
            return (
              <Pulsable
                key={dia.id}
                style={[s.opcion, activo && s.activa]}
                accessibilityState={{ selected: activo }}
                onPress={() => setIndice(i)}
              >
                <Text numberOfLines={1} style={[s.texto, activo && s.destacado]}>
                  {nombre}
                </Text>
              </Pulsable>
            )
          })}
        </ScrollView>
      )}
      <View style={s.acciones}>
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
        {sesiones.length > 1 && (
          <Pulsable
            style={s.accion}
            accessibilityLabel="Quitar esta sesión del plan"
            onPress={() => {
              recordar({ sesion, indice: seleccion })
              cambiar(sesiones.filter((_, i) => i !== seleccion))
              setIndice(Math.max(0, seleccion - 1))
            }}
          >
            <Text style={s.quitar}>Quitar</Text>
          </Pulsable>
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
              recordar(null)
            }}
          >
            <Text style={s.enlace}>Deshacer</Text>
          </Pulsable>
        </View>
      )}
      <EditorSesion valor={sesion} cambiar={editar} />
      {sesion.ejercicios.length < 40 && (
        <SelectorEjercicios
          key={sesion.id}
          api={catalogo}
          prescritos={sesion.ejercicios}
          elegir={(e) => editar(agregarEjercicio(sesion, e))}
        />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    editor: { gap: 10 },
    cuenta: { ...tipo.secundario },
    lista: { gap: 8 },
    opcion: {
      maxWidth: 208,
      borderWidth: 1,
      borderRadius: radio.pastilla,
      borderColor: tema.borde,
      paddingHorizontal: 14,
      justifyContent: "center",
    },
    activa: { backgroundColor: tema.boton, borderColor: tema.boton },
    texto: { fontFamily: tema.fuenteSemi, color: tema.texto, fontSize: 14, flexShrink: 1 },
    destacado: { color: tema.sobreAcento },
    acciones: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: 16,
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
