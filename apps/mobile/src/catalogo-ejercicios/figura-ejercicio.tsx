import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { useFocusEffect } from "expo-router"
import { useVideoPlayer, VideoView, type VideoSource } from "expo-video"
import { EjercicioSchema, type Figura, type VideoEjercicio } from "@alpha-omega/shared"

import { BotonSecundario } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { direccionDeLaApi } from "../lib/direccion-api"
import { useSesion } from "../sesion"
import { crearEstilos, useTema } from "../tema"

/**
 * Lo que necesita la figura para pedir su archivo: la API, el token vigente y
 * una forma de renovarlo. El vídeo no pasa por `pedir` (no es JSON), así que un
 * token caducado se arregla pidiendo antes algo que sí pasa por la sesión.
 */
export type AccesoAFiguras = {
  base: string
  token: string | null
  renovar: (ejercicioId: string) => Promise<void>
}

export function useAccesoAFiguras(): AccesoAFiguras {
  const { estado, pedir } = useSesion()
  const token = estado.fase === "dentro" ? estado.tokenAcceso : null
  const renovar = useCallback(
    async (ejercicioId: string) => {
      await pedir(`/ejercicios/${encodeURIComponent(ejercicioId)}`, EjercicioSchema)
    },
    [pedir],
  )
  return useMemo(() => ({ base: direccionDeLaApi(), token, renovar }), [token, renovar])
}

/**
 * La versión va en la dirección: si el entrenador cambia de figura o se sustituye
 * el archivo, la caché del móvil no puede servir el clip anterior.
 */
export function rutaDeFigura(ejercicioId: string, figura: Figura | VideoEjercicio): string {
  if ("tipo" in figura)
    return `/ejercicios/${encodeURIComponent(ejercicioId)}/video?v=${encodeURIComponent(figura.version)}`
  const version = encodeURIComponent(`${figura.medioId}.${figura.version}`)
  return `/ejercicios/${encodeURIComponent(ejercicioId)}/figura?v=${version}`
}

/**
 * En Android e iOS el reproductor manda la cabecera y guarda caché solo si la
 * licencia lo permite. Esa caché la puede vaciar el sistema: no es una descarga
 * garantizada. https://docs.expo.dev/versions/v57.0.0/sdk/video/
 */
export function fuenteNativa(url: string, token: string, sinConexion: boolean): VideoSource {
  return { uri: url, headers: { Authorization: `Bearer ${token}` }, useCaching: sinConexion }
}

type Fuente =
  { fase: "cargando" } | { fase: "lista"; fuente: VideoSource; clave: string } | { fase: "error" }

/**
 * En web `headers` no existe: se descarga con `fetch` y se reproduce un blob. Un
 * 401 renueva una vez y repite; si vuelve a fallar, se enseña el error.
 */
function useFuente(
  acceso: AccesoAFiguras,
  ejercicioId: string,
  figura: Figura | VideoEjercicio,
  intento: number,
): Fuente {
  const web = Platform.OS === "web"
  const url = acceso.base + rutaDeFigura(ejercicioId, figura)
  const { token, renovar } = acceso
  const [descarga, setDescarga] = useState<Fuente>({ fase: "cargando" })
  const [repeticion, setRepeticion] = useState(0)
  const renovado = useRef(false)

  useEffect(() => {
    renovado.current = false
  }, [url, intento])

  useEffect(() => {
    if (!web) return
    if (token === null) {
      setDescarga({ fase: "error" })
      return
    }
    const controlador = new AbortController()
    let objeto: string | null = null
    setDescarga({ fase: "cargando" })
    void (async () => {
      try {
        const respuesta = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controlador.signal,
        })
        if (respuesta.status === 401 && !renovado.current) {
          renovado.current = true
          await renovar(ejercicioId)
          if (!controlador.signal.aborted) setRepeticion((n) => n + 1)
          return
        }
        if (!respuesta.ok) throw new Error(`La figura respondió ${String(respuesta.status)}`)
        const archivo = await respuesta.blob()
        if (controlador.signal.aborted) return
        objeto = URL.createObjectURL(archivo)
        setDescarga({ fase: "lista", fuente: { uri: objeto }, clave: objeto })
      } catch {
        if (!controlador.signal.aborted) setDescarga({ fase: "error" })
      }
    })()
    return () => {
      controlador.abort()
      if (objeto !== null) URL.revokeObjectURL(objeto)
    }
  }, [web, url, token, renovar, ejercicioId, intento, repeticion])

  if (web) return descarga
  if (token === null) return { fase: "error" }
  return {
    fase: "lista",
    fuente: fuenteNativa(url, token, "tipo" in figura || figura.sinConexion),
    clave: `${url}#${String(intento)}`,
  }
}

