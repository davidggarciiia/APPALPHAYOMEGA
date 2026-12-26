import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { vistasPendientes, type MedioFoto, type SolicitudFotos } from "@alpha-omega/shared"
import { BotonEnlace, BotonSecundario } from "../componentes/botones"
import { Dialogo } from "../componentes/dialogo"
import { Hoja } from "../componentes/hoja"
import { crearEstilos, espacio } from "../tema"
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

export function FotoRecibida({
  id,
  fotos,
  acceso,
  ver,
  cerrar,
}: {
  id: string
  fotos: MedioFoto[]
  acceso: ApiMedios["acceso"]
  ver: (id: string) => void
  cerrar: () => void
}): React.JSX.Element | null {
  const s = useEstilos()
  const indice = fotos.findIndex((f) => f.id === id)
  const foto = fotos[indice]
  if (!foto) return null
  const titulo = `${nombreDePose(foto)} · ${fechaDeFoto(foto.fechaToma)}`
  const anterior = fotos[indice - 1]
  const siguiente = fotos[indice + 1]
  return (
    <Hoja visible titulo={titulo} alCerrar={cerrar}>
      <View style={s.imagen}>
        <ImagenPrivada key={foto.id} medioId={foto.id} etiqueta={titulo} acceso={acceso} />
        {fotos.length > 1 && (
          <View style={s.navegacion}>
            <BotonEnlace
              texto="Anterior"
              etiquetaAccesible={anterior ? `Anterior, ${nombreDePose(anterior)}` : "Anterior"}
              deshabilitado={!anterior}
              onPress={() => anterior && ver(anterior.id)}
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
              deshabilitado={!siguiente}
              onPress={() => siguiente && ver(siguiente.id)}
            />
          </View>
        )}
        <BotonSecundario texto="Ocultar foto" onPress={cerrar} />
      </View>
    </Hoja>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: espacio[8], paddingTop: espacio[12] },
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
    imagen: { alignSelf: "center", width: "100%", maxWidth: 430 },
  }),
)
