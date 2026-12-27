import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { StyleSheet, Text, View } from "react-native"
import { Aparicion } from "../../componentes/aparicion"
import { Pulsable } from "../../componentes/pulsable"
import { FlechaDesplegable } from "../../componentes/flecha-desplegable"
import type { EjercicioPrescrito } from "@alpha-omega/shared"
import type { CopiaDelPlan } from "./pauta-semanal"
import { usePauta } from "./use-pauta"
import { useAccesoAFiguras } from "../../catalogo-ejercicios/figura-ejercicio"
import { useCatalogo } from "../../catalogo-ejercicios/use-catalogo"
import { AvisoDeError, BotonSecundario } from "../../componentes/formulario"
import { crearEstilos } from "../../tema"
import { almacenDispositivo } from "../almacen-dispositivo"
import type { ApiEntrenamiento } from "../api"
import { hoyAgenda, lunesDeSemana, sumarDias } from "../fechas"
import { VerTecnica } from "../ver-tecnica"
import { Guia } from "./guia"
import { Pestanas } from "./piezas"
import { SelectorDeSemana } from "./selector-semana"
import { RutinaDeLaSemana, type DiaDelPlan } from "./rutina"
import { EsqueletoEntrenamiento } from "../esqueleto-entrenamiento"

type Pestana = "rutina" | "guia"
const PESTANAS = [
  { valor: "rutina", texto: "Rutina" },
  { valor: "guia", texto: "Guía" },
] as const

/** «Tu plan»: Rutina y Guía. */
export function PlanCliente({
  clienteId,
  api,
  abrir,
  pestana: controlada,
  mostrarSelector = true,
  semanaElegida,
  elegirSemana,
}: {
  clienteId: string
  api: ApiEntrenamiento
  abrir: (id: string) => void
  pestana?: Pestana
  /** Si la pantalla que lo contiene guarda la semana, para compartirla con la agenda. */
  mostrarSelector?: boolean
  semanaElegida?: string
  elegirSemana?: (lunes: string) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [interna, setPestana] = useState<Pestana>("rutina")
  const pestana = controlada ?? interna
  const [semanaInterna, setSemanaInterna] = useState(lunesDeSemana)
  const semana = semanaElegida ?? semanaInterna
  const cambiarSemana = (dias: number): void => {
    const lunes = sumarDias(semana, dias)
    setSemanaInterna(lunes)
    elegirSemana?.(lunes)
  }
  return (
    <View style={s.contenido}>
      {controlada === undefined && (
        <Pestanas opciones={PESTANAS} activa={pestana} cambiar={setPestana} />
      )}
      {mostrarSelector && pestana !== "guia" && (
        <SelectorDeSemana semana={semana} cambiarSemana={cambiarSemana} />
      )}
      <SemanaEnPantalla
        key={clienteId + ":" + semana}
        clienteId={clienteId}
        semana={semana}
        api={api}
        abrir={abrir}
        guia={pestana === "guia"}
      />
    </View>
  )
}

function SemanaEnPantalla({
  api,
  clienteId,
  semana,
  abrir,
  guia,
}: {
  api: ApiEntrenamiento
  clienteId: string
  semana: string
  abrir: (id: string) => void
  guia: boolean
}): React.JSX.Element {
  const { datos, error, reintentable, reintentar } = usePauta(api, clienteId, semana, !guia)
  if (guia) return <Guia />
  return (
    <>
      {error !== "" && (
        <ErrorDelPlan error={error} reintentar={reintentable ? reintentar : undefined} />
      )}
      {datos !== null ? (
        <SemanaDescargada datos={datos} clienteId={clienteId} abrir={abrir} />
      ) : (
        error === "" && <EsqueletoEntrenamiento />
      )}
    </>
  )
}

function ErrorDelPlan({
  error,
  reintentar,
}: {
  error: string
  reintentar?: (() => void) | undefined
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={s.error}>
      <AvisoDeError mensaje={error} />
      {reintentar && <BotonSecundario texto="Reintentar" onPress={reintentar} />}
    </View>
  )
}

function SemanaDescargada({
  datos,
  clienteId,
  abrir,
}: {
  datos: CopiaDelPlan
  clienteId: string
  abrir: (id: string) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [elegido, setElegido] = useState<string | null>(null)
  const [indicacionesAbiertas, setIndicacionesAbiertas] = useState(false)
  const [tecnica, setTecnica] = useState<EjercicioPrescrito | null>(null)
  const abriendo = useRef(false)
  const catalogo = useCatalogo()
  const acceso = useAccesoAFiguras()
  const hoy = hoyAgenda()

  useFocusEffect(
    useCallback(() => {
      abriendo.current = false
    }, []),
  )
  const dias: DiaDelPlan[] = datos.listado.sesiones.map((resumen) => ({
    resumen,
    prescripcion: datos.prescripciones[resumen.agenda.id] ?? null,
  }))
  const abrirSesion = (id: string): void => {
    if (abriendo.current) return
    abriendo.current = true
    setElegido(null)
    abrir(id)
  }

  return (
    <View>
      {datos.plan?.bloque &&
        (datos.plan.bloque.objetivos.length > 0 || datos.plan.bloque.notas.length > 0) && (
          <View style={s.indicaciones}>
            <Pulsable
              accessibilityRole="button"
              accessibilityLabel="Indicaciones del entrenador"
              accessibilityState={{ expanded: indicacionesAbiertas }}
              onPress={() => setIndicacionesAbiertas(!indicacionesAbiertas)}
              style={s.filaIndicaciones}
            >
              <Text style={[s.indicacion, s.tituloIndicaciones]}>Indicaciones del entrenador</Text>
              <FlechaDesplegable abierta={indicacionesAbiertas} />
            </Pulsable>
            {indicacionesAbiertas && (
              <Aparicion style={s.info}>
                {[...datos.plan.bloque.objetivos, ...datos.plan.bloque.notas].map(
                  (texto, indice) => (
                    <Text key={`${indice}-${texto}`} style={s.indicacion}>
                      {texto}
                    </Text>
                  ),
                )}
              </Aparicion>
            )}
          </View>
        )}
      <RutinaDeLaSemana
        dias={dias}
        elegido={elegido}
        elegir={(id) => setElegido((actual) => (actual === id ? null : id))}
        cerrar={() => {
          setElegido(null)
          setTecnica(null)
        }}
        hoy={hoy}
        empezadas={datos.empezadas}
        verTecnica={setTecnica}
        abrir={abrirSesion}
        contenidoTecnica={
          tecnica && (
            <VerTecnica
              cuenta={clienteId}
              ejercicioId={tecnica.ejercicioId}
              nombre={tecnica.nombre}
              leer={catalogo.leer}
              almacen={almacenDispositivo}
              acceso={acceso}
              cerrar={() => setTecnica(null)}
            />
          )
        }
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    contenido: { gap: 24 },
    error: { gap: 8 },
    indicaciones: { gap: 4, marginBottom: 24 },
    info: { gap: 8, paddingVertical: 8 },
    tituloIndicaciones: { flex: 1, fontFamily: tema.fuenteBoton },
    filaIndicaciones: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 52,
      justifyContent: "center",
      borderBottomWidth: 1,
      borderBottomColor: tema.borde,
    },
    indicacion: { color: tema.texto, fontFamily: tema.fuenteTexto, fontSize: 15, lineHeight: 21 },
  }),
)
