import { useEffect, useState } from "react"
import { Image, Linking, StyleSheet, Text, View } from "react-native"
import type { MedioFoto } from "@alpha-omega/shared"
import { AvisoDeError, BotonPrincipal, BotonSecundario } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { Chips } from "../entrenamiento/sesion/controles"
import { crearEstilos, radio } from "../tema"
import { ImagenPrivada } from "./comparador-fotos"
import { CabeceraFotos, usePrivacidadFotos } from "./privacidad-fotos"
import { useCapturaInicial, type DestinoInicial } from "./use-captura-inicial"

const LADOS = [
  { valor: "izquierdo", texto: "Perfil izquierdo" },
  { valor: "derecho", texto: "Perfil derecho" },
] as const
type Lado = (typeof LADOS)[number]["valor"]
type Pose = Pick<MedioFoto, "vista" | "etiqueta"> & { nombre: string; perfil?: boolean }
const triceps = (lado: Lado): string => `Perfil ${lado} · extensión de tríceps`

/** Las relajadas se comparan con las vistas habituales. Cada contracción tiene su grupo. */
function poses(lado: Lado): Pose[] {
  return [
    { nombre: "Frontal relajado", vista: "frente", etiqueta: null },
    { nombre: "Frontal · doble bíceps", vista: "otra", etiqueta: "Frontal · doble bíceps" },
    {
      nombre: "Perfil relajado",
      perfil: true,
      vista: lado === "izquierdo" ? "perfilIzquierdo" : "perfilDerecho",
      etiqueta: null,
    },
    {
      nombre: "Perfil · extensión de tríceps",
      perfil: true,
      vista: "otra",
      etiqueta: triceps(lado),
    },
    { nombre: "Espalda relajado", vista: "espalda", etiqueta: null },
    { nombre: "Espalda · doble bíceps", vista: "otra", etiqueta: "Espalda · doble bíceps" },
  ]
}

function ladoDe(fotos: MedioFoto[]): Lado | undefined {
  for (const { valor } of LADOS) if (fotos.some((f) => f.etiqueta === triceps(valor))) return valor
  for (const f of fotos) {
    if (f.vista === "perfilIzquierdo") return "izquierdo"
    if (f.vista === "perfilDerecho") return "derecho"
  }
}

type Props = DestinoInicial & { alContar: (n: number) => void }

export function FotosIniciales(props: Props): React.JSX.Element {
  return <SerieFotos key={`${props.clienteId}:${props.valoracionId}`} {...props} />
}

