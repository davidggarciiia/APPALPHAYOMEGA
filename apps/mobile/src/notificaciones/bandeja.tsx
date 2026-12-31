import { useEffect, useState, useMemo } from "react"
import { StyleSheet, Text, View } from "react-native"
import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { useSesion } from "../sesion"
import { EstadoVacio } from "../componentes/estado-vacio"
import { Buscador } from "../componentes/buscador"
import { Cascada } from "../componentes/entradas"
import { useSubrayado } from "../componentes/subrayado"
import { Pulsable } from "../componentes/pulsable"
import { Icono } from "../componentes/iconos"
import { espacio, crearEstilos, useTema } from "../tema"
import { normalizar } from "../lib/busqueda"
import { totalSinLeer, useNotificaciones } from "./contexto"
import { CanalesAvisos } from "./canales"
import { ClienteAvisos } from "./cliente-avisos"
import { contadoresEntrenamiento, type BuzonCliente } from "./cargar"

const POR_TRAMO = 6

/** Priorizar clientes con avisos sin leer y, después, la actividad más reciente.
 * Solo se monta el tramo visible, aunque la campana y la lectura cuentan a todos. */
function prepararBandeja(clientes: BuzonCliente[] | null | undefined) {
  const todos = (clientes ?? [])
    .filter(
      (c) =>
        contadoresEntrenamiento(c.entrenamiento).total > 0 ||
        c.seguimiento.avisos.length > 0 ||
        c.reservas?.avisos.length,
    )
    .map((cliente) => {
      const sinLeer = totalSinLeer([cliente])
      const fecha = Math.max(
        ...cliente.entrenamiento.novedades
          .filter((a) => a.tipo !== "sesion_revisada")
          .map((a) => Date.parse(a.creadaEn)),
        ...cliente.seguimiento.avisos.map((a) => Date.parse(a.creadoEn)),
        0,
      )
      return { cliente, sinLeer, fecha, clave: normalizar(cliente.nombre) }
    })
  todos.sort(
    (a, b) =>
      Number(b.sinLeer > 0) - Number(a.sinLeer > 0) ||
      b.fecha - a.fecha ||
      a.cliente.nombre.localeCompare(b.cliente.nombre, "es"),
  )
  return { todos, pendientes: todos.filter(({ sinLeer }) => sinLeer > 0) }
}

