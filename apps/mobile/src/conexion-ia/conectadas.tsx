import { useState } from "react"
import { StyleSheet, Text, View, useWindowDimensions } from "react-native"
import type { ConexionIa } from "@alpha-omega/shared"

import { Aviso } from "../componentes/aviso"
import { BotonEnlace } from "../componentes/botones"
import { Dialogo } from "../componentes/dialogo"
import { Icono } from "../componentes/iconos"
import { faltaDe } from "../lib/errores"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { NOMBRE_IA, resumenDeConexion } from "./textos"

/** Sin ninguna conexión no ocupa sitio: la pantalla ya explica cómo hacer la primera. */
export function Conectadas({
  conexiones,
  desconectar,
}: {
  conexiones: readonly ConexionIa[]
  desconectar: (id: string) => Promise<void>
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const { width } = useWindowDimensions()
  const [elegida, elegir] = useState<ConexionIa | null>(null)
  const [ocupado, ocupar] = useState(false)
  const [error, informar] = useState<string | null>(null)
  const nombre = elegida ? NOMBRE_IA[elegida.ia] : ""

  const confirmar = async (id: string): Promise<void> => {
    ocupar(true)
    informar(null)
    try {
      await desconectar(id)
      elegir(null)
    } catch (causa) {
      informar(faltaDe(causa, "No se ha podido desconectar.").texto)
    } finally {
      ocupar(false)
    }
  }

  return (
    <>
      {conexiones.length > 0 && (
        <View style={s.tarjeta} accessibilityLiveRegion="polite">
          {conexiones.map((conexion, indice) => (
            <View key={conexion.id} style={[s.fila, indice > 0 && s.separada]}>
              {width >= 360 && (
                <View style={s.sello}>
                  <Icono nombre="hecho" color={tema.exito} tamano={20} />
                </View>
              )}
              <View style={s.textos}>
                <Text accessibilityRole="header" aria-level={2} style={s.nombre}>
                  {NOMBRE_IA[conexion.ia]}
                </Text>
                <Text style={s.detalle}>{resumenDeConexion(conexion, Date.now())}</Text>
              </View>
              <View style={s.accion}>
                <BotonEnlace
                  texto="Desconectar"
                  etiquetaAccesible={`Desconectar ${NOMBRE_IA[conexion.ia]}`}
                  onPress={() => {
                    informar(null)
                    elegir(conexion)
                  }}
                />
              </View>
            </View>
          ))}
        </View>
      )}
      <Dialogo
        visible={elegida !== null}
        titulo={`¿Desconectar ${nombre}?`}
        texto="Dejará de entrar en tu cuenta al momento. Lo que ya ha hecho se queda, y puedes volver a conectarla cuando quieras."
        confirmar="Desconectar"
        cancelar="Cancelar"
        peligro
        ocupado={ocupado}
        alCancelar={() => elegir(null)}
        alConfirmar={() => {
          if (elegida) void confirmar(elegida.id)
        }}
      >
        {error && <Aviso tipo="error" mensaje={error} />}
      </Dialogo>
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    tarjeta: {
      paddingHorizontal: espacio[16],
      borderRadius: radio.tarjeta,
      backgroundColor: tema.superficie,
    },
    fila: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: espacio[12],
      paddingVertical: espacio[12],
    },
    separada: { borderTopWidth: 1, borderTopColor: tema.borde },
    sello: {
      width: 40,
      height: 40,
      borderRadius: radio.pastilla,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.exitoSuave,
    },
    textos: { flexGrow: 1, flexShrink: 1, flexBasis: 128, minWidth: 0, gap: espacio[2] },
    nombre: { ...tipo.fila, color: tema.texto },
    detalle: tipo.secundario,
    // El enlace trae su propio margen; aquí se alinea con el texto y con el borde de la tarjeta.
    accion: { marginLeft: "auto", marginTop: -espacio[8], marginRight: -espacio[8] },
  }),
)
