import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { StyleSheet, Text, View } from "react-native"
import type {
  BorradorDieta,
  ComidaRegistrada,
  DiaDeSeguimiento,
  DietaPublicada,
  ListadoMedidas,
  ValoracionCorporal,
} from "@alpha-omega/shared"

import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { useSalidaProtegida } from "../componentes/salida-protegida"
import { hoyAgenda, sumarDias } from "../entrenamiento/fechas"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { Fila, Pestanas, Tarjeta, Titulo } from "../entrenamiento/plan/piezas"
import { BotonDorado, Dialogo, Enlace } from "../entrenamiento/sesion/controles"
import { faltaDe } from "../lib/errores"
import { ErrorDePermiso, ErrorDelServidor } from "../lib/http"
import type { ApiSeguimiento } from "../seguimiento/api"
import { media, miles, pesoLegible } from "../seguimiento/modelo"
import { crearEstilos } from "../tema"
import type { ApiNutricion } from "./api"
import { verificarTitular } from "./acceso-dieta"
import { aplicarPauta, type Pauta } from "./calculo"
import type { OrigenDelEditor } from "./editor-dieta"
import { registroPeriodo, resumenDeRegistro } from "./registro-periodo"
import { SeguimientoPeriodo } from "./seguimiento-periodo"
import { useRelojDieta } from "./use-reloj-dieta"
import { PanelDieta } from "./panel-dieta"
import { PautaNutricion } from "./pauta"

import { SECCIONES_FICHA as PESTANAS, type SeccionFicha as Pestana } from "./asignados"

type Datos = {
  vigente: DietaPublicada | null
  borrador: BorradorDieta | null
  medidas: ListadoMedidas | null
  /** undefined: la consulta falló; null: no hay ninguna publicada. */
  valoracion: ValoracionCorporal | null | undefined
  dias: DiaDeSeguimiento[] | null
  comidas: ComidaRegistrada[] | null
}

const sinValoracion = async (): Promise<ValoracionCorporal | null> => null

const decimal = (valor: number): string => valor.toFixed(1).replace(".", ",")
const diferencia = (valor: number, unidad: string): string =>
  `${valor > 0 ? "+" : valor < 0 ? "−" : "±"}${decimal(Math.abs(valor))} ${unidad}`

function UltimosDias({ datos, ver }: { datos: Datos; ver: () => void }): React.JSX.Element {
  const s = useEstilos()
  const hoy = hoyAgenda()
  const desde = sumarDias(hoy, -6)
  const semana = datos.dias?.filter((d) => d.fecha >= desde) ?? []
  const peso = media(semana.map((d) => d.pesoKg))
  const inicioPeso = datos.medidas?.medidas.find((m) => m.pesoKg !== null)?.pesoKg ?? null
  const cinturas = (datos.medidas?.medidas ?? []).filter((m) => m.cinturaCm !== null)
  const cintura = cinturas[cinturas.length - 1]?.cinturaCm ?? null
  const primeraCintura = cinturas[0]?.cinturaCm ?? null
  const fechas = Array.from({ length: 7 }, (_, n) => sumarDias(desde, n))
  const resumen = resumenDeRegistro(registroPeriodo(datos.vigente, datos.comidas, fechas))
  const pasos = media(semana.map((d) => d.pasos))
  const datosResumen: Array<[string, string, string | null]> = [
    [
      "Peso medio",
      datos.dias === null ? "Desconocido" : peso === null ? "—" : pesoLegible(peso),
      peso !== null && inicioPeso !== null
        ? `${diferencia(peso - inicioPeso, "kg")} frente al inicio`
        : null,
    ],
    [
      "Cintura",
      datos.medidas === null
        ? "Desconocido"
        : cintura === null
          ? "—"
          : `${decimal(cintura).replace(",0", "")} cm`,
      cintura !== null && primeraCintura !== null && cinturas.length > 1
        ? diferencia(cintura - primeraCintura, "cm")
        : null,
    ],
    [
      "Comidas hechas",
      !resumen
        ? "Desconocido"
        : resumen.esperadas === 0
          ? "—"
          : `${resumen.hechas} de ${resumen.esperadas}`,
      !resumen?.conMenu
        ? null
        : resumen.completos +
          " de " +
          resumen.conMenu +
          (resumen.conMenu === 1 ? " día completo" : " días completos"),
    ],
    [
      "Pasos medios",
      datos.dias === null ? "Desconocido" : pasos === null ? "—" : miles(Math.round(pasos)),
      null,
    ],
  ]
  return (
    <View style={s.grupo}>
      <View style={s.cabecera}>
        <Titulo>Últimos 7 días</Titulo>
        <Enlace texto="Ver seguimiento" onPress={ver} />
      </View>
      <View style={s.resumen}>
        {datosResumen.map(([nombre, valor, detalle]) => (
          <View
            key={nombre}
            style={s.dato}
            accessible
            accessibilityLabel={`${nombre}: ${valor}${detalle ? `, ${detalle}` : ""}`}
          >
            <Text style={s.tenue}>{nombre}</Text>
            <Text style={s.valorDato}>{valor}</Text>
            {detalle && <Text style={s.tenue}>{detalle}</Text>}
          </View>
        ))}
      </View>
    </View>
  )
}