/**
 * La animación de la técnica de un ejercicio: en bucle, sin sonido y con pausa.
 *
 * Carga, error y reintento viven aquí para que la ficha del entrenador y el
 * registro del cliente digan lo mismo. Un fallo del medio nunca bloquea nada más:
 * quien la usa sigue pintando el texto y sus botones.
 */
export function FiguraDeEjercicio({
  acceso,
  ejercicioId,
  figura,
  nombre,
  pasos,
  alto,
}: {
  acceso: AccesoAFiguras
  ejercicioId: string
  figura: Figura | VideoEjercicio
  nombre: string
  pasos?: string[]
  /** Alto fijo en lugar del lienzo cuadrado: la tarjeta «Hoy toca» usa 184. */
  alto?: number
}): React.JSX.Element {
  const { tema } = useTema()
  const estilos = useEstilos()
  const [intento, setIntento] = useState(0)
  const tamano =
    alto === undefined ? null : { height: alto, aspectRatio: undefined, maxWidth: undefined }
  const [fallo, setFallo] = useState(false)
  const [reintentando, setReintentando] = useState(false)
  const fuente = useFuente(acceso, ejercicioId, figura, intento)
  const tutorial = "tipo" in figura
  const alFallar = useCallback(() => {
    setFallo(true)
  }, [])

  async function reintentar(): Promise<void> {
    setReintentando(true)
    try {
      // Si el token había caducado, esto lo renueva antes de volver a pedir el vídeo.
      await acceso.renovar(ejercicioId)
    } catch {
      // Sin red la renovación falla; el reintento puede tirar de la caché.
    } finally {
      setReintentando(false)
      setFallo(false)
      setIntento((n) => n + 1)
    }
  }

  if (fallo || fuente.fase === "error") {
    return (
      <View style={estilos.aviso} accessibilityLiveRegion="polite">
        <Text style={estilos.textoAviso}>
          {tutorial ? "No se ha podido cargar el vídeo. " : "No se ha podido cargar la animación. "}
          {tutorial || figura.sinConexion
            ? "Revisa la conexión y vuelve a intentarlo."
            : "Esta animación solo se ve con conexión."}
        </Text>
        <BotonSecundario
          texto="Reintentar"
          ocupado={reintentando}
          onPress={() => void reintentar()}
        />
      </View>
    )
  }

  if (fuente.fase === "cargando") {
    return (
      <View
        style={[
          estilos.lienzo,
          tamano,
          tutorial && figura.tipo === "guia" && estilos.guia,
          estilos.centro,
        ]}
      >
        <ActivityIndicator
          color={tema.acento}
          accessibilityLabel={tutorial ? "Cargando el vídeo" : "Cargando la animación"}
        />
      </View>
    )
  }

  return (
    <Reproductor
      key={fuente.clave}
      fuente={fuente.fuente}
      tutorial={tutorial ? figura.tipo : undefined}
      nombre={nombre}
      alFallar={alFallar}
      pasos={pasos}
      alto={alto}
    />
  )
}

