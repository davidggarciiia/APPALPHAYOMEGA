import { useAbrirDetalle } from "../../componentes/abrir-detalle"
import { useEffect, useState } from "react"
import { useRouter } from "expo-router"
import { Platform, StyleSheet, Text, View } from "react-native"
import { ETIQUETA_DE_ZONA, type Molestia } from "@alpha-omega/shared"
import { AvisoDeError, BotonPrincipal, BotonSecundario } from "../../componentes/formulario"
import { Aviso } from "../../componentes/aviso"
import { Cascada } from "../../componentes/entradas"
import { Esqueleto, GrupoEsqueletos } from "../../componentes/esqueleto"
import { Hoja } from "../../componentes/hoja"
import { Icono, type NombreIcono } from "../../componentes/iconos"
import { InsigniaDeEstado } from "../../componentes/insignia-estado"
import { Pulsable } from "../../componentes/pulsable"
import { DatosDelCliente } from "../../clientes/datos-del-cliente"
import { fechaCorta, semanaDelBloque } from "../../entrenamiento/plan/modelo"
import { hoyAgenda } from "../../entrenamiento/fechas"
import { tipoDelDia } from "../../nutricion/hoy-modelo"
import { miles } from "../../seguimiento/modelo"
import type { ApiMedios } from "../../seguimiento/medios-api"
import { alto, radio, crearEstilos, useTema } from "../../tema"
import { DialogoResponder } from "./atencion"
import { BarraDeBloque } from "./barra-bloque"
import { CargasFicha } from "./cargas-ficha"
import { TarjetaDeAccion } from "./tarjeta-accion"
import { TiraSemana } from "./tira-semana"
import { useDatosFicha, type FuentesFicha } from "./use-datos-ficha"

