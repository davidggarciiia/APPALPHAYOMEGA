import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useRef, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { Clipboard, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native"
import { z } from "zod"
import {
  CambiosDeUsuarioSchema,
  CorreoDeUsuarioSchema,
  type EstadoConsentimiento,
  type FichaDeUsuario,
} from "@alpha-omega/shared"

import {
  AvisoDeError,
  BotonDestructivo,
  BotonPrincipal,
  BotonSecundario,
  Campo,
  vibrar,
} from "../componentes/formulario"
import { Dialogo } from "../componentes/dialogo"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Hoja } from "../componentes/hoja"
import {
  ErrorDelServidor,
  corregirCorreo,
  desactivarUsuario,
  guardarUsuario,
  leerUsuario,
  reactivarUsuario,
  prepararWhatsApp,
  reenviarActivacion,
} from "../lib/api"
import { faltaDe, type Falta } from "../lib/errores"
import { useSesion } from "../sesion"
import { alto, espacio, radio, crearEstilos } from "../tema"
import { textoConsentimiento } from "./consentimiento"

function fechaIso(texto: string): string | null {
  if (texto === "") return null
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto)
  return partes ? `${partes[3]}-${partes[2]}-${partes[1]}` : texto
}

const FormularioSchema = z
  .object({
    nombre: z.string(),
    apellidos: z.string(),
    email: z.string(),
    telefono: z.string(),
    nacimiento: z.string(),
    sexo: z.enum(["hombre", "mujer"]).nullable(),
  })
  .superRefine((valores, contexto) => {
    const cambios = CambiosDeUsuarioSchema.safeParse({
      nombre: valores.nombre,
      apellidos: valores.apellidos,
      telefono: valores.telefono,
      fechaNacimiento: fechaIso(valores.nacimiento),
      sexo: valores.sexo,
    })
    if (!cambios.success)
      for (const problema of cambios.error.issues)
        contexto.addIssue({
          code: "custom",
          path: [problema.path[0] === "fechaNacimiento" ? "nacimiento" : problema.path[0]!],
          message:
            problema.path[0] === "fechaNacimiento"
              ? "Escribe una fecha válida: dd/mm/aaaa"
              : problema.path[0] === "nombre"
                ? "Escribe su nombre (hasta 80 caracteres)"
                : problema.path[0] === "apellidos"
                  ? "Usa 120 caracteres o menos"
                  : problema.path[0] === "telefono" && problema.code === "too_big"
                    ? "Usa 30 caracteres o menos"
                    : problema.message,
        })
    if (!CorreoDeUsuarioSchema.safeParse({ email: valores.email }).success)
      contexto.addIssue({ code: "custom", path: ["email"], message: "Escribe un correo válido" })
  })
type Formulario = z.infer<typeof FormularioSchema>
type Confirmacion = "whatsapp" | "enviar" | "salir" | "correo" | "baja" | "reactivar" | null
type Propiedades = {
  clienteId: string
  visible?: boolean
  alCerrar: () => void
  alActualizar?: (ficha: FichaDeUsuario) => void
  correoFallido?: boolean
  consentimiento?: EstadoConsentimiento | null
  fichaInicial?: FichaDeUsuario
}

export function DatosDelCliente(props: Propiedades): React.JSX.Element | null {
  const sesion = useSesion()
  const { estado } = sesion
  if (props.visible === false || estado.fase !== "dentro" || estado.usuario.rol !== "entrenador")
    return null

  // La invitación y sus diálogos pertenecen a una única apertura de esta ficha.
  // Una respuesta tardía queda en el editor desmontado, incluso si se vuelve al mismo cliente.
  return (
    <EditorCliente key={`${estado.usuario.id}:${props.clienteId}`} {...props} sesion={sesion} />
  )
}

