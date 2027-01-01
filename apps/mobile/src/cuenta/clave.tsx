import { zodResolver } from "@hookform/resolvers/zod"
import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { AppState, StyleSheet, Text, View } from "react-native"
import { z } from "zod"
import {
  ActivacionSchema,
  ContrasenaNuevaSchema,
  RestablecerContrasenaSchema,
  SolicitudRecuperacionSchema,
} from "@alpha-omega/shared"
import { AvisoDeError, BotonPrincipal, Campo } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { activarCuenta, restablecerContrasena, ErrorDelServidor } from "../lib/api"
import { useEnvioUnico } from "../lib/envio-unico"
import { crearEstilos, espacio, useTema } from "../tema"
import { errorDeEnvio } from "./errores"
import { MarcoCuenta, SalidaCuenta } from "./marco"

const FormularioSchema = z
  .object({
    contrasena: ContrasenaNuevaSchema,
    repetida: z.string(),
  })
  .refine((datos) => datos.contrasena === datos.repetida, {
    message: "Las dos contraseñas no coinciden",
    path: ["repetida"],
  })

type Formulario = z.infer<typeof FormularioSchema>
type Proposito = "activar" | "restablecer"
type Enlace = { proposito: Proposito; correo?: string }

function EnlaceNoDisponible({
  proposito,
  correo,
  incompleto = false,
}: Enlace & { incompleto?: boolean }): React.JSX.Element {
  const router = useRouter()
  const activar = proposito === "activar"
  return (
    <MarcoCuenta
      activacion={activar}
      titulo={incompleto ? "Enlace incompleto" : "Enlace no válido"}
      explicacion={
        incompleto
          ? "Abre el enlace completo desde el correo que recibiste."
          : activar
            ? "Este enlace ya no sirve. Pídele otro a tu entrenador."
            : "Este enlace ya no sirve. Pide uno nuevo para cambiar tu contraseña."
      }
    >
      {!activar && (
        <BotonPrincipal
          texto="Pedir otro enlace"
          flecha
          onPress={() => router.replace("/recuperar")}
        />
      )}
      <SalidaCuenta correo={correo} />
    </MarcoCuenta>
  )
}

/** El token solo se entrega al endpoint correspondiente. Un segundo enlace
 * desmonta el formulario previo, incluidas sus claves, errores y envíos pendientes. */
export function EnlaceClave({ proposito }: { proposito: Proposito }): React.JSX.Element {
  const params = useLocalSearchParams<{ token?: string | string[]; email?: string | string[] }>()
  const esquema = proposito === "activar" ? ActivacionSchema : RestablecerContrasenaSchema
  const token = esquema.shape.token.safeParse(params.token)
  const correo =
    proposito === "activar"
      ? SolicitudRecuperacionSchema.shape.email.safeParse(params.email).data
      : undefined
  if (!token.success || /\s/.test(token.data))
    return <EnlaceNoDisponible proposito={proposito} correo={correo} incompleto />
  return <ElegirClave key={token.data} token={token.data} proposito={proposito} correo={correo} />
}

