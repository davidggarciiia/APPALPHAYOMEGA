import { useAbrirDetalle } from "../../../src/componentes/abrir-detalle"
import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { BotonSecundario, PantallaDeFormulario } from "../../../src/componentes/formulario"
import { PlanCliente } from "../../../src/entrenamiento/plan/plan-cliente"
import { Icono } from "../../../src/componentes/iconos"
import { Pulsable } from "../../../src/componentes/pulsable"
import { SelectorDeSemana } from "../../../src/entrenamiento/plan/selector-semana"
import { lunesDeSemana, sumarDias } from "../../../src/entrenamiento/fechas"
import { SemanaEntrenamiento } from "../../../src/entrenamiento/semana"
import { useEntrenamiento } from "../../../src/entrenamiento/use-entrenamiento"
import { useSesion } from "../../../src/sesion"
import { crearEstilos, useTema } from "../../../src/tema"
import { Pestanas } from "../../../src/componentes/piezas"

const VISTAS = [
  { valor: "semana", texto: "Semana" },
  { valor: "rutina", texto: "Rutina" },
  { valor: "guia", texto: "Guía" },
] as const

export default function MiEntrenamiento(): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { estado, salir, reintentar } = useSesion()
  const api = useEntrenamiento()
  const abrirDetalle = useAbrirDetalle()
  const [vista, setVista] = useState<"semana" | "rutina" | "guia">("semana")
  // La semana elegida es una sola: Semana y Rutina la comparten al cambiar de pestaña.
  // Sin elegir ninguna sigue a la actual: la pestaña no se desmonta y llega el lunes.
  const [elegida, setElegida] = useState<string | null>(null)
  const actual = lunesDeSemana()
  const semana = elegida ?? actual
  const setSemana = (nueva: string): void => setElegida(nueva === actual ? null : nueva)
  const abrir = (id: string): void =>
    abrirDetalle({ pathname: "/entrenamiento/[id]", params: { id } })
  return (
    <PantallaDeFormulario sinTarjeta>
      {"usuario" in estado && estado.usuario.rol === "cliente" ? (
        <View style={{ gap: 16 }}>
          <Pestanas opciones={VISTAS} activa={vista} cambiar={setVista} variante="pil" />
          {vista !== "guia" && (
            <SelectorDeSemana
              semana={semana}
              cambiarSemana={(dias) => setSemana(sumarDias(semana, dias))}
            />
          )}
          {estado.fase === "dentro" && vista === "semana" && (
            <View style={s.cabecera}>
              <Text style={s.titulo} accessibilityRole="header">
                Sesiones
              </Text>
              <Pulsable
                style={s.citas}
                accessibilityLabel="Citas de esta semana"
                onPress={() => abrirDetalle({ pathname: "/reservas", params: { fecha: semana } })}
              >
                <Icono nombre="plan" tamano={18} color={tema.acento} />
                <Text style={s.textoCitas}>Citas</Text>
                <Icono nombre="adelante" tamano={15} color={tema.acento} />
              </Pulsable>
            </View>
          )}
          {vista === "semana" ? (
            <SemanaEntrenamiento
              clienteId={estado.usuario.id}
              api={api}
              abrir={abrir}
              copiaLocal
              detectarEmpezadas
              mostrarSelector={false}
              semanaElegida={semana}
              elegirSemana={setSemana}
            />
          ) : (
            <PlanCliente
              clienteId={estado.usuario.id}
              api={api}
              abrir={abrir}
              pestana={vista}
              mostrarSelector={false}
              semanaElegida={semana}
              elegirSemana={setSemana}
            />
          )}
        </View>
      ) : (
        <Text style={{ fontFamily: tema.fuenteTexto, color: tema.texto }}>
          Esta pantalla requiere una cuenta de cliente.
        </Text>
      )}
      {estado.fase === "local" ? (
        <>
          <Text style={{ fontFamily: tema.fuenteTexto, color: tema.textoTenue }}>
            Sin conexión · puedes abrir las sesiones descargadas.
          </Text>
          <BotonSecundario texto="Reconectar" onPress={reintentar} />
          <BotonSecundario texto="Cerrar sesión" onPress={() => void salir()} />
        </>
      ) : null}
    </PantallaDeFormulario>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      marginBottom: -10,
    },
    titulo: {
      fontFamily: tema.fuenteBoton,
      fontSize: 18,
      lineHeight: 24,
      color: tema.texto,
      flexShrink: 1,
    },
    citas: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 8,
      borderRadius: 12,
      flexShrink: 1,
    },
    textoCitas: {
      color: tema.acento,
      fontFamily: tema.fuenteBoton,
      fontSize: 15,
      lineHeight: 20,
      flexShrink: 1,
    },
  }),
)
