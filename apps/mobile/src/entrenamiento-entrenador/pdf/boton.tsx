import { useState } from "react"
import { Image, Platform, StyleSheet, Text, View } from "react-native"
import { Pulsable } from "../../componentes/pulsable"
import { Icono } from "../../componentes/iconos"
import { crearEstilos, useTema } from "../../tema"
import { portadaDe } from "./seleccion-fotos"
import { RECURSO_FOTO, TEMATICAS, type Tematica } from "./fotos"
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
  preparar: () => RutinaPdf | Promise<RutinaPdf>
  nombre?: string
  deshabilitado?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const [tematica, elegir] = useState<Tematica>("Gimnasio")
  const [abierto, mostrar] = useState(false)
  const Boton = nombre ? BotonPrincipal : BotonSecundario
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState("")
  const exportar = useEnvioUnico(async () => {
    mostrar(false)
    setOcupado(true)
    setError("")
    try {
      let datos: RutinaPdf
      try {
        datos = await preparar()
      } catch (e) {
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
      await exportarRutina(datos, tematica)
    } catch {
      setError("No se pudo exportar la rutina en PDF. Vuelve a intentarlo.")
    } finally {
      setOcupado(false)
    }
  })
  return (
    <View style={{ gap: 6 }}>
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
          disabled={ocupado}
          onPress={() => mostrar(!abierto)}
        >
          <View>
            <Text style={s.etiqueta}>FOTOS DEL PDF{Platform.OS === "web" ? " " : null}</Text>
            <Text style={s.opcion}>{tematica}</Text>
          </View>
          <View style={{ transform: [{ rotate: abierto ? "-90deg" : "90deg" }] }}>
            <Icono nombre="adelante" color={tema.acento} tamano={16} />
          </View>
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
        <View accessibilityRole="radiogroup" accessibilityLabel="Fotos del PDF" style={s.acciones}>
          {TEMATICAS.map((opcion) => (
            <Pulsable
              key={opcion}
              accessibilityLabel={opcion}
              accessibilityRole="radio"
              accessibilityState={{ checked: tematica === opcion }}
              aria-checked={tematica === opcion}
              onPress={() => {
                elegir(opcion)
                mostrar(false)
              }}
              style={[s.muestra, tematica === opcion && s.activa]}
            >
              <Image source={RECURSO_FOTO[portadaDe(opcion)]} style={s.foto} accessible={false} />
              <Text style={s.opcion}>{opcion}</Text>
            </Pulsable>
          ))}
        </View>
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
      flexBasis: 84,
      gap: 5,
      paddingBottom: 6,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      overflow: "hidden",
    },
    activa: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    foto: { height: 52, width: "100%" },
  }),
)
