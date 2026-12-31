import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"

import { AvisoDeError, BotonEnlace } from "../componentes/formulario"
import { pedirEnlaceDeRecuperacion } from "../lib/api"
import { useEnvioUnico } from "../lib/envio-unico"
import { crearEstilos, espacio, radio } from "../tema"
import { errorDeEnvio } from "./errores"

/**
 * Cambiar la contraseña con la sesión abierta. Usa el mismo enlace por correo que
 * «He olvidado mi contraseña»: quien coja un teléfono desbloqueado no puede cambiarla
 * sin entrar también en el correo.
 */
export function CambiarContrasena({ correo }: { correo: string }): React.JSX.Element {
  const s = useEstilos()
  const [fase, setFase] = useState<"reposo" | "enviando" | "enviado">("reposo")
  const [error, setError] = useState("")
  const enviar = useEnvioUnico(async () => {
    setFase("enviando")
    setError("")
    try {
      await pedirEnlaceDeRecuperacion(correo)
      setFase("enviado")
    } catch (causa) {
      setError(errorDeEnvio(causa))
      setFase("reposo")
    }
  })
  return (
    <View style={s.tarjeta}>
      <View style={s.fila}>
        <Text accessibilityRole="header" style={s.titulo}>
          Contraseña
        </Text>
        <BotonEnlace
          texto={fase === "enviando" ? "Enviando…" : fase === "enviado" ? "Reenviar" : "Cambiar"}
          etiquetaAccesible={
            fase === "enviado" ? "Reenviar el enlace para cambiarla" : "Cambiar la contraseña"
          }
          deshabilitado={fase === "enviando"}
          onPress={enviar}
        />
      </View>
      <Text style={s.detalle} accessibilityLiveRegion="polite">
        {fase === "enviado"
          ? `Enlace enviado a ${correo}. Caduca en una hora. Si no lo ves, mira en la carpeta de spam.`
          : "Te enviamos un enlace a tu correo para elegir una nueva. Al cambiarla se cierra la sesión en todos tus dispositivos."}
      </Text>
      {error !== "" && <AvisoDeError mensaje={error} />}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    tarjeta: {
      padding: espacio[16],
      paddingTop: 8,
      borderRadius: radio.tarjeta,
      backgroundColor: tema.superficie,
      gap: 4,
    },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: espacio[12],
    },
    titulo: { color: tema.texto, fontSize: 16, fontFamily: tema.fuenteBoton, flexShrink: 1 },
    detalle: { ...tipo.secundario, color: tema.textoTenue },
  }),
)
