import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { useCanGoBack, usePathname, useRouter, type Href } from "expo-router"
import {
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { AccionHoy, type AccionSesion } from "./accion-hoy"
import logotipo from "../../assets/logotipo.webp"
import { hoyAgenda } from "../entrenamiento/fechas"
import { inicialesDe } from "../lib/iniciales"
import { useSesion } from "../sesion"
import { crearEstilos, marca, useTema } from "../tema"
import { Icono, type NombreIcono } from "./iconos"
import { ContenidoSeccion } from "./contenido-seccion"
import { EnlacesDetalle } from "./abrir-detalle"
import { useAbrirSeccion } from "./use-abrir-seccion"
import { subirPestanaActiva } from "./subir-pestana"
import { Aviso } from "./aviso"
import { Pulsable } from "./pulsable"
import { BarraPestanas } from "./barra-pestanas"
import { ActualizarAvisos, BotonNotificaciones } from "../notificaciones/contexto"

type Destino = { ruta: Href; nombre: string; icono: NombreIcono }
const entrenador: Destino[] = [
  { ruta: "/", nombre: "Inicio", icono: "inicio" },
  { ruta: "/cartera", nombre: "Clientes", icono: "clientes" },
  { ruta: "/rutinas", nombre: "Rutinas", icono: "plan" },
  { ruta: "/catalogo", nombre: "Ejercicios", icono: "ejercicios" },
]
/** Como en el diseño: Entreno (hoy), Plan, Nutrición y Progreso. La cuenta, en el avatar. */
const cliente: Destino[] = [
  { ruta: "/", nombre: "Entreno", icono: "entreno" },
  { ruta: "/entrenamiento", nombre: "Plan", icono: "plan" },
  { ruta: "/nutricion", nombre: "Nutrición", icono: "nutricion" },
  { ruta: "/progreso", nombre: "Progreso", icono: "progreso" },
]
const titulos: Record<string, string> = {
  cartera: "Mis clientes",
  rutinas: "Mis rutinas",
  catalogo: "Ejercicios",
  entrenamiento: "Tu plan",
  nutricion: "Nutrición",
  entrenador: "Ficha de cliente",
  cliente: "Cuenta",
  perfil: "Mi perfil",
  progreso: "Progreso",
  nutricionista: "Nutricionista",
  "mis-clientes": "Mis clientes",
  notificaciones: "Notificaciones",
  leads: "Leads",
  "conecta-ia": "Conecta tu IA",
}
/** Título de cada apartado de la ficha del cliente del entrenador (`/entrenador/cliente/:id/<apartado>`). */
const titulosDeFicha: Record<string, string> = {
  drive: "Expediente de Drive",
  plan: "Plan de entrenamiento",
  sesiones: "Sesiones",
  entrenos: "Entrenos",
  progreso: "Progreso",
  valoraciones: "Valoraciones",
  fotos: "Fotos de progreso",
  molestias: "Molestias",
  ejercicio: "Ejercicio",
}
function tituloDeRuta(ruta: string, principal: string): string | undefined {
  if (ruta === "/cliente/nuevo") return "Alta"
  if (ruta === "/rutinas/nueva") return "Nueva rutina"
  if (ruta.startsWith("/rutinas/")) return "Editar rutina"
  if (principal !== "entrenador") return titulos[principal]
  const [, grupo, , apartado] = ruta.split("/").filter(Boolean)
  if (grupo === "fotos") return "Fotos de progreso"
  if (grupo === "sesion") return "Ajustar sesión"
  return (apartado !== undefined ? titulosDeFicha[apartado] : undefined) ?? titulos[principal]
}
const PRINCIPALES = [
  "/",
  "/cartera",
  "/rutinas",
  "/catalogo",
  "/entrenamiento",
  "/nutricion",
  "/progreso",
  "/mis-clientes",
]
/** Adónde sube la flecha si no hay historial. Lo que no figura aquí sube a Inicio. */
const RUTA_SUPERIOR: Partial<Record<string, "/cartera" | "/rutinas" | "/catalogo">> = {
  cliente: "/cartera",
  entrenador: "/cartera",
  rutinas: "/rutinas",
  catalogo: "/catalogo",
}
/** Desde este ancho el profesional trabaja con barra lateral, como en el diseño de escritorio. */
const ANCHO_ESCRITORIO = 1024

/** Cabecera y destinos reales del perfil, sin pestañas para módulos pendientes. */
export function Armazon({ children }: { children: ReactNode }): React.JSX.Element {
  const { tema, claro } = useTema()
  const s = useEstilos()
  const [sesionHoy, setSesionHoy] = useState<AccionSesion | null>(null)
  // Al salir de Entreno la tarjeta desaparece, pero su sesión sigue siendo la de hoy:
  // el botón central la abre desde cualquier pestaña, sin pasar antes por Entreno.
  const [recordada, setRecordada] = useState<(AccionSesion & { dia: string }) | null>(null)
  const publicar = useCallback((nueva: AccionSesion | null, sinSesion = false): void => {
    setSesionHoy(nueva)
    if (nueva) setRecordada({ ...nueva, dia: hoyAgenda() })
    else if (sinSesion) setRecordada(null)
  }, [])
  const { estado } = useSesion()
  const ruta = usePathname()
  const router = useRouter()
  const puedeVolver = useCanGoBack()
  const { width } = useWindowDimensions()
  const cuenta =
    "usuario" in estado
      ? JSON.stringify([estado.usuario.id, estado.usuario.rol, estado.fase])
      : null
  const enPrincipal = PRINCIPALES.includes(ruta)
  const estaEnPrincipal = useRef(enPrincipal)
  useLayoutEffect(() => {
    estaEnPrincipal.current = enPrincipal
  }, [enPrincipal])
  // Entre pestañas se cambia sin apilar. Desde una ficha se vuelve a las que siguen debajo:
  // sustituirla montaría otro juego de pestañas y se perdería lo que ya tenían cargado.
  const irASeccion = useCallback(
    (destino: Href): void => {
      if (!estaEnPrincipal.current) router.dismissTo(destino)
      else if (PRINCIPALES.includes(String(destino))) router.replace(destino)
      else router.push(destino)
    },
    [router],
  )
  const {
    abrir: abrirSeccion,
    detalle,
    cancelar,
    cargando: carga,
    esDetalle,
    reintentar,
  } = useAbrirSeccion(ruta, cuenta, irASeccion, router.push)
  const cargando = esDetalle ? null : carga
  const abrir = useCallback(
    (destino: Href): void => {
      if (destino === ruta) subirPestanaActiva()
      abrirSeccion(destino)
    },
    [abrirSeccion, ruta],
  )
  // Las pestañas no se apilan. Sin esto, el botón atrás de Android cerraba la app desde
  // cualquiera de ellas; ahora lleva a la primera y solo desde ahí se sale.
  const atrasAInicio = estado.fase === "dentro" && enPrincipal && ruta !== "/" && !puedeVolver
  useEffect(() => {
    if (Platform.OS !== "android" || !atrasAInicio) return
    const pulsacion = BackHandler.addEventListener("hardwareBackPress", () => {
      abrir("/")
      return true
    })
    return () => pulsacion.remove()
  }, [atrasAInicio, abrir])
  if (!("usuario" in estado)) return <>{children}</>
  const { usuario } = estado
  const principal = ruta.split("/").filter(Boolean)[0] ?? ""
  const esCliente = usuario.rol === "cliente"
  const esEntrenador = usuario.rol === "entrenador"
  const destinos: Destino[] =
    estado.fase === "local"
      ? cliente.slice(1, 3)
      : usuario.rol === "entrenador"
        ? entrenador
        : esCliente
          ? cliente
          : ([
              { ruta: "/", nombre: "Inicio", icono: "inicio" },
              ...(usuario.rol === "nutricionista"
                ? [
                    {
                      ruta: "/mis-clientes" as const,
                      nombre: "Clientes",
                      icono: "clientes" as const,
                    },
                  ]
                : []),
              { ruta: "/perfil", nombre: "Perfil", icono: "perfil" },
            ] satisfies Destino[])
  const sesion = ruta === "/" ? sesionHoy : recordada?.dia === hoyAgenda() ? recordada : null
  const accion = esEntrenador
    ? {
        nombre: "Crear rutina",
        etiqueta: "Crear",
        pulsar: () => detalle({ pathname: "/rutinas/[id]", params: { id: "nueva" } }),
      }
    : esCliente && estado.fase === "dentro"
      ? sesion
        ? {
            nombre: sesion.nombre,
            etiqueta: sesion.etiqueta,
            pulsar: () => detalle({ pathname: "/entrenamiento/[id]", params: { id: sesion.id } }),
          }
        : ruta !== "/"
          ? {
              nombre: "Ir al entrenamiento de hoy",
              etiqueta: "Hoy",
              pulsar: () => abrir("/"),
            }
          : {
              nombre: "Consultar mis citas",
              etiqueta: "Citas",
              pulsar: () => detalle("/reservas"),
            }
      : undefined
  // A pantalla completa, con su propio botón de volver: la sesión y cada comida.
  const sesionCompleta = esCliente && /^\/(entrenamiento\/[^/]+|nutricion\/comida)$/.test(ruta)
  const enFotos =
    esEntrenador &&
    (ruta === "/entrenador/fotos" || /^\/entrenador\/cliente\/[^/]+\/fotos$/.test(ruta))
  const enFicha =
    esEntrenador &&
    !enFotos &&
    (ruta.startsWith("/entrenador/cliente/") ||
      /^\/entrenamiento\/[^/]+$/.test(ruta) ||
      principal === "cliente")
  const cabeceraPropia =
    principal === "reservas" ||
    principal === "perfil" ||
    (esEntrenador &&
      (enFotos ||
        /^\/entrenador\/cliente\/[^/]+(?:\/(?:plan|sesiones|progreso|valoraciones|molestias)|\/ejercicio\/[^/]+)?$/.test(
          ruta,
        ) ||
        /^\/entrenamiento\/[^/]+$/.test(ruta)))
  const cabeceraDeMarca =
    enPrincipal &&
    ((usuario.rol === "nutricionista" && principal === "") ||
      (esCliente && ["", "entrenamiento", "nutricion", "progreso"].includes(principal)) ||
      (esEntrenador && ["", "catalogo"].includes(principal)))
  const titulo =
    principal === "" && esCliente
      ? `Hola, ${usuario.nombre.split(" ")[0] ?? ""}`
      : (tituloDeRuta(ruta, principal) ?? (principal === "" ? "Tu espacio" : "Alpha & Omega"))
  const iniciales = inicialesDe(usuario)
  const perfil =
    estado.fase === "dentro" ? (
      <Pressable
        style={s.avatar}
        accessibilityRole="button"
        accessibilityLabel={`${iniciales}, tu perfil`}
        onPress={() => detalle("/perfil")}
      >
        <Text style={s.iniciales}>{iniciales}</Text>
      </Pressable>
    ) : null
  const avatar =
    principal === "notificaciones" ? (
      <ActualizarAvisos />
    ) : perfil ? (
      <View style={s.accionesPerfil}>
        <BotonNotificaciones abrir={() => detalle("/notificaciones")} />
        {perfil}
      </View>
    ) : null
  // Un enlace o un aviso abren la pantalla sin historial: la flecha sube entonces un nivel.
  const superior = RUTA_SUPERIOR[principal]
  const nivelSuperior: Href =
    superior && destinos.some((d) => d.ruta === superior) && ruta !== superior ? superior : "/"
  const atras =
    !enPrincipal && (puedeVolver || estado.fase === "dentro") ? (
      <Pressable
        style={s.atras}
        accessibilityRole="button"
        accessibilityLabel="Volver"
        onPress={() => (puedeVolver ? router.back() : abrir(nivelSuperior))}
      >
        <Icono nombre="atras" color={tema.texto} />
      </Pressable>
    ) : null
  const sinConexion =
    estado.fase === "local" ? <Text style={s.aviso}>Sin conexión · copia guardada</Text> : null

  const escritorio = !esCliente && width >= ANCHO_ESCRITORIO
  const lateral: Destino[] = [
    { ruta: "/", nombre: "Hoy", icono: "inicio" },
    ...destinos.filter((d) => d.ruta !== "/" && d.ruta !== "/perfil"),
    ...(usuario.rol === "entrenador"
      ? [
          {
            ruta: "/entrenador/fotos" as const,
            nombre: "Fotos",
            icono: "fotos" as const,
          },
          { ruta: "/leads" as const, nombre: "Leads", icono: "leads" as const },
          {
            ruta: "/nutricionista" as const,
            nombre: "Nutricionista",
            icono: "nutricion" as const,
          },
        ]
      : []),
  ]

  // El contenido mantiene su padre y posición al cambiar de ancho para conservar los borradores.
  return (
    <AccionHoy.Provider value={publicar}>
      <View style={[s.raiz, escritorio && s.escritorio]}>
        {escritorio && (
          <SafeAreaView edges={["top", "bottom", "left"]} role="navigation" style={s.lateral}>
            <ScrollView
              style={s.desplazable}
              contentContainerStyle={s.destinos}
              keyboardShouldPersistTaps="handled"
            >
              <Image
                source={logotipo}
                style={s.logotipo}
                tintColor={claro ? tema.texto : marca.marfil}
                resizeMode="contain"
                accessibilityRole="image"
                accessibilityLabel="Alpha & Omega Training"
              />
              <View style={s.menu} accessibilityRole="tablist">
                {lateral.map((d) => {
                  const activa =
                    ruta === d.ruta ||
                    `/${principal}` === d.ruta ||
                    (enFotos && d.ruta === "/entrenador/fotos") ||
                    (enFicha && d.ruta === "/cartera")
                  return (
                    <Pulsable
                      key={String(d.ruta)}
                      accessibilityRole="tab"
                      accessibilityState={{
                        selected: activa,
                        ...(cargando === d.ruta && { busy: true }),
                      }}
                      aria-busy={cargando === d.ruta || undefined}
                      accessibilityLabel={d.nombre}
                      onPress={() => abrir(d.ruta)}
                      style={[s.opcionMenu, activa && s.opcionMenuActiva]}
                    >
                      <Icono
                        nombre={cargando === d.ruta ? "reloj" : d.icono}
                        color={activa ? tema.acento : tema.textoTenue}
                        tamano={20}
                      />
                      <Text style={[s.textoMenu, activa && s.textoMenuActivo]}>{d.nombre}</Text>
                    </Pulsable>
                  )
                })}
              </View>
            </ScrollView>
            <View style={s.pieLateral}>
              <Pulsable
                style={[s.opcionMenu, s.cuenta, principal === "perfil" && s.opcionMenuActiva]}
                accessibilityRole="button"
                accessibilityLabel="Mi cuenta"
                onPress={() => abrir("/perfil")}
              >
                <View aria-hidden style={s.avatarLateral}>
                  <Icono nombre="perfil" tamano={19} color={tema.acento} />
                </View>
                <Text
                  style={[s.textoMenu, s.textoCuenta, principal === "perfil" && s.textoMenuActivo]}
                >
                  Mi cuenta
                </Text>
              </Pulsable>
              {estado.fase === "dentro" && principal !== "notificaciones" && (
                <BotonNotificaciones abrir={() => detalle("/notificaciones")} />
              )}
            </View>
          </SafeAreaView>
        )}
        <SafeAreaView edges={escritorio ? ["top", "right"] : []} style={s.principalEscritorio}>
          <SafeAreaView edges={escritorio ? [] : ["top", "left", "right"]} style={s.transparente}>
            {escritorio ? (
              !cabeceraPropia && (
                <View role="banner" style={[s.cabecera, s.cabeceraEscritorio]}>
                  <View style={s.fila}>
                    {atras}
                    <View style={s.titulos}>
                      <Text accessibilityRole="header" aria-level={1} style={s.titulo}>
                        {titulo}
                      </Text>
                      {sinConexion}
                    </View>
                    {principal === "notificaciones" && <ActualizarAvisos />}
                  </View>
                </View>
              )
            ) : (
              <>
                {!sesionCompleta &&
                  !cabeceraPropia &&
                  (cabeceraDeMarca ? (
                    <View role="banner" style={s.cabecera}>
                      <View style={s.fila}>
                        <Image
                          accessible
                          source={logotipo}
                          tintColor={claro ? tema.texto : marca.marfil}
                          style={s.emblema}
                          resizeMode="contain"
                          accessibilityRole="image"
                          accessibilityLabel="Alpha & Omega Training"
                        />
                        {avatar}
                      </View>
                      {sinConexion}
                    </View>
                  ) : (
                    <View role="banner" style={s.cabecera}>
                      <View style={s.fila}>
                        {atras}
                        <View style={s.titulos}>
                          <Text
                            accessibilityRole="header"
                            style={[
                              s.titulo,
                              width < 360 && s.tituloCompacto,
                              !enPrincipal && width < 415 && s.tituloInterior,
                              !enPrincipal && width < 356 && s.tituloInteriorEstrecho,
                            ]}
                            numberOfLines={2}
                          >
                            {titulo}
                          </Text>
                          {sinConexion}
                        </View>
                        {avatar}
                      </View>
                    </View>
                  ))}
              </>
            )}
          </SafeAreaView>
          <ContenidoSeccion
            indice={enPrincipal ? destinos.findIndex((d) => d.ruta === ruta) : -1}
            style={[s.contenido, escritorio && cabeceraPropia && s.contenidoInterior]}
          >
            <EnlacesDetalle.Provider value={detalle}>{children}</EnlacesDetalle.Provider>
            {esDetalle && carga !== null && (
              <View style={s.apertura}>
                <Icono nombre="reloj" tamano={18} color={tema.acento} />
                <Text accessibilityLiveRegion="polite" style={s.abriendo}>
                  Abriendo…
                </Text>
                <Pulsable
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar apertura"
                  onPress={cancelar}
                  style={s.cancelar}
                >
                  <Text style={s.textoCancelar}>Cancelar</Text>
                </Pulsable>
              </View>
            )}
            {reintentar && (
              <View style={s.avisoSeccion}>
                <Aviso
                  tipo="error"
                  mensaje="No se pudo abrir. Comprueba la conexión."
                  alCerrar={cancelar}
                  alReintentar={reintentar}
                />
              </View>
            )}
          </ContenidoSeccion>
          {!escritorio && (
            <SafeAreaView
              edges={["bottom", "left", "right"]}
              style={enPrincipal ? s.pie : s.transparente}
            >
              {enPrincipal && (
                <View role="navigation" style={s.navegacion}>
                  <BarraPestanas
                    destinos={destinos.map((d) => ({ ...d, clave: String(d.ruta) }))}
                    accion={accion}
                    activa={ruta}
                    cargando={cargando === null ? null : String(cargando)}
                    alCambiar={(clave) => abrir(clave as Href)}
                  />
                </View>
              )}
            </SafeAreaView>
          )}
        </SafeAreaView>
      </View>
    </AccionHoy.Provider>
  )
}

const useEstilos = crearEstilos(({ fondoDeMarca, tema, tipo }) =>
  StyleSheet.create({
    raiz: { flex: 1, ...fondoDeMarca },
    escritorio: { flexDirection: "row" },
    transparente: { backgroundColor: "transparent" },
    cabecera: {
      width: "100%",
      maxWidth: 820,
      alignSelf: "center",
      gap: 20,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 12,
    },
    cabeceraEscritorio: { paddingTop: 36 },
    fila: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
    titulos: { flex: 1, gap: 6 },
    contenidoInterior: { paddingTop: 20 },
    emblema: { width: 124, height: 46 },
    titulo: {
      ...tipo.tituloPantalla,
      fontFamily: tema.fuentePortada,
      letterSpacing: 0,
      color: tema.texto,
    },
    tituloCompacto: { fontSize: 29, lineHeight: 34 },
    tituloInterior: { fontSize: 29, lineHeight: 34 },
    tituloInteriorEstrecho: { fontSize: 20, lineHeight: 26 },
    aviso: { color: tema.aviso, fontFamily: tema.fuenteSemi, fontSize: 13 },
    avatar: {
      width: 44,
      height: 44,
      backgroundColor: tema.acentoSuave,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
    },
    iniciales: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 15 },
    accionesPerfil: { flexDirection: "row", alignItems: "center", gap: 8 },
    atras: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: tema.superficie,
      alignItems: "center",
      justifyContent: "center",
    },
    avisoSeccion: {
      position: "absolute",
      bottom: 12,
      width: "94%",
      maxWidth: 510,
      zIndex: 6,
      alignSelf: "center",
      backgroundColor: tema.superficie,
      borderRadius: 14,
    },
    apertura: {
      position: "absolute",
      bottom: 14,
      alignSelf: "center",
      maxWidth: "92%",
      zIndex: 5,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingLeft: 14,
      paddingRight: 4,
      borderRadius: 18,
      backgroundColor: tema.superficie,
      borderColor: tema.borde,
      borderWidth: 1,
    },
    abriendo: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.texto, flexShrink: 1 },
    cancelar: { paddingHorizontal: 10, minHeight: 44, justifyContent: "center" },
    textoCancelar: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.acento },
    contenido: { flex: 1, minHeight: 0, width: "100%", maxWidth: 820, alignSelf: "center" },
    pie: { backgroundColor: tema.cabecera, borderTopColor: tema.borde, borderTopWidth: 1 },
    navegacion: {
      flexDirection: "row",
      maxWidth: 820,
      width: "100%",
      alignSelf: "center",
      minHeight: 68,
    },
    lateral: {
      width: 232,
      backgroundColor: tema.cabecera,
      borderRightColor: tema.borde,
      borderRightWidth: 1,
      paddingHorizontal: 12,
      paddingTop: 28,
      paddingBottom: 18,
      gap: 14,
    },
    logotipo: { width: 168, height: 59, marginHorizontal: 12 },
    menu: { gap: 2 },
    opcionMenu: {
      minHeight: 48,
      paddingHorizontal: 14,
      borderRadius: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
    },
    opcionMenuActiva: { backgroundColor: tema.acentoSuave },
    textoMenu: { flexShrink: 1, color: tema.textoTenue, fontFamily: tema.fuenteSemi, fontSize: 15 },
    textoMenuActivo: { color: tema.acento, fontFamily: tema.fuenteBoton },
    desplazable: { flex: 1, minHeight: 0 },
    destinos: { gap: 32, paddingBottom: 8 },
    pieLateral: {
      borderTopWidth: 1,
      borderTopColor: tema.borde,
      paddingTop: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    cuenta: { flex: 1, minWidth: 0, gap: 10, paddingHorizontal: 8 },
    textoCuenta: { flexShrink: 1 },
    avatarLateral: {
      minWidth: 34,
      minHeight: 34,
      borderRadius: 17,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.acentoSuave,
    },
    principalEscritorio: { flex: 1, minWidth: 0, overflow: "hidden" },
  }),
)
