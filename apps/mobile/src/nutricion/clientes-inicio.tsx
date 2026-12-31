import { useMemo, useState } from "react"
import { useRouter } from "expo-router"
import { StyleSheet, Text, View, useWindowDimensions } from "react-native"
import type { ClienteAsignado } from "@alpha-omega/shared"
import citricos from "../../assets/citricos.webp"
import { FotoPortada } from "../componentes/foto-portada"
import { Icono } from "../componentes/iconos"
import { Pestanas } from "../componentes/piezas"
import { Pulsable } from "../componentes/pulsable"
import { fechaLegible } from "../entrenamiento/fechas"
import { crearEstilos, marca, oscuro, radio, useTema } from "../tema"
import { BuscarCliente, EstadoAsignados, Iniciales } from "./accesos-cliente"
import {
  normalizar,
  filtrarClientes,
  MINIMO_PARA_BUSCAR,
  nombreCompleto,
  rutaFicha,
  SECCIONES_FICHA,
  type SeccionFicha,
} from "./asignados"
import { useAsignados } from "./use-asignados"
import { useRelojDieta } from "./use-reloj-dieta"

function Portada({ total }: { total: number }): React.JSX.Element {
  const { hoy } = useRelojDieta()
  const router = useRouter()
  const { width } = useWindowDimensions()
  const s = useEstilos()
  return (
    <Pulsable
      onPress={() => router.push("/mis-clientes")}
      style={[s.portada, width >= 600 && s.amplia]}
    >
      <FotoPortada fuente={citricos} />
      <Text style={s.fecha}>{fechaLegible(hoy).replace(",", " ·")}</Text>
      <View>
        <Text style={[s.titulo, width >= 600 && s.grande]}>Mis clientes</Text>
        <Text style={s.leyenda} accessibilityLiveRegion="polite">
          {total === 0
            ? "Aún no tienes clientes asignados"
            : total === 1
              ? "1 cliente asignado"
              : total + " clientes asignados"}
        </Text>
      </View>
      <View style={s.ver}>
        <Text style={s.verTexto}>Ver lista</Text>
        <Icono nombre="adelante" color={oscuro.tema.sobreAcento} tamano={18} />
      </View>
    </Pulsable>
  )
}

/** El destino cambia para todos los accesos rápidos, sin cargar dietas en segundo plano. */
function AccesoDirecto({ clientes }: { clientes: ClienteAsignado[] }): React.JSX.Element {
  const router = useRouter()
  const { tema } = useTema()
  const s = useEstilos()
  const [seccion, elegir] = useState<SeccionFicha>("pauta")
  const [busqueda, buscar] = useState("")
  const [limite, ampliar] = useState(3)
  const { pendientes, nombres } = useMemo(() => {
    const nombres = new Map<string, number>()
    let pendientes = 0
    for (const cliente of clientes) {
      if (cliente.estado === "pendiente") pendientes++
      const nombre = normalizar(nombreCompleto(cliente))
      nombres.set(nombre, (nombres.get(nombre) ?? 0) + 1)
    }
    return { pendientes, nombres }
  }, [clientes])
  const candidatos = useMemo(() => filtrarClientes(clientes, busqueda), [clientes, busqueda])
  const mas = candidatos.length - limite
  return (
    <View style={s.lista}>
      <View style={s.fila}>
        <Text style={s.subtitulo} accessibilityRole="header">
          Acceso directo
        </Text>
        {pendientes > 0 && (
          <Pulsable
            style={s.pendientes}
            onPress={() =>
              router.push({ pathname: "/mis-clientes", params: { estado: "pendiente" } })
            }
          >
            <Text style={s.pendiente}>
              {pendientes === 1 ? "1 cuenta pendiente" : pendientes + " cuentas pendientes"}
            </Text>
            <Icono nombre="adelante" color={tema.acento} tamano={15} />
          </Pulsable>
        )}
      </View>
      <Pestanas variante="pil" opciones={SECCIONES_FICHA} activa={seccion} cambiar={elegir} />
      {clientes.length >= MINIMO_PARA_BUSCAR && (
        <BuscarCliente
          busqueda={busqueda}
          cambiar={(valor) => {
            buscar(valor)
            ampliar(3)
          }}
        />
      )}
      <View>
        {candidatos.slice(0, limite).map((cliente) => {
          const nombre = nombreCompleto(cliente)
          return (
            <Pulsable
              key={cliente.id}
              style={s.cliente}
              accessibilityHint={"Abre su " + seccion}
              onPress={() => router.push(rutaFicha(cliente, seccion))}
            >
              <Iniciales cliente={cliente} />
              <View style={s.datos}>
                <Text style={s.nombre}>{nombre}</Text>
                {(nombres.get(normalizar(nombre)) ?? 0) > 1 && (
                  <Text style={s.secundario}>{cliente.email}</Text>
                )}
                {cliente.estado === "pendiente" && (
                  <Text style={s.secundario}>Cuenta pendiente</Text>
                )}
              </View>
              <Icono nombre="adelante" color={tema.texto} tamano={18} />
            </Pulsable>
          )
        })}
        {!candidatos.length && (
          <Text style={s.sinCoincidir} accessibilityLiveRegion="polite">
            Ningún cliente coincide con lo que buscas.
          </Text>
        )}
        {busqueda.trim() === "" && mas > 0 && (
          <Pulsable style={s.mas} onPress={() => ampliar((n) => n + 5)}>
            <Text style={s.boton}>{"Ver " + Math.min(mas, 5) + " más"}</Text>
          </Pulsable>
        )}
        {limite > 3 && (
          <Pulsable style={s.mas} onPress={() => ampliar(3)}>
            <Text style={s.boton}>Ver menos</Text>
          </Pulsable>
        )}
        {busqueda.trim() !== "" && mas > 0 && (
          <Pulsable style={s.mas} onPress={() => ampliar((n) => n + 5)}>
            <Text style={s.boton}>Ver más resultados ({mas})</Text>
          </Pulsable>
        )}
      </View>
    </View>
  )
}

