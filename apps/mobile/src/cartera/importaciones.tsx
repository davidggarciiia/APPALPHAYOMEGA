import { useCallback, useState } from "react"
import { useFocusEffect } from "expo-router"
import { ScrollView, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { nombreDrive, ResumenesDriveSchema, type ResumenDrive } from "@alpha-omega/shared"
import { Aviso } from "../componentes/aviso"
import { BotonEnlace } from "../componentes/botones"
import { Buscador } from "../componentes/buscador"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { faltaDe } from "../lib/errores"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { useTema } from "../tema"
import { estados, nombreCompleto, rutaDrive } from "./drive"
import { ExpedientePrivado } from "./expediente-drive"
import { useEstilosDrive } from "./estilos-drive"

export function Importaciones({
  pedir,
  cerrar,
}: {
  pedir: PeticionAutenticada
  cerrar: () => void
}): React.JSX.Element {
  const s = useEstilosDrive()
  const { tema } = useTema()
  const [filas, poner] = useState<ResumenDrive[]>()
  const [error, fallo] = useState("")
  const [intento, reintentar] = useState(0)
  const [abierta, abrir] = useState<string>()
  const [texto, cambiar] = useState("")
  useFocusEffect(
    useCallback(() => {
      if (abierta) return
      const control = new AbortController()
      fallo("")
      poner(undefined)
      void pedir(rutaDrive + "/resumen", ResumenesDriveSchema, { signal: control.signal })
        .then((r) => {
          if (!control.signal.aborted) poner(r)
        })
        .catch((e) => {
          if (!control.signal.aborted)
            fallo(faltaDe(e, "No se pudieron leer las importaciones.").texto)
        })
      return () => control.abort()
    }, [pedir, intento, abierta]),
  )
  const filtro = nombreDrive({ nombre: texto })
  const resultados = filas?.filter((f) => nombreDrive(f).includes(filtro))
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["left", "right", "bottom"]}>
      <BotonEnlace
        texto={abierta ? "Volver a importaciones" : "Volver a la cartera"}
        onPress={abierta ? () => abrir(undefined) : cerrar}
      />
      <ScrollView
        key={abierta ?? "lista"}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 40,
          gap: 12,
          width: "100%",
          maxWidth: 720,
          alignSelf: "center",
        }}
        keyboardShouldPersistTaps="handled"
      >
        {abierta ? (
          <ExpedientePrivado origen={{ expediente: abierta }} pedir={pedir} />
        ) : (
          <>
            <Text style={s.titulo} accessibilityRole="header">
              Importaciones de Drive
            </Text>
            <Text style={s.tenue}>
              Solo tú ves estos borradores. Vincular una cuenta o una plantilla conserva el plan del
              cliente.
            </Text>
            {error ? (
              <Aviso mensaje={error} alReintentar={() => reintentar((n) => n + 1)} />
            ) : !filas ? (
              <Text style={s.tenue}>Cargando…</Text>
            ) : filas.length === 0 ? (
              <Text style={s.texto}>
                Pide a tu asistente «Migra esta carpeta» y comparte el enlace de Drive.
              </Text>
            ) : (
              <>
                <Buscador
                  etiqueta="Buscar expediente"
                  placeholder="Nombre o apellidos"
                  texto={texto}
                  cambiar={cambiar}
                />
                {!resultados?.length && (
                  <Text style={s.tenue}>No se encontraron expedientes con ese nombre.</Text>
                )}
              </>
            )}
            {resultados?.map((f) => (
              <Pulsable
                key={f.id}
                accessibilityRole="button"
                onPress={() => abrir(f.id)}
                style={[s.fila, s.renglon]}
              >
                <View style={[s.grupo, { flex: 1, minWidth: 0 }]}>
                  <Text style={s.nombre}>{nombreCompleto(f)}</Text>
                  <Text style={s.tenue}>
                    {f.documentos} {f.documentos === 1 ? "documento" : "documentos"} · {f.sesiones}{" "}
                    {f.sesiones === 1 ? "sesión" : "sesiones"} · {f.plantillas}{" "}
                    {f.plantillas === 1 ? "plantilla" : "plantillas"}
                  </Text>
                  <Text style={s.estado}>
                    {estados[f.estado]}
                    {f.pendientes ? " · Revisar cambios" : ""}
                  </Text>
                </View>
                <Icono nombre="adelante" color={tema.textoTenue} tamano={20} />
              </Pulsable>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}
