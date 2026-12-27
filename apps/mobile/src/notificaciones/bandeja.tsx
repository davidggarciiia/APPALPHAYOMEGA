import { useState, useMemo } from "react"
import { useRouter, type Href } from "expo-router"
import { StyleSheet, Text, View } from "react-native"
import type { AvisoSeguimiento } from "@alpha-omega/shared"
import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { NovedadesEntrenamiento } from "../entrenamiento/novedades"
import { useEntrenamiento } from "../entrenamiento/use-entrenamiento"
import { AvisosSeguimiento } from "../seguimiento/valoraciones-novedades"
import { useValoraciones } from "../seguimiento/use-valoraciones"
import { useSesion } from "../sesion"
import { EstadoVacio } from "../componentes/estado-vacio"
import { Pulsable } from "../componentes/pulsable"
import { espacio, radio, crearEstilos } from "../tema"
import { totalSinLeer, useNotificaciones } from "./contexto"
import { AvisosReservas } from "./avisos-reservas"
import { contadoresEntrenamiento, type BuzonCliente } from "./cargar"

/** Lleva al cliente a la parte de Progreso a la que se refiere el aviso (lo lee la propia pantalla). */
function destinoEnProgreso(tipo: AvisoSeguimiento["tipo"]): Href {
  if (tipo === "fotosSolicitadas") return "/progreso?abrir=fotos"
  if (tipo === "valoracionPublicada" || tipo === "valoracionCorregida")
    return "/progreso?abrir=valoraciones"
  return "/progreso"
}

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
      return { cliente, sinLeer, fecha }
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
  const api = useEntrenamiento()
  const seguimiento = useValoraciones()
  const router = useRouter()
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [limite, setLimite] = useState(POR_TRAMO)
  const { todos, pendientes } = useMemo(() => prepararBandeja(buzon?.clientes), [buzon?.clientes])
  if (!buzon || estado.fase !== "dentro") return null
  const modo = estado.usuario.rol === "entrenador" ? "entrenador" : "cliente"
  const filtrar = modo === "entrenador" && pendientes.length > 0 && pendientes.length < todos.length
  const visibles = filtrar && soloPendientes ? pendientes : todos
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
      {sinLeer > 0 && !faltanReservas && !buzon.error && (
        <BotonSecundario
          texto="Marcar todo como leído"
          etiquetaAccesible={`Marcar todo como leído, ${sinLeer} sin leer`}
          ocupado={buzon.marcando}
          deshabilitado={buzon.cargando}
          onPress={() => void buzon.marcarTodoLeido()}
        />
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
      {buzon.clientes !== null && visibles.length === 0 && !faltanReservas && !buzon.error && (
        <EstadoVacio
          icono="notificaciones"
          titulo="Todo al día"
          texto={
            modo === "entrenador"
              ? "No tienes notificaciones. Aquí verás lo que envían tus clientes: entrenos, molestias y fotos."
              : "Aquí verás tus reservas, los cambios de plan, las valoraciones y las solicitudes de fotos."
          }
        />
      )}
      {filtrar && (
        <View style={s.filtros}>
          {[
            { texto: "Todos", cantidad: todos.length, filtro: false },
            { texto: "Con pendientes", cantidad: pendientes.length, filtro: true },
          ].map(({ texto, cantidad, filtro }) => (
            <Pulsable
              key={texto}
              accessibilityLabel={`${texto}, ${cantidad} ${cantidad === 1 ? "cliente" : "clientes"}`}
              accessibilityState={{ selected: soloPendientes === filtro }}
              style={[s.filtro, soloPendientes === filtro && s.seleccion]}
              onPress={() => {
                setSoloPendientes(filtro)
                setLimite(POR_TRAMO)
              }}
            >
              <Text style={[s.etiqueta, soloPendientes === filtro && s.activa]}>
                {texto} · {cantidad}
              </Text>
            </Pulsable>
          ))}
        </View>
      )}
      {visibles.slice(0, limite).map(({ cliente, sinLeer: cuenta }) => (
        <View key={cliente.id} style={s.grupo}>
          {modo === "entrenador" && (
            <View style={s.encabezado}>
              <Text style={s.nombre} accessibilityRole="header">
                {cliente.nombre}
              </Text>
              {cuenta > 0 && <Text style={s.cuenta}>{cuenta} sin leer</Text>}
            </View>
          )}
          {modo === "cliente" && cliente.reservas && (
            <AvisosReservas
              clienteId={cliente.id}
              listado={cliente.reservas}
              actualizar={buzon.actualizarReservas}
              accesoRevocado={buzon.accesoRevocado}
              bloqueado={buzon.marcando || buzon.cargando}
            />
          )}
          {modo === "cliente" &&
            !!cliente.reservas?.avisos.length &&
            contadoresEntrenamiento(cliente.entrenamiento).total > 0 && (
              <Text accessibilityRole="header" style={s.nombre}>
                Entrenamiento
              </Text>
            )}
          <NovedadesEntrenamiento
            clienteId={cliente.id}
            api={api}
            inicial={cliente.entrenamiento}
            accesoRevocado={buzon.accesoRevocado}
            alLeer={(id) => buzon.confirmarEntrenamiento(cliente.id, id)}
            abrir={(id) =>
              router.push({
                pathname: "/entrenamiento/[id]",
                params: { id, ...(modo === "entrenador" ? { nombre: cliente.nombre } : {}) },
              })
            }
          />
          {modo === "cliente" &&
            !!cliente.reservas?.avisos.length &&
            cliente.seguimiento.avisos.length > 0 && (
              <Text accessibilityRole="header" style={s.nombre}>
                Seguimiento
              </Text>
            )}
          <AvisosSeguimiento
            clienteId={cliente.id}
            api={seguimiento}
            inicial={cliente.seguimiento}
            accesoRevocado={buzon.accesoRevocado}
            modo={modo}
            alLeer={(listado) => buzon.confirmarSeguimiento(cliente.id, listado)}
            abrir={(aviso) =>
              modo === "cliente"
                ? router.push(destinoEnProgreso(aviso.tipo))
                : router.push({
                    pathname: "/entrenador/cliente/[id]",
                    params: { id: cliente.id, pestana: "progreso" },
                  })
            }
          />
        </View>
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
    lista: { gap: espacio[24] },
    grupo: { gap: espacio[12] },
    encabezado: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: espacio[8],
      flexWrap: "wrap",
    },
    nombre: { ...tipo.fila, color: tema.texto, flexShrink: 1 },
    cuenta: { ...tipo.secundario, ...tipo.cifras, color: tema.acento, fontFamily: tema.fuenteSemi },
    filtros: { flexDirection: "row", gap: espacio[8], flexWrap: "wrap" },
    filtro: {
      borderRadius: radio.pastilla,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      paddingHorizontal: espacio[12],
      justifyContent: "center",
    },
    seleccion: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    etiqueta: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.texto },
    activa: { color: tema.acento },
  }),
)