function SerieFotos(props: Props): React.JSX.Element {
  const { clienteId, valoracionId, api, alContar } = props
  const s = useEstilos()
  const [fotos, guardar] = useState<MedioFoto[] | null>(null)
  const [intento, recargar] = useState(0)
  const [error, fallar] = useState(false)
  const [eleccion, elegir] = useState<number | null>(null)
  const [ladoElegido, elegirLado] = useState<Lado>("izquierdo")
  useEffect(() => {
    let vigente = true
    fallar(false)
    guardar(null)
    api
      .fotosDeValoracion(clienteId, valoracionId)
      .then(({ fotos }) => {
        if (vigente)
          guardar(
            fotos.filter(
              (f) =>
                f.estado === "disponible" &&
                f.clienteId === clienteId &&
                f.valoracionId === valoracionId,
            ),
          )
      })
      .catch(() => {
        if (vigente) fallar(true)
      })
    return () => {
      vigente = false
    }
  }, [api, clienteId, valoracionId, intento])
  const recargarLista = (): void => {
    elegir(null)
    recargar((n) => n + 1)
  }
  const captura = useCapturaInicial(
    props,
    (medio) => {
      guardar((anteriores) => [medio, ...(anteriores ?? [])])
      elegir(null)
    },
    recargarLista,
  )
  const ladoGuardado = ladoDe(fotos ?? [])
  const lado = ladoGuardado ?? ladoElegido
  const serie = poses(lado).map((p) => ({
    ...p,
    medio: fotos?.find((f) => f.vista === p.vista && f.etiqueta === p.etiqueta),
  }))
  const total = serie.filter((p) => p.medio).length
  const indice = eleccion ?? serie.findIndex((p) => !p.medio)
  const activa = serie[indice]
  const { fase, foto, aviso } = captura
  const bloqueado = fase !== "libre"
  useEffect(() => {
    if (fotos) alContar(total)
  }, [alContar, fotos, total])

  if (error)
    return (
      <View style={s.grupo}>
        <AvisoDeError mensaje="No se pudieron consultar las fotos de esta visita." />
        <BotonSecundario sinMargen texto="Reintentar carga" onPress={recargarLista} />
      </View>
    )
  if (!fotos) return <Text style={s.detalle}>Consultando fotos…</Text>
  if (foto && activa)
    return (
      <View style={s.grupo}>
        <VistaPrevia
          nombre={activa.perfil ? `${activa.nombre} · ${lado}` : activa.nombre}
          uri={foto.uri}
        />
        {fase === "previa" || fase === "fallo" ? (
          <>
            {fase === "fallo" && (
              <AvisoDeError mensaje="No se pudo confirmar la foto. Puedes reintentar sin repetir la toma." />
            )}
            <BotonPrincipal
              sinMargen
              texto={fase === "previa" ? "Guardar foto" : "Reintentar envío"}
              onPress={() => void captura.enviar()}
            />
            <View style={s.fila}>
              {fase === "previa" && (
                <View style={s.flex}>
                  <BotonSecundario compacto sinMargen texto="Repetir" onPress={captura.repetir} />
                </View>
              )}
              <View style={s.flex}>
                <BotonSecundario
                  compacto
                  sinMargen
                  texto="Descartar foto"
                  onPress={captura.descartar}
                />
              </View>
            </View>
          </>
        ) : (
          <Text accessibilityLiveRegion="polite" style={s.detalle}>
            {fase === "confirmando" ? "Confirmando foto…" : "Subiendo foto…"}
          </Text>
        )}
      </View>
    )
  return (
    <View style={s.grupo}>
      <Text style={s.detalle}>Cuerpo entero, misma luz y distancia en cada revisión.</Text>
      <View style={s.fila}>
        {serie.map(({ nombre, medio }, i) => (
          <Pulsable
            key={nombre}
            disabled={bloqueado}
            accessibilityLabel={`${nombre}${medio ? ", guardada" : ""}`}
            accessibilityState={{ selected: i === indice }}
            onPress={() => elegir(i)}
            style={[s.pose, medio && s.guardada, i === indice && s.activa]}
          >
            <Text style={[s.numero, medio && s.exito, i === indice && s.acento]}>
              {medio ? "✓" : `0${i + 1}`}
            </Text>
            <Text style={s.nombre}>{nombre}</Text>
          </Pulsable>
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" style={s.detalle}>
        {total} de 6 poses guardadas
      </Text>
      {activa?.perfil &&
        (ladoGuardado || bloqueado ? (
          <Text style={s.nombre}>Perfil {lado}</Text>
        ) : (
          <Chips
            opciones={LADOS}
            elegidas={[lado]}
            cambiar={([valor]) => valor && elegirLado(valor)}
            etiqueta="Lado del perfil"
          />
        ))}
      {activa?.medio ? (
        <FotoGuardada
          key={activa.medio.id}
          medio={activa.medio}
          nombre={activa.nombre}
          acceso={api.acceso}
          cerrar={() => elegir(null)}
        />
      ) : (
        activa && (
          <>
            {aviso && <AvisoDeError mensaje={aviso.mensaje} />}
            {aviso?.ajustes && (
              <BotonSecundario
                sinMargen
                texto="Abrir ajustes"
                onPress={() => void Linking.openSettings().catch(() => undefined)}
              />
            )}
            {bloqueado ? (
              <Text style={s.detalle}>Preparando foto…</Text>
            ) : (
              <View style={s.fila}>
                <View style={s.flex}>
                  <BotonPrincipal
                    compacto
                    sinMargen
                    texto="Cámara"
                    etiquetaAccesible={`Hacer foto de ${activa.nombre}`}
                    onPress={() => void captura.elegir("camara", activa)}
                  />
                </View>
                <View style={s.flex}>
                  <BotonSecundario
                    compacto
                    sinMargen
                    texto="Galería"
                    etiquetaAccesible={`Elegir foto de ${activa.nombre} de la galería`}
                    onPress={() => void captura.elegir("galeria", activa)}
                  />
                </View>
              </View>
            )}
          </>
        )
      )}
    </View>
  )
}

function VistaPrevia({ nombre, uri }: { nombre: string; uri: string }): React.JSX.Element {
  const s = useEstilos()
  const privacidad = usePrivacidadFotos(true)
  return (
    <>
      <CabeceraFotos titulo={nombre} {...privacidad} />
      {!privacidad.ocultas && (
        <Image
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Vista previa de ${nombre}`}
          source={{ uri }}
          resizeMode="contain"
          style={s.previa}
        />
      )}
    </>
  )
}

function FotoGuardada({
  nombre,
  medio,
  acceso,
  cerrar,
}: {
  nombre: string
  medio: MedioFoto
  acceso: Props["api"]["acceso"]
  cerrar: () => void
}): React.JSX.Element {
  const privacidad = usePrivacidadFotos(true)
  return (
    <>
      <CabeceraFotos titulo={nombre} {...privacidad} />
      {!privacidad.ocultas && (
        <ImagenPrivada medioId={medio.id} etiqueta={nombre} acceso={acceso} />
      )}
      <BotonSecundario sinMargen texto="Cerrar foto" onPress={cerrar} />
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { gap: 12 },
    fila: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    flex: { flexGrow: 1, flexBasis: "46%" },
    pose: {
      flexGrow: 1,
      flexBasis: "46%",
      justifyContent: "center",
      gap: 3,
      paddingVertical: 9,
      paddingHorizontal: 12,
      borderRadius: radio.campo,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borde,
    },
    activa: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    guardada: { backgroundColor: tema.exitoSuave, borderColor: tema.exitoBorde },
    numero: { ...tipo.micro, ...tipo.cifras, color: tema.textoTenue },
    exito: { color: tema.exito },
    acento: { color: tema.acento },
    nombre: { fontSize: 14, lineHeight: 18, fontFamily: tema.fuenteSemi, color: tema.texto },
    detalle: { ...tipo.secundario },
    previa: {
      width: "100%",
      height: 300,
      backgroundColor: tema.hundido,
      borderRadius: radio.tarjetaInterna,
    },
  }),
)
