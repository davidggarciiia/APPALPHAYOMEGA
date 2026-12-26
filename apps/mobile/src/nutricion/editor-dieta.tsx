import { useEffect, useRef, useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { AvisoDeError, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { useSalidaProtegida } from "../componentes/salida-protegida"
import { ErrorDePeticion, ErrorDePermiso, ErrorDeRed } from "../lib/http"
import huerta from "../../assets/huerta.webp"
import { FotoPortada } from "../componentes/foto-portada"
import { crearEstilos } from "../tema"
import type { ApiNutricion } from "./api"
import { verificarTitular } from "./acceso-dieta"
import { Accion } from "./editor-comida"
import {
  convertir,
  desdeDocumento,
  mover,
  nuevaDieta,
  type DietaEditable,
  type GeneradorDeIds,
} from "./editor-modelo"
import { EditorSemana } from "./editor-semana"
import { OpcionesCliente } from "./opciones-cliente"
import { EditorTipos } from "./editor-tipos"
import { VistaPrevia } from "./vista-previa"

export type OrigenDelEditor = "borrador" | "vigente" | "nueva"

type Guardado = "sin cambios" | "cambios" | "guardando" | "guardado" | "conflicto"

/**
 * Tras dejar de escribir se guarda sola. El formulario es larguísimo y «Guardar
 * borrador» está al final: sin esto, cerrar la app o perder la conexión antes de
 * pulsarlo costaba todo lo escrito.
 */
const AUTOGUARDADO_MS = 2500

/**
 * Editor de la dieta de un cliente. Guarda el borrador con su revisión; nunca
 * publica: eso se hace desde la ficha de la dieta, después de guardar.
 */
export function EditorDieta({
  clienteId,
  api,
  origen,
  ids,
  volver,
}: {
  clienteId: string
  api: ApiNutricion
  origen: OrigenDelEditor
  ids: GeneradorDeIds
  volver: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const [dieta, setDieta] = useState<DietaEditable | null>(null)
  const [revision, setRevision] = useState(0)
  const [guardado, setGuardado] = useState<Guardado>("sin cambios")
  const [errores, setErrores] = useState<string[]>([])
  const [falloCarga, setFalloCarga] = useState("")
  const [recarga, setRecarga] = useState(0)
  const [intento, setIntento] = useState(0)
  const enCurso = useRef(false)
  const edicion = useRef(0)
  // Un único intento automático por edición: si falla, no se reintenta en bucle.
  const autoIntentada = useRef(0)
  const autoguardar = useRef<() => Promise<void>>(async () => undefined)
  const { proteger, proteccion } = useSalidaProtegida(
    guardado === "cambios" || guardado === "conflicto" || guardado === "guardando",
  )

  useEffect(() => {
    let vigente = true
    const cargar = async (): Promise<void> => {
      if (origen === "nueva" && recarga === 0) {
        setDieta(nuevaDieta(ids))
        setRevision(0)
        return
      }
      if (origen === "vigente" && recarga === 0) {
        const { dieta: publicada } = await api.vigente(clienteId)
        if (!vigente) return
        verificarTitular(publicada, clienteId)
        setDieta(publicada ? desdeDocumento(publicada.documento, ids) : nuevaDieta(ids))
        setRevision(0)
        return
      }
      const { borrador } = await api.borrador(clienteId)
      if (!vigente) return
      verificarTitular(borrador, clienteId)
      setDieta(borrador ? desdeDocumento(borrador.documento, ids) : nuevaDieta(ids))
      setRevision(borrador?.revision ?? 0)
      setGuardado("sin cambios")
    }
    cargar().catch((fallo: unknown) => {
      if (vigente)
        setFalloCarga(
          fallo instanceof ErrorDePermiso
            ? "No tienes acceso a la dieta de este cliente."
            : "No se pudo cargar la dieta. Revisa la conexión y vuelve a intentarlo.",
        )
    })
    return () => {
      vigente = false
    }
  }, [api, clienteId, origen, ids, recarga, intento])

  useEffect(() => {
    if (guardado !== "cambios" || edicion.current === autoIntentada.current) return
    const id = setTimeout(() => {
      autoIntentada.current = edicion.current
      void autoguardar.current()
    }, AUTOGUARDADO_MS)
    return () => clearTimeout(id)
  }, [guardado, dieta])

  if (falloCarga !== "") {
    return (
      <View style={s.contenido}>
        <AvisoDeError mensaje={falloCarga} />
        <BotonSecundario
          texto="Reintentar"
          onPress={() => {
            setFalloCarga("")
            setIntento((n) => n + 1)
          }}
        />
        <BotonSecundario texto="Volver" onPress={() => proteger(volver)} />
      </View>
    )
  }
  if (dieta === null) return <Text style={s.tenue}>Cargando la dieta…</Text>

  const cambiar = (nueva: DietaEditable): void => {
    edicion.current++
    setDieta(nueva)
    setErrores([])
    if (guardado !== "conflicto" && !enCurso.current) setGuardado("cambios")
  }

  /** Con `silencioso` (autoguardado) no se llena la pantalla de errores: el estado ya lo dice. */
  const guardar = async (silencioso = false): Promise<void> => {
    if (enCurso.current || guardado === "conflicto") return
    const { documento, errores: problemas } = convertir(dieta)
    if (documento === null) {
      if (!silencioso) setErrores(problemas)
      return
    }
    enCurso.current = true
    const edicionEnviada = edicion.current
    setGuardado("guardando")
    try {
      const borrador = await api.guardar(clienteId, revision, documento)
      verificarTitular(borrador, clienteId)
      setRevision(borrador.revision)
      setGuardado(edicion.current === edicionEnviada ? "guardado" : "cambios")
    } catch (error) {
      if (error instanceof ErrorDePeticion && error.detalle.codigo === "revision_obsoleta") {
        setGuardado("conflicto")
        return
      }
      setGuardado("cambios")
      if (!silencioso)
        setErrores([
          error instanceof ErrorDeRed
            ? "No se pudo guardar: revisa la conexión. Tus cambios siguen en pantalla."
            : error instanceof ErrorDePermiso
              ? "Ya no tienes acceso a este cliente."
              : error instanceof ErrorDePeticion
                ? error.message
                : "No se pudo guardar el borrador.",
        ])
    } finally {
      enCurso.current = false
    }
  }
  autoguardar.current = () => guardar(true)

  const estadoGuardado: Record<Guardado, string> = {
    "sin cambios": revision === 0 ? "Sin guardar todavía" : "Borrador guardado",
    cambios: "Cambios sin guardar",
    guardando: "Guardando…",
    guardado: "Guardado",
    conflicto: "Otra persona ha guardado esta dieta mientras la editabas",
  }

  return (
    <View style={s.contenido}>
      {origen === "nueva" && (
        <View style={s.portada}>
          <FotoPortada fuente={huerta} />
          <Text accessibilityRole="header" style={s.titulo}>
            Nueva dieta
          </Text>
        </View>
      )}
      <Text style={s.estado} accessibilityLiveRegion="polite">
        {estadoGuardado[guardado]}
      </Text>
      {guardado === "conflicto" && (
        <View style={s.aviso}>
          <AvisoDeError mensaje="Tu copia sigue en pantalla, pero no se ha guardado. Carga la versión guardada para continuar desde ella: perderás lo que has escrito aquí." />
          <BotonSecundario
            texto="Cargar la versión guardada"
            onPress={() => setRecarga((n) => n + 1)}
          />
        </View>
      )}
      <Campo
        etiqueta="Nombre de la dieta"
        value={dieta.nombre}
        maxLength={120}
        onChangeText={(nombre) => cambiar({ ...dieta, nombre })}
        placeholder="Nombre del plan"
      />

      <Text style={s.seccion} accessibilityRole="header">
        Semana
      </Text>
      <EditorSemana dieta={dieta} ids={ids} nueva={origen === "nueva"} cambiar={cambiar} />
      <Text style={s.seccion} accessibilityRole="header">
        Tipos de día
      </Text>
      <EditorTipos dieta={dieta} ids={ids} cambiar={cambiar} />
      <Text style={s.seccion} accessibilityRole="header">
        Indicaciones
      </Text>
      {dieta.indicaciones.map((indicacion, n) => {
        const editar = (cambio: Partial<typeof indicacion>): void =>
          cambiar({
            ...dieta,
            indicaciones: dieta.indicaciones.map((i) =>
              i.clave === indicacion.clave ? { ...i, ...cambio } : i,
            ),
          })
        return (
          <View key={indicacion.clave} style={s.indicacion}>
            <Campo
              etiqueta={`Título de la indicación ${n + 1}`}
              value={indicacion.titulo}
              maxLength={60}
              onChangeText={(titulo) => editar({ titulo })}
              placeholder="Cómo seguir el plan"
            />
            <Campo
              etiqueta={`Texto de la indicación ${n + 1}`}
              value={indicacion.texto}
              maxLength={3000}
              multiline
              onChangeText={(texto) => editar({ texto })}
            />
            <View style={s.opciones}>
              {n > 0 && (
                <Accion
                  texto="↑ Subir"
                  etiqueta={`Subir indicación ${n + 1}`}
                  onPress={() =>
                    cambiar({ ...dieta, indicaciones: mover(dieta.indicaciones, n, -1) })
                  }
                />
              )}
              <Accion
                texto="Quitar"
                etiqueta={`Quitar indicación ${n + 1}`}
                onPress={() =>
                  cambiar({
                    ...dieta,
                    indicaciones: dieta.indicaciones.filter((i) => i.clave !== indicacion.clave),
                  })
                }
              />
            </View>
          </View>
        )
      })}
      <Accion
        texto="+ Indicación"
        deshabilitado={dieta.indicaciones.length >= 10}
        onPress={() =>
          cambiar({
            ...dieta,
            indicaciones: [...dieta.indicaciones, { clave: ids(), titulo: "", texto: "" }],
          })
        }
      />

      <OpcionesCliente dieta={dieta} cambiar={cambiar} />
      <VistaPrevia
        preparar={() => {
          const revisionLocal = convertir(dieta)
          if (!revisionLocal.documento) setErrores(revisionLocal.errores)
          return revisionLocal.documento
        }}
      />
      {errores.map((error) => (
        <AvisoDeError key={error} mensaje={error} />
      ))}
      <BotonPrincipal
        texto="Guardar borrador"
        ocupado={guardado === "guardando"}
        onPress={() => void guardar()}
      />
      <BotonSecundario texto="Volver a la dieta" onPress={() => proteger(volver)} />
      {proteccion}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    portada: {
      minHeight: 128,
      marginHorizontal: -20,
      padding: 20,
      backgroundColor: "#101011",
      justifyContent: "flex-end",
    },
    titulo: {
      fontFamily: tema.fuentePortada,
      textTransform: "uppercase",
      fontSize: 36,
      lineHeight: 44,
      color: "#fff",
    },
    contenido: { gap: 12 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto },
    nota: { fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 19, color: tema.textoTenue },
    estado: { color: tema.textoTenue, fontFamily: tema.fuenteBoton, fontSize: 13 },
    aviso: { backgroundColor: tema.acentoSuave, borderRadius: 14, padding: 12 },
    seccion: {
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 21,
      letterSpacing: -0.6,
      marginTop: 12,
    },
    opciones: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    indicacion: {
      backgroundColor: tema.superficie,
      borderColor: tema.borde,
      borderWidth: 1,
      borderRadius: 16,
      padding: 12,
    },
  }),
)
