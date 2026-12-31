import { useFocusEffect, useRouter } from "expo-router"
import { useCallback, useRef, useState } from "react"
import { FlatList, StyleSheet, Switch, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import type { ResumenUsuario } from "@alpha-omega/shared"

import { Esqueleto, GrupoEsqueletos } from "../src/componentes/esqueleto"
import { EstadoVacio } from "../src/componentes/estado-vacio"
import { AvisoDeError, BotonSecundario } from "../src/componentes/formulario"
import { InsigniaDeEstado } from "../src/componentes/insignia-estado"
import { asignarCliente, leerAsignaciones, listarUsuarios, retirarCliente } from "../src/lib/api"
import { faltaDe, type Falta } from "../src/lib/errores"
import { useSesion } from "../src/sesion"
import { crearEstilos, radio, useTema } from "../src/tema"

const LIMITE = 100

type Fase = "cargando" | "sin-nutricionista" | "listo" | "error"

const SIN_FALTA: Falta = { texto: "", reintentable: true, sesionCaducada: false }

/**
 * Quien ve el nutricionista.
 *
 * El nutricionista esta subcontratado: no es de la casa. Por eso no ve nada por
 * defecto y el entrenador le va dando acceso cliente a cliente, con un
 * interruptor por persona.
 *
 * Quitar un interruptor corta el acceso en la peticion siguiente. No hay que
 * cerrarle la sesion ni esperar a que caduque nada.
 */
export default function Nutricionista(): React.JSX.Element {
  const { tema } = useTema()
  const estilos = useEstilos()
  const { estado: sesion, pedir } = useSesion()
  const router = useRouter()

  const [fase, setFase] = useState<Fase>("cargando")
  const [nutri, setNutri] = useState<ResumenUsuario | null>(null)
  const [clientes, setClientes] = useState<ResumenUsuario[]>([])
  const [asignados, setAsignados] = useState<Set<string>>(new Set())
  const [moviendo, setMoviendo] = useState<string | null>(null)
  const cambioEnCurso = useRef(false)
  const [falta, setFalta] = useState<Falta>(SIN_FALTA)
  const [intento, setIntento] = useState(0)

  const tokenAcceso = sesion.fase === "dentro" ? sesion.tokenAcceso : null

  useFocusEffect(
    useCallback(() => {
      if (tokenAcceso === null) return

      let vigente = true
      setFase("cargando")
      setFalta(SIN_FALTA)

      const cargar = async (): Promise<void> => {
        const nutricionistas = await listarUsuarios(pedir, {
          rol: "nutricionista",
          limite: LIMITE,
          desde: 0,
        })

        const primero = nutricionistas.usuarios[0]

        if (primero === undefined) {
          if (vigente) setFase("sin-nutricionista")
          return
        }

        // Hoy hay uno solo. El dia que haya dos, esta pantalla tendra que dejar
        // elegir; mientras tanto, inventar un selector para una lista de uno seria
        // un paso de mas en cada uso.
        const [cartera, reparto] = await Promise.all([
          listarUsuarios(pedir, { rol: "cliente", limite: LIMITE, desde: 0 }),
          leerAsignaciones(pedir, primero.id),
        ])

        // El reparto permite administrar toda la cartera, tambien las paginas
        // posteriores a la primera. La API limita cada peticion a cien personas.
        const todos = [...cartera.usuarios]
        while (todos.length < cartera.total) {
          if (!vigente) return
          const pagina = await listarUsuarios(pedir, {
            rol: "cliente",
            limite: LIMITE,
            desde: todos.length,
          })
          if (pagina.usuarios.length === 0) break
          todos.push(...pagina.usuarios)
        }

        if (!vigente) return

        setNutri(primero)
        setClientes(todos)
        setAsignados(new Set(reparto.clienteIds))
        setFase("listo")
      }

      cargar().catch((error: unknown) => {
        if (!vigente) return

        setFalta(faltaDe(error, "No hemos podido cargar el reparto."))
        setFase("error")
      })

      return () => {
        vigente = false
      }
    }, [tokenAcceso, pedir, intento]),
  )

  /**
   * Mueve el interruptor.
   *
   * La pantalla se pinta con lo que se pidio y se revierte si el servidor dice
   * que no. Un interruptor que se queda quieto medio segundo se vuelve a pulsar,
   * y entonces se ha asignado y retirado a la vez.
   */
  async function alternar(cliente: ResumenUsuario, dar: boolean): Promise<void> {
    if (tokenAcceso === null || nutri === null || cambioEnCurso.current) return

    cambioEnCurso.current = true
    setFalta(SIN_FALTA)
    setMoviendo(cliente.id)
    setAsignados((previos) => conCambio(previos, cliente.id, dar))

    try {
      if (dar) {
        await asignarCliente(pedir, nutri.id, cliente.id)
      } else {
        await retirarCliente(pedir, nutri.id, cliente.id)
      }
    } catch (error) {
      setFalta(faltaDe(error, "No hemos podido cambiar el acceso."))
      // Una respuesta perdida no demuestra que el servidor no escribio. Se
      // exige recargar antes de mostrar otra vez el estado de los permisos.
      setFase("error")
    } finally {
      cambioEnCurso.current = false
      setMoviendo(null)
    }
  }

  if (fase === "cargando") {
    return (
      <View
        style={estilos.lista}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Cargando el reparto"
        accessibilityState={{ busy: true }}
      >
        <GrupoEsqueletos>
          <Esqueleto alto={112} radio={radio.tarjeta} />
          {[0, 1, 2, 3].map((n) => (
            <Esqueleto key={n} alto={60} radio={radio.tarjeta} />
          ))}
        </GrupoEsqueletos>
      </View>
    )
  }

  if (fase === "error") {
    return (
      <View style={estilos.lista}>
        <AvisoDeError mensaje={falta.texto} />
        {falta.reintentable && (
          <BotonSecundario
            texto="Reintentar"
            onPress={() => {
              setFase("cargando")
              setIntento((n) => n + 1)
            }}
          />
        )}
      </View>
    )
  }

  if (fase === "sin-nutricionista") {
    return (
      <EstadoVacio
        icono="nutricion"
        titulo="Aún sin nutricionista"
        texto="Crea su perfil y decide después a qué clientes ve. Hasta que tú lo decidas no verá nada de nadie."
        accion={{
          texto: "Crear su perfil",
          pulsar: () =>
            router.push({ pathname: "/cliente/nuevo", params: { rol: "nutricionista" } }),
        }}
      />
    )
  }

  const nombreNutri = [nutri?.nombre, nutri?.apellidos].filter(Boolean).join(" ")

  return (
    <SafeAreaView edges={["bottom", "left", "right"]} style={estilos.pantalla}>
      <View style={estilos.ficha}>
        <Text style={estilos.nombreNutri}>{nombreNutri}</Text>
        <Text style={estilos.correo}>{nutri?.email}</Text>
        <Text style={estilos.detalle}>
          {`Ve a ${String(asignados.size)} de tus ${String(clientes.length)} clientes. Del resto no ve nada: ni dieta, ni peso, ni medidas.`}
        </Text>
      </View>

      {falta.texto !== "" && <AvisoDeError mensaje={falta.texto} />}

      <FlatList
        data={clientes}
        keyExtractor={(cliente) => cliente.id}
        contentContainerStyle={estilos.lista}
        renderItem={({ item }) => {
          const tiene = asignados.has(item.id)
          const nombre = [item.nombre, item.apellidos].filter(Boolean).join(" ")

          return (
            <View style={estilos.fila}>
              <View style={estilos.datos}>
                <Text style={estilos.nombre} numberOfLines={1}>
                  {nombre}
                </Text>
                <InsigniaDeEstado estado={item.estado} />
              </View>

              <Switch
                value={tiene}
                onValueChange={(dar) => void alternar(item, dar)}
                disabled={moviendo !== null}
                trackColor={{ false: tema.borde, true: tema.acento }}
                thumbColor={tema.texto}
                accessibilityLabel={`${nombre}. ${tiene ? "El nutricionista lo ve" : "El nutricionista no lo ve"}`}
              />
            </View>
          )
        }}
        ListEmptyComponent={
          <Text style={estilos.vacio}>
            Todavía no tienes clientes que asignarle. Da de alta al primero desde tu cartera.
          </Text>
        }
      />
    </SafeAreaView>
  )
}

/** Devuelve un conjunto nuevo: React no repinta si le das el mismo objeto. */
function conCambio(previos: Set<string>, id: string, dentro: boolean): Set<string> {
  const siguiente = new Set(previos)

  if (dentro) {
    siguiente.add(id)
  } else {
    siguiente.delete(id)
  }

  return siguiente
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    pantalla: { flex: 1 },
    ficha: {
      marginHorizontal: 20,
      marginTop: 4,
      padding: 16,
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      gap: 4,
    },
    nombreNutri: { ...tipo.titulo, color: tema.texto },
    correo: { ...tipo.secundario, color: tema.textoTenue },
    detalle: { ...tipo.secundario, color: tema.textoTenue, marginTop: 8 },
    lista: { padding: 20, gap: 10 },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      paddingVertical: 8,
      paddingHorizontal: 16,
      minHeight: 60,
      gap: 12,
    },
    datos: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
    nombre: { fontFamily: tema.fuenteTexto, color: tema.texto, fontSize: 16, flexShrink: 1 },
    vacio: {
      fontFamily: tema.fuenteTexto,
      color: tema.textoTenue,
      fontSize: 14,
      textAlign: "center",
      lineHeight: 20,
      marginTop: 40,
    },
  }),
)
