import { useState } from "react"
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import {
  vistasPendientes,
  type MedioFoto,
  type FotoParaRevision,
  type SolicitudFotos,
} from "@alpha-omega/shared"
import { BotonEnlace, BotonPrincipal, BotonSecundario } from "../componentes/botones"
import { Dialogo } from "../componentes/dialogo"
import { Hoja } from "../componentes/hoja"
import { crearEstilos, espacio } from "../tema"
import { FotoDeslizable } from "./foto-deslizable"
import { ImagenPrivada } from "./comparador-fotos"
import { fechaDeFoto } from "./estado-fotos"
import type { ApiMedios } from "./medios-api"
import { nombreDePose, VISTAS } from "./poses"

/** La cámara y el orden de llegada pueden diferir del orden en que se pidieron. */
export function ordenarFotos(solicitud: SolicitudFotos): MedioFoto[] {
  return solicitud.vistas.flatMap((vista) => solicitud.medios.filter((m) => m.vista === vista))
}

export function RevisionSolicitud({
  solicitud,
  ocupado,
  incorporar,
  revisar,
  ver,
}: {
  solicitud: SolicitudFotos
  ocupado: boolean
  incorporar?: (medio: MedioFoto) => void
  revisar: () => void
  ver?: (medio: MedioFoto) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [confirmar, preguntar] = useState(false)
  const ausentes = vistasPendientes(solicitud.vistas, solicitud.medios)
  const listas = solicitud.vistas.length - ausentes.length
  const parcial = ausentes.length > 0
  return (
    <View style={s.grupo}>
      <View aria-hidden style={s.pasos}>
        {solicitud.vistas.map((v) => (
          <View key={v} style={[s.paso, !ausentes.includes(v) && s.recibida]} />
        ))}
      </View>
      <Text style={s.cuenta}>
        {listas} de {solicitud.vistas.length} {solicitud.vistas.length === 1 ? "vista" : "vistas"}
      </Text>
      {parcial && solicitud.estado !== "revisada" && (
        <Text style={s.tenue}>
          {ausentes.length === 1 ? "Falta" : "Faltan"}{" "}
          {ausentes.map((v) => VISTAS[v].toLowerCase()).join(", ")}
        </Text>
      )}
      {ordenarFotos(solicitud).map((medio) => {
        const nombre = nombreDePose(medio)
        const disponible = medio.estado === "disponible"
        return (
          <View key={medio.id} style={s.fila}>
            <View style={s.titular}>
              <Text style={s.texto}>{nombre}</Text>
              <Text style={s.tenue}>
                {fechaDeFoto(medio.fechaToma)}
                {!disponible ? " · retirada" : medio.valoracionId ? " · en una visita" : ""}
              </Text>
            </View>
            {disponible && ver && (
              <BotonEnlace
                texto="Ver foto"
                etiquetaAccesible={`Ver foto de ${nombre} del ${fechaDeFoto(medio.fechaToma)}`}
                onPress={() => ver(medio)}
              />
            )}
            {disponible && incorporar && !medio.valoracionId && (
              <BotonEnlace
                texto="Incorporar"
                etiquetaAccesible={`Incorporar ${nombre} a la visita en curso`}
                deshabilitado={ocupado}
                onPress={() => incorporar(medio)}
              />
            )}
          </View>
        )
      })}
      {solicitud.estado === "recibida" && (
        <BotonSecundario
          texto="Marcar como revisada"
          deshabilitado={ocupado}
          sinMargen
          onPress={() => (parcial ? preguntar(true) : revisar())}
        />
      )}
      {confirmar && (
        <Dialogo
          visible
          titulo="¿Cerrar con vistas pendientes?"
          texto={`Faltan por recibir estas vistas de la solicitud del ${fechaDeFoto(solicitud.creadaEn.slice(0, 10))}: ${ausentes.map((v) => VISTAS[v].toLowerCase()).join(", ")}. Si la cierras, tendrás que pedirlas de nuevo.`}
          confirmar="Cerrar solicitud"
          cancelar="Seguir esperando"
          ocupado={ocupado}
          alConfirmar={() => {
            preguntar(false)
            revisar()
          }}
          alCancelar={() => preguntar(false)}
        />
      )}
    </View>
  )
}

export function AvisoFotosDirectas({
  cantidad,
  hayMas,
  ocupado,
  abrir,
}: {
  cantidad: number
  hayMas: boolean
  ocupado: boolean
  abrir: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const pendientes = hayMas
    ? "Más de " + cantidad + " fotos nuevas"
    : cantidad === 1
      ? "1 foto nueva"
      : cantidad + " fotos nuevas"
  return (
    <Pressable
      style={s.directas}
      accessibilityRole="button"
      accessibilityLabel={
        Platform.OS === "web" ? undefined : "Fotos del cliente. " + pendientes + ". Revisar"
      }
      disabled={ocupado}
      accessibilityState={{ disabled: ocupado }}
      onPress={abrir}
    >
      <View style={s.titular}>
        <Text style={s.texto}>Fotos del cliente</Text>
        <Text style={s.tenue}>{pendientes}</Text>
      </View>
      <Text style={s.cuenta}>Revisar</Text>
    </Pressable>
  )
}

export function FotoRecibida({
  id,
  fotos,
  acceso,
  ver,
  cerrar,
  revisar,
  ocupado,
}: {
  id: string
  fotos: FotoParaRevision[]
  revisar?: (medioId: string) => void
  ocupado?: boolean
  acceso: ApiMedios["acceso"]
  ver: (id: string) => void
  cerrar: () => void
}): React.JSX.Element | null {
  const s = useEstilos()
  const [lista, cargada] = useState<string | null>(null)
  const { height, fontScale = 1 } = useWindowDimensions()
  const cambiar = (destino: FotoParaRevision | undefined): void => {
    if (!destino || ocupado) return
    cargada(null)
    ver(destino.id)
  }
  const indice = fotos.findIndex((f) => f.id === id)
  const foto = fotos[indice]
  if (!foto) return null
  const titulo = `${nombreDePose(foto)} · ${fechaDeFoto(foto.fechaToma)}`
  const anterior = fotos[indice - 1]
  const siguiente = fotos[indice + 1]
  const pasar = (paso: -1 | 1) => cambiar(paso === -1 ? anterior : siguiente)
  const controles = (revisar ? 306 : 232) * Math.max(1, fontScale)
  const anchoFoto = Math.max(200, Math.min(430, Math.floor((height - controles) * 0.75)))
  return (
    <Hoja
      visible
      titulo={titulo}
      alCerrar={cerrar}
      anchoMaximo={500}
      alNavegar={fotos.length > 1 && !ocupado ? pasar : undefined}
    >
      <View style={[s.imagen, { maxWidth: anchoFoto }]}>
        <FotoDeslizable
          key={foto.id}
          anterior={!!anterior && !ocupado}
          siguiente={!!siguiente && !ocupado}
          pasar={pasar}
        >
          <ImagenPrivada
            medioId={foto.id}
            etiqueta={titulo}
            acceso={acceso}
            alVer={(si) => cargada(si ? foto.id : null)}
          />
        </FotoDeslizable>
        {fotos.length > 1 && (
          <View style={s.navegacion}>
            <BotonEnlace
              texto="Anterior"
              etiquetaAccesible={anterior ? `Anterior, ${nombreDePose(anterior)}` : "Anterior"}
              deshabilitado={!anterior || ocupado}
              onPress={() => cambiar(anterior)}
            />
            <Text
              style={s.cuenta}
              accessibilityLiveRegion="polite"
              accessibilityLabel={`${nombreDePose(foto)}, foto ${indice + 1} de ${fotos.length}`}
            >
              {indice + 1} / {fotos.length}
            </Text>
            <BotonEnlace
              texto="Siguiente"
              etiquetaAccesible={siguiente ? `Siguiente, ${nombreDePose(siguiente)}` : "Siguiente"}
              deshabilitado={!siguiente || ocupado}
              onPress={() => cambiar(siguiente)}
            />
          </View>
        )}
        {revisar && (
          <BotonPrincipal
            texto="Marcar revisada"
            deshabilitado={lista !== foto.id || ocupado}
            onPress={() => revisar(foto.id)}
          />
        )}
        <BotonSecundario texto="Ocultar foto" onPress={cerrar} />
      </View>
    </Hoja>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: espacio[8], paddingVertical: espacio[12] },
    pasos: { flexDirection: "row", gap: espacio[4] },
    paso: { flex: 1, borderRadius: 2, backgroundColor: tema.borde, height: 4 },
    recibida: { backgroundColor: tema.acento },
    navegacion: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: 4,
    },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: 12,
      paddingVertical: 8,
      borderTopWidth: 1,
      borderColor: tema.borde,
    },
    titular: { flexGrow: 1, flexBasis: 120, gap: 4 },
    texto: { ...tipo.cuerpo, color: tema.texto, fontFamily: tema.fuenteSemi },
    tenue: tipo.secundario,
    cuenta: { ...tipo.cuerpo, ...tipo.cifras, color: tema.acento, fontFamily: tema.fuenteSemi },
    directas: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: tema.borde,
    },
    imagen: { alignSelf: "center", width: "100%" },
  }),
)