function Reproductor({
  fuente,
  tutorial,
  nombre,
  alFallar,
  pasos,
  alto,
}: {
  fuente: VideoSource
  tutorial?: VideoEjercicio["tipo"]
  nombre: string
  alFallar: () => void
  pasos?: string[]
  alto?: number
}): React.JSX.Element {
  const { tema } = useTema()
  const estilos = useEstilos()
  const tamano =
    alto === undefined ? null : { height: alto, aspectRatio: undefined, maxWidth: undefined }
  // La fuente se fija al montar: un token renovado no debe reiniciar el clip.
  const [inicial] = useState(fuente)
  const vista = useRef<VideoView>(null)
  const [avisoCompleta, setAvisoCompleta] = useState(false)
  const montado = useRef(false)
  useLayoutEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])
  const jugador = useVideoPlayer(inicial, (nuevo) => {
    nuevo.loop = tutorial !== "guia"
    nuevo.muted = true
  })
  const [lista, setLista] = useState(jugador.status === "readyToPlay")
  const [pausadaPorPersona, setPausadaPorPersona] = useState(false)
  const pausada = useRef(false)
  if (!tutorial) pausada.current = pausadaPorPersona

  useEffect(() => {
    if (jugador.status === "error") alFallar()
    const suscripcion = jugador.addListener("statusChange", ({ status }) => {
      if (status === "readyToPlay") setLista(true)
      if (status === "error") alFallar()
    })
    return () => {
      suscripcion.remove()
    }
  }, [jugador, alFallar])

  // Quien pide menos movimiento la ve parada hasta que pulse reanudar.
  useEffect(() => {
    if (tutorial === "guia") return
    let vigente = true
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reducir) => {
        if (!vigente || !reducir) return
        jugador.pause()
        setPausadaPorPersona(true)
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [jugador, tutorial])

  // Salir de la pantalla la para; volver la reanuda si nadie la había pausado.
  useFocusEffect(
    useCallback(() => {
      if (montado.current && !pausada.current) jugador.play()
      return () => {
        // El cleanup pasivo de useVideoPlayer libera el objeto antes de este.
        // El cleanup de layout ya marcó el desmontaje: Expo se ocupa de pararlo.
        // Un blur con la pantalla aún montada sí tiene que pausar el jugador.
        if (montado.current) {
          if (tutorial) pausada.current = !jugador.playing
          jugador.pause()
        }
      }
    }, [jugador, tutorial]),
  )

  function alternar(): void {
    if (pausadaPorPersona) jugador.play()
    else jugador.pause()
    setPausadaPorPersona(!pausadaPorPersona)
  }

  return (
    <View
      style={[estilos.marco, (alto !== undefined || tutorial === "guia") && estilos.marcoCompleto]}
    >
      <View
        style={[
          estilos.lienzo,
          tamano,
          alto !== undefined && estilos.lienzoCompleto,
          tutorial === "guia" && estilos.guia,
        ]}
        accessible={!tutorial}
        accessibilityRole={tutorial ? undefined : "image"}
        accessibilityLabel={
          tutorial ? `Vídeo de técnica: ${nombre}` : `Animación de la técnica: ${nombre}`
        }
      >
        <VideoView
          ref={vista}
          player={jugador}
          nativeControls={!!tutorial}
          fullscreenOptions={{
            enable: !!tutorial,
            orientation: tutorial === "guia" ? "landscape" : "default",
          }}
          requiresLinearPlayback={false}
          playsInline
          contentFit="contain"
          style={estilos.video}
        />
        {!lista && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.centro]}>
            <ActivityIndicator color={tema.acento} />
          </View>
        )}
      </View>
      {tutorial ? (
        <Pressable
          accessibilityRole="button"
          style={estilos.ampliar}
          onPress={() => {
            setAvisoCompleta(false)
            void vista.current?.enterFullscreen().catch(() => setAvisoCompleta(true))
          }}
        >
          <Text style={estilos.textoAmpliar}>Pantalla completa</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={alternar}
          accessibilityRole="button"
          accessibilityLabel={pausadaPorPersona ? "Reanudar la animación" : "Pausar la animación"}
          style={estilos.pausa}
          hitSlop={6}
        >
          <Icono
            nombre={pausadaPorPersona ? "reproducir" : "pausa"}
            color={tema.texto}
            tamano={20}
          />
        </Pressable>
      )}
      {lista && tutorial === "guia" && pasos && pasos.length > 0 && (
        <LecturaDeGuia jugador={jugador} pasos={pasos} />
      )}
      {avisoCompleta && (
        <Text style={estilos.textoAviso}>Usa los controles del vídeo para ampliarlo.</Text>
      )}
    </View>
  )
}

