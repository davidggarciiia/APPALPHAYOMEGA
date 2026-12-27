import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { Image, Platform, StyleSheet, Text, View } from "react-native"
import { Pulsable } from "../../componentes/pulsable"
import { FlechaDesplegable } from "../../componentes/flecha-desplegable"
import { Aparicion } from "../../componentes/aparicion"
import { crearEstilos } from "../../tema"
import { MINIATURA_TEMA, TEMATICAS, type Tematica } from "./fotos"
import { z } from "zod"
import { AvisoDeError, BotonPrincipal, BotonSecundario } from "../../componentes/formulario"
import { useEnvioUnico } from "../../lib/envio-unico"
import { errorDeValidacion } from "../constructor/validacion"
import { exportarRutina } from "./exportar"
import type { RutinaPdf } from "./modelo"

export function BotonExportarRutina({
  preparar,
  nombre,
  deshabilitado,
}: {
  preparar: (signal: AbortSignal) => RutinaPdf | Promise<RutinaPdf>
  nombre?: string
  deshabilitado?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const preparacion = useRef<AbortController | null>(null)
  const volver = useRef<(() => void) | null>(null)
  useFocusEffect(
    useCallback(
      () => () => {
        preparacion.current?.abort()
        volver.current = null
      },
      [],
    ),
  )
  const [tematica, elegir] = useState<Tematica>("Gimnasio")
  const [abierto, mostrar] = useState(false)
  const Boton = nombre ? BotonPrincipal : BotonSecundario
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState("")
  const exportar = useEnvioUnico(async () => {
    const operacion = new AbortController()
    preparacion.current = operacion
    const { signal } = operacion
    mostrar(false)
    setOcupado(true)
    setError("")
    try {
      let datos: RutinaPdf
      try {
        datos = await preparar(signal)
      } catch (e) {
        if (signal.aborted) return
        if (nombre)
          setError("No se pudieron cargar los ejercicios. Revisa la conexión y reintenta.")
        else
          setError(
            e instanceof z.ZodError
              ? errorDeValidacion(e)
              : e instanceof Error
                ? e.message
                : "Revisa la rutina.",
          )
        return
      }
      if (!signal.aborted) await exportarRutina(datos, tematica, signal)
    } catch {
      if (signal.aborted) return
      setError("No se pudo exportar la rutina en PDF. Vuelve a intentarlo.")
    } finally {
      preparacion.current = null
      setOcupado(false)
    }
  })
  const cerrar = () => {
    mostrar(false)
    volver.current?.()
    volver.current = null
  }
  return (
    <View
      style={{ gap: 6 }}
      {...(Platform.OS === "web" && abierto
        ? {
            onKeyDown: (e: { nativeEvent: { key: string }; stopPropagation: () => void }) => {
              if (e.nativeEvent.key === "Escape") {
                e.stopPropagation()
                cerrar()
              }
            },
          }
        : {})}
    >
      <View style={s.acciones}>
        <Pulsable
          style={s.tema}
          accessibilityLabel={
            Platform.OS === "web"
              ? undefined
              : `Fotos del PDF, ${tematica}${nombre ? ", " + nombre : ""}`
          }
          accessibilityHint={nombre ? "Elegir fotos de " + nombre : undefined}
          accessibilityState={{ expanded: abierto }}
          aria-expanded={abierto}
          disabled={ocupado || deshabilitado}
          onPress={(evento) => {
            if (abierto) {
              cerrar()
              return
            }
            if (Platform.OS === "web") {
              const origen =
                evento?.currentTarget instanceof HTMLElement
                  ? evento.currentTarget
                  : document.activeElement
              if (origen instanceof HTMLElement) volver.current = () => origen.focus()
            }
            mostrar(true)
          }}
        >
          <View>
            <Text style={s.etiqueta}>FOTOS DEL PDF{Platform.OS === "web" ? " " : null}</Text>
            <Text style={s.opcion}>{tematica}</Text>
          </View>
          <FlechaDesplegable abierta={abierto} />
        </Pulsable>
        <View style={s.exportar}>
          <Boton
            acabado={nombre ? "metal" : undefined}
            texto="Exportar rutina"
            etiquetaAccesible={nombre ? "Exportar rutina " + nombre : undefined}
            onPress={exportar}
            ocupado={ocupado}
            deshabilitado={deshabilitado}
            compacto
            sinMargen
          />
        </View>
      </View>
      {abierto && (
        <Aparicion>
          <View
            accessibilityRole="radiogroup"
            {...(Platform.OS === "web" ? { dataSet: { confirmacion: "manual" } } : {})}
            accessibilityLabel="Fotos del PDF"
            style={s.acciones}
          >
            {TEMATICAS.map((opcion) => (
              <Pulsable
                key={opcion}
                accessibilityLabel={opcion}
                accessibilityRole="radio"
                accessibilityState={{ checked: tematica === opcion }}
                aria-checked={tematica === opcion}
                onPress={() => {
                  elegir(opcion)
                  cerrar()
                }}
                style={[s.muestra, tematica === opcion && s.activa]}
              >
                <View style={s.foto}>
                  <Image
                    source={MINIATURA_TEMA[opcion]}
                    style={s.contenidoFoto}
                    resizeMode="cover"
                    accessible={false}
                  />
                </View>
                <Text style={s.opcion}>{opcion}</Text>
              </Pulsable>
            ))}
          </View>
        </Aparicion>
      )}
      {error !== "" && <AvisoDeError mensaje={error} />}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    acciones: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
    exportar: { flexBasis: 142, flexGrow: 1 },
    tema: {
      minHeight: 52,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      paddingHorizontal: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
    },
    etiqueta: {
      fontFamily: tema.fuenteSemi,
      fontSize: 10,
      letterSpacing: 0.6,
      color: tema.textoTenue,
    },
    opcion: { fontFamily: tema.fuenteBoton, fontSize: 13, lineHeight: 20, color: tema.texto },
    muestra: {
      alignItems: "center",
      flexGrow: 1,
      flexBasis: 78,
      gap: 5,
      paddingBottom: 6,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      overflow: "hidden",
    },
    activa: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    contenidoFoto: { width: "100%", height: "100%" },
    foto: { minHeight: 48, maxHeight: 128, aspectRatio: 1.75, width: "100%" },
  }),
)