function EditorCliente({
  clienteId,
  alCerrar,
  alActualizar,
  correoFallido,
  consentimiento = null,
  fichaInicial,
  sesion,
}: Propiedades & { sesion: ReturnType<typeof useSesion> }): React.JSX.Element {
  const s = useEstilos()
  const { pedir, salir } = sesion
  const [ficha, fijarFicha] = useState<FichaDeUsuario | null>(null)
  const [cargando, fijarCargando] = useState(true)
  const [falta, fijarFalta] = useState<Falta | null>(null)
  const [aviso, fijarAviso] = useState<string | null>(null)
  const [mensajeAcceso, fijarMensajeAcceso] = useState<{ texto: string; error?: boolean } | null>(
    correoFallido ? { texto: "No se pudo enviar el correo de activación.", error: true } : null,
  )
  const [invitacion, fijarInvitacion] = useState<{
    enlace: string
    copiadaOAbierta: boolean
  } | null>(null)
  const [ocupado, fijarOcupado] = useState(false)
  const enCurso = useRef(false)
  const actualizar = useRef(alActualizar)
  useEffect(() => {
    actualizar.current = alActualizar
    return () => {
      // Un envío anterior no debe actualizar la pantalla del cliente siguiente.
      actualizar.current = undefined
    }
  }, [alActualizar])
  const [confirmacion, fijarConfirmacion] = useState<Confirmacion>(null)
  const [intento, fijarIntento] = useState(0)
  const {
    control,
    reset,
    handleSubmit,
    getValues,
    formState: { errors, isDirty, isValid, dirtyFields },
  } = useForm<Formulario>({
    mode: "onChange",
    resolver: zodResolver(FormularioSchema),
    defaultValues: {
      nombre: "",
      apellidos: "",
      email: "",
      telefono: "",
      nacimiento: "",
      sexo: null,
    },
  })

  function asentar(nueva: FichaDeUsuario): void {
    fijarFicha(nueva)
    reset({
      nombre: nueva.nombre,
      apellidos: nueva.apellidos ?? "",
      email: nueva.email,
      telefono: nueva.telefono ?? "",
      nacimiento: nueva.fechaNacimiento?.split("-").reverse().join("/") ?? "",
      sexo: nueva.sexo ?? null,
    })
  }

  useEffect(() => {
    let vigente = true
    fijarCargando(true)
    fijarFalta(null)
    const lectura =
      fichaInicial?.id === clienteId ? Promise.resolve(fichaInicial) : leerUsuario(pedir, clienteId)
    void lectura
      .then((nueva) => {
        if (nueva.id !== clienteId) throw new Error("La ficha no corresponde a este cliente")
        if (vigente) asentar(nueva)
      })
      .catch((error: unknown) => {
        if (vigente)
          fijarFalta(
            error instanceof ErrorDelServidor && error.codigo === 404
              ? { texto: "Esta cuenta ya no existe.", reintentable: false, sesionCaducada: false }
              : faltaDe(error, "No hemos podido cargar la ficha."),
          )
      })
      .finally(() => {
        if (vigente) fijarCargando(false)
      })
    return () => {
      vigente = false
    }
    // Renovar el token o refrescar la ficha no debe pisar una edición abierta.
  }, [pedir, clienteId, intento])

  function salirDeFicha(): void {
    fijarInvitacion(null)
    fijarMensajeAcceso(null)
    fijarConfirmacion(null)
    alCerrar()
  }

  function cerrar(): void {
    if (enCurso.current) return
    if (isDirty || invitacion?.copiadaOAbierta === false) fijarConfirmacion("salir")
    else salirDeFicha()
  }

  async function ejecutar(accion: () => Promise<void>, errorAcceso?: string): Promise<void> {
    if (enCurso.current) return
    enCurso.current = true
    fijarOcupado(true)
    fijarFalta(null)
    fijarAviso(null)
    if (errorAcceso) fijarMensajeAcceso(null)
    try {
      await accion()
    } catch (error) {
      if (errorAcceso) {
        const fallo = faltaDe(error, errorAcceso)
        if (error instanceof ErrorDelServidor && [400, 404, 409].includes(error.codigo)) {
          fijarInvitacion(null)
          fijarMensajeAcceso({
            texto: "Vuelve a abrir la ficha y comprueba el correo y el estado de la cuenta.",
            error: true,
          })
        } else if (fallo.sesionCaducada) fijarFalta(fallo)
        else fijarMensajeAcceso({ texto: fallo.texto, error: true })
        return
      }
      fijarFalta(
        error instanceof ErrorDelServidor && error.codigo === 409
          ? {
              texto: "Ya existe una cuenta con ese correo.",
              reintentable: false,
              sesionCaducada: false,
            }
          : faltaDe(error, "No hemos podido guardar los cambios."),
      )
    } finally {
      enCurso.current = false
      fijarOcupado(false)
      fijarConfirmacion(null)
    }
  }

  async function guardar(valores: Formulario): Promise<void> {
    if (!ficha) return
    await ejecutar(async () => {
      let nueva = ficha
      const email = CorreoDeUsuarioSchema.parse({ email: valores.email }).email
      if (email !== ficha.email) {
        nueva = await corregirCorreo(pedir, clienteId, email)
        fijarInvitacion(null)
        fijarMensajeAcceso(null)
        fijarFicha(nueva)
        actualizar.current?.(nueva)
      }
      nueva = await guardarUsuario(
        pedir,
        clienteId,
        CambiosDeUsuarioSchema.parse({
          nombre: valores.nombre,
          apellidos: valores.apellidos === "" ? null : valores.apellidos,
          ...(ficha.telefono &&
            dirtyFields.telefono && {
              telefono: valores.telefono === "" ? null : valores.telefono,
            }),
          fechaNacimiento: fechaIso(valores.nacimiento),
          sexo: valores.sexo,
        }),
      )
      if (nueva.email !== ficha.email || nueva.estado !== "pendiente") fijarInvitacion(null)
      asentar(nueva)
      actualizar.current?.(nueva)
      fijarAviso("Guardado")
    })
  }

  const enviar = handleSubmit((valores) => {
    if (ficha && CorreoDeUsuarioSchema.parse({ email: valores.email }).email !== ficha.email)
      fijarConfirmacion("correo")
    else return guardar(valores)
  })

  async function cambiarAcceso(): Promise<void> {
    const baja = confirmacion === "baja"
    await ejecutar(async () => {
      const nueva = await (baja ? desactivarUsuario : reactivarUsuario)(pedir, clienteId)
      fijarFicha(nueva)
      actualizar.current?.(nueva)
      fijarAviso(baja ? "Dado de baja" : "Reactivado")
      if (baja) vibrar("aviso")
    })
  }

  function crearEnlace(): void {
    if (!ficha || isDirty) return
    void ejecutar(async () => {
      const { enlace } = await prepararWhatsApp(pedir, clienteId, ficha.email)
      fijarInvitacion({ enlace, copiadaOAbierta: false })
    }, "No se pudo crear el enlace. Comprueba la ficha e inténtalo de nuevo.")
  }

  function compartirEnlace(canal: "copiar" | "whatsapp"): void {
    if (!ficha || !invitacion || isDirty) return
    const { enlace } = invitacion
    void ejecutar(
      async () => {
        if (canal === "copiar") {
          if (Platform.OS === "web") await navigator.clipboard.writeText(enlace)
          else Clipboard.setString(enlace)
          fijarMensajeAcceso({ texto: "Enlace copiado. Pégalo solo en su chat privado." })
        } else {
          const mensaje = `Hola, ${ficha.nombre}. Activa tu cuenta de Alpha & Omega Training y elige tu contraseña.\n\n${enlace}\n\nEste enlace es personal. Caduca en 7 días y solo sirve una vez. No lo compartas.`
          const destino = Platform.OS === "web" ? "https://wa.me/?text=" : "whatsapp://send?text="
          await Linking.openURL(destino + encodeURIComponent(mensaje))
        }
        fijarInvitacion({ enlace, copiadaOAbierta: true })
      },
      canal === "copiar"
        ? "No se pudo copiar. Revisa el permiso del portapapeles o abre WhatsApp."
        : "No se pudo abrir WhatsApp. Copia el enlace y pégalo en su chat privado.",
    )
  }

  function enviarPorCorreo(): void {
    if (!ficha || dirtyFields.email) return
    void ejecutar(async () => {
      const { usuario, correoEnviado } = await reenviarActivacion(pedir, clienteId, ficha.email)
      if (correoEnviado || usuario.email !== ficha.email || usuario.estado !== "pendiente")
        fijarInvitacion(null)
      fijarFicha(usuario)
      actualizar.current?.(usuario)
      fijarMensajeAcceso(
        correoEnviado
          ? { texto: "Enlace enviado. El anterior ya no vale." }
          : {
              texto:
                "No se pudo confirmar el envío por correo. Este intento no ha sustituido el enlace anterior.",
              error: true,
            },
      )
    }, "No se pudo comprobar el envío. Revisa la ficha antes de volver a intentarlo.")
  }

  function campo(
    nombre: "nombre" | "apellidos" | "email" | "telefono" | "nacimiento",
    etiqueta: string,
  ): React.JSX.Element {
    return (
      <Controller
        control={control}
        name={nombre}
        render={({ field: { value, onChange, onBlur } }) => (
          <Campo
            etiqueta={etiqueta}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors[nombre]?.message}
            editable={!ocupado && (nombre !== "email" || ficha?.estado === "pendiente")}
            keyboardType={
              nombre === "email"
                ? "email-address"
                : nombre === "telefono"
                  ? "phone-pad"
                  : nombre === "nacimiento"
                    ? "numbers-and-punctuation"
                    : "default"
            }
            autoCapitalize={nombre === "email" ? "none" : "words"}
            autoCorrect={nombre !== "email"}
            placeholder={nombre === "nacimiento" ? "dd/mm/aaaa" : etiqueta}
          />
        )}
      />
    )
  }

  const titular = [ficha?.nombre, ficha?.apellidos].filter(Boolean).join(" ")
  const dialogos = {
    whatsapp: {
      titulo: "¿Crear enlace de activación?",
      texto: `Confirma que es para ${titular} (${ficha?.email}). Quien lo abra podrá elegir su contraseña. El enlace anterior dejará de funcionar. No se enviará ningún mensaje.`,
      confirmar: "Crear enlace",
    },
    enviar: {
      titulo: "¿Enviar el enlace por correo?",
      texto: `Se enviará a ${titular} (${ficha?.email}). Si se confirma el envío, el enlace anterior dejará de funcionar.`,
      confirmar: "Confirmar envío",
    },
    salir: {
      titulo: isDirty ? "¿Salir sin guardar?" : "¿Cerrar sin copiar el enlace?",
      texto: [
        isDirty && "Se perderán los cambios de esta ficha.",
        invitacion?.copiadaOAbierta === false &&
          "Si cierras la ficha, tendrás que crear otro enlace para compartirlo.",
      ]
        .filter(Boolean)
        .join(" "),
      confirmar: isDirty ? "Salir sin guardar" : "Cerrar sin copiar",
    },
    correo: {
      titulo: "¿Cambiar correo?",
      texto: `Usará ${getValues("email")}. El enlace anterior dejará de funcionar.`,
      confirmar: "Confirmar correo",
    },
    baja: {
      titulo: "¿Dar de baja?",
      texto: "No podrá entrar. Conservarás todo su historial.",
      confirmar: "Confirmar baja",
    },
    reactivar: {
      titulo: "¿Reactivar?",
      texto: ficha?.tieneContrasena
        ? "Volverá a estar activo y podrá entrar con su contraseña."
        : "Volverá a estar pendiente de activar. Tendrás que reenviarle el enlace.",
      confirmar: "Confirmar reactivación",
    },
  }

  return (
    <>
      <Hoja visible alCerrar={cerrar} titulo="Datos del cliente">
        {cargando ? (
          <View
            accessibilityLabel="Cargando datos del cliente"
            accessibilityState={{ busy: true }}
            style={s.carga}
          >
            <GrupoEsqueletos>
              {[0, 1, 2, 3].map((n) => (
                <Esqueleto key={n} alto={alto.campo} />
              ))}
            </GrupoEsqueletos>
          </View>
        ) : ficha ? (
          <View style={s.contenido}>
            <View style={s.columnas}>
              <View style={s.columna}>{campo("nombre", "Nombre")}</View>
              <View style={s.columna}>{campo("apellidos", "Apellidos")}</View>
            </View>
            {campo("email", "Correo")}
            {ficha.estado !== "pendiente" && (
              <Text style={s.detalle}>
                El correo solo se puede cambiar mientras está pendiente de activar.
              </Text>
            )}
            {ficha.estado === "pendiente" && !ficha.tieneContrasena && (
              <View style={s.acceso}>
                <Text accessibilityRole="header" style={s.tituloAcceso}>
                  Acceso pendiente
                </Text>
                {ficha.rol === "cliente" && (
                  <Text style={s.detalle}>
                    {isDirty
                      ? "Guarda los cambios antes de compartir el enlace."
                      : invitacion
                        ? `Enlace listo para ${titular}. Caduca en 7 días y solo sirve una vez. En WhatsApp, elige su chat privado y pulsa Enviar.`
                        : "Puedes crear un enlace para copiarlo o abrir WhatsApp y elegir su chat privado."}
                  </Text>
                )}
                {mensajeAcceso?.error ? (
                  <AvisoDeError mensaje={mensajeAcceso.texto} />
                ) : mensajeAcceso ? (
                  <Text style={s.confirmado} accessibilityLiveRegion="polite">
                    {mensajeAcceso.texto}
                  </Text>
                ) : null}
                {ficha.rol === "cliente" &&
                  (invitacion ? (
                    <>
                      <BotonSecundario
                        texto="Copiar enlace"
                        deshabilitado={ocupado || isDirty}
                        onPress={() => compartirEnlace("copiar")}
                      />
                      <BotonSecundario
                        texto="Abrir WhatsApp"
                        deshabilitado={ocupado || isDirty}
                        onPress={() => compartirEnlace("whatsapp")}
                      />
                    </>
                  ) : (
                    <BotonSecundario
                      texto="Activar por WhatsApp"
                      deshabilitado={ocupado || isDirty}
                      onPress={() => fijarConfirmacion("whatsapp")}
                    />
                  ))}
                <BotonSecundario
                  texto="Enviar por correo"
                  deshabilitado={ocupado || !!dirtyFields.email}
                  onPress={() => fijarConfirmacion("enviar")}
                />
              </View>
            )}
            {ficha.telefono ? campo("telefono", "Teléfono") : null}
            {campo("nacimiento", "Nacimiento")}
            <Text style={s.etiqueta}>Sexo</Text>
            <Controller
              control={control}
              name="sexo"
              render={({ field: { value, onChange } }) => (
                <View style={s.columnas} accessibilityRole="radiogroup" accessibilityLabel="Sexo">
                  {(["hombre", "mujer"] as const).map((sexo) => (
                    <Pressable
                      key={sexo}
                      accessibilityRole="radio"
                      aria-checked={value === sexo}
                      accessibilityLabel={sexo === "hombre" ? "Hombre" : "Mujer"}
                      accessibilityState={{ checked: value === sexo, disabled: ocupado }}
                      disabled={ocupado}
                      onPress={() => onChange(value === sexo ? null : sexo)}
                      style={[s.opcion, value === sexo && s.elegida]}
                    >
                      <Text style={[s.textoOpcion, value === sexo && s.textoElegido]}>
                        {sexo === "hombre" ? "Hombre" : "Mujer"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            />
            <View style={s.consentimiento}>
              <View style={s.columna}>
                <Text style={s.etiqueta}>Consentimiento de salud</Text>
                <Text style={s.detalle}>{textoConsentimiento(consentimiento)}</Text>
              </View>
              {consentimiento?.vigente && <Text style={s.vigente}>Vigente</Text>}
            </View>
            {falta && <AvisoDeError mensaje={falta.texto} />}
            {aviso && (
              <Text style={s.confirmado} accessibilityLiveRegion="polite">
                {aviso}
              </Text>
            )}
            {falta?.sesionCaducada && (
              <BotonSecundario texto="Volver a entrar" onPress={() => void salir()} />
            )}
            <BotonPrincipal
              texto="Guardar cambios"
              onPress={() => void enviar()}
              ocupado={ocupado}
              deshabilitado={!isDirty || !isValid || ocupado}
            />
            {ficha.estado === "activo" && (
              <BotonDestructivo
                texto="Dar de baja"
                deshabilitado={ocupado}
                onPress={() => fijarConfirmacion("baja")}
              />
            )}
            {ficha.estado === "desactivado" && (
              <BotonSecundario
                texto="Reactivar"
                deshabilitado={ocupado}
                onPress={() => fijarConfirmacion("reactivar")}
              />
            )}
          </View>
        ) : (
          <View style={s.carga}>
            {falta && <AvisoDeError mensaje={falta.texto} />}
            {falta?.reintentable && (
              <BotonSecundario texto="Reintentar" onPress={() => fijarIntento((n) => n + 1)} />
            )}
            {falta?.sesionCaducada && (
              <BotonSecundario texto="Volver a entrar" onPress={() => void salir()} />
            )}
          </View>
        )}
      </Hoja>
      <Dialogo
        visible={confirmacion !== null}
        {...dialogos[confirmacion ?? "salir"]}
        cancelar={
          confirmacion === "salir" ? (isDirty ? "Seguir editando" : "Volver al enlace") : "Cancelar"
        }
        peligro={confirmacion === "salir" || confirmacion === "baja"}
        ocupado={ocupado}
        alCancelar={() => fijarConfirmacion(null)}
        alConfirmar={() => {
          if (confirmacion === "whatsapp") crearEnlace()
          else if (confirmacion === "enviar") enviarPorCorreo()
          else if (confirmacion === "salir") salirDeFicha()
          else if (confirmacion === "correo") void handleSubmit(guardar)()
          else if (confirmacion === "baja" || confirmacion === "reactivar") void cambiarAcceso()
        }}
      />
    </>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    contenido: { paddingBottom: espacio[4] },
    acceso: {
      marginTop: espacio[16],
      padding: espacio[16],
      borderRadius: radio.tarjeta,
      backgroundColor: tema.acentoSuave,
    },
    tituloAcceso: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto },
    carga: { gap: espacio[16], paddingVertical: espacio[16] },
    columnas: { flexDirection: "row", gap: espacio[12] },
    columna: { flex: 1, minWidth: 0 },
    etiqueta: {
      ...tipo.cuerpo,
      fontFamily: tema.fuenteSemi,
      color: tema.texto,
      marginTop: espacio[16],
      marginBottom: espacio[8],
    },
    detalle: { ...tipo.secundario, color: tema.textoTenue, marginTop: espacio[8] },
    opcion: {
      flex: 1,
      height: alto.campo,
      borderRadius: radio.campo,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      justifyContent: "center",
      alignItems: "center",
    },
    elegida: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    textoOpcion: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto },
    textoElegido: { color: tema.acento },
    consentimiento: {
      flexDirection: "row",
      gap: espacio[12],
      alignItems: "center",
      marginVertical: espacio[8],
    },
    vigente: {
      ...tipo.secundario,
      color: tema.exito,
      backgroundColor: tema.exitoSuave,
      borderRadius: radio.celda,
      padding: espacio[8],
    },
    confirmado: { ...tipo.cuerpo, color: tema.textoSecundario, marginTop: espacio[16] },
  }),
)
