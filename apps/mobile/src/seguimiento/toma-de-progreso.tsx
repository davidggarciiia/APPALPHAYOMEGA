import type { MedioFoto } from "@alpha-omega/shared"
import { randomUUID } from "expo-crypto"
import { useState } from "react"
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native"

import encuadre from "../../assets/guia-fotos.webp"
import {
  AvisoDeError,
  BotonEnlace,
  BotonPrincipal,
  BotonSecundario,
} from "../componentes/formulario"
import { Hoja } from "../componentes/hoja"
import { useSalidaProtegida } from "../componentes/salida-protegida"
import { hoyAgenda } from "../entrenamiento/fechas"
import { crearEstilos, radio } from "../tema"
import type { ApiMedios } from "./medios-api"
import { VISTAS, VISTAS_ESTANDAR } from "./poses"
import { PreviaSolicitud } from "./previa-solicitud"
import { useCapturaInicial } from "./use-captura-inicial"

type Vista = keyof typeof VISTAS
type Props = {
  api: ApiMedios
  clienteId: string
  persona?: string
  alGuardar?: (foto: MedioFoto) => void
  releer?: () => void
  cerrar: () => void
}

const SALIDA = {
  titulo: "¿Salir sin guardar la foto?",
  texto: "Al salir se descartará la copia de esta toma. Las fotos ya guardadas se conservarán.",
  confirmar: "Descartar y salir",
  cancelar: "Seguir con la foto",
}

/** Toma directa e independiente. El cliente de destino no cambia durante la captura. */
export function TomaDeProgreso(props: Props): React.JSX.Element {
  return <Toma key={props.clienteId} {...props} />
}

