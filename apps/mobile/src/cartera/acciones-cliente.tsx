import type { Href } from "expo-router"
import { StyleSheet, Text, View } from "react-native"
import type { ResumenUsuario } from "@alpha-omega/shared"

import { Hoja } from "../componentes/hoja"
import { Icono, type NombreIcono } from "../componentes/iconos"
import { InsigniaDeEstado } from "../componentes/insignia-estado"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, espacio, useTema } from "../tema"

type Accion = {
  texto: string
  icono: NombreIcono
  destino: Href
}

/**
 * Son accesos de lectura o a editores. Ninguno cambia la cuenta, reenvía
 * la invitación ni crea registros desde el listado.
 */
function acciones({ id, estado }: ResumenUsuario, nombre: string): Accion[] {
  const acceso: Accion = {
    texto: estado === "pendiente" ? "Datos y activación" : "Datos y acceso",
    icono: "perfil",
    destino: { pathname: "/entrenador/cliente/[id]", params: { id, datos: "1" } },
  }
  if (estado === "desactivado") return [acceso]
  const valoraciones: Accion = {
    texto: "Valoraciones",
    icono: "cinturaCm",
    destino: { pathname: "/entrenador/cliente/[id]/valoraciones", params: { id } },
  }
  const plan: Accion = {
    texto: "Plan de entrenamiento",
    icono: "ejercicios",
    destino: { pathname: "/entrenador/cliente/[id]/plan", params: { id } },
  }
  const drive: Accion = {
    texto: "Expediente de Drive",
    icono: "leads",
    destino: { pathname: "/entrenador/cliente/[id]/drive", params: { id } },
  }
  // Una invitación pendiente ya permite preparar la ficha y el primer plan.
  if (estado === "pendiente") return [acceso, drive, valoraciones, plan]
  return [
    {
      texto: "Ver semana",
      icono: "entreno",
      destino: { pathname: "/entrenador/cliente/[id]/entrenos", params: { id } },
    },
    {
      texto: "Agenda",
      icono: "plan",
      destino: { pathname: "/reservas", params: { clienteId: id, nombre } },
    },
    valoraciones,
    {
      texto: "Progreso",
      icono: "progreso",
      destino: { pathname: "/entrenador/cliente/[id]/progreso", params: { id } },
    },
    plan,
    drive,
    {
      texto: "Nutrición",
      icono: "nutricion",
      destino: { pathname: "/nutricion/cliente/[id]", params: { id, nombre } },
    },
    acceso,
  ]
}

export function AccionesCliente({
  cliente,
  abrir,
  cerrar,
}: {
  cliente: ResumenUsuario | undefined
  abrir: (ruta: Href) => void
  cerrar: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const nombre = cliente ? [cliente.nombre, cliente.apellidos].filter(Boolean).join(" ") : ""
  return (
    <Hoja visible={!!cliente} alCerrar={cerrar} titulo={nombre}>
      {cliente && (
        <View style={s.contenido}>
          <View style={s.contacto}>
            <InsigniaDeEstado estado={cliente.estado} />
            <Text style={s.correo}>{cliente.email}</Text>
          </View>
          {acciones(cliente, nombre).map(({ texto, icono, destino }) => (
            <Pulsable
              key={texto}
              style={s.accion}
              accessibilityLabel={`${texto} de ${nombre}`}
              onPress={() => abrir(destino)}
            >
              <Icono nombre={icono} color={tema.acento} tamano={23} />
              <Text style={s.texto}>{texto}</Text>
              <Icono nombre="adelante" color={tema.textoTenue} tamano={20} />
            </Pulsable>
          ))}
        </View>
      )}
    </Hoja>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    contenido: { width: "100%", maxWidth: 680, alignSelf: "center" },
    contacto: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      paddingBottom: espacio[20],
      gap: espacio[8],
    },
    correo: { ...tipo.secundario, flexShrink: 1 },
    accion: {
      minHeight: 60,
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[16],
      paddingVertical: espacio[12],
      borderTopWidth: 1,
      borderTopColor: tema.borde,
    },
    texto: { ...tipo.fila, flex: 1, minWidth: 0, color: tema.texto },
  }),
)
