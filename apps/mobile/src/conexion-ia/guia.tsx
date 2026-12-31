import { useState } from "react"
import { Linking, StyleSheet, Text, View } from "react-native"

import { Aviso } from "../componentes/aviso"
import { BotonSecundario } from "../componentes/botones"
import { Pestanas } from "../componentes/piezas"
import { crearEstilos, espacio, radio } from "../tema"
import { GUIAS } from "./textos"

/** Cómo se conecta cada IA. Claude va primero: es la que admite cualquier cuenta. */
export function Guia(): React.JSX.Element {
  const s = useEstilos()
  const [elegida, elegir] = useState(GUIAS[0]!.valor)
  const [fallo, avisar] = useState(false)
  const guia = GUIAS.find(({ valor }) => valor === elegida)!
  const { condicion } = guia
  return (
    <View style={s.seccion}>
      <Text accessibilityRole="header" aria-level={2} style={s.titulo}>
        Cómo conectarla
      </Text>
      <Pestanas
        variante="pil"
        opciones={GUIAS}
        activa={elegida}
        cambiar={(valor) => {
          avisar(false)
          elegir(valor)
        }}
      />
      <View style={s.tarjeta}>
        <View style={[s.condicion, condicion.limita && s.limite]}>
          <Text style={[s.tituloCondicion, condicion.limita && s.tituloLimite]}>
            {condicion.titulo}
          </Text>
          <Text style={s.detalle}>{condicion.texto}</Text>
        </View>
        <View role="list" style={s.pasos}>
          {guia.pasos.map((paso, indice) => (
            <View key={paso} role="listitem" style={s.paso}>
              <View style={s.numero}>
                <Text style={s.cifra}>{indice + 1}</Text>
              </View>
              <View style={s.cuerpo}>
                <Text style={s.texto}>
                  {paso.split("**").map((trozo, n) =>
                    n % 2 ? (
                      <Text key={n} style={s.boton}>
                        {trozo}
                      </Text>
                    ) : (
                      trozo
                    ),
                  )}
                </Text>
                {indice === 0 && (
                  <View style={s.enlace}>
                    <BotonSecundario
                      texto={`Abrir ${guia.texto}`}
                      sinMargen
                      onPress={() => {
                        avisar(false)
                        Linking.openURL(guia.enlace).catch(() => avisar(true))
                      }}
                    />
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
        {fallo && (
          <Aviso
            tipo="error"
            mensaje={`No se ha podido abrir. Entra en ${guia.enlace.replace("https://", "")}`}
            alCerrar={() => avisar(false)}
          />
        )}
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    seccion: { gap: espacio[12], marginTop: espacio[8] },
    titulo: { ...tipo.seccion, color: tema.texto },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      padding: espacio[16],
      gap: espacio[16],
    },
    condicion: { gap: espacio[4] },
    limite: {
      padding: espacio[12],
      borderRadius: radio.tarjetaInterna,
      borderWidth: 1,
      borderColor: tema.avisoBorde,
    },
    tituloCondicion: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: tema.texto },
    tituloLimite: { color: tema.aviso },
    detalle: { ...tipo.cuerpo, color: tema.textoSecundario },
    pasos: { gap: espacio[16] },
    paso: { flexDirection: "row", gap: espacio[12] },
    numero: {
      alignSelf: "flex-start",
      minWidth: 28,
      minHeight: 28,
      borderRadius: radio.pastilla,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.acentoSuave,
    },
    cifra: { ...tipo.cifras, fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.acento },
    cuerpo: { flex: 1, minWidth: 0, gap: espacio[12], paddingTop: 3 },
    texto: { ...tipo.cuerpo, color: tema.texto },
    enlace: { alignSelf: "flex-start", maxWidth: "100%" },
    boton: { fontFamily: tema.fuenteBoton, color: tema.acento },
  }),
)
