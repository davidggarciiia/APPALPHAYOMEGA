import type { PerfilPropio, Rol } from "@alpha-omega/shared"
import Constants from "expo-constants"
import { useFocusEffect, useRouter, type Href } from "expo-router"
import { Fragment, useCallback, useState } from "react"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"

import { useAbrirDetalle } from "../src/componentes/abrir-detalle"
import { ConfirmarSeleccion } from "../src/componentes/confirmar-seleccion"
import {
  AvisoDeError,
  BotonEnlace,
  BotonSecundario,
  PantallaDeFormulario,
} from "../src/componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../src/componentes/esqueleto"
import { Icono } from "../src/componentes/iconos"
import { Preferencias } from "../src/componentes/preferencias"
import { Pulsable } from "../src/componentes/pulsable"
import { TarjetaConsentimiento } from "../src/consentimiento"
import { CambiarContrasena } from "../src/cuenta/cambiar-contrasena"
import { EdicionPerfil } from "../src/cuenta/edicion-perfil"
import { ErrorDePermiso, ErrorDeSesion, leerPerfil } from "../src/lib/api"
import { inicialesDe } from "../src/lib/iniciales"
import { abrirInstalacion } from "../src/lib/instalar-app"
import { useSesion } from "../src/sesion"
import { alto, espacio, radio, crearEstilos, useTema } from "../src/tema"

const VERSION = Constants.expoConfig?.version ?? null

type Acceso = { ruta: Href; titulo: string; detalle: string }
const CONECTA_IA: Acceso = {
  ruta: "/conecta-ia",
  titulo: "Conecta tu IA",
  detalle: "Tu asistente, trabajando en tu cuenta",
}
const ACCESOS: Record<Rol, readonly Acceso[]> = {
  cliente: [{ ruta: "/reservas", titulo: "Mis citas", detalle: "Citas, bonos y movimientos" }],
  entrenador: [
    { ruta: "/reservas", titulo: "Agenda", detalle: "Disponibilidad y citas presenciales" },
    {
      ruta: "/nutricionista",
      titulo: "Nutricionista",
      detalle: "Reparto de clientes y alta de su perfil",
    },
    CONECTA_IA,
  ],
  nutricionista: [CONECTA_IA],
  empleado: [],
}

export default function Perfil(): React.JSX.Element {
  const { estado } = useSesion()
  const cuenta = estado.fase === "dentro" ? estado.usuario.id : null
  return <PerfilDeCuenta key={cuenta} cuenta={cuenta} />
}

