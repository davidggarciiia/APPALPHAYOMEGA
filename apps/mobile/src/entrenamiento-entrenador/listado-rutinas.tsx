import { useCallback, useContext, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { StyleSheet, Text, View, useWindowDimensions } from "react-native"
import type { RutinaGuardada } from "@alpha-omega/shared"
import {
  detallePlantilla,
  duplicarRutina,
  RutinaModificada,
  type ApiRutinas,
  type FilaRutina,
} from "./api-rutinas"
import {
  AvisoDeError,
  BotonSecundario,
  BotonPrincipal,
  SubirFormulario,
} from "../componentes/formulario"
import { Buscador } from "../componentes/buscador"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { crearEstilos } from "../tema"
import { faltaDe } from "../lib/errores"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { fichasDelPatron } from "./cargar-rutina"
import { BotonExportarRutina } from "./pdf/boton"
import { EstadoVacio } from "../componentes/estado-vacio"
import { TarjetaRutina } from "./tarjeta-rutina"
import { useBiblioteca, POR_PAGINA } from "./use-biblioteca"

type Props = { api: ApiRutinas } & (
  | { modo?: "elegir"; elegir: (r: RutinaGuardada) => void; catalogo?: never; crear?: never }
  | {
      modo: "editar"
      elegir: (r: FilaRutina) => void
      catalogo: Pick<ApiDeCatalogo, "leer" | "lote">
      crear?: () => void
    }
)

/** Editar abre por id. Solo elegir para un plan, duplicar o exportar necesitan el documento. */
export function ListadoDeRutinas({ api, elegir, modo, catalogo, crear }: Props): React.JSX.Element {
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const subir = useContext(SubirFormulario)
  const { datos, fallo, actualizando, texto, cambiar, confirmar, pagina, ir, refrescar } =
    useBiblioteca(api)
  const [abierta, desplegar] = useState<string | null>(null)
  const [leyendo, leer] = useState<string | null>(null)
  const [duplicando, duplicarId] = useState<string | null>(null)
  const [aviso, anunciar] = useState("")
  const [error, informar] = useState("")
  const seleccion = useRef<AbortController | null>(null)
  const enCurso = useRef(false)
  const editar = modo === "editar"
  const enLinea = width / fontScale >= 310
  const alternar = useCallback((id: string) => desplegar((prev) => (prev === id ? null : id)), [])
  const cancelar = useCallback(() => {
    seleccion.current?.abort()
    seleccion.current = null
    leer(null)
  }, [])
  useFocusEffect(
    useCallback(() => {
      cancelar()
      return () => {
        seleccion.current?.abort()
        seleccion.current = null
      }
    }, [api, cancelar]),
  )

  const restablecer = () => {
    cancelar()
    desplegar(null)
    informar("")
    anunciar("")
  }
  const buscar = (t: string) => {
    restablecer()
    cambiar(t)
  }
  const paginar = (n: number) => {
    restablecer()
    ir(n)
    if (editar) subir()
  }
  const alElegir = useCallback(
    (fila: FilaRutina) => {
      if (seleccion.current || enCurso.current) return
      if (modo === "editar") {
        elegir(fila)
        return
      }
      if ("patron" in fila) {
        elegir(fila)
        return
      }
      const controlador = new AbortController()
      seleccion.current = controlador
      leer(fila.id)
      informar("")
      void detallePlantilla(api, fila, controlador.signal)
        .then((r) => {
          if (controlador.signal.aborted) return
          elegir(r)
        })
        .catch((causa) => {
          if (controlador.signal.aborted) return
          informar(
            causa instanceof RutinaModificada
              ? causa.message
              : faltaDe(causa, "No se pudo abrir la plantilla. Vuelve a elegirla.").texto,
          )
          if (causa instanceof RutinaModificada) refrescar()
        })
        .finally(() => {
          if (seleccion.current === controlador) {
            seleccion.current = null
            leer(null)
          }
        })
    },
    [api, modo, elegir, refrescar],
  )

  const duplicar = async (r: FilaRutina) => {
    if (enCurso.current || seleccion.current) return
    enCurso.current = true
    duplicarId(r.id)
    anunciar("")
    informar("")
    try {
      const copia = await duplicarRutina(api, r.id, r.revision)
      anunciar("Rutina duplicada: «" + copia.nombre + "».")
      desplegar(null)
      ir(0)
      refrescar()
      subir()
    } catch (causa) {
      informar(
        causa instanceof RutinaModificada
          ? causa.message
          : faltaDe(
              causa,
              "No se pudo duplicar «" +
                r.nombre +
                "». Comprueba que sus ejercicios siguen publicados y reintenta.",
            ).texto,
      )
      if (causa instanceof RutinaModificada) refrescar()
    } finally {
      enCurso.current = false
      duplicarId(null)
    }
  }
  const bloquear = actualizando || !!fallo || leyendo !== null || duplicando !== null
  // Sin ninguna rutina no hay qué buscar: queda un solo botón, el que crea la primera.
  const sinRutinas = datos?.total === 0 && !actualizando && !fallo && !texto.trim()
  return (
    <View style={s.lista}>
      {!(sinRutinas && crear) && (
        <View style={crear && enLinea ? s.barra : s.lista}>
          <Buscador
            etiqueta="Buscar rutina"
            placeholder="Buscar rutina"
            texto={texto}
            cambiar={buscar}
            confirmar={confirmar}
            maximo={120}
            enFila={!!crear && enLinea}
            actualizando={actualizando}
          />
          {crear && (
            <BotonPrincipal
              texto="+ Nueva"
              etiquetaAccesible="+ Nueva rutina"
              onPress={crear}
              compacto
              sinMargen
            />
          )}
        </View>
      )}
      {aviso !== "" && (
        <Text style={s.aviso} accessibilityLiveRegion="polite">
          {aviso}
        </Text>
      )}
      {error !== "" && <AvisoDeError mensaje={error} />}
      {fallo && (
        <>
          <AvisoDeError mensaje={fallo.texto} />
          {fallo.reintentable && (
            <BotonSecundario texto="Reintentar rutinas" onPress={refrescar} sinMargen />
          )}
        </>
      )}
      {datos && datos.total > 0 && (
        <Text style={s.cuenta} accessibilityLiveRegion="polite">
          {datos.total === 1 ? "1 rutina" : datos.total + " rutinas"}
          {datos.total > POR_PAGINA
            ? " · Página " + (pagina + 1) + " de " + Math.ceil(datos.total / POR_PAGINA)
            : ""}
        </Text>
      )}
      {datos && (
        <View style={[s.lista, actualizando && s.pendiente]}>
          {datos.rutinas.map((r) => (
            <TarjetaRutina
              key={r.id + ":" + r.revision}
              fila={r}
              editar={editar}
              bloqueada={bloquear}
              abierta={abierta === r.id}
              esperando={leyendo === r.id}
              elegir={alElegir}
              alternar={alternar}
            >
              {modo === "editar" && abierta === r.id && (
                <>
                  <BotonSecundario
                    texto="Duplicar"
                    etiquetaAccesible={"Duplicar " + r.nombre}
                    ocupado={duplicando === r.id}
                    deshabilitado={bloquear}
                    onPress={() => void duplicar(r)}
                    compacto
                    sinMargen
                  />
                  <BotonExportarRutina
                    nombre={r.nombre}
                    deshabilitado={bloquear}
                    preparar={async (signal) => {
                      informar("")
                      try {
                        const actual = await detallePlantilla(api, r, signal)
                        if (signal.aborted) throw new Error("Exportación cancelada.")
                        const { nombres, fichas } = await fichasDelPatron(
                          actual.patron,
                          catalogo,
                          {},
                          signal,
                        )
                        return { nombre: actual.nombre, patron: actual.patron, nombres, fichas }
                      } catch (causa) {
                        if (!signal.aborted && causa instanceof RutinaModificada) {
                          desplegar(null)
                          informar(causa.message)
                          refrescar()
                        }
                        throw causa
                      }
                    }}
                  />
                </>
              )}
            </TarjetaRutina>
          ))}
        </View>
      )}
      {datos?.total === 0 &&
        !actualizando &&
        !fallo &&
        (!sinRutinas ? (
          <View style={s.vacio}>
            <Text style={s.cuenta}>No hay rutinas con ese nombre.</Text>
            <BotonSecundario texto="Ver todas las rutinas" onPress={() => buscar("")} sinMargen />
          </View>
        ) : (
          <EstadoVacio
            icono="plan"
            titulo="Aún sin rutinas"
            texto="Guarda aquí las sesiones que repites y úsalas como plantilla al preparar un plan."
            accion={crear && { texto: "Crear mi primera rutina", pulsar: crear }}
          />
        ))}
      {!datos && !fallo && (
        <GrupoEsqueletos>
          <View
            style={s.lista}
            accessible
            accessibilityLabel="Cargando rutinas"
            accessibilityRole="progressbar"
          >
            {[0, 1, 2].map((n) => (
              <Esqueleto key={n} alto={120} radio={18} />
            ))}
          </View>
        </GrupoEsqueletos>
      )}
      {pagina > 0 && (
        <BotonSecundario
          texto="Rutinas anteriores"
          onPress={() => paginar(pagina - 1)}
          deshabilitado={actualizando}
        />
      )}
      {datos && (pagina + 1) * POR_PAGINA < datos.total && (
        <BotonSecundario
          texto="Más rutinas"
          onPress={() => paginar(pagina + 1)}
          deshabilitado={bloquear}
        />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    lista: { gap: 12 },
    barra: { flexDirection: "row", alignItems: "center", gap: 10 },
    pendiente: { opacity: 0.65 },
    cuenta: { fontFamily: tema.fuenteSemi, color: tema.textoTenue, fontSize: 14 },
    aviso: { fontFamily: tema.fuenteSemi, color: tema.exito, fontSize: 14 },
    vacio: { gap: 12, paddingVertical: 16 },
  }),
)
