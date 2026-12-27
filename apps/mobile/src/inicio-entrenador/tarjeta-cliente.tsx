import { memo, useLayoutEffect, useRef } from "react"
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  cancelAnimation,
  withTiming,
} from "react-native-reanimated"
import type { Href } from "expo-router"
import { Platform, StyleSheet, Text, View } from "react-native"
import { ETIQUETA_DE_ZONA, type ResumenSemanal } from "@alpha-omega/shared"

import { Aparicion } from "../componentes/aparicion"
import { CURVA, useMovimientoReducido } from "../componentes/movimiento"
import { Avance } from "../componentes/avance"
import { BotonEnlace } from "../componentes/botones"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { fechaLegible } from "../entrenamiento/fechas"
import type { ActividadCliente } from "./actividad-semanal"
import { espacio, radio, crearEstilos, useTema } from "../tema"

type Cliente = ResumenSemanal["clientes"][number]
type Ejercicio = Cliente["ejercicios"][number]

const decimal = (valor: number): string => String(valor).replace(".", ",")
const diferencia = (valor: number): string => `${valor < 0 ? "−" : "+"}${decimal(Math.abs(valor))}`

function serieLegible(ejercicio: Ejercicio): string {
  const serie = ejercicio.mejorSerie
  return serie
    ? `${decimal(serie.pesoKg)} kg × ${serie.repeticiones} @ RIR ${serie.rir ?? "—"}`
    : "Sin marca esta semana"
}

