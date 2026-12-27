import { useMemo, useRef, useState } from "react"
import { Platform, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from "react-native"
import type { ComentarioSesion, Molestia } from "@alpha-omega/shared"
import { MiniaturaEjercicio } from "../catalogo-ejercicios/miniatura-ejercicio"
import { Buscador } from "../componentes/buscador"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { Hoja } from "../componentes/hoja"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { buscarEjercicios } from "../lib/busqueda"
import { crearEstilos, useTema } from "../tema"
import type { FilaRevision } from "./resumen-revision"

type Propiedades = {
  filas: FilaRevision[]
  incidencias: ReadonlyMap<string, Molestia[]>
  mensajes: ReadonlyMap<string, ComentarioSesion[]>
  borradores: ReadonlySet<string>
  elegir: (ejercicioId: string) => void
}

export function IndiceDeRevision({
  visible,
  cerrar,
  ...props
}: Propiedades & {
  visible: boolean
  cerrar: () => void
}): React.JSX.Element {
  return (
    <Hoja
      visible={visible}
      alCerrar={cerrar}
      titulo="Ejercicios"
      anchoMaximo={560}
      listaPropia={props.filas.length > 6}
    >
      <Opciones {...props} />
    </Hoja>
  )
}

function Opciones({
  filas,
  incidencias,
  mensajes,
  borradores,
  elegir,
}: Propiedades): React.JSX.Element {
  const [texto, cambiar] = useState("")
  const { tema } = useTema()
  const s = useEstilos()
  const lista = useRef<ScrollViewInstance>(null)
  const visibles = useMemo(() => {
    const termino = texto.trim()
    if (/^\d+$/.test(termino)) return filas.filter((f) => f.numero === Number(termino))
    return buscarEjercicios(filas, termino)
  }, [filas, texto])
  const elegirUnico = () => {
    if (visibles.length === 1) elegir(visibles[0]!.ejercicio.id)
  }
  const opciones = (
    <View style={s.opciones}>
      {visibles.map((f) => {
        const e = f.ejercicio
        const pendientes = incidencias.get(e.id)?.filter((m) => m.estado === "abierta").length ?? 0
        const cantidad = mensajes.get(e.id)?.length ?? 0
        const borrador = borradores.has(e.id)
        const estado = [
          f.seccion,
          `${f.hechas}/${e.series.length} series`,
          cantidad === 0 ? null : cantidad === 1 ? "1 comentario" : cantidad + " comentarios",
        ]
          .filter(Boolean)
          .join(" · ")
        const aviso =
          pendientes === 1 ? "1 molestia pendiente" : pendientes + " molestias pendientes"
        return (
          <Pulsable
            key={e.id}
            style={s.fila}
            onPress={() => elegir(e.id)}
            accessibilityLabel={
              Platform.OS === "web"
                ? undefined
                : `Ir al ejercicio ${f.numero}, ${e.nombre}. ${estado}${pendientes ? ". " + aviso : ""}${borrador ? ". Comentario sin enviar" : ""}`
            }
          >
            <Text style={s.numero}>{f.numero}</Text>
            <MiniaturaEjercicio nombre={e.nombre} compacta />
            <View style={s.textos}>
              <Text style={s.nombre}>{e.nombre}</Text>
              <Text style={s.detalle}>{estado}</Text>
              {pendientes > 0 && <Text style={s.aviso}>{aviso}</Text>}
              {borrador && <Text style={s.borrador}>Comentario sin enviar</Text>}
            </View>
            <Icono nombre="adelante" color={tema.textoSecundario} tamano={15} />
          </Pulsable>
        )
      })}
      {!visibles.length && (
        <Text style={s.vacio} accessibilityLiveRegion="polite">
          No hay coincidencias en esta sesión.
        </Text>
      )}
    </View>
  )
  if (filas.length <= 6) return opciones
  return (
    <View style={s.contenido}>
      <Buscador
        texto={texto}
        cambiar={(t) => {
          lista.current?.scrollTo({ y: 0, animated: false })
          cambiar(t)
        }}
        etiqueta="Buscar ejercicio en esta sesión"
        placeholder="Nombre o número"
        confirmar={elegirUnico}
      />
      <ScrollView
        ref={lista}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={cierreAlDesplazar}
        style={s.lista}
      >
        {opciones}
      </ScrollView>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenido: { flex: 1, gap: 12 },
    lista: { flex: 1 },
    opciones: { gap: 8, paddingBottom: 8, paddingHorizontal: 2, paddingTop: 2 },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 11,
      paddingHorizontal: 10,
      gap: 8,
      borderRadius: 14,
      backgroundColor: tema.superficie,
    },
    textos: { flex: 1, minWidth: 0, gap: 3 },
    numero: {
      ...tipo.secundario,
      ...tipo.cifras,
      color: tema.acento,
      width: 20,
      textAlign: "center",
      fontFamily: tema.fuenteSemi,
    },
    nombre: { ...tipo.cuerpo, color: tema.texto, fontFamily: tema.fuenteSemi },
    detalle: { ...tipo.secundario, ...tipo.cifras },
    aviso: { ...tipo.secundario, color: tema.aviso },
    borrador: { ...tipo.secundario, color: tema.acento },
    vacio: {
      ...tipo.cuerpo,
      color: tema.textoSecundario,
      paddingVertical: 20,
      textAlign: "center",
    },
  }),
)
