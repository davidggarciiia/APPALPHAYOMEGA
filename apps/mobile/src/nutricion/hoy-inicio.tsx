import { useCallback, useRef, useState } from "react"
import { randomUUID } from "expo-crypto"
import { useFocusEffect } from "expo-router"
import { Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native"
import { Avance } from "../componentes/avance"
import { ConfirmarSeleccion } from "../componentes/confirmar-seleccion"
import { Pulsable } from "../componentes/pulsable"
import type {
  CambiarDia,
  ConfiguracionSeguimiento,
  DiaDeSeguimiento,
  Suplemento,
} from "@alpha-omega/shared"

import { AvisoDeError, BotonEnlace } from "../componentes/formulario"
import { Aviso } from "../componentes/aviso"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Icono } from "../componentes/iconos"
import { useRefrescoDePantalla } from "../componentes/refresco-pantalla"
import { almacenDispositivo } from "../entrenamiento/almacen-dispositivo"
import { fechaLegible, sumarDias } from "../entrenamiento/fechas"
import { faltaDe, type Falta } from "../lib/errores"
import { espacio, radio, crearEstilos, useTema } from "../tema"
import { leerCinturaDia } from "../seguimiento/resumen-medidas"
import type { ApiSeguimiento } from "../seguimiento/api"
import { miles, pesoLegible, suenoLegible } from "../seguimiento/modelo"
import type { ApiNutricion } from "./api"
import { copiaTrasFallo, verificarTitular } from "./acceso-dieta"
import { useRelojDieta } from "./use-reloj-dieta"
import { cambioDeSuplemento, suplementoTomado } from "./hoy-modelo"

import { EditarIndicador } from "./editar-indicador"
import { cmLegible, type Dato } from "./indicador-diario"
export { leerHorasYMinutos } from "./indicador-diario"

const DATOS = { peso: "pesoKg", pasos: "pasos", sueno: "suenoMin", cintura: "cinturaCm" } as const
type Pedido = keyof typeof DATOS

/** Hasta cuándo se puede volver atrás para apuntar un olvido. */
const DIAS_ATRAS = 7

/** Lo que el entrenador pide apuntar hoy, en el orden visible que eligió. */
function pedidosDeHoy(configuracion: ConfiguracionSeguimiento, diaSemana: number): Pedido[] {
  return configuracion.indicadores.filter((indicador): indicador is Pedido => {
    if (indicador === "fuerza" || indicador === "pruebas") return false
    const pauta = configuracion.registrosSolicitados.find((r) => r.indicador === indicador)
    return pauta !== undefined && (pauta.frecuencia === "diaria" || pauta.diaSemana === diaSemana)
  })
}

type PropsHoyInicio = {
  clienteId: string
  seguimiento: Pick<
    ApiSeguimiento,
    "configuracion" | "dias" | "cambiarDia" | "medidas" | "registrarMedida" | "cinturaDia"
  >
  nutricion: Pick<ApiNutricion, "vigente">
  objetivoPasos: number | null
}

/** «Hoy» de Inicio: datos diarios, cintura pautada y suplementos de la dieta publicada. */
export function HoyInicio(props: PropsHoyInicio): React.JSX.Element {
  const { hoy } = useRelojDieta()
  const [elegida, setElegida] = useState<string | null>(null)
  // Al cambiar de pantalla o de día se vuelve a hoy: nadie apunta sin querer en un día anterior.
  useFocusEffect(useCallback(() => () => setElegida(null), [hoy]))
  const fecha = elegida ?? hoy
  return (
    <View style={{ gap: espacio[4] }}>
      <HoyDeCuenta
        key={JSON.stringify([props.clienteId, fecha])}
        {...props}
        fecha={fecha}
        pasado={fecha !== hoy}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
        {fecha > sumarDias(hoy, -DIAS_ATRAS) && (
          <BotonEnlace
            texto={fecha === hoy ? "Apuntar un día anterior" : "Día anterior"}
            onPress={() => setElegida(sumarDias(fecha, -1))}
          />
        )}
        {fecha !== hoy && <BotonEnlace texto="Volver a hoy" onPress={() => setElegida(null)} />}
      </View>
    </View>
  )
}