function PerfilDeCuenta({ cuenta }: { cuenta: string | null }): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const compacto = width < 360 || fontScale > 1.3
  const { salir, pedir, actualizarNombre } = useSesion()
  const router = useRouter()
  const abrir = useAbrirDetalle()
  const [perfil, setPerfil] = useState<PerfilPropio | null>(null)
  const [fallo, fijarFallo] = useState<"red" | "acceso" | null>(null)
  const [intento, setIntento] = useState(0)
  const [editando, setEditando] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const sinAcceso = useCallback(() => {
    setPerfil(null)
    setEditando(false)
    setGuardado(false)
    fijarFallo("acceso")
  }, [])

  useFocusEffect(
    useCallback(() => {
      if (cuenta === null) return
      const lectura = new AbortController()
      fijarFallo(null)
      void leerPerfil(pedir, lectura.signal)
        .then((datos) => {
          if (lectura.signal.aborted) return
          if (datos.id !== cuenta) return sinAcceso()
          setPerfil(datos)
        })
        .catch((error: unknown) => {
          if (lectura.signal.aborted) return
          if (error instanceof ErrorDeSesion || error instanceof ErrorDePermiso) return sinAcceso()
          fijarFallo("red")
        })
      return () => lectura.abort()
    }, [cuenta, pedir, intento, sinAcceso]),
  )
  const regresar = () => (router.canGoBack() ? router.back() : router.replace("/"))
  const volver = (
    <Pulsable accessibilityLabel="Volver" onPress={regresar} style={s.volver}>
      <Icono nombre="atras" color={tema.texto} />
    </Pulsable>
  )

  if (fallo !== null || !perfil)
    return (
      <PantallaDeFormulario sinTarjeta>
        <View style={s.contenido}>
          {volver}
          {fallo !== null ? (
            <>
              <AvisoDeError
                mensaje={
                  fallo === "acceso"
                    ? "No tienes acceso a este perfil."
                    : "No hemos podido cargar tu perfil. Comprueba tu conexión."
                }
              />
              {fallo === "red" && (
                <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
              )}
            </>
          ) : (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Cargando tu perfil"
              accessibilityState={{ busy: true }}
            >
              <GrupoEsqueletos>
                <View style={s.contenido}>
                  <Esqueleto alto={72} radio={radio.tarjeta} />
                  <Esqueleto alto={214} radio={radio.tarjeta} />
                  <Esqueleto alto={112} radio={radio.tarjeta} />
                </View>
              </GrupoEsqueletos>
            </View>
          )}
        </View>
      </PantallaDeFormulario>
    )
  if (editando)
    return (
      <EdicionPerfil
        perfil={perfil}
        cancelar={() => setEditando(false)}
        volver={regresar}
        sinAcceso={sinAcceso}
        alGuardar={(datos) => {
          actualizarNombre({ id: datos.id, nombre: datos.nombre, apellidos: datos.apellidos })
          setPerfil(datos)
          setEditando(false)
          setGuardado(true)
        }}
      />
    )
  const nombreCompleto = [perfil.nombre, perfil.apellidos].filter(Boolean).join(" ")
  const iniciales = inicialesDe(perfil)
  const nacimiento = perfil.fechaNacimiento
    ? new Intl.DateTimeFormat("es-ES", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${perfil.fechaNacimiento}T00:00:00Z`))
    : "Sin completar"
  const accesos = ACCESOS[perfil.rol]
  const instalar = abrirInstalacion()
  return (
    <PantallaDeFormulario sinTarjeta>
      <View style={s.contenido}>
        {volver}
        <View style={s.identidad}>
          {fontScale <= 1.4 && (
            <View aria-hidden style={[s.avatar, compacto && s.avatarPequeno]}>
              <Text style={s.iniciales}>{iniciales}</Text>
            </View>
          )}
          <View style={s.textos}>
            <Text accessibilityRole="header" style={[s.nombre, compacto && s.nombreCompacto]}>
              {nombreCompleto}
            </Text>
            <View style={s.insignias}>
              <Text style={s.insignia}>{perfil.rol}</Text>
              <Text style={[s.insignia, perfil.estado === "activo" && s.activo]}>
                {perfil.estado}
              </Text>
            </View>
          </View>
        </View>
        <View style={s.tarjeta}>
          <View style={s.cabeceraDatos}>
            <Text accessibilityRole="header" style={s.titulo}>
              Datos personales
            </Text>
            <BotonEnlace
              texto="Editar"
              etiquetaAccesible="Editar datos personales"
              onPress={() => {
                setGuardado(false)
                setEditando(true)
              }}
            />
          </View>
          {guardado && (
            <View style={s.confirmacion}>
              <ConfirmarSeleccion>
                <Icono nombre="hecho" color={tema.exito} tamano={18} />
              </ConfirmarSeleccion>
              <Text style={s.exito} accessibilityLiveRegion="polite">
                Datos guardados
              </Text>
            </View>
          )}
          <View style={s.dato}>
            <Text style={s.etiqueta}>CORREO</Text>
            <Text selectable style={s.valor}>
              {perfil.email}
            </Text>
          </View>
          <View style={s.separador} />
          <View style={[s.pareja, compacto && s.vertical]}>
            {(perfil.rol !== "cliente" || !!perfil.telefono) && (
              <View style={[s.dato, s.columna]}>
                <Text style={s.etiqueta}>TELÉFONO</Text>
                <Text selectable style={s.valor}>
                  {perfil.telefono || "Sin completar"}
                </Text>
              </View>
            )}
            <View style={[s.dato, s.columna]}>
              <Text style={s.etiqueta}>FECHA DE NACIMIENTO</Text>
              <Text style={s.valor}>{nacimiento}</Text>
            </View>
          </View>
        </View>
        <Preferencias />
        {accesos.length > 0 && (
          <View style={s.enlaces}>
            {accesos.map(({ ruta, titulo, detalle }, indice) => (
              <Fragment key={titulo}>
                {indice > 0 && <View style={s.separadorEnlace} />}
                <Pulsable
                  accessibilityLabel={Platform.OS === "web" ? undefined : `${titulo}. ${detalle}`}
                  onPress={() => abrir(ruta)}
                  style={[
                    s.filaEnlace,
                    indice > 0 && s.inferior,
                    indice < accesos.length - 1 && s.superior,
                  ]}
                >
                  <View style={s.textos}>
                    <Text style={s.tituloFila}>{titulo}</Text>
                    <Text style={s.detalleFila}>{detalle}</Text>
                  </View>
                  <Icono nombre="adelante" color={tema.textoTenue} tamano={20} />
                </Pulsable>
              </Fragment>
            ))}
          </View>
        )}
        <CambiarContrasena correo={perfil.email} />
        {perfil.rol === "cliente" && <TarjetaConsentimiento />}
        {instalar && (
          <BotonSecundario texto="Instalar la app en el móvil" sinMargen onPress={instalar} />
        )}
        <BotonSecundario texto="Cerrar sesión" sinMargen onPress={() => void salir()} />
        {VERSION !== null && <Text style={s.version}>{`Versión ${VERSION}`}</Text>}
      </View>
    </PantallaDeFormulario>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenido: { gap: espacio[16] },
    avatarPequeno: { width: 56, height: 56, borderRadius: 28 },
    nombreCompacto: { fontSize: 26, lineHeight: 34 },
    dato: { gap: 6 },
    pareja: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
    vertical: { flexDirection: "column" },
    columna: { flexGrow: 1, flexShrink: 1, minWidth: 132 },
    enlaces: { borderRadius: radio.tarjeta, backgroundColor: tema.superficie },
    superior: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
    inferior: { borderTopRightRadius: 0, borderTopLeftRadius: 0 },
    separadorEnlace: { height: 1, marginHorizontal: 16, backgroundColor: tema.borde },
    tarjeta: {
      padding: espacio[16],
      paddingTop: 8,
      borderRadius: radio.tarjeta,
      backgroundColor: tema.superficie,
      gap: espacio[8],
    },
    identidad: { flexDirection: "row", alignItems: "center", gap: espacio[16] },
    avatar: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: tema.acentoSuave,
      alignItems: "center",
      justifyContent: "center",
    },
    iniciales: { fontSize: 24, fontFamily: tema.fuenteBoton, color: tema.acento },
    textos: { flex: 1, gap: espacio[8] },
    nombre: {
      fontSize: 32,
      lineHeight: 40,
      fontFamily: tema.fuentePortada,
      color: tema.texto,
      textTransform: "uppercase",
    },
    insignias: { flexDirection: "row", flexWrap: "wrap", gap: espacio[8] },
    insignia: {
      ...tipo.secundario,
      color: tema.textoTenue,
      backgroundColor: tema.superficieAlta,
      borderRadius: radio.pastilla,
      paddingVertical: espacio[4],
      paddingHorizontal: espacio[8],
      textTransform: "capitalize",
    },
    activo: { color: tema.exito, backgroundColor: tema.exitoSuave },
    etiqueta: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteBoton,
      fontSize: 11,
      letterSpacing: 1,
    },
    valor: { color: tema.texto, fontSize: 16, fontFamily: tema.fuenteTexto },
    titulo: { ...tipo.titulo, color: tema.texto, flexShrink: 1 },
    cabeceraDatos: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: espacio[12],
    },
    filaEnlace: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      minHeight: 64,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: radio.tarjeta,
    },
    tituloFila: { color: tema.texto, fontSize: 16, fontFamily: tema.fuenteBoton },
    detalleFila: { ...tipo.secundario },
    version: { ...tipo.secundario, textAlign: "center" },
    separador: { height: 1, backgroundColor: tema.borde, marginVertical: 6 },
    confirmacion: { flexDirection: "row", alignItems: "center", gap: 6 },
    exito: { color: tema.exito, fontFamily: tema.fuenteSemi, flexShrink: 1 },
    volver: {
      width: alto.tactil,
      borderRadius: 22,
      minHeight: alto.tactil,
      alignItems: "center",
      justifyContent: "center",
    },
  }),
)
