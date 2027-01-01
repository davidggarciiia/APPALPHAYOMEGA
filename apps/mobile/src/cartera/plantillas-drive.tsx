import { useCallback, useRef, useState } from "react"
import { Text, View } from "react-native"
import { randomUUID } from "expo-crypto"
import { useFocusEffect } from "expo-router"
import type { DetalleDrive, Ejercicio, VinculosDrive } from "@alpha-omega/shared"
import { useCatalogo } from "../catalogo-ejercicios/use-catalogo"
import { useAbrirDetalle } from "../componentes/abrir-detalle"
import { Aviso } from "../componentes/aviso"
import { BotonEnlace, BotonPrincipal, BotonSecundario } from "../componentes/botones"
import { Hoja } from "../componentes/hoja"
import { Pulsable } from "../componentes/pulsable"
import { lunesDeSemana, sumarDias } from "../entrenamiento/fechas"
import { useRutinas } from "../entrenamiento-entrenador/api-rutinas"
import { fichasDelPatron } from "../entrenamiento-entrenador/cargar-rutina"
import {
  desdeSesionEnRutina,
  faltaEnDia,
  type DiaDelConstructor,
} from "../entrenamiento-entrenador/constructor/modelo"
import { VistaClientePlan } from "../entrenamiento-entrenador/constructor/vista-cliente"
import { ListadoDeRutinas } from "../entrenamiento-entrenador/listado-rutinas"
import { faltaDe } from "../lib/errores"
import { nombreCompleto, type Cambios } from "./drive"
import { useEstilosDrive } from "./estilos-drive"

