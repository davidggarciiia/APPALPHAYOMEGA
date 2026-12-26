import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { Text } from "react-native"
import { SolicitudRecuperacionSchema, type SolicitudRecuperacion } from "@alpha-omega/shared"
import { AvisoDeError, BotonEnlace, BotonPrincipal, Campo } from "../src/componentes/formulario"
import { pedirEnlaceDeRecuperacion } from "../src/lib/api"
import { useEnvioUnico } from "../src/lib/envio-unico"
import { errorDeEnvio } from "../src/cuenta/errores"
import { MarcoCuenta, SalidaCuenta, useEstilosCuenta } from "../src/cuenta/marco"

export default function Recuperar(): React.JSX.Element {
  const s = useEstilosCuenta()
  const router = useRouter()
  const [destino, setDestino] = useState("")
  const [error, setError] = useState("")
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SolicitudRecuperacion>({
    resolver: zodResolver(SolicitudRecuperacionSchema),
    defaultValues: { email: "" },
  })
  const enviar = useEnvioUnico(
    handleSubmit(async ({ email }) => {
      setError("")
      try {
        await pedirEnlaceDeRecuperacion(email)
        setDestino(email)
      } catch (causa) {
        setError(errorDeEnvio(causa))
      }
    }),
  )

  // Solo se confirma la dirección introducida. La respuesta no desvela si existe.
  if (destino)
    return (
      <MarcoCuenta
        titulo="Mira tu correo"
        explicacion="Si existe una cuenta con esta dirección, recibirás un enlace para cambiar la contraseña."
      >
        <Text style={s.destino}>{destino}</Text>
        <Text style={s.nota}>
          El enlace caduca en una hora y solo sirve una vez. Si no lo ves, revisa la carpeta de
          spam.
        </Text>
        <BotonEnlace
          texto="Corregir correo"
          onPress={() => {
            reset({ email: destino })
            setDestino("")
          }}
        />
        <SalidaCuenta exito />
      </MarcoCuenta>
    )

  return (
    <MarcoCuenta
      titulo="Recupera el acceso"
      explicacion="Escribe el correo de tu cuenta para recibir un enlace y elegir una contraseña nueva."
    >
      <Controller
        control={control}
        name="email"
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <Campo
            refCampo={ref}
            etiqueta="Correo"
            value={value}
            onChangeText={(valor) => {
              setError("")
              onChange(valor)
            }}
            onBlur={onBlur}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            placeholder="tu@correo.com"
            autoFocus
            editable={!isSubmitting}
            returnKeyType="send"
            onSubmitEditing={enviar}
            error={errors.email ? "Correo no válido" : undefined}
          />
        )}
      />
      {error !== "" && <AvisoDeError mensaje={error} />}
      <BotonPrincipal flecha texto="ENVIARME EL ENLACE" onPress={enviar} ocupado={isSubmitting} />
      <BotonEnlace
        texto="VOLVER"
        deshabilitado={isSubmitting}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/login"))}
      />
    </MarcoCuenta>
  )
}
