import { useEffect, useState } from "react"
import { randomUUID } from "expo-crypto"
import { useLocalSearchParams, useRouter } from "expo-router"
import { ActivityIndicator, Text, View } from "react-native"
import { z } from "zod"
import {
  ExpedienteDelClienteSchema,
  FichaDeUsuarioSchema,
  RevisionSchema,
} from "@alpha-omega/shared"

import { useCatalogo } from "../../../../src/catalogo-ejercicios/use-catalogo"
import { useEntrenamiento } from "../../../../src/entrenamiento/use-entrenamiento"
import {
  ConstructorPlan,
  type PlantillaDeExpediente,
} from "../../../../src/entrenamiento-entrenador/constructor/constructor"
import { AvisoDeError, BotonSecundario } from "../../../../src/componentes/formulario"
import { BotonAtras } from "../../../../src/entrenamiento/sesion/controles"
import { useSesion } from "../../../../src/sesion"
import { useTema } from "../../../../src/tema"
import { almacenDispositivo } from "../../../../src/entrenamiento/almacen-dispositivo"
import { useRutinas } from "../../../../src/entrenamiento-entrenador/api-rutinas"
import { AjusteEjercicio } from "../../../../src/entrenamiento-entrenador/ajuste-ejercicio"

const EnlaceDeExpedienteSchema = z.object({
  id: z.uuid(),
  expedienteId: z.uuid(),
  plantillaId: z.uuid(),
  revision: z
    .string()
    .regex(/^(0|[1-9]\d*)$/)
    .transform(Number)
    .pipe(RevisionSchema),
  ejercicioId: z.undefined().optional(),
})

type Apertura = { clave: string } & (
  { error: string } | { nombre: string; origen: PlantillaDeExpediente }
)

/** «Crear plan nuevo»: prepara una nueva asignación para el cliente. */
export default function PrepararPlan(): React.JSX.Element {
  const { tema } = useTema()
  const { id, ejercicioId, plantillaId, revision, expedienteId } = useLocalSearchParams<{
    id: string
    ejercicioId?: string
    plantillaId?: string
    revision?: string
    expedienteId?: string
  }>()
  const { estado, pedir } = useSesion()
  const api = useEntrenamiento()
  const catalogo = useCatalogo()
  const rutinas = useRutinas()
  const router = useRouter()
  const [nombre, setNombre] = useState("el cliente")
  const cuenta =
    estado.fase === "dentro" && estado.usuario.rol === "entrenador" ? estado.usuario.id : null
  const desdeExpediente = [plantillaId, revision, expedienteId].some((v) => v !== undefined)
  const [intento, reintentar] = useState(0)
  const [apertura, resolver] = useState<Apertura | null>(null)
  const clave = JSON.stringify([
    cuenta,
    id,
    ejercicioId,
    expedienteId,
    plantillaId,
    revision,
    intento,
  ])
  const actual = apertura?.clave === clave ? apertura : null
  const leerPlantilla = rutinas.leer

  useEffect(() => {
    if (!cuenta || typeof id !== "string") return
    resolver(null)
    const control = new AbortController()
    const { signal } = control
    if (!desdeExpediente) {
      setNombre("el cliente")
      void pedir(`/usuarios/${encodeURIComponent(id)}`, FichaDeUsuarioSchema, { signal })
        .then((ficha) => {
          if (!signal.aborted) setNombre([ficha.nombre, ficha.apellidos].filter(Boolean).join(" "))
        })
        .catch(() => undefined)
      return () => control.abort()
    }
    // Un enlace incompleto o antiguo nunca se convierte en una asignación en blanco.
    const enlace = EnlaceDeExpedienteSchema.safeParse({
      id,
      ejercicioId,
      expedienteId,
      plantillaId,
      revision,
    })
    const fallar = (error: string) => {
      if (!signal.aborted) resolver({ clave, error })
    }
    if (!enlace.success) {
      fallar("El enlace de la plantilla no es válido. Vuelve a abrirla desde el expediente.")
      return
    }
    const origen = enlace.data
    const desactualizada =
      "La plantilla o su vínculo han cambiado. Revisa el expediente antes de continuar."
    void (async () => {
      const { detalle } = await pedir(
        `/migraciones-drive/cliente/${encodeURIComponent(id)}`,
        ExpedienteDelClienteSchema,
        { signal },
      )
      if (signal.aborted) return
      const referencias = detalle?.vinculos.plantillas.filter(
        (p) => p.rutina_id === origen.plantillaId,
      )
      if (
        !detalle ||
        detalle.expediente.id !== origen.expedienteId ||
        detalle.vinculos.expediente_id !== origen.expedienteId ||
        detalle.expediente.cliente_id !== id ||
        detalle.vinculos.cliente_id !== id ||
        referencias?.length !== 1 ||
        referencias[0]?.revision !== origen.revision ||
        referencias[0]?.revision_actual !== origen.revision
      )
        return fallar(desactualizada)

      const plantilla = await leerPlantilla(origen.plantillaId, signal)
      if (signal.aborted) return
      if (plantilla.id !== origen.plantillaId || plantilla.revision !== origen.revision)
        return fallar(desactualizada)
      resolver({
        clave,
        nombre: [detalle.expediente.nombre, detalle.expediente.apellidos].filter(Boolean).join(" "),
        origen: { expedienteId: origen.expedienteId, plantilla },
      })
    })().catch(() =>
      fallar("No se pudo comprobar la plantilla del expediente. Reintenta con conexión."),
    )
    return () => control.abort()
  }, [
    pedir,
    leerPlantilla,
    cuenta,
    clave,
    desdeExpediente,
    id,
    ejercicioId,
    expedienteId,
    plantillaId,
    revision,
  ])
  const aLaFicha = (): void =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: "/entrenador/cliente/[id]", params: { id } })
  if (cuenta && typeof id === "string" && desdeExpediente && (!actual || "error" in actual))
    return (
      <View style={{ padding: 16, gap: 12 }}>
        <BotonAtras etiqueta="Volver a la ficha" onPress={aLaFicha} />
        {actual ? (
          <>
            <AvisoDeError mensaje={actual.error} />
            <BotonSecundario texto="Reintentar" onPress={() => reintentar((n) => n + 1)} />
          </>
        ) : (
          <ActivityIndicator accessibilityLabel="Comprobando plantilla" color={tema.acento} />
        )}
      </View>
    )
  return (
    <View style={{ flex: 1 }}>
      {estado.fase === "dentro" && estado.usuario.rol === "entrenador" && typeof id === "string" ? (
        typeof ejercicioId === "string" ? (
          <AjusteEjercicio
            key={`${id}:${ejercicioId}`}
            clienteId={id}
            ejercicioId={ejercicioId}
            nombreCliente={nombre}
            api={api}
            volver={aLaFicha}
          />
        ) : (
          <ConstructorPlan
            key={clave}
            clienteId={id}
            cuentaId={estado.usuario.id}
            nombreCliente={actual && "nombre" in actual ? actual.nombre : nombre}
            origen={actual && "origen" in actual ? actual.origen : undefined}
            almacen={almacenDispositivo}
            api={api}
            catalogo={catalogo}
            rutinas={rutinas}
            nuevoId={randomUUID}
            terminado={aLaFicha}
            volver={aLaFicha}
          />
        )
      ) : (
        <Text style={{ fontFamily: tema.fuenteTexto, color: tema.texto }}>
          Esta pantalla requiere una cuenta de entrenador.
        </Text>
      )}
    </View>
  )
}