function Toma({ api, clienteId, persona, alGuardar, releer, cerrar }: Props): React.JSX.Element {
  const s = useEstilos()
  const [vista, elegir] = useState<Vista>("frente")
  const [guardadas, guardar] = useState<Vista[]>([])
  const [ajustes, errorAjustes] = useState(false)
  const [quiereSalir, preguntar] = useState(false)
  const captura = useCapturaInicial(
    { api, clienteId, progresoDirecto: true, fechaToma: hoyAgenda(), nuevoId: randomUUID },
    (foto) => {
      preguntar(false)
      const hechas = [...guardadas, vista]
      guardar(hechas)
      const proxima = VISTAS_ESTANDAR.find((v) => !hechas.includes(v))
      if (proxima) elegir(proxima)
      alGuardar?.(foto)
    },
    () => releer?.(),
  )
  const { fase, aviso, foto } = captura
  const salir = useSalidaProtegida(!!foto, SALIDA)
  const enCurso = fase === "subiendo" || fase === "confirmando"
  const avisoSalida = quiereSalir && !!foto
  const salirDeToma = (): void => {
    if (foto) preguntar(!quiereSalir)
    else cerrar()
  }
  const terminada = guardadas.length === VISTAS_ESTANDAR.length
  const nombre = VISTAS[vista]
  const ultima = guardadas.at(-1)
  const compartir = persona
    ? `La foto se añadirá al progreso de ${persona} y podrá verla en su cuenta.`
    : "La foto se añadirá a tu progreso y podrá verla tu entrenador."
  const tomar = (origen: "camara" | "galeria"): void => {
    errorAjustes(false)
    void captura.elegir(origen, { vista, etiqueta: null })
  }
  return (
    <Hoja
      visible
      titulo={
        avisoSalida
          ? enCurso
            ? "Envío en curso"
            : SALIDA.titulo
          : foto
            ? nombre
            : terminada
              ? "Fotos guardadas"
              : "Fotos de progreso"
      }
      alCerrar={salirDeToma}
    >
      {salir.proteccion}
      {avisoSalida && (
        <View style={s.grupo}>
          <Text style={s.texto} accessibilityRole="alert">
            {enCurso || fase === "fallo"
              ? "La foto podría haberse guardado. Comprueba el historial antes de enviarla de nuevo."
              : SALIDA.texto}
          </Text>
          <BotonPrincipal texto={SALIDA.cancelar} sinMargen onPress={() => preguntar(false)} />
          <BotonEnlace
            texto={enCurso ? "Salir" : SALIDA.confirmar}
            onPress={() =>
              salir.permitir(() => {
                captura.descartar()
                cerrar()
              })
            }
          />
        </View>
      )}
      {/* Al volver a la toma deben mantenerse la imagen y la fecha que se estaba editando. */}
      <View
        style={[s.grupo, avisoSalida && s.oculto]}
        aria-hidden={avisoSalida}
        importantForAccessibility={avisoSalida ? "no-hide-descendants" : "auto"}
      >
        {persona && <Text style={s.persona}>{persona}</Text>}
        {aviso && <AvisoDeError mensaje={aviso.mensaje} />}
        {aviso?.ajustes && (
          <BotonEnlace
            texto="Abrir ajustes"
            onPress={() => void Linking.openSettings().catch(() => errorAjustes(true))}
          />
        )}
        {ajustes && (
          <Text style={s.texto}>Abre los ajustes del móvil y permite el uso de la cámara.</Text>
        )}
        {foto ? (
          fase === "fallo" ? (
            <>
              <BotonPrincipal
                texto="Reintentar envío"
                sinMargen
                onPress={() => void captura.enviar()}
              />
              <BotonEnlace texto="Descartar foto" onPress={captura.descartar} />
            </>
          ) : enCurso ? (
            <Text accessibilityLiveRegion="polite" style={s.persona}>
              {fase === "confirmando" ? "Confirmando la foto…" : "Subiendo la foto…"}
            </Text>
          ) : (
            <PreviaSolicitud
              nombre={nombre}
              foto={foto}
              galeria={captura.origen === "galeria"}
              ocupado={false}
              compartir={compartir}
              repetir={captura.repetir}
              descartar={captura.descartar}
              enviar={(fecha) => void captura.enviar(fecha)}
            />
          )
        ) : (
          <>
            {ultima && (
              <Text style={s.exito} accessibilityLiveRegion="polite">
                {VISTAS[ultima]} · Foto guardada
              </Text>
            )}
            {!terminada && (
              <>
                <Image
                  source={encuadre}
                  resizeMode="contain"
                  style={s.guia}
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel="Ejemplo de cuerpo entero de frente, de perfil y de espaldas"
                />
                <Text style={s.texto}>
                  Encuadra de la cabeza a los pies. Mantén la misma luz y distancia en cada
                  revisión.
                </Text>
              </>
            )}
            <View
              style={s.vistas}
              accessibilityRole="radiogroup"
              accessibilityLabel="Vista de la foto"
            >
              {VISTAS_ESTANDAR.map((v) => {
                const hecha = guardadas.includes(v)
                const activa = !hecha && v === vista
                const bloqueada = hecha || fase === "preparando"
                return (
                  <Pressable
                    key={v}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: activa, disabled: bloqueada }}
                    aria-checked={activa}
                    accessibilityLabel={VISTAS[v] + (hecha ? ", guardada" : "")}
                    disabled={bloqueada}
                    onPress={() => elegir(v)}
                    style={[s.vista, activa && s.activa]}
                  >
                    <Text style={[s.nombre, activa && s.elegida, hecha && s.exito]}>
                      {hecha ? "✓ " : ""}
                      {VISTAS[v]}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
            {!terminada && (
              <>
                <BotonPrincipal
                  texto={fase === "preparando" ? "Preparando foto…" : "Abrir cámara"}
                  etiquetaAccesible={`Abrir cámara para foto de ${nombre}`}
                  sinMargen
                  deshabilitado={fase === "preparando"}
                  onPress={() => tomar("camara")}
                />
                <BotonSecundario
                  texto="Elegir de la galería"
                  sinMargen
                  etiquetaAccesible={`Elegir de la galería para foto de ${nombre}`}
                  deshabilitado={fase === "preparando"}
                  onPress={() => tomar("galeria")}
                />
              </>
            )}
            {ultima && <BotonEnlace texto="Listo" onPress={cerrar} />}
          </>
        )}
      </View>
    </Hoja>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    oculto: { display: "none" },
    grupo: { alignSelf: "center", width: "100%", maxWidth: 500, gap: 12, paddingBottom: 10 },
    guia: {
      width: "100%",
      aspectRatio: 1.5,
      maxHeight: 210,
      backgroundColor: tema.hundido,
      borderRadius: radio.campo,
    },
    persona: { fontSize: 17, fontFamily: tema.fuenteBoton, color: tema.texto },
    texto: { ...tipo.secundario, color: tema.textoSecundario },
    exito: { fontFamily: tema.fuenteSemi, fontSize: 15, color: tema.exito },
    vistas: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    vista: {
      flexGrow: 1,
      flexBasis: "46%",
      minHeight: 48,
      padding: 8,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: tema.hundido,
      borderRadius: radio.campo,
      borderWidth: 1,
      borderColor: tema.borde,
    },
    activa: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    elegida: { color: tema.acento, fontFamily: tema.fuenteBoton },
    nombre: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteSemi,
      fontSize: 15,
      textAlign: "center",
    },
  }),
)
