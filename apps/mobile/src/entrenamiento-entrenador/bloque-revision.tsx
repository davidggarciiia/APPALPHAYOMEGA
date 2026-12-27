import { useState, type ReactNode } from "react"
import { Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native"
import type { ComentarioSesion, ComparacionEjercicio, Molestia } from "@alpha-omega/shared"
import { MiniaturaEjercicio } from "../catalogo-ejercicios/miniatura-ejercicio"
import { FlechaDesplegable } from "../componentes/flecha-desplegable"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { valoresDeFila } from "../entrenamiento/resultado"
import { rirLegible } from "../entrenamiento/rir"
import { resumenPrescrito, textoRir } from "../entrenamiento/sesion/modelo"
import { crearEstilos, useTema } from "../tema"
import {
  ComentariosRevision,
  type AvisarDeComentario,
  type EstadoComentario,
} from "./comentarios-revision"
import { CompararSeries } from "./comparacion-revision"
import type { FilaRevision } from "./resumen-revision"

type Propiedades = {
  fila: FilaRevision
  plegable: boolean
  preferencia?: string
  sesionId: string
  comentarios: ComentarioSesion[]
  comparacion?: ComparacionEjercicio
  molestias: Molestia[]
  aviso: (m: Molestia) => ReactNode
  api: ApiEntrenamiento
  publicado: (nuevo: ComentarioSesion) => void
  sinAcceso: (e: unknown) => void
  nuevoId?: () => string
  avisar?: AvisarDeComentario
  children: ReactNode
}

function detalleBreve(fila: FilaRevision): string {
  const primera = fila.primera
  if (!primera)
    return fila.omitidas === fila.ejercicio.series.length ? "Todas omitidas" : "Sin completar"
  const { valores, numero } = primera
  const rir = valores.rir == null ? "" : " · RIR " + rirLegible(valores.rir)
  return `Serie ${numero} · ${valoresDeFila(valores)}${rir}`
}

/** El editor pertenece a este bloque de la pauta, incluso si hay dos con idéntico nombre. */
export function BloqueRevision({
  fila,
  plegable,
  preferencia,
  sesionId,
  comentarios,
  comparacion,
  molestias,
  aviso,
  api,
  publicado,
  sinAcceso,
  nuevoId,
  avisar,
  children,
}: Propiedades): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const { width, fontScale } = useWindowDimensions()
  const { ejercicio: e, numero } = fila
  const [explicita, mostrar] = useState(false)
  const [cerrada, cerrar] = useState<string>()
  const extendida = !plegable || explicita || (!!preferencia && cerrada !== preferencia)
  const [editando, editar] = useState(false)
  const [estado, cambiarEstado] = useState<EstadoComentario>("limpio")
  const hayTexto = estado !== "limpio"
  const pendientes = molestias.filter((m) => m.estado === "abierta").length
  const destino = e.nombre + (fila.repetido ? ", ejercicio " + numero : "")
  const rotulo = editando
    ? "Ocultar comentario sobre "
    : hayTexto
      ? "Continuar comentario sobre "
      : "Comentar "
  const mostrarPosicion = plegable || fila.repetido || fila.seccion !== "Principal"
  const prevision = resumenPrescrito(e)
  const resumen = extendida
    ? prevision.includes(" / ")
      ? [`${e.series.length} series`, textoRir(e.rir), e.descanso].filter(Boolean).join(" · ")
      : prevision
    : detalleBreve(fila)
  const insignia = mostrarPosicion && fontScale <= 1.35
  const cabecera = (
    <>
      <View>
        <MiniaturaEjercicio nombre={e.nombre} compacta />
        {insignia && <Text style={s.orden}>{numero}</Text>}
      </View>
      <View style={s.identidad}>
        {mostrarPosicion && (!insignia || fila.seccion !== "Principal") && (
          <Text style={s.posicion}>
            {!insignia ? numero + " · " : ""}
            {fila.seccion}
          </Text>
        )}
        <View style={s.nombreYCantidad}>
          <Text style={s.nombre} accessibilityRole="header">
            {e.nombre}
          </Text>
          {!extendida && (
            <Text style={[s.cuenta, fila.hechas < e.series.length && s.aviso]}>
              {fila.hechas}/{e.series.length}
            </Text>
          )}
        </View>
        <Text style={s.detalle}>{resumen}</Text>
        {!extendida && pendientes > 0 && (
          <Text style={s.aviso}>
            {pendientes === 1 ? "1 molestia pendiente" : pendientes + " molestias pendientes"}
          </Text>
        )}
        {!extendida && comentarios.length > 0 && (
          <Text style={s.detalle}>
            {comentarios.length === 1 ? "1 comentario" : comentarios.length + " comentarios"}
          </Text>
        )}
        {!extendida && hayTexto && (
          <Text style={s.posicion}>{estado === "pendiente" ? "Envío pendiente" : "Borrador"}</Text>
        )}
      </View>
      {plegable && <FlechaDesplegable abierta={extendida} />}
    </>
  )
  return (
    <View style={s.grupo}>
      <View style={s.linea}>
        {plegable ? (
          <Pulsable
            style={s.titulo}
            accessibilityState={{ expanded: extendida }}
            accessibilityLabel={
              Platform.OS === "web"
                ? undefined
                : `Ejercicio ${numero}, ${fila.seccion}, ${e.nombre}. ${fila.hechas} de ${e.series.length} series. ${resumen.replace("RIR 5+", "RIR 5 o más")}${pendientes ? ". Molestias pendientes: " + pendientes : ""}${comentarios.length ? ". Comentarios: " + comentarios.length : ""}${hayTexto ? ". Comentario sin enviar" : ""}`
            }
            onPress={() => {
              if (extendida) cerrar(preferencia)
              mostrar(!extendida)
            }}
          >
            {cabecera}
          </Pulsable>
        ) : (
          <View style={s.titulo}>{cabecera}</View>
        )}
        {extendida && (
          <Pulsable
            style={[s.comentar, (editando || hayTexto) && s.editando]}
            accessibilityLabel={rotulo + destino}
            accessibilityState={{ expanded: editando }}
            onPress={() => editar((v) => !v)}
          >
            <Icono nombre="comentario" tamano={19} color={tema.acento} />
            {width >= 500 && fontScale <= 1.3 && (
              <Text style={s.accion}>
                {editando ? "Ocultar" : hayTexto ? "Continuar" : "Comentar"}
              </Text>
            )}
            {!editando && hayTexto && <View style={s.punto} />}
          </Pulsable>
        )}
      </View>
      {(editando || hayTexto || comentarios.length > 0) && (
        <ComentariosRevision
          ejercicioId={e.id}
          nombre={destino}
          comentarios={comentarios}
          abierto={editando}
          sesionId={sesionId}
          api={api}
          nuevoId={nuevoId}
          sinAcceso={sinAcceso}
          avisar={(id, estado) => {
            cambiarEstado(estado)
            avisar?.(id, estado)
          }}
          publicado={(nuevo) => {
            publicado(nuevo)
            editar(false)
          }}
          oculto={!extendida}
        />
      )}
      {extendida && (
        <>
          {molestias.map(aviso)}
          {e.indicaciones && <Text style={s.detalle}>{e.indicaciones}</Text>}
          {children}
          {comparacion && <CompararSeries nombre={e.nombre} datos={comparacion} />}
        </>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: 8 },
    linea: { flexDirection: "row", alignItems: "center", gap: 8 },
    titulo: {
      flex: 1,
      minWidth: 0,
      gap: 9,
      flexDirection: "row",
      alignItems: "center",
      borderRadius: 10,
    },
    identidad: { flex: 1, minWidth: 0, gap: 3 },
    nombreYCantidad: { flexDirection: "row", alignItems: "center", gap: 6 },
    nombre: {
      ...tipo.titulo,
      color: tema.texto,
      fontSize: 18,
      lineHeight: 22,
      flex: 1,
      minWidth: 0,
    },
    cuenta: { ...tipo.secundario, ...tipo.cifras, color: tema.textoSecundario },
    orden: {
      position: "absolute",
      bottom: -3,
      right: -3,
      minWidth: 20,
      paddingHorizontal: 3,
      borderRadius: 6,
      overflow: "hidden",
      backgroundColor: tema.superficie,
      color: tema.acento,
      fontFamily: tema.fuenteBoton,
      textAlign: "center",
      fontSize: 12,
      lineHeight: 18,
    },
    posicion: { fontFamily: tema.fuenteSemi, fontSize: 12, lineHeight: 16, color: tema.acento },
    detalle: { ...tipo.secundario, ...tipo.cifras },
    aviso: { ...tipo.secundario, color: tema.aviso },
    comentar: {
      minWidth: 44,
      minHeight: 44,
      paddingHorizontal: 10,
      justifyContent: "center",
      alignItems: "center",
      flexDirection: "row",
      gap: 6,
      borderRadius: 14,
      backgroundColor: tema.superficie,
    },
    accion: { fontFamily: tema.fuenteSemi, fontSize: 13, color: tema.acento },
    editando: { backgroundColor: tema.acentoSuave },
    punto: {
      width: 7,
      height: 7,
      borderRadius: 4,
      right: 6,
      top: 6,
      backgroundColor: tema.acento,
      position: "absolute",
    },
  }),
)
