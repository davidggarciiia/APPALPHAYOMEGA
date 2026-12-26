import { useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import type { Ejercicio, Figura, VideoEjercicio } from "@alpha-omega/shared"

import { Chip } from "../componentes/piezas"
import { Icono } from "../componentes/iconos"
import { alto, crearEstilos, radio, useTema } from "../tema"
import { FiguraDeEjercicio, useAccesoAFiguras, type AccesoAFiguras } from "./figura-ejercicio"

/** La lista solo inicia una sesión de reproducción al desplegar la técnica. */
export function TutorialDeCatalogo({ ejercicio }: { ejercicio: Ejercicio }): React.JSX.Element {
  const acceso = useAccesoAFiguras()
  return <MedioTecnica ejercicio={ejercicio} acceso={acceso} />
}

/** Una guía explica los pasos. Si hay una animación del gesto, se ve primero. */
export function MedioTecnica({
  ejercicio,
  acceso,
}: {
  ejercicio: Ejercicio
  acceso: AccesoAFiguras
}): React.JSX.Element | null {
  const s = useEstilos()
  const { tema } = useTema()
  const { video, figura, id, nombre } = ejercicio
  const [seleccion, elegir] = useState<string | null>(null)
  const opciones: { titulo: string; medio: Figura | VideoEjercicio }[] = []
  if (video?.tipo === "movimiento") opciones.push({ titulo: "Demostración en vídeo", medio: video })
  if (figura)
    opciones.push({ titulo: video?.tipo === "movimiento" ? "Figura" : "Movimiento", medio: figura })
  const guia = video?.tipo === "guia" ? video.version : video?.versionGuia
  if (guia) opciones.push({ titulo: "Guía animada", medio: { tipo: "guia", version: guia } })
  const opcion = opciones.find((o) => o.titulo === seleccion) ?? opciones[0]
  if (!opcion) return null
  const { titulo, medio } = opcion
  // Sin montar el reproductor, tampoco se inicia la descarga autenticada del MP4.
  if (seleccion === null && !figura && video?.tipo === "guia")
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Reproducir guía animada de ${nombre}`}
        style={({ pressed }) => [s.reproducir, pressed && s.pulsado]}
        onPress={() => elegir(titulo)}
      >
        <Icono nombre="reproducir" color={tema.acento} tamano={20} />
        <Text style={s.etiqueta}>Ver guía animada</Text>
      </Pressable>
    )
  return (
    <View style={s.bloque}>
      {video &&
        (opciones.length > 1 ? (
          <View style={s.controles}>
            {opciones.map((o) => (
              <Chip
                key={o.titulo}
                texto={o.titulo}
                activo={opcion === o}
                onPress={() => elegir(o.titulo)}
              />
            ))}
          </View>
        ) : (
          <Text style={s.etiqueta}>{titulo}</Text>
        ))}
      <FiguraDeEjercicio
        key={`${id}:${"tipo" in medio ? medio.tipo : medio.medioId}:${medio.version}`}
        ejercicioId={id}
        figura={medio}
        acceso={acceso}
        nombre={nombre}
        pasos={"tipo" in medio && medio.tipo === "guia" ? ejercicio.pasos : undefined}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    bloque: { gap: 10 },
    reproducir: {
      minHeight: alto.tactil,
      backgroundColor: tema.acentoSuave,
      borderRadius: radio.campo,
      padding: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    pulsado: { opacity: 0.7 },
    controles: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    etiqueta: { fontFamily: tema.fuenteBoton, fontSize: 15, color: tema.acento },
  }),
)
