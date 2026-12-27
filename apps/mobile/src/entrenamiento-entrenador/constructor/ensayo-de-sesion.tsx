import type { EjercicioPrescrito, GrupoMuscular, Prescripcion } from "@alpha-omega/shared"
import { useMemo, useRef, useState } from "react"
import { StyleSheet, Text, View } from "react-native"

import { AvisoDeshacer } from "../../componentes/aviso-deshacer"
import { BarraAjuste } from "../../componentes/barra-ajuste"
import { BotonAtras, Enlace } from "../../entrenamiento/sesion/controles"
import { desdePrescripcion, registroParaEnviar } from "../../entrenamiento/registro-modelo"
import {
  ajusteDeSerie,
  cargaDePartida,
  decimal,
  type SerieReal,
} from "../../entrenamiento/sesion/campos-serie"
import { porSecciones } from "../../entrenamiento/sesion/modelo"
import { RegistroGuiado } from "../../entrenamiento/sesion/registro-guiado"
import { TablaDelBloque } from "../../entrenamiento/tabla-del-bloque"
import { TablaSeries, type DeshacerSerie, type FocoSerie } from "../../entrenamiento/tabla-series"
import { crearEstilos } from "../../tema"

type Foco = FocoSerie & { original: SerieReal }
type Aviso = DeshacerSerie & { id: number }

