import { useAbrirDetalle } from "../../src/componentes/abrir-detalle"
import { useMemo, useState } from "react"
import type { Bloque } from "@alpha-omega/shared"
import { Platform, ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native"
import { PantallaDeFormulario } from "../../src/componentes/formulario"
import { ClientesInicio } from "../../src/nutricion/clientes-inicio"
import { SemanaEntrenamiento } from "../../src/entrenamiento/semana"
import { useEntrenamiento } from "../../src/entrenamiento/use-entrenamiento"
import { fechaLegible, hoyAgenda } from "../../src/entrenamiento/fechas"
import { HoyInicio } from "../../src/nutricion/hoy-inicio"
import { useNutricion } from "../../src/nutricion/api"
import { useSeguimiento } from "../../src/seguimiento/use-seguimiento"
import { InicioEntrenador } from "../../src/inicio-entrenador/inicio-entrenador"
import { useAgendaPersonal } from "../../src/reservas/cliente"
import { useSesion } from "../../src/sesion"
import { crearApiSolicitudes } from "../../src/solicitudes/api"
import { EntrenosEnInicio } from "../../src/solicitudes/cliente"
import { crearEstilos, useTema } from "../../src/tema"

export default function Inicio(): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { estado, salir, pedir } = useSesion()
  const api = useEntrenamiento()
  const abrirDetalle = useAbrirDetalle()
  const seguimiento = useSeguimiento()
  const nutricion = useNutricion()
  const solicitudes = useMemo(() => crearApiSolicitudes(pedir), [pedir])
  const agendaCliente = useAgendaPersonal(
    pedir,
    estado.fase === "dentro" && estado.usuario.rol === "cliente" ? estado.usuario.id : undefined,
  )
  const [bloque, setBloque] = useState<Bloque | null>(null)
  if (estado.fase !== "dentro")
    return (
      <View style={s.espera}>
        <ActivityIndicator
          color={tema.acento}
          size="large"
          accessibilityLabel="Abriendo pantalla"
        />
      </View>
    )
  const { usuario } = estado
  return (
    <PantallaDeFormulario sinTarjeta refrescable>
      {usuario.rol === "cliente" ? (
        <View style={s.cliente}>
          <View style={s.saludo}>
            <Text accessibilityRole="header" aria-level={1} style={s.nombreCliente}>
              Hola, {usuario.nombre.split(" ")[0]}
            </Text>
            <Text style={s.fecha}>{fechaLegible(hoyAgenda())}</Text>
          </View>
          <SemanaEntrenamiento
            key={usuario.id}
            agendaCliente={agendaCliente}
            clienteId={usuario.id}
            api={api}
            copiaLocal
            precargar
            recuperar
            resumenHoy
            recibirBloque={setBloque}
            deportes={bloque?.deportes}
            abrir={(id) => abrirDetalle({ pathname: "/entrenamiento/[id]", params: { id } })}
          />
          <EntrenosEnInicio
            key={"entrenos" + usuario.id}
            api={solicitudes}
            abrir={(ruta) => abrirDetalle(ruta)}
          />
          <HoyInicio
            clienteId={usuario.id}
            seguimiento={seguimiento}
            nutricion={nutricion}
            objetivoPasos={bloque?.pasosDiarios ?? null}
          />
        </View>
      ) : usuario.rol === "entrenador" ? (
        <InicioEntrenador
          nombre={usuario.nombre}
          pedir={pedir}
          abrir={(ruta) => abrirDetalle(ruta)}
        />
      ) : (
        <View style={s.contenido}>
          <View style={s.saludo}>
            <Text accessibilityRole="header" style={s.nombreCliente}>
              Hola, {usuario.nombre.split(" ")[0]}
            </Text>
            <Text style={s.fecha}>Nutrición</Text>
          </View>
          {usuario.rol === "nutricionista" && <ClientesInicio key={usuario.id} />}
          <View style={s.cuenta}>
            <Pressable
              style={s.enlace}
              accessibilityRole="button"
              accessibilityLabel={Platform.OS === "web" ? undefined : "Mi perfil"}
              onPress={() => abrirDetalle("/perfil")}
            >
              <Text style={s.titulo}>Mi perfil</Text>
            </Pressable>
            {usuario.rol === "nutricionista" && (
              <Pressable style={s.enlace} accessibilityRole="button" onPress={() => void salir()}>
                <Text style={s.salir}>Cerrar sesión</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </PantallaDeFormulario>
  )
}
const useEstilos = crearEstilos(({ fondoDeMarca, tema, tipo }) =>
  StyleSheet.create({
    espera: { flex: 1, alignItems: "center", justifyContent: "center", ...fondoDeMarca },
    cliente: { gap: 20 },

    saludo: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 8,
    },
    fecha: {
      fontFamily: tema.fuenteSemi,
      color: tema.acento,
      textTransform: "uppercase",
      fontSize: 11,
      letterSpacing: 1.2,
    },
    nombreCliente: {
      ...tipo.titulo,
      fontSize: 26,
      lineHeight: 34,
      letterSpacing: -0.75,
      color: tema.texto,
    },
    contenido: { gap: 20 },
    cuenta: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      alignItems: "center",
    },
    enlace: { minHeight: 44, justifyContent: "center" },
    titulo: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto },
    salir: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.textoTenue },
  }),
)