function SeguimientoNutricion({ datos }: { datos: Datos }): React.JSX.Element {
  const s = useEstilos()
  const hoy = hoyAgenda()
  const fechas = Array.from({ length: 14 }, (_, n) => sumarDias(hoy, -n))
  const registros = registroPeriodo(datos.vigente, datos.comidas, fechas)
  const medidas = [...(datos.medidas?.medidas ?? [])].reverse()
  return (
    <View style={s.contenido}>
      <View style={s.grupo}>
        <Titulo>Últimos 14 días</Titulo>
        <Text style={s.tenue}>
          El recuento incluye las comidas de la dieta vigente desde su publicación. Abre un día para
          consultar sus registros.
        </Text>
        <SeguimientoPeriodo registros={registros} dias={datos.dias} hoy={hoy} />
      </View>
      <View style={s.grupo}>
        <Titulo>Medidas</Titulo>
        {datos.medidas === null ? (
          <Text style={s.tenue}>No se han podido cargar las medidas.</Text>
        ) : medidas.length === 0 ? (
          <Text style={s.tenue}>Aún no hay medidas.</Text>
        ) : (
          <Tarjeta>
            {medidas.map((m, n) => (
              <Fila key={m.id} primera={n === 0}>
                <Text style={[s.fuerte, s.fecha]}>{fechaCorta(m.fecha)}</Text>
                <Text style={[s.texto, s.flex]}>
                  {[
                    m.pesoKg !== null ? pesoLegible(m.pesoKg) : null,
                    m.cinturaCm !== null ? `cintura ${decimal(m.cinturaCm)} cm` : null,
                    m.grasaPct !== null ? `grasa ${decimal(m.grasaPct)} %` : null,
                    m.alturaCm !== null ? `${m.alturaCm} cm` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </Fila>
            ))}
          </Tarjeta>
        )}
      </View>
    </View>
  )
}

/**
 * Ficha del cliente para el nutricionista, como en el diseño: Pauta (cálculo
 * del gasto y objetivo), Seguimiento e Historial, y «Publicar cambios».
 */
export function FichaNutricion({
  clienteId,
  nombre,
  seccionInicial = "pauta",
  api,
  seguimiento,
  consultarValoracion = sinValoracion,
  nuevoId,
  editar,
}: {
  clienteId: string
  nombre: string
  seccionInicial?: Pestana
  api: ApiNutricion
  seguimiento: ApiSeguimiento
  consultarValoracion?: (clienteId: string) => Promise<ValoracionCorporal | null>
  nuevoId: () => string
  editar: (origen: OrigenDelEditor) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [pestana, setPestana] = useState<Pestana>(seccionInicial)
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState("")
  const [aviso, mostrar] = useState({ texto: "", exito: false })
  const setAviso = (texto: string, exito = false): void => mostrar({ texto, exito })
  const [intento, setIntento] = useState(0)
  const [pauta, setPauta] = useState<Pauta | string>("")
  const [confirmando, setConfirmando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const publicacion = useRef<{ operacionId: string; revision: number } | null>(null)
  const enCurso = useRef(false)
  const [pendiente, setPendiente] = useState(false)
  const [sinGuardar, setSinGuardar] = useState(false)
  const formularioInicial = useRef<string | null>(null)
  const claveFormulario = `${clienteId}-${datos?.vigente?.id ?? "sin"}-${datos?.borrador?.revision ?? 0}`
  const cambiarPauta = useCallback(
    (valor: Pauta | string) => {
      // El primer efecto de cada formulario establece la base; los siguientes son ediciones.
      if (formularioInicial.current !== claveFormulario) {
        formularioInicial.current = claveFormulario
        setSinGuardar(false)
      } else setSinGuardar(true)
      setPauta(valor)
    },
    [claveFormulario],
  )
  const { proteger, proteccion } = useSalidaProtegida(sinGuardar || pendiente || ocupado)
  const faltan =
    datos === null
      ? []
      : [
          datos.medidas === null ? "las medidas" : null,
          datos.valoracion === undefined ? "las valoraciones publicadas" : null,
          datos.dias === null ? "los registros diarios" : null,
          datos.comidas === null ? "las comidas registradas" : null,
        ].filter(Boolean)
  const { hoy } = useRelojDieta()
  const destino = typeof pauta === "string" ? undefined : pauta.destino
  const tipoObjetivo = (datos?.borrador ?? datos?.vigente)?.documento.tiposDeDia.find(
    (tipo) => tipo.id === destino,
  )
  const alcance = tipoObjetivo
    ? `Solo cambia el objetivo de ${tipoObjetivo.nombre}. El resto de los objetivos se conserva.`
    : destino === "todos"
      ? "Se sustituirán los objetivos de todos los tipos de día."
      : ""

  useFocusEffect(
    useCallback(() => {
      let vigente = true
      Promise.all([
        api.vigente(clienteId),
        api.borrador(clienteId),
        seguimiento.medidas(clienteId).catch(() => null),
        seguimiento.dias(clienteId, sumarDias(hoy, -13), hoy).catch(() => null),
        api.comidas(clienteId, sumarDias(hoy, -13), hoy).catch(() => null),
        consultarValoracion(clienteId).catch(() => undefined),
      ])
        .then(([{ dieta }, { borrador }, medidas, dias, comidas, valoracion]) => {
          if (!vigente) return
          verificarTitular(dieta, clienteId)
          verificarTitular(borrador, clienteId)
          setDatos({
            vigente: dieta,
            borrador,
            medidas,
            valoracion,
            dias: dias?.dias ?? null,
            comidas: comidas?.comidas ?? null,
          })
          setError("")
        })
        .catch((fallo: unknown) => {
          if (vigente) setError(faltaDe(fallo, "No se pudo cargar la ficha.").texto)
        })
      return () => {
        vigente = false
      }
    }, [api, seguimiento, consultarValoracion, clienteId, hoy, intento]),
  )

  const publicar = async (): Promise<void> => {
    if (
      enCurso.current ||
      datos === null ||
      (publicacion.current === null && typeof pauta === "string")
    )
      return
    enCurso.current = true
    setOcupado(true)
    setAviso("")
    try {
      if (publicacion.current === null) {
        if (typeof pauta === "string") return
        const documento = aplicarPauta(
          datos.borrador?.documento ?? datos.vigente?.documento ?? null,
          pauta,
          nuevoId,
        )
        const guardado = await api.guardar(clienteId, datos.borrador?.revision ?? 0, documento)
        verificarTitular(guardado, clienteId)
        setDatos((actual) => actual && { ...actual, borrador: guardado })
        publicacion.current = { operacionId: nuevoId(), revision: guardado.revision }
        setPendiente(true)
      }
      await api.publicar(clienteId, publicacion.current.operacionId, publicacion.current.revision)
      publicacion.current = null
      setPendiente(false)
      setConfirmando(false)
      setAviso(
        `Cambios publicados. ${nombre.split(" ")[0]} ya los ve en su pestaña Nutrición.`,
        true,
      )
      setIntento((n) => n + 1)
    } catch (fallo) {
      if (
        fallo instanceof ErrorDePermiso ||
        (fallo instanceof ErrorDelServidor &&
          fallo.codigo >= 400 &&
          fallo.codigo < 500 &&
          fallo.codigo !== 401)
      ) {
        publicacion.current = null
        setPendiente(false)
        setIntento((n) => n + 1)
      }
      setConfirmando(false)
      setAviso(faltaDe(fallo, "No se pudieron publicar los cambios. Reintenta.").texto)
    } finally {
      enCurso.current = false
      setOcupado(false)
    }
  }

  return (
    <View style={s.contenido}>
      <View style={s.titulos}>
        <Text style={s.nombre} accessibilityRole="header">
          {nombre}
        </Text>
        <Text style={s.tenue}>
          {datos?.vigente?.documento.nombre ?? (datos ? "Sin dieta publicada" : "")}
        </Text>
      </View>
      <Pestanas opciones={PESTANAS} activa={pestana} cambiar={setPestana} />
      {error === "" && faltan.length > 0 && (
        <View style={s.grupo}>
          <AvisoDeError
            mensaje={`No se han podido cargar ${faltan.join(", ")}. Esos datos son desconocidos; puedes reintentarlo.`}
          />
          <BotonSecundario
            texto="Reintentar seguimiento"
            onPress={() => setIntento((n) => n + 1)}
          />
        </View>
      )}
      {aviso.texto !== "" &&
        (aviso.exito ? (
          <Text style={s.aviso} accessibilityLiveRegion="polite">
            {aviso.texto}
          </Text>
        ) : (
          <AvisoDeError mensaje={aviso.texto} />
        ))}
      {error !== "" ? (
        <View style={s.grupo}>
          <AvisoDeError mensaje={error} />
          <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
        </View>
      ) : datos === null ? (
        <Text style={s.tenue}>Cargando la ficha…</Text>
      ) : (
        <>
          {pestana === "pauta" && !ocupado && !pendiente && (
            <BotonSecundario
              texto={
                datos.borrador
                  ? "Continuar borrador"
                  : datos.vigente
                    ? "Editar comidas y días"
                    : "Crear dieta"
              }
              onPress={() =>
                proteger(() =>
                  editar(datos.borrador ? "borrador" : datos.vigente ? "vigente" : "nueva"),
                )
              }
            />
          )}
          {pestana === "pauta" && datos.borrador && !ocupado && !pendiente && (
            <Enlace texto="Revisar y publicar dieta" onPress={() => setPestana("historial")} />
          )}
          {/* Solo se conserva este formulario puro: no contiene cámaras ni portales. */}
          <View style={[s.contenido, pestana !== "pauta" && s.oculto]}>
            <PautaNutricion
              key={claveFormulario}
              nombre={nombre}
              base={datos.borrador ?? datos.vigente}
              medidas={
                datos.valoracion === undefined && datos.medidas
                  ? { ...datos.medidas, medidas: [] }
                  : datos.medidas
              }
              valoracion={datos.valoracion ?? null}
              resumen={<UltimosDias datos={datos} ver={() => setPestana("seguimiento")} />}
              alCambiar={cambiarPauta}
              bloqueado={ocupado || pendiente}
            />
            {pendiente && (
              <Text style={s.falta}>
                La publicación está pendiente de confirmar. Reintenta para confirmar los mismos
                cambios antes de editar.
              </Text>
            )}
            {typeof pauta === "string" && pauta !== "" && <Text style={s.falta}>{pauta}</Text>}
            <BotonDorado
              texto="Publicar cambios"
              ocupado={ocupado}
              onPress={() => typeof pauta !== "string" && setConfirmando(true)}
            />
            <Enlace
              texto="Editar comidas y días de la dieta"
              onPress={() => setPestana("historial")}
            />
          </View>
          {pestana === "seguimiento" ? (
            <SeguimientoNutricion datos={datos} />
          ) : pestana === "historial" && (pendiente || ocupado) ? (
            <View style={s.grupo}>
              <Text style={s.texto}>
                Termina la publicación de la pauta antes de cambiar el borrador.
              </Text>
              <Enlace texto="Volver a Pauta" onPress={() => setPestana("pauta")} />
            </View>
          ) : pestana === "historial" ? (
            <PanelDieta
              proteger={proteger}
              clienteId={clienteId}
              api={api}
              nuevoId={nuevoId}
              editar={(origen) => proteger(() => editar(origen))}
              alCambiar={() => setIntento((n) => n + 1)}
            />
          ) : null}
        </>
      )}
      {proteccion}
      <Dialogo
        visible={confirmando}
        titulo="¿Publicar los cambios?"
        texto={`${alcance} ${nombre.split(" ")[0]} verá la dieta actualizada en Nutrición.`.trim()}
        confirmar={ocupado ? "Publicando…" : "Publicar cambios"}
        cancelar="Cancelar"
        alConfirmar={() => void (ocupado ? undefined : publicar())}
        alCancelar={() => setConfirmando(false)}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    oculto: { display: "none" },
    contenido: { gap: 16 },
    grupo: { gap: 12 },
    cabecera: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    titulos: { gap: 4 },
    nombre: {
      color: tema.texto,
      fontFamily: tema.fuentePortada,
      fontSize: 32,
      lineHeight: 40,
      textTransform: "uppercase",
    },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
    texto: { color: tema.texto, fontFamily: tema.fuenteTexto, fontSize: 14 },
    fuerte: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 14 },
    flex: { flex: 1 },
    fecha: { width: 64 },
    falta: { color: tema.aviso, fontFamily: tema.fuenteTexto, fontSize: 14 },
    aviso: {
      backgroundColor: tema.exitoSuave,
      color: tema.texto,
      borderRadius: 12,
      padding: 12,
      fontFamily: tema.fuenteBoton,
    },
    resumen: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    dato: {
      flexGrow: 1,
      flexBasis: "45%",
      backgroundColor: tema.superficie,
      borderRadius: 16,
      padding: 14,
      gap: 4,
    },
    valorDato: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 20 },
  }),
)