type Plantilla = VinculosDrive["plantillas"][number]
type Vista = { dias: DiaDelConstructor[]; fichas: Record<string, Ejercicio> }
type Decision = { titulo: string; texto: string; accion: string; cambios: Cambios }
export function PlantillasDrive({
  detalle,
  guardar,
  ocupado,
  actualizar,
}: {
  detalle: DetalleDrive
  guardar: (c: Cambios) => void
  ocupado: boolean
  actualizar: () => void
}): React.JSX.Element {
  const s = useEstilosDrive()
  const abrir = useAbrirDetalle()
  const api = useRutinas()
  const catalogo = useCatalogo()
  const [abierta, desplegar] = useState<string>()
  const [selector, elegir] = useState(false)
  const [decision, decidir] = useState<Decision>()
  const [leyendo, leer] = useState(false)
  const [error, fallo] = useState("")
  const [vista, mostrar] = useState<Vista>()
  const control = useRef<AbortController | null>(null)
  const {
    expediente: f,
    vinculos: { plantillas },
  } = detalle
  const editable = f.estado !== "desactivado"
  const id = f.cliente_id
  const ocupadoAhora = ocupado || leyendo
  useFocusEffect(
    useCallback(
      () => () => {
        control.current?.abort()
        control.current = null
        leer(false)
        mostrar(undefined)
        elegir(false)
        decidir(undefined)
      },
      [],
    ),
  )

  async function ver(p: Plantilla) {
    if (control.current || ocupado) return
    const c = new AbortController()
    control.current = c
    leer(true)
    fallo("")
    try {
      const r = await api.leer(p.rutina_id, c.signal)
      if (c.signal.aborted) return
      if (r.id !== p.rutina_id || r.revision !== p.revision_actual)
        return fallo("La plantilla ha cambiado. Actualiza el expediente.")
      const { nombres, fichas } = await fichasDelPatron(r.patron, catalogo, {}, c.signal)
      if (c.signal.aborted) return
      const dias = r.patron.sesiones.map((d) => desdeSesionEnRutina(d, nombres, fichas))
      if (!dias.length || dias.some((d) => !!faltaEnDia(d)))
        return fallo("Faltan datos en la plantilla. Revísala antes de continuar.")
      mostrar({ dias, fichas })
    } catch (e) {
      if (!c.signal.aborted) fallo(faltaDe(e, "No se pudo cargar la semana completa.").texto)
    } finally {
      if (control.current === c) {
        control.current = null
        leer(false)
      }
    }
  }

  function proponer(rutina_id: string, revision: number, nombre: string) {
    elegir(false)
    const anterior = plantillas.find((p) => p.rutina_id === rutina_id)
    desplegar(rutina_id)
    if (anterior?.revision === revision) return
    decidir({
      titulo: anterior ? "Confirmar la revisión" : "Vincular plantilla",
      texto:
        "«" +
        nombre +
        "» quedará vinculada a " +
        nombreCompleto(f) +
        " en privado. La cuenta seguirá sin recibir avisos ni cambios en su plan.",
      accion: anterior ? "Confirmar versión revisada" : "Vincular en privado",
      cambios: { plantillas: [{ rutina_id, revision }] },
    })
  }
  return (
    <View style={s.grupo}>
      <Text style={s.nombre} accessibilityRole="header">
        Plantillas privadas · {plantillas.length}
      </Text>
      <Text style={s.tenue}>
        Comprueba la semana como la verá el cliente. Publicarla requiere otro paso.
      </Text>
      {plantillas.map((p) => {
        const actual = p.revision === p.revision_actual
        const visible =
          abierta === p.rutina_id || (plantillas.length === 1 && abierta === undefined)
        return (
          <View style={s.panel} key={p.rutina_id}>
            <Pulsable
              accessibilityRole="button"
              accessibilityState={{ expanded: visible }}
              disabled={ocupadoAhora}
              style={{ gap: 6, minHeight: 48, justifyContent: "center" }}
              onPress={() => {
                fallo("")
                desplegar(visible ? "" : p.rutina_id)
              }}
            >
              <Text style={s.nombre}>{p.nombre}</Text>
              <Text style={s.estado}>
                {!actual
                  ? "Versión nueva · Revisar"
                  : visible
                    ? "Ocultar opciones"
                    : "Ver opciones"}
              </Text>
            </Pulsable>
            {visible && (
              <>
                {!actual && (
                  <Text style={s.texto}>
                    La plantilla se ha editado desde la última vinculación. Comprueba los cambios
                    antes de usarla.
                  </Text>
                )}
                {error ? <Aviso mensaje={error} alReintentar={actualizar} /> : null}
                <BotonSecundario
                  texto="Ver como cliente"
                  ocupado={leyendo}
                  deshabilitado={ocupado}
                  onPress={() => void ver(p)}
                />
                {actual && id && editable && (
                  <BotonSecundario
                    texto="Preparar semana"
                    deshabilitado={ocupadoAhora}
                    onPress={() =>
                      abrir({
                        pathname: "/entrenador/cliente/[id]/plan",
                        params: {
                          id,
                          plantillaId: p.rutina_id,
                          revision: String(p.revision),
                          expedienteId: f.id,
                        },
                      })
                    }
                  />
                )}
                {!actual && editable && (
                  <BotonSecundario
                    texto="He revisado la nueva versión"
                    deshabilitado={ocupadoAhora}
                    onPress={() => proponer(p.rutina_id, p.revision_actual, p.nombre)}
                  />
                )}
                <View style={s.renglon}>
                  <BotonEnlace
                    texto="Editar plantilla"
                    deshabilitado={ocupadoAhora}
                    onPress={() =>
                      abrir({ pathname: "/rutinas/[id]", params: { id: p.rutina_id } })
                    }
                  />
                  {editable && (
                    <BotonEnlace
                      texto="Desvincular"
                      deshabilitado={ocupadoAhora}
                      onPress={() =>
                        decidir({
                          titulo: "Desvincular plantilla",
                          texto:
                            "Se quitará «" +
                            p.nombre +
                            "» de este expediente. Se conserva en Mis rutinas y los planes publicados quedan intactos.",
                          accion: "Desvincular del expediente",
                          cambios: { quitar: [p.rutina_id] },
                        })
                      }
                    />
                  )}
                </View>
              </>
            )}
          </View>
        )
      })}
      {editable && plantillas.length < 28 && (
        <BotonEnlace
          texto="Vincular plantilla"
          deshabilitado={ocupadoAhora}
          onPress={() => elegir(true)}
        />
      )}
      {selector && (
        <Hoja visible titulo="Vincular plantilla" alCerrar={() => elegir(false)}>
          <ListadoDeRutinas
            api={api}
            modo="elegir"
            elegir={(r) => proponer(r.id, r.revision, r.nombre)}
          />
        </Hoja>
      )}
      {decision && (
        <Hoja visible titulo={decision.titulo} alCerrar={() => decidir(undefined)}>
          <Text style={s.texto}>{decision.texto}</Text>
          <BotonPrincipal
            texto={decision.accion}
            deshabilitado={ocupadoAhora}
            onPress={() => {
              decidir(undefined)
              guardar(decision.cambios)
            }}
          />
          <BotonEnlace texto="Cancelar" onPress={() => decidir(undefined)} />
        </Hoja>
      )}
      {vista && (
        <VistaClientePlan
          nombreCliente={nombreCompleto(f)}
          clienteId={id ?? f.id}
          dias={vista.dias}
          semanaInicial={sumarDias(lunesDeSemana(), 7)}
          semanas={1}
          bloque={{ objetivos: [], fases: [], deportes: [], notas: [] }}
          nuevoId={randomUUID}
          leer={catalogo.leer}
          fichas={vista.fichas}
          cerrar={() => mostrar(undefined)}
        />
      )}
    </View>
  )
}