type Propiedades = FuentesFicha & {
  cuentaId: string
  medios: ApiMedios
  nuevoId: () => string
  editarPlan: () => void
  verSemana: (nombre: string) => void
  abrirNutricion: (nombre: string) => void
  valoracionInicial?: boolean
  pestanaInicial?: "progreso"
  datosIniciales?: boolean
  correoFallido?: boolean
  alCerrarDatos?: () => void
}
export function FichaCliente(props: Propiedades): React.JSX.Element {
  return <FichaActual key={`${props.cuentaId}:${props.clienteId}`} {...props} />
}
function FichaActual(props: Propiedades): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const {
    clienteId,
    editarPlan,
    verSemana,
    abrirNutricion,
    valoracionInicial,
    pestanaInicial,
    datosIniciales = false,
    correoFallido,
    alCerrarDatos,
  } = props
  const {
    datos,
    error,
    copia,
    denegada,
    lunes,
    actualizarFicha,
    responder,
    reintentar,
    reintentando,
  } = useDatosFicha(props)
  const [menu, setMenu] = useState(false)
  const [mostrandoDatos, setMostrandoDatos] = useState(datosIniciales)
  const [respondiendo, setRespondiendo] = useState<Molestia | null>(null)
  const router = useRouter()
  const abrirDetalle = useAbrirDetalle()
  useEffect(() => {
    if (datosIniciales) setMostrandoDatos(true)
  }, [datosIniciales])
  useEffect(() => {
    if (valoracionInicial)
      router.replace({
        pathname: "/entrenador/cliente/[id]/valoraciones",
        params: { id: clienteId, valoracionInicial: "1" },
      })
    else if (pestanaInicial === "progreso")
      router.replace({ pathname: "/entrenador/cliente/[id]/progreso", params: { id: clienteId } })
  }, [valoracionInicial, pestanaInicial, clienteId, router])
  const atras = (
    <Pulsable
      accessibilityLabel="Volver"
      style={s.icono}
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/cartera"))}
    >
      <Icono nombre="atras" tamano={20} color={tema.texto} />
    </Pulsable>
  )
  if (!datos)
    return (
      <View style={s.contenido}>
        {!denegada && <View style={s.barra}>{atras}</View>}
        {error ? (
          <View style={s.grupo}>
            <Text style={s.nombre} accessibilityRole="header">
              {denegada ? "Ficha no disponible" : "Ficha del cliente"}
            </Text>
            <AvisoDeError mensaje={error} />
            {denegada ? (
              <BotonSecundario
                texto="Volver a clientes"
                onPress={() => router.dismissTo("/cartera")}
              />
            ) : (
              <BotonSecundario texto="Reintentar" onPress={reintentar} />
            )}
          </View>
        ) : (
          <GrupoEsqueletos>
            <View
              style={s.contenido}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Cargando ficha"
              aria-busy
              accessibilityState={{ busy: true }}
            >
              <Esqueleto ancho="75%" alto={38} />
              <Esqueleto alto={18} />
              <Esqueleto alto={10} />
              {[0, 1, 2].map((n) => (
                <Esqueleto key={n} alto={102} radio={radio.tarjeta} />
              ))}
            </View>
          </GrupoEsqueletos>
        )}
      </View>
    )
  const nombre = [datos.ficha.nombre, datos.ficha.apellidos].filter(Boolean).join(" ")
  const plan = datos.plan
  const semana = plan ? semanaDelBloque(plan, lunes) : null
  const preparado = plan === null ? datos.siguiente : null
  const suPlan = plan ?? preparado
  const abiertas = datos.molestias
    .filter((m) => m.estado === "abierta")
    .sort((a, b) => b.intensidad - a.intensidad)
  const atendidas = datos.molestias.length - abiertas.length
  const detalleAvisos = [
    abiertas.length
      ? `${abiertas.length} ${abiertas.length === 1 ? "abierta" : "abiertas"}`
      : "Ninguna abierta",
    atendidas ? `${atendidas} ${atendidas === 1 ? "atendida" : "atendidas"}` : null,
  ]
    .filter(Boolean)
    .join(" · ")
  const nueva =
    plan === null &&
    !preparado &&
    datos.totalValoraciones === 0 &&
    !datos.resultados.length &&
    !abiertas.length
  const abrirValoracion = () =>
    abrirDetalle({
      pathname: "/entrenador/cliente/[id]/valoraciones",
      params: { id: clienteId, valoracionInicial: "1" },
    })
  const verSesion = (id: string) =>
    abrirDetalle({ pathname: "/entrenamiento/[id]", params: { id, nombre } })
  const acciones: Array<{
    titulo: string
    detalle: string
    accion: string
    onPress: () => void
    variante?: "error" | "aviso"
  }> = []
  if (!nueva) {
    const molestia = abiertas[0]
    if (molestia)
      acciones.push({
        titulo: `${ETIQUETA_DE_ZONA[molestia.zona]} · ${molestia.intensidad} de 10`,
        detalle: [
          molestia.ejercicio,
          molestia.serie ? `serie ${molestia.serie}` : null,
          molestia.creadaEn ? `desde ${fechaCorta(molestia.creadaEn.slice(0, 10))}` : null,
          abiertas.length > 1 ? `y ${abiertas.length - 1} más` : null,
        ]
          .filter(Boolean)
          .join(" · "),
        accion: "Responder",
        onPress: () => setRespondiendo(molestia),
        variante: molestia.intensidad >= 7 ? "error" : "aviso",
      })
    if (
      plan &&
      semana === plan.semanas &&
      datos.siguiente !== undefined &&
      (!datos.siguiente || datos.siguiente.id === plan.id)
    )
      acciones.push({
        titulo: `El ${plan.nombre} acaba el domingo`,
        detalle: `Semana ${semana} de ${plan.semanas} · prepara el siguiente`,
        accion: "Preparar",
        onPress: editarPlan,
        variante: "aviso",
      })
    if (plan === null && !preparado && datos.resultados.length)
      acciones.push({
        titulo: "Sin plan esta semana",
        detalle: "Crea el siguiente bloque",
        accion: "Crear plan",
        onPress: editarPlan,
        variante: "aviso",
      })
    if (suPlan && datos.totalValoraciones === 0 && acciones.length < 3)
      acciones.push({
        titulo: "Valoración inicial",
        detalle: "Aún no tiene la de partida",
        accion: "Empezar",
        onPress: abrirValoracion,
      })
  }
  const delta = datos.medidas?.variacionPesoKg ?? null
  const ajuste = suPlan?.bloque?.fases.find((f) => f.ajustes)
  const kcal = datos.dieta?.dieta
    ? tipoDelDia(datos.dieta.dieta.documento, hoyAgenda())?.objetivo?.kcal
    : null
  const hayVisitas = (datos.totalValoraciones ?? 0) > 0
  const hayRegistros =
    datos.medidas?.hayMedidas ||
    datos.resultados.some((r) =>
      r.resultado.prescripcion.ejercicios.some((e) => (e.seccion ?? "principal") === "principal"),
    )
  const destinos: Array<{
    titulo: string
    detalle: string
    icono: NombreIcono
    onPress: () => void
  }> = [
    {
      titulo: "Plan",
      detalle: suPlan
        ? `${suPlan.nombre} · ${ajuste ? `${ajuste.nombre.toLowerCase()} en S${ajuste.desde}` : `${suPlan.semanas} ${suPlan.semanas === 1 ? "semana" : "semanas"}`}`
        : plan === undefined
          ? "Sin comprobar"
          : "Sin plan",
      icono: "plan",
      onPress: editarPlan,
    },
    ...(datos.resultados.length
      ? [
          {
            titulo: "Sesiones",
            detalle:
              datos.resultados.length === 1 ? "1 enviada" : `${datos.resultados.length} enviadas`,
            icono: "entreno" as const,
            onPress: () =>
              abrirDetalle({
                pathname: "/entrenador/cliente/[id]/sesiones",
                params: { id: clienteId },
              }),
          },
        ]
      : []),
    ...(hayRegistros || hayVisitas
      ? [
          {
            titulo: "Progreso",
            detalle:
              delta === null
                ? hayVisitas
                  ? "Visitas, medidas y fotos"
                  : "Evolución por ejercicio"
                : `${delta > 0 ? "+" : ""}${delta.toFixed(1).replace(".", ",")} kg desde el inicio`,
            icono: "progreso" as const,
            onPress: () =>
              abrirDetalle({
                pathname: "/entrenador/cliente/[id]/progreso",
                params: hayRegistros ? { id: clienteId } : { id: clienteId, visitas: "1" },
              }),
          },
        ]
      : []),
    {
      titulo: "Expediente de Drive",
      detalle: "Documentos, sesiones y plantillas privadas",
      icono: "leads",
      onPress: () =>
        abrirDetalle({ pathname: "/entrenador/cliente/[id]/drive", params: { id: clienteId } }),
    },
    {
      titulo: "Fotos de progreso",
      detalle: "Solicitudes y comparación por fechas",
      icono: "fotos",
      onPress: () =>
        abrirDetalle({ pathname: "/entrenador/cliente/[id]/fotos", params: { id: clienteId } }),
    },
    {
      titulo: "Valoraciones",
      detalle: datos.totalValoraciones
        ? `${datos.totalValoraciones} ${datos.totalValoraciones === 1 ? "hecha" : "hechas"}${datos.ultimaValoracion ? ` · última ${fechaCorta(datos.ultimaValoracion)}` : ""}`
        : datos.totalValoraciones === 0
          ? "Ninguna todavía"
          : "Sin datos disponibles",
      icono: "ejercicios",
      onPress: () =>
        abrirDetalle({
          pathname: "/entrenador/cliente/[id]/valoraciones",
          params: { id: clienteId },
        }),
    },
    ...(datos.molestias.length
      ? [
          {
            titulo: "Molestias",
            detalle: detalleAvisos,
            icono: "notificaciones" as const,
            onPress: () =>
              abrirDetalle({
                pathname: "/entrenador/cliente/[id]/molestias",
                params: { id: clienteId },
              }),
          },
        ]
      : []),
    {
      titulo: "Nutrición",
      detalle: datos.dieta?.dieta
        ? `Dieta vigente${kcal != null ? ` · ${miles(kcal)} kcal hoy` : ""}`
        : datos.dieta === undefined
          ? "Sin comprobar"
          : "Sin dieta",
      icono: "nutricion",
      onPress: () => abrirNutricion(nombre),
    },
    {
      titulo: "Citas y bonos",
      detalle: "Agenda, saldo y movimientos",
      icono: "plan",
      onPress: () => abrirDetalle({ pathname: "/reservas", params: { clienteId, nombre } }),
    },
    {
      titulo: "Datos del cliente",
      detalle: datos.ficha.email,
      icono: "perfil",
      onPress: () => setMostrandoDatos(true),
    },
  ]
  return (
    <View style={s.contenido}>
      <View
        style={s.contenido}
        accessibilityElementsHidden={menu}
        importantForAccessibility={menu ? "no-hide-descendants" : "auto"}
      >
        <View style={s.cabecera}>
          <View style={s.barra}>
            {atras}
            <Pulsable
              accessibilityLabel="Más acciones"
              style={s.icono}
              onPress={() => setMenu(true)}
            >
              <Text style={s.puntos}>⋯</Text>
            </Pulsable>
          </View>
          <Text style={s.nombre} accessibilityRole="header">
            {nombre}
          </Text>
          <View style={s.estado}>
            {datos.ficha.estado && <InsigniaDeEstado estado={datos.ficha.estado} />}
            <Text style={s.tenue}>
              {plan
                ? `${plan.nombre} · semana ${semana} de ${plan.semanas}`
                : plan === undefined
                  ? "Plan sin comprobar"
                  : preparado
                    ? `${preparado.nombre} · empieza el lunes ${fechaCorta(preparado.semanaInicial)}`
                    : nueva
                      ? "Sin plan todavía"
                      : "Sin plan esta semana"}
            </Text>
          </View>
          {plan && (
            <BarraDeBloque
              plan={plan}
              lunes={lunes}
              pausada={menu || mostrandoDatos || respondiendo !== null}
            />
          )}
        </View>
        {error !== "" && (
          <Aviso
            mensaje={copia ? `Sin conexión · copia de las ${copia}` : error}
            alReintentar={reintentar}
            reintentando={reintentando}
          />
        )}
        {datos.consentimiento && !datos.consentimiento.vigente && (
          <Aviso mensaje="Sin consentimiento de salud: no se pueden guardar medidas ni fotos hasta que lo acepte." />
        )}
        <View style={s.contenido}>
          {nueva ? (
            <View style={s.grupo}>
              <View style={[s.paso, s.inicial]}>
                <Text style={s.numero}>1</Text>
                <View style={s.flex}>
                  <Text style={s.fuerte}>Valoración inicial</Text>
                  <Text style={s.tenue}>Peso, medidas y pruebas de partida.</Text>
                  <BotonPrincipal
                    texto="Empezar valoración"
                    onPress={abrirValoracion}
                    deshabilitado={error !== ""}
                    sinMargen
                  />
                </View>
              </View>
              <View style={s.paso}>
                <Text style={s.numero}>2</Text>
                <View style={s.flex}>
                  <Text style={s.fuerte}>Crear plan</Text>
                  <Text style={s.tenue}>Rutina, bloque y fecha de inicio.</Text>
                  <BotonSecundario
                    texto="Crear plan"
                    onPress={editarPlan}
                    deshabilitado={error !== ""}
                    sinMargen
                  />
                </View>
              </View>
            </View>
          ) : (
            <>
              {acciones.length > 0 && (
                <View style={s.grupo}>
                  {acciones.slice(0, 3).map((accion, i) => (
                    <Cascada key={accion.accion} orden={i}>
                      <TarjetaDeAccion
                        {...accion}
                        principal={i === 0}
                        deshabilitado={error !== ""}
                      />
                    </Cascada>
                  ))}
                </View>
              )}
              {plan === null &&
                !datos.resultados.length &&
                datos.totalValoraciones !== null &&
                datos.totalValoraciones > 0 && (
                  <TarjetaDeAccion
                    titulo="Crear plan"
                    detalle="Rutina, bloque y fecha de inicio."
                    accion="Crear plan"
                    onPress={editarPlan}
                    principal={acciones.length === 0}
                    deshabilitado={error !== ""}
                  />
                )}
              {datos.semana && (plan || datos.semana.total > 0) && (
                <Cascada orden={acciones.length}>
                  <TiraSemana
                    semana={datos.semana}
                    molestias={datos.molestias}
                    plan={plan ?? null}
                    lunes={lunes}
                    abrirSesion={verSesion}
                  />
                </Cascada>
              )}
              <CargasFicha
                resultados={datos.resultados}
                lunes={lunes}
                abrir={(ejercicioId) =>
                  abrirDetalle({
                    pathname: "/entrenador/cliente/[id]/ejercicio/[ejercicioId]",
                    params: { id: clienteId, ejercicioId },
                  })
                }
              />
            </>
          )}
          <Cascada orden={acciones.length + 2} style={s.lista}>
            {destinos.map((destino) => (
              <FilaDestino key={destino.titulo} {...destino} />
            ))}
          </Cascada>
        </View>
      </View>
      {menu && (
        <Hoja visible alCerrar={() => setMenu(false)}>
          <View style={s.grupo}>
            {[
              {
                titulo: "Datos del cliente",
                detalle: "Nombre, correo y acceso",
                icono: "perfil" as const,
                onPress: () => setMostrandoDatos(true),
              },
              {
                titulo: "Crear plan nuevo",
                detalle: "Empieza un bloque nuevo",
                icono: "plan" as const,
                onPress: editarPlan,
              },
              {
                titulo: "Ver como cliente",
                detalle: "Su semana, solo lectura",
                icono: "entreno" as const,
                onPress: () => verSemana(nombre),
              },
            ].map((destino) => (
              <FilaDestino
                key={destino.titulo}
                {...destino}
                onPress={() => {
                  setMenu(false)
                  destino.onPress()
                }}
              />
            ))}
            <BotonSecundario texto="Cancelar" onPress={() => setMenu(false)} sinMargen />
          </View>
        </Hoja>
      )}
      {mostrandoDatos && (
        <DatosDelCliente
          clienteId={clienteId}
          fichaInicial={datos.ficha}
          consentimiento={datos.consentimiento}
          correoFallido={correoFallido}
          alCerrar={() => {
            setMostrandoDatos(false)
            alCerrarDatos?.()
          }}
          alActualizar={actualizarFicha}
        />
      )}
      <DialogoResponder
        molestia={error === "" ? respondiendo : null}
        cerrar={() => setRespondiendo(null)}
        responder={responder}
      />
    </View>
  )
}
function FilaDestino({
  titulo,
  detalle,
  icono,
  onPress,
}: {
  titulo: string
  detalle: string
  icono: NombreIcono
  onPress: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <Pulsable
      style={s.destino}
      accessibilityLabel={Platform.OS === "web" ? undefined : titulo}
      accessibilityHint={Platform.OS === "web" ? undefined : detalle}
      onPress={onPress}
    >
      <Icono nombre={icono} color={tema.textoTenue} tamano={22} />
      <View style={s.flex}>
        <Text style={s.fuerte}>{titulo}</Text>
        <Text style={s.tenue}>{detalle}</Text>
      </View>
      <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
    </Pulsable>
  )
}
const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenido: { gap: 22 },
    grupo: { gap: 12 },
    cabecera: { gap: 12 },
    barra: {
      minHeight: alto.barraSuperior,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    icono: {
      width: alto.tactil,
      height: alto.tactil,
      borderRadius: radio.celda,
      alignItems: "center",
      justifyContent: "center",
    },
    puntos: { color: tema.texto, fontSize: 30, lineHeight: 34 },
    nombre: { ...tipo.tituloPantalla, fontSize: 34, lineHeight: 38, color: tema.texto },
    estado: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
    tenue: tipo.secundario,
    fuerte: { ...tipo.cuerpo, color: tema.texto, fontFamily: tema.fuenteBoton },
    flex: { flex: 1, minWidth: 0, gap: 4 },
    lista: { borderRadius: radio.tarjeta, backgroundColor: tema.superficie, overflow: "hidden" },
    destino: {
      minHeight: 64,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      borderBottomWidth: 1,
      borderBottomColor: tema.borde,
    },
    paso: {
      borderRadius: radio.tarjeta,
      backgroundColor: tema.superficie,
      padding: 16,
      flexDirection: "row",
      gap: 12,
    },
    inicial: { borderWidth: 1, borderColor: tema.bordeDestacado },
    numero: {
      ...tipo.cuerpo,
      color: tema.acento,
      width: 28,
      height: 28,
      textAlign: "center",
      borderRadius: 8,
      backgroundColor: tema.acentoSuave,
    },
  }),
)