function comparacionLegible(ejercicio: Ejercicio): string | null {
  if (!ejercicio.mejorSerie) return null
  const comparacion = ejercicio.comparacion
  if (!comparacion) return "Sin comparación anterior"
  if (comparacion.direccion === "igual") return "Igual"
  const { diferenciaKg, diferenciaRepeticiones } = comparacion
  return [
    comparacion.direccion === "sube" ? "Sube" : "Baja",
    diferenciaKg !== 0 ? `${diferencia(diferenciaKg)} kg` : null,
    diferenciaRepeticiones !== 0
      ? `${diferencia(diferenciaRepeticiones)} ${Math.abs(diferenciaRepeticiones) === 1 ? "rep" : "reps"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

/** «2 de 3 sesiones enviadas · 67 %»; sin sesiones previstas no hay porcentaje. */
export function adherencia(cliente: Cliente): string {
  const base = `${cliente.sesionesEnviadas} de ${cliente.sesionesPrevistas} sesiones enviadas`
  if (cliente.sesionesPrevistas === 0) return base
  const porcentaje = Math.min(
    100,
    Math.round((cliente.sesionesEnviadas / cliente.sesionesPrevistas) * 100),
  )
  return `${base} · ${porcentaje} %`
}

function FlechaMarcas({ abierta }: { abierta: boolean }): React.JSX.Element {
  const { tema } = useTema()
  const reducido = useMovimientoReducido()
  const previa = useRef(abierta)
  const giro = useSharedValue(abierta ? -90 : 90)
  useLayoutEffect(() => {
    const destino = abierta ? -90 : 90
    giro.value =
      !reducido && previa.current !== abierta
        ? withTiming(destino, { duration: 180, easing: CURVA.entrada })
        : destino
    previa.current = abierta
    return () => cancelAnimation(giro)
  }, [abierta, reducido, giro])
  const estilo = useAnimatedStyle(() => ({ transform: [{ rotate: giro.value + "deg" }] }))
  return (
    <Animated.View style={estilo} aria-hidden>
      <Icono nombre="adelante" color={tema.acento} tamano={16} />
    </Animated.View>
  )
}

export const TarjetaCliente = memo(function TarjetaCliente({
  fila,
  compacta,
  alternar,
  actual,
  abrir,
}: {
  fila: ActividadCliente
  compacta: boolean
  alternar?: (id: string) => void
  actual: boolean
  abrir: (ruta: Href) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { cliente, nombre, sinPlan, sinEnvios, atencion, descenso } = fila
  const id = cliente.clienteId
  const sesiones = adherencia(cliente)
  const hayMarcas = cliente.ejercicios.some((ejercicio) => ejercicio.mejorSerie !== null)
  const ejercicios =
    hayMarcas && !compacta
      ? [...cliente.ejercicios]
          .sort(
            (a, b) =>
              Number(b.mejorSerie !== null) - Number(a.mejorSerie !== null) ||
              Number(b.estado === "Baja") - Number(a.estado === "Baja") ||
              (b.sesionesConMarca ?? 0) - (a.sesionesConMarca ?? 0) ||
              a.nombre.localeCompare(b.nombre, "es"),
          )
          .slice(0, 4)
      : []
  const sinMarcas = [
    sinPlan
      ? "Sin plan esta semana"
      : cliente.sesionesEnviadas === 0
        ? "Sin envíos esta semana"
        : "Sin marcas esta semana",
    cliente.ultimaFechaEnviada
      ? `último: ${fechaLegible(cliente.ultimaFechaEnviada).replace(",", "")}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ")
  const molestias = cliente.molestiasAbiertas.map(
    (molestia) => `${ETIQUETA_DE_ZONA[molestia.zona]} · ${molestia.intensidad} de 10 · abierta`,
  )
  const verSemana = sinEnvios && actual
  const detalle = [
    sinPlan ? null : sesiones,
    compacta && descenso ? `Descenso en ${descenso.nombre}` : null,
    !hayMarcas ? sinMarcas : null,
    ...molestias,
  ]
    .filter(Boolean)
    .join(". ")

  const abrirMolestias = () =>
    abrir({ pathname: "/entrenador/cliente/[id]/molestias", params: { id } })
  const soloPlan = sinPlan && !fila.conMolestias && !descenso && !hayMarcas
  const crearPlan = () => abrir({ pathname: "/entrenador/cliente/[id]/plan", params: { id } })
  return (
    <View
      style={[
        s.tarjeta,
        !compacta && atencion && s.atencion,
        compacta && s.compacta,
        soloPlan && s.soloPlan,
      ]}
    >
      <View style={[s.contenido, compacta && s.contenidoCompacto, soloPlan && s.fichaPlan]}>
        <View style={s.fila}>
          <Pulsable
            style={s.accesoFicha}
            accessibilityLabel={
              Platform.OS === "web" ? undefined : `Ver ficha de ${nombre}. ${detalle}`
            }
            accessibilityHint="Abre la ficha del cliente"
            onPress={() => abrir({ pathname: "/entrenador/cliente/[id]", params: { id } })}
          >
            <View style={s.cabecera}>
              <View aria-hidden style={[s.avatar, atencion && s.avatarAviso]}>
                <Text aria-hidden style={s.inicial}>
                  {cliente.nombre.charAt(0).toUpperCase()}
                  {cliente.apellidos?.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={s.textos}>
                <Text style={s.nombre}>{nombre}</Text>
                <Text style={s.tenue}>
                  {!hayMarcas
                    ? sinMarcas
                    : compacta
                      ? `${cliente.sesionesEnviadas}/${cliente.sesionesPrevistas} sesiones`
                      : sesiones}
                </Text>
              </View>
              {!hayMarcas && cliente.sesionesPrevistas > 0 && (
                <Text style={s.fraccion} accessibilityLabel={sesiones}>
                  {cliente.sesionesEnviadas}/{cliente.sesionesPrevistas}
                </Text>
              )}
              {!soloPlan && !(hayMarcas && alternar) && (
                <Icono nombre="adelante" color={tema.textoTenue} />
              )}
            </View>
          </Pulsable>
          {hayMarcas && alternar && (
            <Pulsable
              style={[s.desplegar, !compacta && s.desplegada]}
              accessibilityLabel={`Marcas de ${nombre}`}
              accessibilityState={{ expanded: !compacta }}
              onPress={() => alternar(id)}
            >
              <Text style={s.planTexto}>Marcas</Text>
              <FlechaMarcas abierta={!compacta} />
            </Pulsable>
          )}
        </View>
        {!compacta && cliente.sesionesPrevistas > 0 && (
          <View
            style={s.pista}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Sesiones enviadas"
            accessibilityValue={{
              min: 0,
              max: cliente.sesionesPrevistas,
              now: Math.min(cliente.sesionesEnviadas, cliente.sesionesPrevistas),
            }}
          >
            <Avance actual={cliente.sesionesEnviadas} total={cliente.sesionesPrevistas} />
          </View>
        )}
        {compacta && molestias.length > 0 ? (
          <Pulsable
            style={s.enlaceAviso}
            onPress={abrirMolestias}
            accessibilityLabel={Platform.OS === "web" ? undefined : `Ver molestias de ${nombre}`}
            accessibilityHint={molestias.join(". ")}
          >
            <View style={s.textos}>
              {molestias.map((molestia, indice) => (
                <Text key={cliente.molestiasAbiertas[indice]!.id} style={s.avisoTexto}>
                  {molestia}
                </Text>
              ))}
            </View>
            <Icono nombre="adelante" color={tema.aviso} tamano={16} />
          </Pulsable>
        ) : (
          molestias.map((molestia, indice) => (
            <Text key={cliente.molestiasAbiertas[indice]!.id} style={s.avisoTexto}>
              {molestia}
            </Text>
          ))
        )}
        {compacta && descenso && <Text style={s.avisoTexto}>Descenso en {descenso.nombre}</Text>}
        {ejercicios.length > 0 && (
          <Aparicion style={s.marcas}>
            {ejercicios.map((ejercicio) => {
              const serie = ejercicio.mejorSerie
              const comparacion = comparacionLegible(ejercicio)
              const textoSerie = serieLegible(ejercicio)
              const texto = (
                <View style={s.textos}>
                  <Text style={s.ejercicioNombre}>{ejercicio.nombre}</Text>
                  <Text style={s.serie}>{textoSerie}</Text>
                  {comparacion && <Text style={s.tenue}>{comparacion}</Text>}
                  {(ejercicio.estado || ejercicio.record) && (
                    <View style={s.estados}>
                      {ejercicio.estado && (
                        <Text style={[s.estado, ejercicio.estado === "Baja" && s.aviso]}>
                          {ejercicio.estado}
                        </Text>
                      )}
                      {ejercicio.record && <Text style={s.estado}>Récord</Text>}
                    </View>
                  )}
                </View>
              )
              if (!serie)
                return (
                  <View key={ejercicio.ejercicioId} style={s.ejercicio}>
                    {texto}
                  </View>
                )
              const fecha = fechaLegible(serie.fecha)
              return (
                <Pulsable
                  key={ejercicio.ejercicioId}
                  style={s.ejercicio}
                  accessibilityHint={`Abre la sesión de ${nombre}`}
                  accessibilityLabel={
                    Platform.OS === "web"
                      ? undefined
                      : [
                          `Abrir sesión de ${nombre}`,
                          ejercicio.nombre,
                          textoSerie,
                          comparacion,
                          ejercicio.estado,
                          ejercicio.record ? "Récord" : null,
                          fecha,
                        ]
                          .filter(Boolean)
                          .join(". ")
                  }
                  onPress={() =>
                    abrir({
                      pathname: "/entrenamiento/[id]",
                      params: { id: serie.sesionId, nombre, marca: ejercicio.ejercicioId },
                    })
                  }
                >
                  {texto}
                  <View style={s.enlaceSerie}>
                    <Text style={s.fecha}>{fecha}</Text>
                    <Icono nombre="adelante" tamano={18} color={tema.textoTenue} />
                  </View>
                </Pulsable>
              )
            })}
          </Aparicion>
        )}
      </View>
      {soloPlan ? (
        <Pulsable
          style={s.plan}
          accessibilityLabel={`Crear plan para ${nombre}`}
          onPress={crearPlan}
        >
          <Text style={s.planTexto}>Crear plan</Text>
        </Pulsable>
      ) : (
        ((!compacta && fila.conMolestias) ||
          sinPlan ||
          descenso ||
          verSemana ||
          (hayMarcas && !compacta)) && (
          <View style={s.acciones}>
            {!compacta && fila.conMolestias && (
              <BotonEnlace
                texto="Ver molestias"
                etiquetaAccesible={`Ver molestias de ${nombre}`}
                onPress={abrirMolestias}
              />
            )}
            {sinPlan && (
              <BotonEnlace
                texto="Crear plan"
                etiquetaAccesible={`Crear plan para ${nombre}`}
                onPress={crearPlan}
              />
            )}
            {verSemana && (
              <BotonEnlace
                texto="Ver semana"
                etiquetaAccesible={`Ver semana de ${nombre}`}
                onPress={() =>
                  abrir({ pathname: "/entrenador/cliente/[id]/entrenos", params: { id } })
                }
              />
            )}
            {descenso && (
              <BotonEnlace
                texto="Ver descenso"
                etiquetaAccesible={`Ver descenso en ${descenso.nombre} de ${nombre}`}
                onPress={() =>
                  abrir({
                    pathname: "/entrenador/cliente/[id]/ejercicio/[ejercicioId]",
                    params: { id, ejercicioId: descenso.ejercicioId },
                  })
                }
              />
            )}
            {hayMarcas && !compacta && (
              <BotonEnlace
                texto="Ver todos"
                etiquetaAccesible={`Ver todos los ejercicios de ${nombre}`}
                onPress={() =>
                  abrir({
                    pathname: "/entrenador/cliente/[id]/progreso",
                    params: { id },
                  })
                }
              />
            )}
          </View>
        )
      )}
    </View>
  )
})

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    avatar: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 22,
      backgroundColor: tema.superficieAlta,
    },
    avatarAviso: { backgroundColor: tema.acentoSuave },
    inicial: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.texto },
    fraccion: { ...tipo.cifras, ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto },
    pista: { marginLeft: 56, height: 4, backgroundColor: tema.borde, borderRadius: 2 },
    tarjeta: { borderRadius: radio.campo },
    atencion: {
      backgroundColor: tema.superficie,
      borderLeftWidth: 3,
      borderColor: tema.avisoBorde,
      paddingHorizontal: 12,
    },
    compacta: { borderBottomWidth: 1, borderColor: tema.borde, borderRadius: 0 },
    contenidoCompacto: { gap: 2, paddingVertical: 9 },
    enlaceAviso: {
      minHeight: 44,
      marginLeft: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    soloPlan: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: espacio[8],
      borderLeftWidth: 0,
      borderBottomWidth: 1,
      borderColor: tema.borde,
      paddingHorizontal: 0,
      paddingBottom: 0,
      backgroundColor: "transparent",
      borderRadius: 0,
    },
    fichaPlan: { flexGrow: 1, flexBasis: 154, minWidth: 0 },
    plan: {
      minHeight: 44,
      borderRadius: radio.pastilla,
      paddingHorizontal: espacio[12],
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: tema.acentoSuave,
    },
    planTexto: { ...tipo.secundario, fontFamily: tema.fuenteBoton, color: tema.acento },
    marcas: { gap: espacio[12] },
    contenido: { borderRadius: radio.campo, paddingVertical: 10, gap: espacio[12] },
    fila: { flexDirection: "row", alignItems: "center", gap: espacio[8], flexWrap: "wrap" },
    accesoFicha: {
      minWidth: 0,
      flexGrow: 1,
      flexBasis: 154,
      minHeight: 44,
      justifyContent: "center",
    },
    desplegar: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: espacio[4],
      paddingHorizontal: espacio[8],
      borderRadius: radio.campo,
    },
    desplegada: { backgroundColor: tema.acentoSuave },
    cabecera: { flexDirection: "row", gap: espacio[12], alignItems: "center" },
    textos: { flex: 1, minWidth: 0, gap: espacio[4] },
    nombre: { ...tipo.fila, color: tema.texto },
    tenue: { ...tipo.secundario, color: tema.textoTenue },
    ejercicio: {
      borderTopWidth: 1,
      borderTopColor: tema.borde,
      paddingTop: espacio[12],
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[8],
    },
    enlaceSerie: { alignItems: "flex-end", gap: espacio[8], maxWidth: "32%" },
    fecha: { ...tipo.secundario, textAlign: "right", color: tema.textoTenue },
    ejercicioNombre: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.textoSecundario },
    serie: { ...tipo.fila, ...tipo.cifras, color: tema.texto },
    estados: { flexDirection: "row", flexWrap: "wrap", gap: espacio[12] },
    estado: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.acento },
    aviso: { color: tema.aviso },
    avisoTexto: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.aviso },
    acciones: {
      borderTopWidth: 1,
      borderTopColor: tema.borde,
      paddingBottom: espacio[4],
      flexDirection: "row",
      flexWrap: "wrap",
      gap: espacio[12],
    },
  }),
)