/** Permite leer los pasos incluso si los controles nativos cubren el vídeo al pausarlo. */
function LecturaDeGuia({
  jugador,
  pasos,
}: {
  jugador: ReturnType<typeof useVideoPlayer>
  pasos: string[]
}): React.JSX.Element | null {
  const s = useEstilos()
  const { inicios, duracion } = useMemo(() => {
    // Misma cadencia que tools/tutoriales/guias.py, 20 fps y un mínimo de 45 fotogramas.
    let cuadros = 0
    const inicios = pasos.map((t) => {
      const inicio = cuadros / 20
      cuadros += Math.max(45, Array.from(t.trim().replace(/\s+/g, " ")).length)
      return inicio
    })
    return { inicios, duracion: cuadros / 20 }
  }, [pasos])
  const [indice, cambiar] = useState(-1)
  useFocusEffect(
    useCallback(() => {
      function leer() {
        const posicion = jugador.currentTime
        // Si el entrenador actualizó el texto y el vídeo es anterior, conserva los controles nativos.
        if (!Number.isFinite(posicion) || !(Math.abs(jugador.duration - duracion) < 0.15)) {
          cambiar(-1)
          return
        }
        let actual = 0
        while (actual + 1 < inicios.length && inicios[actual + 1]! <= posicion) actual++
        cambiar(actual)
      }
      leer()
      const reloj = setInterval(leer, 250)
      return () => clearInterval(reloj)
    }, [jugador, inicios, duracion]),
  )
  if (indice < 0) return null
  function saltar(i: number) {
    jugador.currentTime = inicios[i]! + 0.05
    cambiar(i)
  }
  return (
    <View style={s.lectura}>
      <View style={s.saltos}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Paso anterior"
          disabled={indice === 0}
          onPress={() => saltar(indice - 1)}
          style={s.salto}
        >
          <Text style={indice === 0 ? s.inactivo : s.textoAmpliar}>Anterior</Text>
        </Pressable>
        <Text style={s.numeroPaso}>
          Paso {indice + 1} de {pasos.length}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Paso siguiente"
          disabled={indice === pasos.length - 1}
          onPress={() => saltar(indice + 1)}
          style={s.salto}
        >
          <Text style={indice === pasos.length - 1 ? s.inactivo : s.textoAmpliar}>Siguiente</Text>
        </Pressable>
      </View>
      <Text selectable style={s.paso}>
        {pasos[indice]}
      </Text>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    // El botón de pausa va encima del clip, arriba a la derecha, como en el diseño.
    marco: { width: "100%", maxWidth: 420, alignSelf: "center" },
    marcoCompleto: { maxWidth: undefined },
    lienzoCompleto: { borderRadius: 14 },
    lienzo: {
      aspectRatio: 1,
      width: "100%",
      maxWidth: 420,
      alignSelf: "center",
      borderRadius: 20,
      overflow: "hidden",
      backgroundColor: tema.hundido,
    },
    guia: { aspectRatio: 16 / 9, maxWidth: undefined, borderRadius: 12 },
    ampliar: { minHeight: 44, justifyContent: "center", alignSelf: "flex-end" },
    textoAmpliar: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
    video: { flex: 1, width: "100%", height: "100%" },
    centro: { alignItems: "center", justifyContent: "center" },
    pausa: {
      position: "absolute",
      top: 8,
      right: 8,
      width: 44,
      height: 44,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      backgroundColor: "rgba(14,13,11,.7)",
      alignItems: "center",
      justifyContent: "center",
    },
    lectura: {
      borderTopColor: tema.bordeFuerte,
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingBottom: 10,
    },
    saltos: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      columnGap: 4,
    },
    salto: { minHeight: 44, justifyContent: "center", paddingHorizontal: 2 },
    numeroPaso: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.texto },
    inactivo: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      color: tema.textoSecundario,
      opacity: 0.65,
    },
    paso: { fontFamily: tema.fuenteTexto, fontSize: 16, lineHeight: 23, color: tema.texto },
    aviso: { gap: 8, padding: 16, borderRadius: 20, backgroundColor: tema.superficie },
    textoAviso: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteTexto,
      fontSize: 15,
      lineHeight: 21,
    },
  }),
)
