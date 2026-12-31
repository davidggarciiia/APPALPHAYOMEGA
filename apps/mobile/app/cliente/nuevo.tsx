import { zodResolver } from "@hookform/resolvers/zod"
import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { StyleSheet, Text, View } from "react-native"
import { CrearUsuarioSchema, type CrearUsuario } from "@alpha-omega/shared"

import {
  AvisoDeError,
  BotonEnlace,
  BotonPrincipal,
  Campo,
  PantallaDeFormulario,
} from "../../src/componentes/formulario"
import { ErrorDelServidor, crearUsuario } from "../../src/lib/api"
import { altaCreada, datosDeAlta } from "../../src/leads/alta-desde-lead"
import { faltaDe } from "../../src/lib/errores"
import { useSesion } from "../../src/sesion"
import { crearEstilos, espacio } from "../../src/tema"
import type { PeticionAutenticada } from "../../src/lib/peticion-autenticada"

/**
 * Que perfil se esta creando.
 *
 * Por defecto un cliente, que es el alta de todos los dias. El nutricionista
 * llega aqui desde la pantalla de reparto, y solo cuando todavia no existe:
 * crearlo es el paso previo a poder asignarle a nadie.
 *
 * No hay selector libre de rol. Un desplegable con "entrenador" dentro seria una
 * via comoda para crear un segundo administrador sin querer.
 */
const PERFILES = {
  cliente: {
    titulo: "Nuevo cliente",
    explicacion:
      "Le enviaremos un enlace de activación y abriremos su valoración inicial. Empezarás por las seis fotos.",
  },
  nutricionista: {
    titulo: "Nuevo nutricionista",
    explicacion: "Podrá ver y editar las dietas de los clientes que le asignes.",
  },
}

/**
 * El alta, con la persona delante en el gimnasio.
 *
 * Tres campos y nada mas. El perfil nace pendiente y sin contrasena, asi que el
 * entrenador puede seguir trabajando sin esperar a que nadie abra su correo.
 */
export default function NuevoCliente(): React.JSX.Element {
  const { estado, pedir } = useSesion()
  const parametros = useLocalSearchParams<{ rol?: string | string[]; lead?: string }>()
  const pedido = Array.isArray(parametros.rol) ? parametros.rol[0] : parametros.rol
  const rol = pedido === "nutricionista" ? "nutricionista" : "cliente"
  if (estado.fase !== "dentro" || estado.usuario.rol !== "entrenador") {
    return (
      <PantallaDeFormulario sinTarjeta>
        <AvisoDeError mensaje="No tienes permiso para dar de alta a otras personas." />
      </PantallaDeFormulario>
    )
  }
  return <Alta key={rol} rol={rol} pedir={pedir} lead={parametros.lead} />
}

const DUPLICADO = "Ya existe una cuenta con ese correo."