export function ClientesInicio(): React.JSX.Element | null {
  const { cuenta, clientes, falta, actualizar } = useAsignados()
  const s = useEstilos()
  if (!cuenta) return null
  if (!clientes) return <EstadoAsignados falta={falta} actualizar={actualizar} />
  return (
    <View style={s.grupo}>
      <Portada total={clientes.length} />
      {clientes.length > 0 ? (
        <AccesoDirecto key={cuenta} clientes={clientes} />
      ) : (
        <View style={s.lista}>
          <Text style={s.subtitulo} accessibilityRole="header">
            Tu primera asignación
          </Text>
          <Text style={s.explicacion}>
            Cuando el entrenador te asigne un cliente, aquí podrás abrir su pauta, revisar el
            seguimiento y consultar su historial.
          </Text>
          <Pulsable style={s.mas} onPress={actualizar}>
            <Text style={s.boton}>Actualizar lista</Text>
          </Pulsable>
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: 18 },
    portada: {
      minHeight: 178,
      marginHorizontal: -20,
      paddingHorizontal: 20,
      paddingVertical: 18,
      backgroundColor: oscuro.tema.fondo,
      justifyContent: "center",
      alignItems: "flex-start",
      gap: 10,
    },
    amplia: { minHeight: 220, gap: 16 },
    fecha: { ...tipo.micro, color: marca.luz, letterSpacing: 1.45 },
    titulo: {
      fontFamily: tema.fuentePortada,
      textTransform: "uppercase",
      fontSize: 40,
      lineHeight: 46,
      letterSpacing: -0.5,
      color: oscuro.tema.texto,
    },
    grande: { fontSize: 56, lineHeight: 64 },
    leyenda: { ...tipo.cuerpo, color: oscuro.tema.texto, fontFamily: tema.fuenteSemi },
    ver: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 18,
      borderRadius: radio.pastilla,
      backgroundColor: marca.marfil,
    },
    verTexto: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: oscuro.tema.sobreAcento },
    lista: { gap: 10 },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: 8,
      justifyContent: "space-between",
    },
    subtitulo: { ...tipo.seccion, color: tema.texto },
    pendientes: { flexDirection: "row", alignItems: "center", gap: 3 },
    pendiente: { fontSize: 13, fontFamily: tema.fuenteSemi, color: tema.acento },
    cliente: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 66,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: tema.borde,
    },
    datos: { flex: 1, gap: 2 },
    nombre: { ...tipo.cuerpo, color: tema.texto, fontFamily: tema.fuenteSemi },
    secundario: { ...tipo.secundario, color: tema.textoTenue },
    mas: {
      alignItems: "center",
      justifyContent: "center",
      alignSelf: "center",
      paddingHorizontal: 16,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      borderRadius: radio.pastilla,
      marginTop: 12,
    },
    boton: { ...tipo.secundario, fontFamily: tema.fuenteBoton, color: tema.texto },
    explicacion: { ...tipo.cuerpo, color: tema.textoTenue },
    sinCoincidir: {
      ...tipo.cuerpo,
      color: tema.textoTenue,
      textAlign: "center",
      paddingVertical: 16,
    },
  }),
)
