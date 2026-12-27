import type {
  Bloque,
  Ejercicio,
  EjercicioPrescrito,
  FaseDeBloque,
  GrupoMuscular,
  Prescripcion,
} from "@alpha-omega/shared"
import { aplicarAjustesDeFase, faseDeSemana } from "@alpha-omega/shared"
import { useMemo, useState } from "react"
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native"
import { Modal } from "../../componentes/modal"
import { SafeAreaView } from "react-native-safe-area-context"

import type { ApiDeCatalogo } from "../../catalogo-ejercicios/api"
import { TecnicaEnLista } from "../../catalogo-ejercicios/tecnica-en-lista"
import { Hoja } from "../../componentes/hoja"
import { sumarDias } from "../../entrenamiento/fechas"
import { textoDeAjustes } from "../../entrenamiento/plan/ajustes-fase"
import { Pestanas } from "../../entrenamiento/plan/piezas"
import { RutinaDeLaSemana, type DiaDelPlan } from "../../entrenamiento/plan/rutina"
import { BotonAtras } from "../../entrenamiento/sesion/controles"
import { crearEstilos } from "../../tema"
import { EnsayoDeSesion } from "./ensayo-de-sesion"
import { aSesionEnRutina, faltaEnDia, type DiaDelConstructor } from "./modelo"

/** El plan como lo verá el cliente en «Tu plan», para «Ver como cliente». */
function vistaDelCliente(
  dias: DiaDelConstructor[],
  semanaInicial: string,
  clienteId: string,
  nuevoId: () => string,
  fase?: FaseDeBloque,
): DiaDelPlan[] {
  return [...dias]
    .sort((a, b) => a.diaSemana - b.diaSemana)
    .flatMap((dia): DiaDelPlan[] => {
      if (faltaEnDia(dia)) return []
      const sesion = aSesionEnRutina(dia, nuevoId)
      const nombres = new Map(dia.ejercicios.map((e) => [e.id, e.nombre]))
      const fecha = sumarDias(semanaInicial, dia.diaSemana - 1)
      const prescripcion: Prescripcion = {
        nombre: sesion.nombre,
        ...(sesion.duracion && { duracion: sesion.duracion }),
        ...(sesion.nota && { nota: sesion.nota }),
        ...(sesion.partes && { partes: sesion.partes }),
        ...(sesion.circuito && { circuito: sesion.circuito }),
        ejercicios: sesion.ejercicios.map((e) => ({
          ...e,
          nombre: nombres.get(e.id) ?? "Ejercicio",
        })),
      }
      return [
        {
          resumen: {
            agenda: {
              id: dia.id,
              clienteId,
              fechaOriginal: fecha,
              fechaActual: fecha,
              estado: "abierta",
              revision: 0,
            },
            nombre: sesion.nombre,
            enviadoEn: null,
          },
          prescripcion: aplicarAjustesDeFase(prescripcion, fase?.ajustes),
        },
      ]
    })
}

type Props = {
  nombreCliente: string
  clienteId: string
  dias: DiaDelConstructor[]
  semanaInicial: string
  semanas: number
  bloque: Bloque
  nuevoId: () => string
  leer: ApiDeCatalogo["leer"]
  fichas: Record<string, Ejercicio>
  cerrar: () => void
}

export function VistaClientePlan({
  nombreCliente,
  clienteId,
  dias,
  semanaInicial,
  semanas,
  bloque,
  nuevoId,
  leer,
  fichas,
  cerrar,
}: Props): React.JSX.Element {
  const s = useEstilos()
  const [semana, elegirSemana] = useState("1")
  const [dia, elegirDia] = useState<string | null>(null)
  const [ensayo, probar] = useState<Prescripcion | null>(null)
  const [tecnica, verTecnica] = useState<EjercicioPrescrito | null>(null)
  const fase = faseDeSemana(bloque.fases, Number(semana))
  const ajustes = textoDeAjustes(fase?.ajustes)
  const vista = useMemo(
    () =>
      vistaDelCliente(
        dias,
        sumarDias(semanaInicial, (Number(semana) - 1) * 7),
        clienteId,
        nuevoId,
        fase,
      ),
    [dias, semanaInicial, semana, clienteId, nuevoId, fase],
  )
  const zonas = useMemo(() => {
    const mapa = new Map<string, GrupoMuscular>()
    for (const d of dias)
      for (const e of d.ejercicios) {
        if (e.grupoPrincipal) mapa.set(e.ejercicioId, e.grupoPrincipal)
      }
    return mapa
  }, [dias])
  const volver = () => {
    if (tecnica) verTecnica(null)
    else if (ensayo) probar(null)
    else cerrar()
  }
  return (
    <Modal
      testID="vista-cliente"
      visible
      animationType="none"
      onRequestClose={volver}
      {...(Platform.OS === "web"
        ? { "aria-label": "Vista previa del plan", accessibilityRole: "dialog" }
        : {})}
    >
      <SafeAreaView style={s.modal}>
        {ensayo ? (
          <EnsayoDeSesion
            prescripcion={ensayo}
            zonas={zonas}
            tecnica={verTecnica}
            volver={volver}
          />
        ) : (
          <ScrollView contentContainerStyle={s.contenidoModal}>
            <View style={s.cabecera}>
              <BotonAtras etiqueta="Cerrar la vista del cliente" onPress={cerrar} />
              <Text style={s.tituloModal} accessibilityRole="header">
                Así lo verá {nombreCliente}
              </Text>
            </View>
            <Pestanas
              compactas
              opciones={Array.from({ length: semanas }, (_, i) => ({
                valor: String(i + 1),
                texto: `Semana ${i + 1}`,
                textoCorto: `S${i + 1}`,
              }))}
              activa={semana}
              cambiar={(valor) => {
                elegirSemana(valor)
                elegirDia(null)
              }}
            />
            {fase && (
              <Text style={s.tenue}>
                {fase.nombre}
                {fase.detalle ? ` · ${fase.detalle}` : ""}
              </Text>
            )}
            {ajustes && (
              <Text testID="ajustes-semana-previa" style={s.tenue}>
                {ajustes}
              </Text>
            )}
            <RutinaDeLaSemana
              dias={vista}
              elegido={dia}
              elegir={elegirDia}
              vistaPrevia
              hoy=""
              verTecnica={verTecnica}
              abrir={(id) =>
                probar(vista.find((d) => d.resumen.agenda.id === id)?.prescripcion ?? null)
              }
            />
          </ScrollView>
        )}
        {tecnica && (
          <Hoja visible titulo={tecnica.nombre} alCerrar={() => verTecnica(null)}>
            <TecnicaEnLista
              ejercicio={fichas[tecnica.ejercicioId] ?? { id: tecnica.ejercicioId }}
              leer={leer}
            />
          </Hoja>
        )}
      </SafeAreaView>
    </Modal>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    modal: { flex: 1, backgroundColor: tema.fondo },
    contenidoModal: { width: "100%", padding: 18, gap: 16, maxWidth: 720, alignSelf: "center" },
    cabecera: { flexDirection: "row", alignItems: "center", gap: 12 },
    tituloModal: {
      flex: 1,
      color: tema.texto,
      fontFamily: tema.fuentePortada,
      fontSize: 23,
      lineHeight: 31,
      textTransform: "uppercase",
    },
    tenue: { fontFamily: tema.fuenteTexto, fontSize: 14, color: tema.textoSecundario },
  }),
)