function Alta({
  rol,
  pedir,
  lead,
}: {
  rol: keyof typeof PERFILES
  pedir: PeticionAutenticada
  /** Viene de los leads: su nombre ya se conoce y solo falta el correo. */
  lead?: string
}): React.JSX.Element {
  const estilos = useEstilos()
  const router = useRouter()
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const vigente = useRef(true)
  const enviando = useRef(false)
  useEffect(() => {
    vigente.current = true
    return () => {
      vigente.current = false
    }
  }, [])
  const perfil = PERFILES[rol]
  const [conocido] = useState(() => (rol === "cliente" ? datosDeAlta(lead) : null))

  const {
    control,
    setFocus,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CrearUsuario>({
    resolver: zodResolver(CrearUsuarioSchema),
    defaultValues: { nombre: "", apellidos: "", ...conocido, email: "", rol },
  })

  const enviar = handleSubmit(async (datos) => {
    if (!vigente.current || enviando.current) return
    enviando.current = true

    setErrorGeneral(null)

    try {
      const creado = await crearUsuario(pedir, { ...datos, rol })

      altaCreada(lead)
      if (!vigente.current) return
      if (rol === "cliente") {
        router.replace({
          pathname: "/entrenador/cliente/[id]/valoraciones",
          params: {
            id: creado.id,
            valoracionInicial: "1",
            correoFallido: creado.correoEnviado ? "0" : "1",
          },
        })
        return
      }

      router.replace({
        pathname: "/cliente/[id]",
        params: { id: creado.id, correoFallido: creado.correoEnviado ? "0" : "1" },
      })
    } catch (error) {
      if (!vigente.current) return
      if (error instanceof ErrorDelServidor && error.codigo === 409) {
        setErrorGeneral(DUPLICADO)
        return
      }

      setErrorGeneral(faltaDe(error, "No hemos podido crear la cuenta.").texto)
    } finally {
      enviando.current = false
    }
  })

  // La hoja de la que se llega tarda en irse y, en web, devuelve el foco a su botón.
  const faltaCorreo = !!conocido
  useEffect(() => {
    if (!faltaCorreo) return
    const espera = setTimeout(() => setFocus("email"), 300)
    return () => clearTimeout(espera)
  }, [faltaCorreo, setFocus])

  return (
    <PantallaDeFormulario sinTarjeta>
      <View style={estilos.cuerpo}>
        <Text style={estilos.titulo} accessibilityRole="header" aria-level={2}>
          {perfil.titulo}
        </Text>
        <Text style={estilos.detalle}>{perfil.explicacion}</Text>

        <Controller
          control={control}
          name="nombre"
          render={({ field: { onChange, onBlur, value, ref } }) => (
            <Campo
              etiqueta="Nombre"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              autoComplete="off"
              editable={!isSubmitting}
              refCampo={ref}
              autoCapitalize="words"
              placeholder="Ej. Lara"
              maxLength={80}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus("apellidos")}
              autoFocus={!conocido}
              error={errors.nombre !== undefined ? "Escribe su nombre" : undefined}
            />
          )}
        />

        <Controller
          control={control}
          name="apellidos"
          render={({ field: { onChange, onBlur, value, ref } }) => (
            <Campo
              etiqueta="Apellidos"
              value={value ?? ""}
              onChangeText={onChange}
              onBlur={onBlur}
              autoComplete="off"
              editable={!isSubmitting}
              refCampo={ref}
              autoCapitalize="words"
              placeholder="Opcional"
              maxLength={120}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus("email")}
              error={errors.apellidos ? "Usa hasta 120 caracteres" : undefined}
            />
          )}
        />

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value, ref } }) => (
            <Campo
              etiqueta="Correo"
              value={value}
              onChangeText={(texto) => {
                setErrorGeneral(null)
                onChange(texto)
              }}
              onBlur={onBlur}
              autoComplete="off"
              editable={!isSubmitting}
              refCampo={ref}
              keyboardType="email-address"
              returnKeyType="done"
              onSubmitEditing={() => {
                if (!isSubmitting) void enviar()
              }}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="nombre@correo.com"
              error={errors.email !== undefined ? "Revisa el correo" : undefined}
            />
          )}
        />

        <Text style={estilos.detalle}>
          Puedes corregir el correo en su ficha hasta que active la cuenta.
        </Text>

        {errorGeneral !== null && <AvisoDeError mensaje={errorGeneral} />}

        {rol === "cliente" && errorGeneral === DUPLICADO && (
          <BotonEnlace texto="Buscar en clientes" onPress={() => router.dismissTo("/cartera")} />
        )}
        <BotonPrincipal
          flecha
          texto="Dar de alta"
          onPress={() => void enviar()}
          ocupado={isSubmitting}
        />

        <BotonEnlace texto="Cancelar" deshabilitado={isSubmitting} onPress={() => router.back()} />
      </View>
    </PantallaDeFormulario>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    cuerpo: { width: "100%", maxWidth: 540, alignSelf: "center", paddingVertical: espacio[12] },
    titulo: { ...tipo.seccion, fontSize: 26, lineHeight: 32, color: tema.texto },
    detalle: { ...tipo.secundario, color: tema.textoTenue, marginTop: espacio[8] },
  }),
)
