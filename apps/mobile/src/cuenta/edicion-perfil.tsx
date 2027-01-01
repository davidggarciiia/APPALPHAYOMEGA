import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useEnvioUnico } from "../lib/envio-unico"
import { Controller, useForm } from "react-hook-form"
import { StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { z } from "zod"
import { CambiosDePerfilSchema, type PerfilPropio } from "@alpha-omega/shared"
import { Aparicion } from "../componentes/aparicion"
import {
  AvisoDeError,
  BotonEnlace,
  BotonPrincipal,
  Campo,
  PantallaDeFormulario,
} from "../componentes/formulario"
import { fechaEspanolaAIso, isoAFechaEspanola } from "../componentes/fecha-nacimiento"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { useSalidaProtegida } from "../componentes/salida-protegida"
import { ErrorDeRed, ErrorDeSesion, ErrorDePermiso, guardarPerfil } from "../lib/api"
import { useSesion } from "../sesion"
import { crearEstilos, radio, useTema } from "../tema"

const campos = [
  { nombre: "nombre", etiqueta: "Nombre", teclado: "default", placeholder: "Tu nombre" },
  { nombre: "apellidos", etiqueta: "Apellidos", teclado: "default", placeholder: "Tus apellidos" },
  {
    nombre: "telefono",
    etiqueta: "Teléfono",
    teclado: "phone-pad",
    placeholder: "+34 600 00 00 00",
  },
  {
    nombre: "fechaNacimiento",
    etiqueta: "Fecha de nacimiento",
    teclado: "numbers-and-punctuation",
    placeholder: "DD/MM/AAAA",
  },
] as const
/** En el formulario la fecha se escribe como DD/MM/AAAA; al guardar se convierte al formato de la API. */
const FormularioPerfilSchema = CambiosDePerfilSchema.omit({ fechaNacimiento: true }).extend({
  fechaNacimiento: z
    .string()
    .refine(
      (texto) => texto.trim() === "" || fechaEspanolaAIso(texto) !== null,
      "Escribe una fecha válida con el formato DD/MM/AAAA",
    ),
})
type FormularioPerfil = z.infer<typeof FormularioPerfilSchema>
const datosEditables = (p: PerfilPropio): FormularioPerfil => ({
  nombre: p.nombre,
  apellidos: p.apellidos ?? "",
  ...(p.rol !== "cliente" && { telefono: p.telefono ?? "" }),
  fechaNacimiento: isoAFechaEspanola(p.fechaNacimiento),
})

type Props = {
  perfil: PerfilPropio
  volver: () => void
  cancelar: () => void
  alGuardar: (datos: PerfilPropio) => void
  sinAcceso: () => void
}

export function EdicionPerfil({
  perfil,
  volver,
  cancelar,
  alGuardar,
  sinAcceso,
}: Props): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { fontScale } = useWindowDimensions()
  const { pedir } = useSesion()
  const visibles = perfil.rol === "cliente" ? campos.filter((c) => c.nombre !== "telefono") : campos
  const [errorGeneral, fijarError] = useState<string | null>(null)
  const {
    control,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormularioPerfil>({
    resolver: zodResolver(FormularioPerfilSchema),
    defaultValues: datosEditables(perfil),
  })
  const { proteger, proteccion } = useSalidaProtegida(isDirty)
  const enviar = handleSubmit(async ({ fechaNacimiento, telefono, ...cambios }) => {
    fijarError(null)
    try {
      const actualizado = await guardarPerfil(pedir, {
        ...cambios,
        apellidos: cambios.apellidos === "" ? null : cambios.apellidos,
        // El teléfono omitido queda intacto, también si ya estaba en la ficha.
        ...(perfil.rol !== "cliente" && { telefono: telefono === "" ? null : telefono }),
        fechaNacimiento: fechaNacimiento.trim() === "" ? null : fechaEspanolaAIso(fechaNacimiento),
      })
      if (actualizado.id !== perfil.id) return sinAcceso()
      alGuardar(actualizado)
    } catch (error) {
      if (error instanceof ErrorDeSesion || error instanceof ErrorDePermiso) return sinAcceso()
      fijarError(
        error instanceof ErrorDeRed
          ? "Revisa tu conexión. Conservamos lo que has escrito para que puedas volver a guardar."
          : "No se han podido guardar los cambios. Tus datos siguen aquí. Vuelve a intentarlo.",
      )
    }
  })
  const guardar = useEnvioUnico(enviar)
  return (
    <PantallaDeFormulario
      sinTarjeta
      pie={
        <View style={s.pie}>
          <View style={[s.acciones, fontScale > 1.3 && s.vertical]}>
            <View style={s.principal}>
              <BotonPrincipal
                sinMargen
                texto="Guardar cambios"
                onPress={guardar}
                ocupado={isSubmitting}
              />
            </View>
            <BotonEnlace texto="Cancelar" deshabilitado={isSubmitting} onPress={cancelar} />
          </View>
        </View>
      }
    >
      <View style={s.cabecera}>
        <Pulsable
          disabled={isSubmitting}
          accessibilityLabel="Volver"
          onPress={() => proteger(volver)}
          style={s.volver}
        >
          <Icono nombre="atras" color={tema.texto} />
        </Pulsable>
        <Text accessibilityRole="header" style={s.titulo}>
          Datos personales
        </Text>
      </View>
      <Aparicion style={s.panel}>
        {visibles.map((campo, i) => {
          const siguiente = visibles[i + 1]?.nombre
          return (
            <Controller
              key={campo.nombre}
              control={control}
              name={campo.nombre}
              render={({ field: { onChange, onBlur, value, ref } }) => (
                <Campo
                  refCampo={ref}
                  etiqueta={campo.etiqueta}
                  value={value ?? ""}
                  editable={!isSubmitting}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType={campo.teclado}
                  placeholder={campo.placeholder}
                  autoCapitalize={i < 2 ? "words" : "none"}
                  returnKeyType={siguiente ? "next" : "done"}
                  submitBehavior={siguiente ? "submit" : "blurAndSubmit"}
                  onSubmitEditing={() => (siguiente ? setFocus(siguiente) : guardar())}
                  error={errors[campo.nombre]?.message}
                />
              )}
            />
          )
        })}
        {errorGeneral && (
          <View style={s.error}>
            <AvisoDeError mensaje={errorGeneral} />
          </View>
        )}
      </Aparicion>
      {proteccion}
    </PantallaDeFormulario>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    cabecera: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
    volver: { alignItems: "center", justifyContent: "center", borderRadius: 22 },
    titulo: { ...tipo.titulo, color: tema.texto, flexShrink: 1 },
    panel: {
      paddingHorizontal: 16,
      paddingTop: 4,
      paddingBottom: 20,
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
    },
    error: { marginTop: 16 },
    pie: { backgroundColor: tema.fondo, borderTopWidth: 1, borderColor: tema.borde },
    acciones: {
      width: "100%",
      maxWidth: 820,
      alignSelf: "center",
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingVertical: 12,
      gap: 16,
    },
    principal: { flexGrow: 1, flexShrink: 1 },
    vertical: { flexDirection: "column", alignItems: "stretch", gap: 4 },
  }),
)
