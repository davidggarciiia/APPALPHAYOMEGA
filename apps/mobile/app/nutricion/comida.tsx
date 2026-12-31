import { useCallback, useState } from "react"
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router"
import { View } from "react-native"
import {
  FechaAgendaSchema,
  type Comida,
  type ComidaRegistrada,
  type DietaPublicada,
} from "@alpha-omega/shared"

import { BotonSecundario, PantallaDeFormulario } from "../../src/componentes/formulario"
import { Aviso } from "../../src/componentes/aviso"
import { Esqueleto, GrupoEsqueletos } from "../../src/componentes/esqueleto"
import { almacenDispositivo } from "../../src/entrenamiento/almacen-dispositivo"
import { fechaLegible } from "../../src/entrenamiento/fechas"
import { useRelojDieta } from "../../src/nutricion/use-reloj-dieta"
import { faltaDe, type Falta } from "../../src/lib/errores"
import { ErrorDeRed } from "../../src/lib/http"
import { useNutricion } from "../../src/nutricion/api"
import { ComidaDelDia } from "../../src/nutricion/comida-del-dia"
import { copiaTrasFallo, verificarTitular } from "../../src/nutricion/acceso-dieta"
import { tipoDelDia } from "../../src/nutricion/hoy-modelo"
import { useSesion } from "../../src/sesion"
import { espacio, radio } from "../../src/tema"

type Estado =
  | { fase: "cargando" }
  | { fase: "error"; falta: Falta; sinConexion: boolean }
  | {
      fase: "lista"
      dieta: DietaPublicada
      comida: Comida
      registrada?: ComidaRegistrada
      enLinea: boolean
    }

/** Una comida de hoy o de un día anterior: elegir la opción o armar el plato y guardarla como hecha. */
export default function ComidaDeHoy(): React.JSX.Element {
  const { id, fecha } = useLocalSearchParams<{ id: string; fecha?: string }>()
  const { estado: sesion } = useSesion()
  const { hoy, revision } = useRelojDieta()
  if (!("usuario" in sesion) || sesion.usuario.rol !== "cliente")
    return (
      <PantallaDeFormulario sinTarjeta>
        <Aviso mensaje="Esta comida solo está disponible para cuentas de cliente." />
      </PantallaDeFormulario>
    )
  const clienteId = sesion.usuario.id
  // La dirección se puede escribir a mano: solo vale una fecha anterior bien formada.
  const dia = FechaAgendaSchema.safeParse(fecha).success && fecha! < hoy ? fecha! : hoy
  return (
    <ComidaDeCuenta
      key={JSON.stringify([clienteId, dia, id])}
      clienteId={clienteId}
      dia={dia}
      pasado={dia !== hoy}
      revision={revision}
      id={id}
    />
  )
}