function HoyDeCuenta({
  clienteId,
  seguimiento,
  nutricion,
  objetivoPasos,
  fecha,
  pasado,
}: PropsHoyInicio & { fecha: string; pasado: boolean }): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const [dia, setDia] = useState<DiaDeSeguimiento | null>(null)
  const [diaCargado, setDiaCargado] = useState(false)
  const [configuracion, setConfiguracion] = useState<ConfiguracionSeguimiento | null>(null)
  // `undefined` mientras no se han leído las medidas de hoy.
  const [cintura, setCintura] = useState<number | null | undefined>(undefined)
  // Un reintento del mismo valor reutiliza la operación: el servidor no guarda dos medidas.
  const operacionCintura = useRef<{ id: string; cm: number } | null>(null)
  const [suplementos, setSuplementos] = useState<Suplemento[]>([])
  const [suplementosDeCopia, setSuplementosDeCopia] = useState(false)
  const [editando, setEditando] = useState<Dato | null>(null)
  const [error, setError] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const guardando = useRef(false)
  const versionDia = useRef(0)
  const versionCintura = useRef(0)
  const diaSemana = new Date(`${fecha}T00:00:00Z`).getUTCDay() || 7

  const [falloCarga, setFalloCarga] = useState<Falta | null>(null)
  const [intento, setIntento] = useState(0)
  useRefrescoDePantalla(() => setIntento((n) => n + 1))
  // Una denegación invalida todas las lecturas y guardados anteriores del día.
  const acceso = useRef(0)
  const retirarAcceso = useCallback((fallo: Falta) => {
    acceso.current += 1
    operacionCintura.current = null
    setEditando(null)
    setError("")
    setDia(null)
    setDiaCargado(false)
    setCintura(undefined)
    setConfiguracion(null)
    setSuplementos([])
    setSuplementosDeCopia(false)
    setFalloCarga(fallo)
  }, [])

  useFocusEffect(
    useCallback(() => {
      const peticion = new AbortController()
      const { signal } = peticion
      const version = acceso.current
      const vigente = () => !signal.aborted && version === acceso.current
      const fallo = (causa: unknown, respaldo: string, actual = true) => {
        if (!vigente()) return
        const falta = faltaDe(causa, respaldo)
        if (!falta.reintentable) {
          retirarAcceso(falta)
          peticion.abort()
        } else if (actual) setFalloCarga(falta)
      }
      // Al volver a Inicio mantenemos la tarjeta mientras se actualiza.
      setFalloCarga(null)
      seguimiento
        .configuracion(clienteId, signal)
        .then((configuracion) => {
          if (!vigente()) return
          setConfiguracion(configuracion)
          if (!pedidosDeHoy(configuracion, diaSemana).includes("cintura")) {
            setCintura(undefined)
            return
          }
          const lecturaCintura = versionCintura.current
          leerCinturaDia(seguimiento, clienteId, fecha, signal)
            .then((cintura) => {
              if (vigente() && lecturaCintura === versionCintura.current) setCintura(cintura)
            })
            .catch((causa) =>
              fallo(
                causa,
                `No se pudo cargar la cintura de ${pasado ? "ese día" : "hoy"}. Revisa la conexión.`,
                lecturaCintura === versionCintura.current,
              ),
            )
        })
        .catch((causa) =>
          fallo(causa, "No se pudo cargar el seguimiento pautado. Revisa la conexión."),
        )
      const lecturaDia = versionDia.current
      seguimiento
        .dias(clienteId, fecha, fecha, signal)
        .then(({ dias }) => {
          if (vigente() && lecturaDia === versionDia.current) {
            setDia(dias[0] ?? null)
            setDiaCargado(true)
          }
        })
        .catch((causa) =>
          fallo(
            causa,
            `No se pudieron cargar los registros de ${pasado ? "ese día" : "hoy"}. Revisa la conexión.`,
            lecturaDia === versionDia.current,
          ),
        )
      nutricion
        .vigente(clienteId, signal)
        .then(({ dieta }) => {
          if (!vigente()) return
          verificarTitular(dieta, clienteId)
          setSuplementos(dieta?.documento.suplementos ?? [])
          setSuplementosDeCopia(false)
        })
        .catch(async (causa) => {
          if (!vigente()) return
          const copia = await copiaTrasFallo(causa, almacenDispositivo, clienteId)
          if (!vigente()) return
          setSuplementos(copia?.dieta?.documento.suplementos ?? [])
          setSuplementosDeCopia(copia !== null)
        })
      return () => peticion.abort()
    }, [seguimiento, nutricion, clienteId, fecha, pasado, diaSemana, intento, retirarAcceso]),
  )

  const guardarCon = async (
    accion: (vigente: () => boolean) => Promise<void>,
  ): Promise<boolean> => {
    if (guardando.current) return false
    const version = acceso.current
    const vigente = () => version === acceso.current
    guardando.current = true
    setOcupado(true)
    setError("")
    try {
      await accion(vigente)
      return vigente()
    } catch (fallo) {
      if (!vigente()) return false
      const falta = faltaDe(fallo, "No se pudo guardar. Revisa la conexión.")
      if (falta.reintentable) setError(falta.texto)
      else retirarAcceso(falta)
      return false
    } finally {
      guardando.current = false
      setOcupado(false)
    }
  }
  const guardar = async (cambio: CambiarDia): Promise<boolean> =>
    diaCargado &&
    guardarCon(async (vigente) => {
      // Solo las escrituras del día invalidan su recarga; la cintura va por medidas.
      versionDia.current += 1
      try {
        const actualizado = await seguimiento.cambiarDia(clienteId, fecha, cambio)
        if (vigente()) setDia(actualizado)
      } finally {
        versionDia.current += 1
      }
    })
  const guardarCintura = (cinturaCm: number): Promise<boolean> =>
    guardarCon(async (vigente) => {
      if (operacionCintura.current?.cm !== cinturaCm)
        operacionCintura.current = { id: randomUUID(), cm: cinturaCm }
      versionCintura.current += 1
      try {
        const medida = await seguimiento.registrarMedida(clienteId, {
          operacionId: operacionCintura.current.id,
          fecha,
          pesoKg: null,
          cinturaCm,
          grasaPct: null,
          alturaCm: null,
        })
        if (!vigente()) return
        operacionCintura.current = null
        setCintura(medida.cinturaCm)
      } finally {
        versionCintura.current += 1
      }
    })
  const verValor = (dato: Dato) =>
    dato === "cinturaCm" ? (cintura ?? null) : (dia?.[dato] ?? null)
  const indicadoresHoy = configuracion ? pedidosDeHoy(configuracion, diaSemana) : []
  const total = indicadoresHoy.length + suplementos.length
  const completados =
    indicadoresHoy.filter((pedido) => verValor(DATOS[pedido]) !== null).length +
    suplementos.filter((s) => suplementoTomado(s, dia)).length
  const completos = total > 0 && completados === total
  const cargandoInicial = (!configuracion || !diaCargado) && !falloCarga
  const datosListos =
    configuracion && diaCargado && (!indicadoresHoy.includes("cintura") || cintura !== undefined)
  // En móviles estrechos caben tres accesos. Con letra ampliada recuperan la fila completa.
  const ancho = (Math.min(width, 820) - 40) / fontScale
  const cantidad = indicadoresHoy.length
  const enPares = cantidad === 4 && ancho < 4 * 106
  const columnas = enPares ? 2 : cantidad
  const compacto = columnas > 1 && ancho >= columnas * (enPares ? 118 : 92)
  const estrecho = compacto && ancho < columnas * 106
  const fila = (
    dato: Dato,
    nombre: string,
    valor: string | null,
    posicion: number,
    cargado = diaCargado,
  ): React.JSX.Element => (
    <Pulsable
      key={dato}
      style={[
        s.fila,
        compacto && s.columna,
        estrecho && s.estrecha,
        compacto && enPares && s.mitad,
        compacto && posicion % columnas !== 0 && s.divisor,
        (compacto ? posicion >= columnas : posicion > 0) && s.separada,
      ]}
      accessibilityRole="button"
      accessibilityLabel={
        Platform.OS === "web" ? undefined : `${nombre}: ${valor ?? "sin apuntar"}. Cambiar`
      }
      accessibilityState={{ disabled: ocupado || !cargado }}
      disabled={ocupado || !cargado}
      onPress={() => {
        setError("")
        setEditando(dato)
      }}
    >
      <View style={compacto ? s.datosColumna : s.datosFila}>
        <View style={s.rotulo}>
          <Icono nombre={dato} tamano={17} color={tema.acento} />
          <Text style={compacto ? s.nombreCorto : s.nombre}>{nombre}</Text>
        </View>
        <Text style={[valor === null ? s.apuntar : s.valor, estrecho && s.valorEstrecho]}>
          {compacto && dato === "pasos" && dia?.pasos != null
            ? miles(dia.pasos)
            : (valor ?? "Apuntar")}
        </Text>
        {!compacto && <Icono nombre="adelante" tamano={16} color={tema.textoTenue} />}
      </View>
      {dato === "pasos" && objetivoPasos !== null && objetivoPasos > 0 && (
        <View style={s.objetivo}>
          <View style={s.pista} accessible={false}>
            <Avance actual={dia?.pasos ?? 0} total={objetivoPasos} />
          </View>
          {compacto && <Text style={s.meta}>Meta {miles(objetivoPasos)}</Text>}
        </View>
      )}
    </Pulsable>
  )

  return (
    <View style={s.contenido}>
      {(cargandoInicial || indicadoresHoy.length > 0 || suplementos.length > 0) && (
        <View style={s.cabecera}>
          <Text style={s.titulo} accessibilityRole="header">
            {pasado ? `Registro del ${fechaLegible(fecha)}` : "Registro diario"}
          </Text>
          {datosListos && total > 0 && (
            <View
              style={s.estado}
              accessible
              accessibilityRole="progressbar"
              accessibilityLiveRegion="polite"
              accessibilityLabel="Registro diario"
              accessibilityValue={{
                min: 0,
                max: total,
                now: completados,
                text: completados + " de " + total + " registros completados",
              }}
            >
              {completos ? (
                <ConfirmarSeleccion>
                  <Icono nombre="hecho" color={tema.exito} tamano={16} />
                </ConfirmarSeleccion>
              ) : (
                <View style={[s.pista, s.pistaResumen]} aria-hidden>
                  <Avance actual={completados} total={total} />
                </View>
              )}
              <Text style={[s.cuenta, completos && s.listo]}>
                {completados} de {total}
              </Text>
            </View>
          )}
        </View>
      )}
      {cargandoInicial ? (
        <View
          accessible
          accessibilityLabel={pasado ? "Cargando registros" : "Cargando registros de hoy"}
          accessibilityState={{ busy: true }}
        >
          <GrupoEsqueletos>
            <View style={s.carga}>
              <Esqueleto alto={24} ancho="64%" />
              <Esqueleto alto={24} ancho="82%" />
              <Esqueleto alto={24} ancho="58%" />
            </View>
          </GrupoEsqueletos>
        </View>
      ) : (
        (indicadoresHoy.length > 0 || suplementos.length > 0) && (
          <View style={s.tarjeta}>
            {indicadoresHoy.length > 0 && (
              <View style={[compacto && s.columnas, compacto && enPares && s.pares]}>
                {indicadoresHoy.map((indicador, n) => {
                  if (indicador === "peso")
                    return fila(
                      "pesoKg",
                      "Peso",
                      dia?.pesoKg != null ? pesoLegible(dia.pesoKg) : null,
                      n,
                    )
                  if (indicador === "pasos")
                    return fila(
                      "pasos",
                      "Pasos",
                      dia?.pasos != null
                        ? `${miles(dia.pasos)}${objetivoPasos ? ` / ${miles(objetivoPasos)}` : ""}`
                        : null,
                      n,
                    )
                  if (indicador === "sueno")
                    return fila(
                      "suenoMin",
                      "Sueño",
                      dia?.suenoMin != null ? suenoLegible(dia.suenoMin) : null,
                      n,
                    )
                  return fila(
                    "cinturaCm",
                    "Cintura",
                    cintura != null ? cmLegible(cintura) : null,
                    n,
                    cintura !== undefined,
                  )
                })}
              </View>
            )}
            {suplementos.map((suplemento, indice) => {
              const tomado = suplementoTomado(suplemento, dia)
              return (
                <Pulsable
                  key={suplemento.nombre}
                  style={[
                    s.fila,
                    s.filaSuplemento,
                    (indicadoresHoy.length > 0 || indice > 0) && s.separada,
                  ]}
                  accessibilityRole="checkbox"
                  aria-checked={tomado}
                  accessibilityLabel={suplemento.nombre}
                  accessibilityState={{
                    checked: tomado,
                    disabled: ocupado || !diaCargado || suplementosDeCopia,
                  }}
                  disabled={ocupado || !diaCargado || suplementosDeCopia}
                  onPress={() => void guardar(cambioDeSuplemento(suplemento, !tomado, dia))}
                >
                  <View style={s.suplemento}>
                    <Text style={s.nombre}>{suplemento.nombre}</Text>
                    {suplemento.dosis && <Text style={s.dosis}>{suplemento.dosis}</Text>}
                  </View>
                  <View style={[s.casilla, tomado && s.casillaHecha]}>
                    {tomado && (
                      <ConfirmarSeleccion>
                        <Icono nombre="hecho" color={tema.sobreExito} tamano={16} />
                      </ConfirmarSeleccion>
                    )}
                  </View>
                </Pulsable>
              )
            })}
          </View>
        )
      )}
      {suplementosDeCopia && suplementos.length > 0 && (
        <Aviso mensaje="Suplementos de la copia guardada · solo lectura." />
      )}
      {!cargandoInicial &&
        configuracion &&
        indicadoresHoy.length === 0 &&
        suplementos.length === 0 &&
        !falloCarga &&
        error === "" && (
          <Text style={s.dosis}>
            {pasado
              ? `Para el ${fechaLegible(fecha)} no había registros pautados.`
              : "Hoy no tienes registros pautados en esta pantalla."}
          </Text>
        )}
      {falloCarga && (
        <Aviso
          tipo="error"
          mensaje={falloCarga.texto}
          alReintentar={falloCarga.reintentable ? () => setIntento((n) => n + 1) : undefined}
        />
      )}
      {ocupado && (
        <Text style={s.anuncio} accessibilityLiveRegion="polite">
          Guardando…
        </Text>
      )}
      {error !== "" && editando === null && <AvisoDeError mensaje={error} />}
      {editando && (
        <EditarIndicador
          key={editando}
          dato={editando}
          dia={pasado ? fechaLegible(fecha) : undefined}
          actual={verValor(editando)}
          ocupado={ocupado}
          fallo={error}
          limpiarFallo={() => setError("")}
          cerrar={() => {
            setError("")
            setEditando(null)
          }}
          guardar={(valor) =>
            editando === "cinturaCm"
              ? valor === null
                ? Promise.resolve(false)
                : guardarCintura(valor)
              : guardar({ [editando]: valor })
          }
        />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    titulo: { ...tipo.seccion, color: tema.texto },
    contenido: { gap: espacio[12] },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      paddingHorizontal: espacio[16],
    },
    carga: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      padding: espacio[16],
      gap: espacio[24],
    },
    fila: {
      minHeight: 56,
      paddingVertical: espacio[12],
      justifyContent: "center",
      gap: espacio[8],
    },
    columnas: { flexDirection: "row", marginHorizontal: -12, paddingVertical: 12 },
    columna: { flex: 1, paddingVertical: 4, paddingHorizontal: 10, justifyContent: "flex-start" },
    estrecha: { paddingHorizontal: 6 },
    valorEstrecho: { fontSize: 15 },
    pares: { flexWrap: "wrap", paddingVertical: 4 },
    mitad: { flexGrow: 0, flexShrink: 0, flexBasis: "50%", paddingVertical: 10 },
    objetivo: { gap: 4 },
    meta: { fontFamily: tema.fuenteTexto, fontSize: 12, color: tema.textoTenue },
    divisor: { borderLeftWidth: 1, borderLeftColor: tema.borde },
    datosColumna: { gap: 6 },
    rotulo: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
    nombreCorto: { ...tipo.secundario, fontFamily: tema.fuenteSemi, flexShrink: 1 },
    datosFila: {
      flexWrap: "wrap",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: espacio[12],
    },
    filaSuplemento: { flexDirection: "row", alignItems: "center" },
    pista: { height: 4, backgroundColor: tema.borde, borderRadius: 2, overflow: "hidden" },
    separada: { borderTopWidth: 1, borderTopColor: tema.borde },
    nombre: { ...tipo.cuerpo, color: tema.texto, flexShrink: 1 },
    suplemento: { flex: 1, gap: 2 },
    dosis: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
    valor: {
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontSize: 16,
      fontVariant: ["tabular-nums"],
    },
    apuntar: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 15 },
    cabecera: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
    },
    estado: { flexDirection: "row", alignItems: "center", gap: 8 },
    cuenta: {
      fontSize: 14,
      fontFamily: tema.fuenteSemi,
      fontVariant: ["tabular-nums"],
      color: tema.textoTenue,
    },
    listo: { color: tema.exito },
    pistaResumen: { width: 52 },
    casilla: {
      width: 28,
      height: 28,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: tema.bordeFuerte,
      alignItems: "center",
      justifyContent: "center",
    },
    casillaHecha: { borderColor: tema.exito, backgroundColor: tema.exito },
    anuncio: { position: "absolute", left: -10000, width: 1, height: 1, overflow: "hidden" },
  }),
)
