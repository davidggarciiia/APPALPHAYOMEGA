import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { Linking, Text, View } from "react-native"
import type { DetalleDrive } from "@alpha-omega/shared"
import { Aviso } from "../componentes/aviso"
import { BotonEnlace, BotonSecundario } from "../componentes/botones"
import { Pulsable } from "../componentes/pulsable"
import { faltaDe } from "../lib/errores"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { CuentaDrive, VinculoDesdeCliente } from "./cuenta-drive"
import {
  leerDrive,
  nombreCompleto,
  errorDeVinculo,
  vincularDrive,
  type Cambios,
  type Origen,
} from "./drive"
import { useEstilosDrive } from "./estilos-drive"
import { PlantillasDrive } from "./plantillas-drive"

export function ExpedientePrivado({
  pedir,
  origen,
}: {
  pedir: PeticionAutenticada
  origen: Origen
}): React.JSX.Element {
  const s = useEstilosDrive()
  const cliente = "cliente" in origen ? origen.cliente : undefined
  const expediente = "expediente" in origen ? origen.expediente : undefined
  const [detalle, poner] = useState<DetalleDrive | null>()
  const [error, fallo] = useState("")
  const [intento, actualizar] = useState(0)
  const [ocupado, ocupar] = useState(false)
  const [mensaje, anunciar] = useState("")
  const control = useRef<AbortController | null>(null)
  const guardando = useRef(false)
  const recargar = () => actualizar((n) => n + 1)
  useFocusEffect(
    useCallback(() => {
      const c = new AbortController()
      control.current = c
      guardando.current = false
      ocupar(false)
      poner(undefined)
      fallo("")
      anunciar("")
      void leerDrive(
        pedir,
        cliente !== undefined ? { cliente } : { expediente: expediente! },
        c.signal,
      )
        .then((d) => {
          if (!c.signal.aborted) poner(d)
        })
        .catch((e) => {
          if (!c.signal.aborted) fallo(faltaDe(e, "No se pudo leer el expediente.").texto)
        })
      return () => {
        c.abort()
        control.current = null
      }
    }, [pedir, expediente, cliente, intento]),
  )

  async function guardar(cambios: Cambios) {
    const c = control.current
    if (!c || guardando.current || !detalle || c.signal.aborted) return
    guardando.current = true
    ocupar(true)
    fallo("")
    anunciar("")
    try {
      const nuevo = await vincularDrive(pedir, detalle, cambios, c.signal)
      if (!c.signal.aborted) {
        poner(nuevo)
        anunciar(
          cambios.quitar
            ? "Plantilla desvinculada. Se conserva en Mis rutinas."
            : cambios.plantillas
              ? "Plantilla vinculada en privado."
              : "Cuenta vinculada sin enviar mensajes.",
        )
      }
    } catch (e) {
      if (!c.signal.aborted) fallo(errorDeVinculo(e))
    } finally {
      if (!c.signal.aborted) {
        guardando.current = false
        ocupar(false)
      }
    }
  }

  if (!detalle || !control.current) {
    if (error) return <Aviso mensaje={error} alReintentar={recargar} />
    if (detalle === null && cliente && control.current)
      return (
        <VinculoDesdeCliente
          cliente={cliente}
          pedir={pedir}
          signal={control.current.signal}
          recargar={recargar}
          vinculado={(nuevo) => {
            poner(nuevo)
            anunciar("Cuenta vinculada sin enviar mensajes.")
          }}
        />
      )
    return <Text style={s.tenue}>Comprobando expediente…</Text>
  }
  const f = detalle.expediente
  const cambiar = (c: Cambios) => void guardar(c)
  return (
    <View style={{ gap: 20 }}>
      <View style={s.grupo}>
        <Text style={s.titulo} accessibilityRole="header">
          {nombreCompleto(f)}
        </Text>
        <Text style={s.tenue}>
          Expediente privado · {f.documentos.length}{" "}
          {f.documentos.length === 1 ? "documento" : "documentos"} · {f.sesiones?.length ?? 0}{" "}
          {f.sesiones?.length === 1 ? "sesión" : "sesiones"}
        </Text>
      </View>
      <CuentaDrive
        pedir={pedir}
        signal={control.current.signal}
        f={f}
        guardar={cambiar}
        ocupado={ocupado}
      />
      {error ? <Aviso mensaje={error} tipo="error" alReintentar={recargar} /> : null}
      {mensaje || ocupado ? (
        <Text style={s.estado} accessibilityLiveRegion="polite">
          {ocupado ? "Comprobando vinculación…" : mensaje}
        </Text>
      ) : null}
      <Fuentes detalle={detalle} seccion="revisar" />
      <PlantillasDrive
        detalle={detalle}
        guardar={cambiar}
        ocupado={ocupado}
        actualizar={recargar}
      />
      <Fuentes detalle={detalle} seccion="sesiones" />
      <Fuentes detalle={detalle} seccion="documentos" />
      <BotonEnlace texto="Actualizar expediente" deshabilitado={ocupado} onPress={recargar} />
    </View>
  )
}

const secciones = {
  revisar: "Antes de publicar",
  sesiones: "Sesiones originales",
  documentos: "Documentos de Drive",
}
function Fuentes({
  detalle: { expediente: f },
  seccion,
}: {
  detalle: DetalleDrive
  seccion: keyof typeof secciones
}) {
  const s = useEstilosDrive()
  const [abierta, mostrar] = useState(false)
  const [error, fallo] = useState("")
  const n = f[seccion]?.length
  if (!n) return null
  return (
    <View style={s.fila}>
      <Pulsable
        accessibilityRole="button"
        accessibilityState={{ expanded: abierta }}
        onPress={() => mostrar(!abierta)}
        style={[s.renglon, { minHeight: 48 }]}
      >
        <Text style={s.nombre}>
          {secciones[seccion]} · {n}
        </Text>
        <Text style={s.estado}>{abierta ? "Ocultar" : "Ver"}</Text>
      </Pulsable>
      {abierta &&
        seccion === "revisar" &&
        f.revisar?.map((t, i) => (
          <Text key={i} style={s.texto}>
            {i + 1}. {t}
          </Text>
        ))}
      {abierta &&
        seccion === "sesiones" &&
        f.sesiones?.map((ses, i) => (
          <View key={i} style={s.panel}>
            <Text style={s.nombre}>{ses.nombre}</Text>
            {ses.pautas.map((p, j) => (
              <Text key={j} style={s.texto}>
                {p}
              </Text>
            ))}
          </View>
        ))}
      {abierta && seccion === "documentos" && (
        <>
          <Text style={s.tenue}>Se mantienen los permisos de Google Drive.</Text>
          {error ? <Aviso mensaje={error} tipo="error" /> : null}
          {f.documentos.map((d) => (
            <BotonSecundario
              key={d.id}
              texto={d.titulo}
              onPress={() => {
                fallo("")
                void Linking.openURL(
                  "https://drive.google.com/open?id=" + encodeURIComponent(d.id),
                ).catch(() => fallo("No se pudo abrir Drive."))
              }}
            />
          ))}
        </>
      )}
    </View>
  )
}