export function BandejaNotificaciones(): React.JSX.Element | null {
  const s = useEstilos()
  const buzon = useNotificaciones()
  const { estado } = useSesion()
  const { tema } = useTema()
  const [texto, cambiar] = useState("")
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [limite, setLimite] = useState(POR_TRAMO)
  const { todos, pendientes } = useMemo(() => prepararBandeja(buzon?.clientes), [buzon?.clientes])
  const hayDatos = buzon?.clientes != null
  useEffect(() => {
    if (!hayDatos) {
      cambiar("")
      setSoloPendientes(false)
      setLimite(POR_TRAMO)
    }
  }, [hayDatos])
  const buscar = hayDatos ? normalizar(texto).trim() : ""
  const entrenador = estado.fase === "dentro" && estado.usuario.rol === "entrenador"
  const filtrar = entrenador && todos.length > 1
  const solo = filtrar && soloPendientes
  const indicador = useSubrayado(solo ? "pendientes" : "todos")
  if (!buzon || estado.fase !== "dentro") return null
  const base = solo ? pendientes : todos
  const palabras = buscar.split(/\s+/)
  const visibles = buscar
    ? base.filter((fila) => palabras.every((p) => fila.clave.includes(p)))
    : base
  const modo = entrenador ? "entrenador" : "cliente"
  const buscador = hayDatos && entrenador && (todos.length > POR_TRAMO || !!texto)
  const sinLeer = buzon.clientes ? buzon.sinLeer : 0
  const faltanReservas = buzon.clientes?.some((cliente) => cliente.reservas === null)
  return (
    <View style={s.lista}>
      {faltanReservas && (
        <>
          <AvisoDeError mensaje="No se pudieron cargar las reservas. El contador puede estar incompleto." />
          <BotonSecundario
            texto="Reintentar"
            etiquetaAccesible="Reintentar avisos de reservas"
            ocupado={buzon.cargando}
            onPress={buzon.recargar}
          />
        </>
      )}
      {buscador && (
        <Buscador
          texto={texto}
          cambiar={(v) => {
            cambiar(v)
            setLimite(POR_TRAMO)
          }}
          etiqueta="Buscar cliente en notificaciones"
          placeholder="Buscar cliente"
          maximo={100}
        />
      )}
      {filtrar && (
        <View style={s.filtros}>
          {[
            { clave: "todos", texto: "Todos", cantidad: todos.length, filtro: false },
            {
              clave: "pendientes",
              texto: "Con pendientes",
              cantidad: pendientes.length,
              filtro: true,
            },
          ].map(({ clave, texto, cantidad, filtro }) => (
            <Pulsable
              key={clave}
              accessibilityLabel={`${texto}, ${cantidad} ${cantidad === 1 ? "cliente" : "clientes"}`}
              accessibilityState={{ selected: solo === filtro }}
              onLayout={(evento) => indicador.medir(clave, evento)}
              style={[s.filtro, solo === filtro && indicador.estatico && s.seleccion]}
              onPress={() => {
                setSoloPendientes(filtro)
                setLimite(POR_TRAMO)
              }}
            >
              <Text style={[s.etiqueta, solo === filtro && s.activa]}>
                {texto} · {cantidad}
              </Text>
            </Pulsable>
          ))}
          {indicador.linea}
        </View>
      )}
      {buscar ? (
        <View style={s.barra}>
          <Text accessibilityLiveRegion="polite" style={s.cuenta}>
            {visibles.length} {visibles.length === 1 ? "cliente" : "clientes"}
          </Text>
        </View>
      ) : filtrar && !buzon.error && !sinLeer ? (
        <View style={s.alDia}>
          <Icono nombre="hecho" color={tema.exito} tamano={16} />
          <Text style={s.cuenta} accessibilityLiveRegion="polite">
            Todo leído
          </Text>
        </View>
      ) : (
        sinLeer > 0 &&
        !faltanReservas &&
        !buzon.error && (
          <View style={s.barra}>
            <Text style={s.cuenta} aria-hidden>
              {sinLeer} sin leer
            </Text>
            <Pulsable
              accessibilityLabel={
                buzon.marcando ? "Marcando…" : `Marcar todo como leído, ${sinLeer} sin leer`
              }
              style={s.marcar}
              disabled={buzon.cargando || buzon.marcando}
              accessibilityState={{ busy: buzon.marcando }}
              onPress={() => void buzon.marcarTodoLeido()}
            >
              <Icono nombre="hecho" tamano={16} color={tema.acento} />
              <Text style={s.accion}>
                {buzon.marcando ? "Marcando…" : "Marcar todo como leído"}
              </Text>
            </Pulsable>
          </View>
        )
      )}
      {buzon.errorMarcar !== "" && <AvisoDeError mensaje={buzon.errorMarcar} />}
      {buzon.error !== "" && (
        <>
          <AvisoDeError mensaje={buzon.error} />
          <BotonSecundario
            texto="Reintentar"
            etiquetaAccesible="Reintentar notificaciones"
            ocupado={buzon.cargando}
            onPress={buzon.recargar}
          />
        </>
      )}
      {buzon.clientes === null && buzon.cargando && (
        <GrupoEsqueletos>
          <View style={s.lista}>
            {[0, 1, 2].map((i) => (
              <Esqueleto key={i} alto={72} />
            ))}
          </View>
        </GrupoEsqueletos>
      )}
      {buzon.clientes !== null &&
        visibles.length === 0 &&
        !faltanReservas &&
        !buzon.error &&
        (buscar || solo ? (
          <View style={s.lista}>
            <EstadoVacio
              icono={buscar ? "buscar" : "notificaciones"}
              titulo={buscar ? "Sin coincidencias" : "Sin pendientes"}
              texto={
                solo
                  ? "Prueba en Todos para incluir los avisos ya leídos."
                  : "Prueba con otro nombre o apellido."
              }
            />
            {solo && (
              <BotonSecundario
                texto="Buscar en todos"
                onPress={() => {
                  setSoloPendientes(false)
                  setLimite(POR_TRAMO)
                }}
              />
            )}
          </View>
        ) : (
          <EstadoVacio
            icono="notificaciones"
            titulo="Todo al día"
            texto={
              modo === "entrenador"
                ? "Aquí verás los entrenamientos, molestias y fotos que envían tus clientes."
                : "Aquí verás tus reservas, los cambios de plan, las valoraciones y las solicitudes de fotos."
            }
          />
        ))}
      {visibles.slice(0, limite).map(({ cliente, sinLeer: cuenta }, i) => (
        <Cascada key={cliente.id} orden={i}>
          {modo === "entrenador" ? (
            <ClienteAvisos cliente={cliente} sinLeer={cuenta} />
          ) : (
            <CanalesAvisos modo="cliente" cliente={cliente} />
          )}
        </Cascada>
      ))}
      {limite < visibles.length && (
        <BotonSecundario
          texto="Mostrar más clientes"
          etiquetaAccesible={`Mostrar más clientes, quedan ${visibles.length - limite}`}
          onPress={() => setLimite((n) => n + POR_TRAMO)}
        />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    lista: { gap: espacio[8] },
    alDia: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: espacio[4] },
    barra: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: espacio[4],
      flexWrap: "wrap",
    },
    cuenta: {
      ...tipo.secundario,
      ...tipo.cifras,
      color: tema.textoTenue,
      fontFamily: tema.fuenteSemi,
    },
    marcar: { flexDirection: "row", alignItems: "center", gap: espacio[4], flexShrink: 1 },
    accion: { ...tipo.secundario, color: tema.acento, fontFamily: tema.fuenteSemi, flexShrink: 1 },
    filtros: {
      flexDirection: "row",
      flexWrap: "wrap",
      borderBottomColor: tema.borde,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    filtro: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      minWidth: "40%",
      paddingHorizontal: espacio[4],
      borderBottomWidth: 2,
      borderBottomColor: "transparent",
    },
    seleccion: { borderBottomColor: tema.acento },
    etiqueta: { ...tipo.secundario, ...tipo.cifras, fontFamily: tema.fuenteSemi },
    activa: { color: tema.acento },
  }),
)