/** Solo recibe la pauta. No hay identificador de sesión real, cliente HTTP ni almacén. */
export function EnsayoDeSesion({
  prescripcion,
  zonas,
  tecnica,
  volver,
}: {
  prescripcion: Prescripcion
  zonas: ReadonlyMap<string, GrupoMuscular>
  tecnica: (ejercicio: EjercicioPrescrito) => void
  volver: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const grupos = useMemo(() => porSecciones(prescripcion), [prescripcion])
  const [ejercicio, elegir] = useState(grupos[0]!.ejercicios[0]!)
  const [tabla, verTabla] = useState(false)
  const [series, actualizar] = useState(() => desdePrescripcion(prescripcion).series)
  const [foco, enfocar] = useState<Foco | null>(null)
  const [serieElegida, verSerie] = useState<string>()
  const registros = useMemo(() => new Map(series.map((f) => [f.serieId, f])), [series])
  const [aviso, avisar] = useState<Aviso | null>(null)
  const [error, explicar] = useState<{ id: string; mensaje: string } | null>(null)
  // La guía se vuelve a montar al cambiar de ejercicio. El bloqueo sigue en la sesión.
  const ultimaPulsacion = useRef(-Infinity)
  const secuencia = useRef(0)
  const actuales = useRef(series)
  const grupo = grupos.find((g) => g.seccion === (ejercicio.seccion ?? "principal"))!
  const volverAGuia = (destino: EjercicioPrescrito) => {
    elegir(destino)
    enfocar(null)
    explicar(null)
    verTabla(false)
  }
  const elegirEjercicio = (destino: EjercicioPrescrito) => {
    verSerie(undefined)
    volverAGuia(destino)
  }
  const editar = (nuevo: FocoSerie | null) => {
    const original = actuales.current.find((serie) => serie.serieId === nuevo?.serieId)
    enfocar(nuevo && original ? { ...nuevo, original } : null)
  }
  const cambiar = (id: string, cambio: Partial<SerieReal>): boolean => {
    const siguientes = actuales.current.map((serie) =>
      serie.serieId === id ? { ...serie, ...cambio } : serie,
    )
    if (cambio.hecha) {
      try {
        registroParaEnviar(prescripcion, { series: siguientes, notas: "" })
      } catch {
        explicar({
          id,
          mensaje: siguientes.find((r) => r.serieId === id)?.peso
            ? "Revisa los valores de la serie"
            : "Falta el peso",
        })
        return false
      }
    }
    explicar(null)
    actuales.current = siguientes
    actualizar(siguientes)
    return true
  }
  const notificar = (nuevo: DeshacerSerie) => avisar({ ...nuevo, id: ++secuencia.current })
  const real = foco && registros.get(foco.serieId)
  const ajuste =
    foco && real
      ? ajusteDeSerie(
          ejercicio,
          real,
          foco.celda,
          cargaDePartida(ejercicio, registros, real.serieId),
        )
      : null
  const avisoVisible = aviso && !ajuste && (
    <AvisoDeshacer
      key={aviso.id}
      id={aviso.id}
      mensaje={aviso.mensaje}
      detalle={aviso.detalle?.(series)}
      alExpirar={() => avisar(null)}
      alDeshacer={() => {
        avisar(null)
        aviso.deshacer()
      }}
      animarPlazo={false}
    />
  )
  const errorPara = (ej: EjercicioPrescrito) =>
    error && ej.series.some((serie) => serie.id === error.id) ? error.mensaje : undefined
  return (
    <View style={s.raiz}>
      <View style={s.cabecera}>
        <BotonAtras etiqueta="Volver a la vista del cliente" onPress={volver} />
        <View style={s.textos}>
          <Text style={s.titulo}>Prueba de registro</Text>
          <Text style={s.aviso}>Al salir se descartan las series.</Text>
        </View>
        {tabla && <Enlace texto="Una serie" onPress={() => volverAGuia(ejercicio)} />}
      </View>
      {tabla ? (
        <>
          <TablaDelBloque
            key={grupo.seccion}
            ejercicios={grupo.ejercicios}
            actual={ejercicio}
            anteriores={grupos
              .slice(0, grupos.indexOf(grupo))
              .reduce((acc, g) => acc + g.ejercicios.length, 0)}
            total={prescripcion.ejercicios.length}
            porId={registros}
            cabecera={null}
            pie={null}
            elegir={elegir}
            enfocar={volverAGuia}
            tabla={(item, etiqueta) => (
              <TablaSeries
                ejercicio={item}
                etiquetaEjercicio={etiqueta}
                series={series}
                indiceSeries={registros}
                enCurso={item.id === ejercicio.id ? serieElegida : null}
                bloqueado={!!foco}
                cambiar={(id, cambio) => {
                  if (!cambiar(id, cambio)) return false
                  elegir(item)
                  verSerie(id)
                  return true
                }}
                factorCarga={prescripcion.fase?.ajustes.factorCarga}
                verTecnica={() => tecnica(item)}
                enfocada={item.id === ejercicio.id ? foco : null}
                enfocar={(serieId, celda) => {
                  elegir(item)
                  verSerie(serieId)
                  editar({ serieId, celda })
                }}
                avisarDeshacer={notificar}
                error={errorPara(item)}
              />
            )}
          />
          {avisoVisible}
        </>
      ) : (
        <RegistroGuiado
          ultimaPulsacion={ultimaPulsacion}
          key={ejercicio.id}
          grupos={grupos}
          ejercicio={ejercicio}
          prescripcion={prescripcion}
          series={series}
          indiceSeries={registros}
          serieInicial={serieElegida}
          zonas={zonas}
          bloqueado={false}
          noTerminar={false}
          porCorregir={[]}
          recordPersonal={null}
          foco={foco}
          enfocar={editar}
          cambiar={cambiar}
          seleccionar={elegirEjercicio}
          tabla={(id) => {
            verSerie(id)
            enfocar(null)
            verTabla(true)
          }}
          avisar={notificar}
          textoFinal="Finalizar prueba"
          terminar={volver}
          verTecnica={() => tecnica(ejercicio)}
          error={errorPara(ejercicio)}
          cabecera={null}
          pie={null}
          deshacer={avisoVisible}
        />
      )}
      {ajuste && foco && (
        <BarraAjuste
          key={foco.serieId + foco.celda}
          {...ajuste}
          iniciarManual={!tabla}
          alVaciar={foco.celda === "rir" ? () => cambiar(foco.serieId, { rir: null }) : undefined}
          integrada
          margenInferior={8}
          alListo={() => enfocar(null)}
          alCambiarBorrador={(b) => {
            if (b?.invalido) cambiar(foco.serieId, foco.original)
          }}
          cambiar={(valor) =>
            cambiar(
              foco.serieId,
              foco.celda === "peso"
                ? { peso: decimal(valor) }
                : foco.celda === "cantidad"
                  ? { valor: String(valor) }
                  : { rir: valor },
            )
          }
        />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    raiz: {
      flex: 1,
      alignSelf: "center",
      width: "100%",
      maxWidth: 680,
      backgroundColor: tema.fondo,
    },
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 18,
      paddingVertical: 9,
    },
    textos: { flex: 1, minWidth: 0, gap: 3 },
    titulo: { fontFamily: tema.fuenteBoton, color: tema.acento, fontSize: 15 },
    aviso: { fontFamily: tema.fuenteTexto, color: tema.textoSecundario, fontSize: 13 },
  }),
)
