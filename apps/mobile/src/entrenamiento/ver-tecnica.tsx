import { useEffect, useState } from "react"
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from "react-native"
import { Modal } from "../componentes/modal"
import { SafeAreaView } from "react-native-safe-area-context"
import type { Ejercicio } from "@alpha-omega/shared"

import { ETIQUETA_DE_GRUPO } from "../catalogo-ejercicios/grupos"
import { LicenciaMapa, ZonasEjercicio } from "../catalogo-ejercicios/mapa-muscular"
import { TecnicaEjercicio } from "../catalogo-ejercicios/tecnica-ejercicio"
import type { AccesoAFiguras } from "../catalogo-ejercicios/figura-ejercicio"
import { MedioTecnica } from "../catalogo-ejercicios/medio-tecnica"
import { Empuje } from "../componentes/entradas"
import { BotonSecundario } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, useTema } from "../tema"
import type { AlmacenLocal } from "./almacen-local"
import { guardarFicha, leerFicha } from "./ficha-local"

type Carga =
  { fase: "cargando" } | { fase: "lista"; ejercicio: Ejercicio; copia: boolean } | { fase: "error" }

/**
 * La técnica de un ejercicio del entrenamiento, con el diseño de «Técnica del
 * ejercicio»: su animación, si tiene, los grupos musculares y cómo se hace. Se
 * abre encima del registro, así que cerrarla deja kg, series, marcas y notas
 * como estaban; nada de lo que falle aquí toca el entreno.
 */
export function VerTecnica({
  cuenta,
  ejercicioId,
  nombre,
  leer,
  almacen,
  acceso,
  cerrar,
}: {
  cuenta: string
  ejercicioId: string
  nombre: string
  leer: (id: string) => Promise<Ejercicio>
  almacen: AlmacenLocal
  acceso: AccesoAFiguras
  cerrar: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const estilos = useEstilos()
  const [carga, setCarga] = useState<Carga>({ fase: "cargando" })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    setCarga({ fase: "cargando" })
    void (async () => {
      try {
        const ejercicio = await leer(ejercicioId)
        if (!vigente) return
        setCarga({ fase: "lista", ejercicio, copia: false })
        // Guardarla es una ayuda para la próxima vez sin red; si falla, no se avisa.
        await guardarFicha(almacen, cuenta, ejercicio).catch(() => undefined)
      } catch {
        const copia = await leerFicha(almacen, cuenta, ejercicioId).catch(() => null)
        if (!vigente) return
        setCarga(
          copia === null ? { fase: "error" } : { fase: "lista", ejercicio: copia, copia: true },
        )
      }
    })()
    return () => {
      vigente = false
    }
  }, [leer, almacen, cuenta, ejercicioId, intento])

  const grupos =
    carga.fase === "lista"
      ? [carga.ejercicio.grupoPrincipal, ...carga.ejercicio.gruposSecundarios]
          .map((grupo) => ETIQUETA_DE_GRUPO[grupo])
          .join(" · ")
      : null

  return (
    <Modal
      visible
      animationType="none"
      onRequestClose={cerrar}
      {...(Platform.OS === "web" ? { "aria-label": "Técnica de " + nombre } : {})}
    >
      <SafeAreaView style={estilos.pantalla}>
        <Empuje style={estilos.llena}>
          <View style={estilos.barra}>
            <Pulsable
              style={estilos.atras}
              accessibilityRole="button"
              accessibilityLabel="Volver al entrenamiento"
              onPress={cerrar}
            >
              <Icono nombre="atras" color={tema.texto} />
            </Pulsable>
            <Text style={estilos.leyenda}>Técnica</Text>
          </View>
          <ScrollView contentContainerStyle={estilos.contenido}>
            <View style={estilos.bloque}>
              <Text accessibilityRole="header" aria-level={1} style={estilos.titulo}>
                {carga.fase === "lista" ? carga.ejercicio.nombre : nombre}
              </Text>
              {carga.fase === "lista" && carga.ejercicio.figura && grupos !== null && (
                <Text style={estilos.grupos}>{grupos}</Text>
              )}
            </View>
            {carga.fase === "cargando" && (
              <ActivityIndicator color={tema.acento} accessibilityLabel="Cargando la técnica" />
            )}
            {carga.fase === "lista" && (
              <MedioTecnica key={carga.ejercicio.id} acceso={acceso} ejercicio={carga.ejercicio} />
            )}
            {carga.fase === "lista" && carga.ejercicio.figura === null && (
              <ZonasEjercicio
                principal={carga.ejercicio.grupoPrincipal}
                secundarios={carga.ejercicio.gruposSecundarios}
              />
            )}
            {carga.fase === "error" && (
              <>
                <Text style={estilos.texto}>
                  No hemos podido abrir la técnica. La primera vez necesitas conexión; después queda
                  guardada en este móvil.
                </Text>
                <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
              </>
            )}
            {carga.fase === "lista" && (
              <>
                {carga.copia && (
                  <Text style={estilos.aviso}>
                    Sin conexión: mostramos la ficha guardada en este móvil.
                  </Text>
                )}
                <View style={estilos.bloque}>
                  <Text style={estilos.subtitulo} accessibilityRole="header" aria-level={2}>
                    Cómo hacerlo
                  </Text>
                  <TecnicaEjercicio ejercicio={carga.ejercicio} mostrarVideo={false} />
                </View>
                {!carga.ejercicio.figura && <LicenciaMapa />}
              </>
            )}
          </ScrollView>
        </Empuje>
      </SafeAreaView>
    </Modal>
  )
}

const useEstilos = crearEstilos(({ fondoDeMarca, tema }) =>
  StyleSheet.create({
    pantalla: { flex: 1, ...fondoDeMarca },
    llena: { flex: 1 },
    contenido: {
      padding: 20,
      paddingTop: 8,
      gap: 20,
      width: "100%",
      maxWidth: 560,
      alignSelf: "center",
    },
    atras: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: tema.superficie,
      alignItems: "center",
      justifyContent: "center",
    },
    barra: {
      width: "100%",
      maxWidth: 560,
      alignSelf: "center",
      paddingHorizontal: 20,
      paddingVertical: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    leyenda: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteSemi,
      fontSize: 13,
      textTransform: "uppercase",
      letterSpacing: 1.6,
    },
    bloque: { gap: 8 },
    titulo: {
      color: tema.texto,
      fontSize: 34,
      lineHeight: 38,
      fontFamily: tema.fuentePortada,
      textTransform: "uppercase",
    },
    grupos: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 15 },
    subtitulo: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 20 },
    texto: { color: tema.texto, fontFamily: tema.fuenteTexto, fontSize: 15, lineHeight: 22 },
    aviso: { color: tema.aviso, fontFamily: tema.fuenteSemi, fontSize: 13, lineHeight: 19 },
  }),
)