function ElegirClave({ proposito, token, correo }: Enlace & { token: string }): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const activar = proposito === "activar"
  const [mostrar, setMostrar] = useState(false)
  const [error, setError] = useState("")
  const [estado, setEstado] = useState<"formulario" | "invalido" | "hecho">("formulario")
  const {
    control,
    handleSubmit,
    reset,
    setFocus,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Formulario>({
    resolver: zodResolver(FormularioSchema),
    defaultValues: { contrasena: "", repetida: "" },
  })
  const [primera, segunda] = watch(["contrasena", "repetida"])
  const valida = ContrasenaNuevaSchema.safeParse(primera).success
  const coinciden = valida && primera === segunda

  useEffect(() => {
    if (!mostrar) return
    const escucha = AppState.addEventListener("change", (valor) => {
      if (valor !== "active") setMostrar(false)
    })
    return () => escucha.remove()
  }, [mostrar])

  const enviar = useEnvioUnico(
    handleSubmit(async ({ contrasena }) => {
      setError("")
      setMostrar(false)
      try {
        if (activar) await activarCuenta(token, contrasena)
        else await restablecerContrasena(token, contrasena)
        reset()
        setEstado("hecho")
      } catch (causa) {
        if (causa instanceof ErrorDelServidor && causa.codigo === 400) {
          reset()
          setEstado("invalido")
        } else setError(errorDeEnvio(causa))
      }
    }),
  )

  if (estado === "invalido") return <EnlaceNoDisponible proposito={proposito} correo={correo} />
  if (estado === "hecho")
    return (
      <MarcoCuenta
        activacion={activar}
        titulo={activar ? "Cuenta activada" : "Contraseña cambiada"}
        explicacion={
          activar
            ? "Ya puedes entrar con la contraseña que acabas de elegir."
            : "Hemos cerrado las sesiones abiertas. Vuelve a entrar con tu nueva contraseña."
        }
      >
        <SalidaCuenta correo={correo} exito ofrecerApp={activar} />
      </MarcoCuenta>
    )

  return (
    <MarcoCuenta
      activacion={activar}
      titulo={activar ? "Activa tu cuenta" : "Nueva contraseña"}
      explicacion={
        activar
          ? "Elige una contraseña de 10 a 200 caracteres. Puedes usar una frase que recuerdes."
          : "Elige una contraseña de 10 a 200 caracteres. Al cambiarla se cerrarán tus sesiones abiertas."
      }
    >
      <Controller
        control={control}
        name="contrasena"
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <Campo
            refCampo={ref}
            etiqueta="Contraseña"
            placeholder="Mínimo 10 caracteres"
            secureTextEntry={!mostrar}
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isSubmitting}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => setFocus("repetida")}
            value={value}
            onBlur={onBlur}
            onChangeText={(valor) => {
              setError("")
              onChange(valor)
            }}
            error={
              value.length > 200 ? "Usa como máximo 200 caracteres." : errors.contrasena?.message
            }
          />
        )}
      />
      <Controller
        control={control}
        name="repetida"
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <Campo
            refCampo={ref}
            etiqueta="Repítela"
            placeholder="Repite la contraseña"
            secureTextEntry={!mostrar}
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isSubmitting}
            returnKeyType="go"
            onSubmitEditing={enviar}
            value={value}
            onBlur={onBlur}
            onChangeText={(valor) => {
              setError("")
              onChange(valor)
            }}
            error={primera === segunda ? undefined : errors.repetida?.message}
          />
        )}
      />
      <View style={s.controles}>
        <Pulsable
          style={s.ver}
          accessibilityState={{ selected: mostrar }}
          disabled={isSubmitting}
          onPress={() => setMostrar((actual) => !actual)}
        >
          <View style={[s.casilla, mostrar && s.marcada]}>
            {mostrar && <Icono nombre="hecho" color={tema.sobreAcento} tamano={16} />}
          </View>
          <Text style={s.etiqueta}>{mostrar ? "Ocultar contraseñas" : "Mostrar contraseñas"}</Text>
        </Pulsable>
        {coinciden && (
          <Text style={s.ok} accessibilityLiveRegion="polite">
            Las contraseñas coinciden
          </Text>
        )}
      </View>
      {error !== "" && <AvisoDeError mensaje={error} />}
      <BotonPrincipal
        flecha
        texto={activar ? "Activar mi cuenta" : "Cambiar mi contraseña"}
        ocupado={isSubmitting}
        onPress={enviar}
      />
      <SalidaCuenta correo={correo} bloqueada={isSubmitting} />
    </MarcoCuenta>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    controles: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: espacio[12],
      marginTop: espacio[4],
    },
    ver: { flexDirection: "row", alignItems: "center", gap: espacio[8], flexShrink: 1 },
    casilla: {
      borderRadius: 5,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      height: 20,
      width: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    marcada: { backgroundColor: tema.boton, borderColor: tema.boton },
    etiqueta: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.texto, flexShrink: 1 },
    ok: { ...tipo.secundario, color: tema.exito },
  }),
)