function ComidaDeCuenta({
  clienteId,
  dia,
  pasado,
  revision,
  id,
}: {
  clienteId: string
  dia: string
  pasado: boolean
  revision: number
  id: string
}): React.JSX.Element {
  const api = useNutricion()
  const router = useRouter()
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" })
  const [intento, setIntento] = useState(0)
  const volver = (): void => (router.canGoBack() ? router.back() : router.replace("/nutricion"))

  // Lee la comida del servidor o, sin red, de la última copia de la dieta.
  const cargar = useCallback(
    async (cliente: string): Promise<Estado> => {
      const buscar = (dieta: DietaPublicada | null): Comida | undefined =>
        dieta ? tipoDelDia(dieta.documento, dia)?.comidas.find((c) => c.id === id) : undefined
      try {
        const lecturas = await Promise.allSettled([
          api.vigente(cliente),
          api.comidas(cliente, dia, dia),
        ])
        // Espera ambas lecturas: un fallo de red rápido no puede ocultar un
        // permiso retirado o una respuesta inválida del otro endpoint.
        for (const lectura of lecturas) {
          if (lectura.status === "rejected" && !(lectura.reason instanceof ErrorDeRed))
            throw lectura.reason
        }
        const [lecturaDieta, lecturaComidas] = lecturas
        if (lecturaDieta.status === "rejected") throw lecturaDieta.reason
        const { dieta } = lecturaDieta.value
        verificarTitular(dieta, cliente)
        // Si solo faltan registros, la dieta recién leída prevalece sobre la copia.
        const registros =
          lecturaComidas.status === "fulfilled" ? lecturaComidas.value.comidas : null
        const comida = buscar(dieta)
        return dieta && comida
          ? {
              fase: "lista",
              dieta,
              comida,
              registrada: registros?.find(
                (c) => c.comidaId === comida.id && c.dietaId === dieta.id && c.fecha === dia,
              ),
              enLinea: registros !== null,
            }
          : {
              fase: "error",
              falta: {
                texto: `Esta comida ya no está en tu dieta ${pasado ? "de ese día" : "de hoy"}.`,
                reintentable: false,
                sesionCaducada: false,
              },
              sinConexion: false,
            }
      } catch (error) {
        // La copia solo sustituye una lectura sin red, nunca un rechazo de acceso
        // ni una respuesta que no cumple el contrato.
        if (error instanceof ErrorDeRed) {
          const copia = await copiaTrasFallo(error, almacenDispositivo, cliente)
          const comida = buscar(copia?.dieta ?? null)
          if (copia?.dieta && comida)
            return { fase: "lista", dieta: copia.dieta, comida, enLinea: false }
        }
        return {
          fase: "error",
          falta: faltaDe(error, "No se pudo abrir esta comida."),
          sinConexion: error instanceof ErrorDeRed,
        }
      }
    },
    [api, dia, pasado, id],
  )

  useFocusEffect(
    useCallback(() => {
      let vigente = true
      void cargar(clienteId).then((nuevo) => {
        if (vigente) setEstado(nuevo)
      })
      return () => {
        vigente = false
      }
    }, [cargar, clienteId, intento, revision]),
  )

  return (
    <PantallaDeFormulario sinTarjeta>
      {estado.fase === "cargando" && (
        <View accessibilityLabel="Cargando comida" accessibilityState={{ busy: true }}>
          <GrupoEsqueletos>
            <View style={{ gap: espacio[20] }}>
              <Esqueleto ancho="70%" alto={38} />
              <Esqueleto alto={44} />
              <Esqueleto alto={160} radio={radio.tarjeta} />
              <Esqueleto alto={160} radio={radio.tarjeta} />
            </View>
          </GrupoEsqueletos>
        </View>
      )}
      {estado.fase === "error" && (
        <>
          <Aviso
            mensaje={estado.falta.texto}
            tipo={estado.sinConexion ? "conexion" : "error"}
            alReintentar={
              estado.falta.reintentable
                ? () => {
                    setEstado({ fase: "cargando" })
                    setIntento((n) => n + 1)
                  }
                : undefined
            }
          />
          <BotonSecundario
            texto="Volver a Nutrición"
            onPress={() => router.dismissTo("/nutricion")}
          />
        </>
      )}
      {pasado && <Aviso mensaje={`Estás apuntando el ${fechaLegible(dia)}.`} />}
      {estado.fase === "lista" && (
        <ComidaDelDia
          key={estado.dieta.id}
          comida={estado.comida}
          registrada={estado.registrada}
          // Primero la decisión del profesional: con ella no hay registro que reintentar.
          motivoSoloLectura={
            estado.dieta.documento.registroComidas === false
              ? "registroDesactivado"
              : estado.enLinea
                ? undefined
                : "sinConexion"
          }
          // Recarga sin pasar por «Cargando…»: la comida sigue montada y conserva lo elegido.
          reintentar={async () => setEstado(await cargar(clienteId))}
          volver={volver}
          registrar={async (eleccion) => {
            await api.registrarComida(clienteId, dia, estado.comida.id, {
              dietaId: estado.dieta.id,
              eleccion,
            })
          }}
          quitar={() => api.quitarComida(clienteId, dia, estado.comida.id)}
        />
      )}
    </PantallaDeFormulario>
  )
}
