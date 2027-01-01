import { useState, useEffect } from "react"
import { Linking, ScrollView, Text, TextInput, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import {
  ContenidoDriveSchema,
  CrearUsuarioSchema,
  ListaDriveSchema,
  ResultadoDriveSchema,
  type ExpedienteDrive,
} from "@alpha-omega/shared"
import { Aviso } from "../componentes/aviso"
import { BotonEnlace, BotonPrincipal, BotonSecundario } from "../componentes/botones"
import { Pulsable } from "../componentes/pulsable"
import { faltaDe } from "../lib/errores"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearEstilos } from "../tema"

const estados = {
  falta_correo: "Falta el correo",
  pendiente: "Pendiente de activación",
  activo: "Cuenta activa",
  desactivado: "Cuenta de baja",
}
const ruta = "/migraciones-drive"

export function Importaciones({
  pedir,
  cerrar,
}: {
  pedir: PeticionAutenticada
  cerrar: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const [filas, poner] = useState<ExpedienteDrive[]>()
  const [error, fallo] = useState("")
  const [intento, reintentar] = useState(0)
  const [abierta, abrir] = useState<string>()
  useEffect(() => {
    const control = new AbortController()
    fallo("")
    void pedir(ruta, ListaDriveSchema, { signal: control.signal })
      .then((r) => {
        if (!control.signal.aborted) poner(r)
      })
      .catch((e) => {
        if (!control.signal.aborted)
          fallo(faltaDe(e, "No se pudieron leer las importaciones.").texto)
      })
    return () => control.abort()
  }, [pedir, intento])
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["left", "right", "bottom"]}>
      <BotonEnlace texto="Volver a la cartera" onPress={cerrar} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={s.titulo} accessibilityRole="header">
          Importaciones de Drive
        </Text>
        <Text style={s.tenue}>
          Solo tú ves estos borradores. Los documentos se abren con los permisos de Google Drive.
        </Text>
        {error ? (
          <Aviso mensaje={error} alReintentar={() => reintentar((n) => n + 1)} />
        ) : !filas ? (
          <Text style={s.tenue}>Cargando…</Text>
        ) : filas.length === 0 ? (
          <Text style={s.texto}>
            Pide a tu asistente «Migra esta carpeta» y comparte el enlace de Drive.
          </Text>
        ) : null}
        {filas?.map((f) => (
          <View key={f.id} style={s.fila}>
            <Pulsable
              accessibilityRole="button"
              accessibilityState={{ expanded: abierta === f.id }}
              onPress={() => abrir(abierta === f.id ? undefined : f.id)}
              style={{ gap: 4, paddingVertical: 12 }}
            >
              <Text style={s.nombre}>{[f.nombre, f.apellidos].filter(Boolean).join(" ")}</Text>
              <Text style={s.tenue}>
                {f.documentos.length} {f.documentos.length === 1 ? "documento" : "documentos"} ·{" "}
                {f.sesiones?.length ?? 0} sesiones
              </Text>
              <Text style={s.estado}>{estados[f.estado]}</Text>
            </Pulsable>
            {abierta === f.id && (
              <Detalle
                ficha={f}
                pedir={pedir}
                actualizar={(c) => poner((prev) => prev?.map((x) => (x.id === f.id ? c : x)))}
              />
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

function Detalle({
  ficha: f,
  pedir,
  actualizar,
}: {
  ficha: ExpedienteDrive
  pedir: PeticionAutenticada
  actualizar: (f: ExpedienteDrive) => void
}) {
  const s = useEstilos()
  const [correo, escribir] = useState("")
  const [ocupado, ocupar] = useState(false)
  const [error, fallo] = useState("")
  async function completar() {
    if (ocupado) return
    const direccion = CrearUsuarioSchema.shape.email.safeParse(correo)
    if (!direccion.success) return fallo("Comprueba la dirección de correo.")
    ocupar(true)
    fallo("")
    try {
      const { id, nombre, apellidos, documentos, sesiones, revisar } = f
      const datos = {
        ...ContenidoDriveSchema.parse({ nombre, apellidos, documentos, sesiones, revisar }),
        correo: direccion.data,
      }
      const r = await pedir(ruta, ResultadoDriveSchema, {
        method: "POST",
        body: JSON.stringify(datos),
      })
      if (r.id !== id || !r.cliente_id) throw Error()
      actualizar({ ...f, cliente_id: r.cliente_id, estado: r.estado })
    } catch (e) {
      fallo(faltaDe(e, "Revisa si la cuenta ya existe antes de repetir.").texto)
    } finally {
      ocupar(false)
    }
  }
  return (
    <View style={{ gap: 10, paddingBottom: 16 }}>
      {f.revisar?.length ? <Text style={s.nombre}>Antes de publicar</Text> : null}
      {f.revisar?.map((t, i) => (
        <Text key={i} style={s.texto}>
          {t}
        </Text>
      ))}
      {f.documentos.map((d) => (
        <BotonSecundario
          key={d.id}
          texto={d.titulo}
          onPress={() => {
            void Linking.openURL(
              "https://drive.google.com/open?id=" + encodeURIComponent(d.id),
            ).catch(() => fallo("No se pudo abrir Drive."))
          }}
        />
      ))}
      {f.sesiones?.map((ses, i) => (
        <View key={i} style={{ gap: 6, paddingVertical: 8 }}>
          <Text style={s.nombre}>{ses.nombre}</Text>
          {ses.pautas.map((p, j) => (
            <Text style={s.texto} key={j}>
              {p}
            </Text>
          ))}
        </View>
      ))}
      {error ? <Aviso tipo="error" mensaje={error} /> : null}
      {f.estado === "falta_correo" ? (
        <>
          <Text style={s.nombre}>Completar el alta</Text>
          <Text style={s.tenue}>
            Si el nombre y el correo coinciden con una cuenta, se vinculará a este expediente.
          </Text>
          <Text style={s.texto}>Correo confirmado</Text>
          <TextInput
            style={s.campo}
            accessibilityLabel="Correo confirmado"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!ocupado}
            value={correo}
            onChangeText={escribir}
            maxLength={254}
          />
          <BotonPrincipal
            ocupado={ocupado}
            texto="Crear cuenta sin enviar correo"
            onPress={() => void completar()}
          />
        </>
      ) : f.estado === "pendiente" ? (
        <Text style={s.tenue}>
          Puedes enviar el enlace de activación desde la ficha del cliente en la cartera.
        </Text>
      ) : null}
    </View>
  )
}
const useEstilos = crearEstilos(({ tema, tipo }) => ({
  titulo: { ...tipo.titulo, color: tema.texto },
  nombre: { ...tipo.fila, color: tema.texto, fontFamily: tema.fuenteSemi },
  texto: { ...tipo.secundario, color: tema.texto },
  tenue: { ...tipo.secundario, color: tema.textoTenue },
  estado: { ...tipo.secundario, color: tema.acento },
  fila: { borderBottomWidth: 1, borderColor: tema.borde },
  campo: {
    color: tema.texto,
    backgroundColor: tema.superficieAlta,
    borderWidth: 1,
    borderColor: tema.bordeFuerte,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 16,
  },
}))
