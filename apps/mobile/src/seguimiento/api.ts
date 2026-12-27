import {
  CambiarDiaSchema,
  ResumenMedidasSchema,
  CinturaDiaSchema,
  type ResumenMedidas,
  type CinturaDia,
  ConfiguracionSeguimientoSchema,
  DiaDeSeguimientoSchema,
  EstadoConsentimientoSchema,
  GuardarConfiguracionSeguimientoSchema,
  ListadoDiasSchema,
  MedidaSchema,
  PaginaMedidasSchema,
  PaginaPruebasSchema,
  PREFERENCIA_FUERZA_RIR,
  ProgresionFuerzaSchema,
  PruebaFisicaSchema,
  RegistrarMedidaSchema,
  RegistrarPruebaSchema,
  type CambiarDia,
  type ConfiguracionSeguimiento,
  type DiaDeSeguimiento,
  type EstadoConsentimiento,
  type GuardarConfiguracionSeguimiento,
  type ListadoDias,
  type ListadoMedidas,
  type ListadoPruebas,
  type Medida,
  type ProgresionFuerza,
  type PruebaFisica,
  type RegistrarMedida,
  type RegistrarPrueba,
} from "@alpha-omega/shared"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { LIMITE_PAGINA, historicoCompleto, ordenMedidas, ordenPruebas } from "./paginas"

export type ApiSeguimiento = {
  configuracion: (clienteId: string, signal?: AbortSignal) => Promise<ConfiguracionSeguimiento>
  guardarConfiguracion: (
    clienteId: string,
    datos: GuardarConfiguracionSeguimiento,
  ) => Promise<ConfiguracionSeguimiento>
  cambiarDia: (clienteId: string, fecha: string, cambio: CambiarDia) => Promise<DiaDeSeguimiento>
  dias: (
    clienteId: string,
    desde: string,
    hasta: string,
    signal?: AbortSignal,
  ) => Promise<ListadoDias>
  resumenMedidas?: (clienteId: string, signal?: AbortSignal) => Promise<ResumenMedidas>
  cinturaDia?: (clienteId: string, fecha: string, signal?: AbortSignal) => Promise<CinturaDia>
  /** Todas las medidas, de la más antigua a la más reciente; rechaza si falta alguna página. */
  medidas: (clienteId: string, signal?: AbortSignal) => Promise<ListadoMedidas>
  registrarMedida: (clienteId: string, datos: RegistrarMedida) => Promise<Medida>
  /** Borra una medida que tomó el propio cliente; lo ajeno o ya borrado responde 404. */
  borrarMedida: (clienteId: string, medidaId: string) => Promise<Medida>
  /** Todas las pruebas, por nombre y fecha; rechaza si falta alguna página. */
  pruebas: (clienteId: string, signal?: AbortSignal) => Promise<ListadoPruebas>
  registrarPrueba: (clienteId: string, datos: RegistrarPrueba) => Promise<PruebaFisica>
  /** Igual que `borrarMedida`, para una prueba que anotó el propio cliente. */
  borrarPrueba: (clienteId: string, pruebaId: string) => Promise<PruebaFisica>
  fuerza: (clienteId: string, signal?: AbortSignal) => Promise<ProgresionFuerza>
  /** Consentimiento de datos de salud del cliente; solo lectura para su equipo. */
  consentimiento: (clienteId: string, signal?: AbortSignal) => Promise<EstadoConsentimiento>
}

export function crearApiSeguimiento(pedir: PeticionAutenticada): ApiSeguimiento {
  const base = (clienteId: string): string =>
    `/seguimiento/clientes/${encodeURIComponent(clienteId)}`
  // Histórico por páginas, de lo más reciente a lo más antiguo; el cursor viaja tal cual llegó.
  const pagina = (
    clienteId: string,
    historico: "medidas" | "pruebas",
    cursor: string | undefined,
  ): string =>
    `${base(clienteId)}/${historico}/pagina?limite=${LIMITE_PAGINA}` +
    (cursor === undefined ? "" : `&cursor=${encodeURIComponent(cursor)}`)
  return {
    configuracion: (clienteId, signal) =>
      pedir(`${base(clienteId)}/configuracion`, ConfiguracionSeguimientoSchema, { signal }),
    guardarConfiguracion: (clienteId, datos) =>
      pedir(`${base(clienteId)}/configuracion`, ConfiguracionSeguimientoSchema, {
        method: "PUT",
        body: JSON.stringify(GuardarConfiguracionSeguimientoSchema.parse(datos)),
      }),
    cambiarDia: (clienteId, fecha, cambio) =>
      pedir(`${base(clienteId)}/dias/${encodeURIComponent(fecha)}`, DiaDeSeguimientoSchema, {
        method: "PUT",
        body: JSON.stringify(CambiarDiaSchema.parse(cambio)),
      }),
    dias: (clienteId, desde, hasta, signal) =>
      pedir(
        `${base(clienteId)}/dias?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`,
        ListadoDiasSchema,
        { signal },
      ),
    resumenMedidas: (clienteId, signal) =>
      pedir(`${base(clienteId)}/medidas/resumen`, ResumenMedidasSchema, { signal }),
    cinturaDia: (clienteId, fecha, signal) =>
      pedir(`${base(clienteId)}/medidas/cintura/${encodeURIComponent(fecha)}`, CinturaDiaSchema, {
        signal,
      }),
    medidas: async (clienteId, signal) => {
      const { primera, filas } = await historicoCompleto(
        (cursor) => pedir(pagina(clienteId, "medidas", cursor), PaginaMedidasSchema, { signal }),
        (leida) => leida.medidas,
        ordenMedidas,
        signal,
      )
      return { medidas: filas, fechaNacimiento: primera.fechaNacimiento }
    },
    registrarMedida: (clienteId, datos) =>
      pedir(`${base(clienteId)}/medidas`, MedidaSchema, {
        method: "POST",
        body: JSON.stringify(RegistrarMedidaSchema.parse(datos)),
      }),
    borrarMedida: (clienteId, medidaId) =>
      pedir(`${base(clienteId)}/medidas/${encodeURIComponent(medidaId)}`, MedidaSchema, {
        method: "DELETE",
      }),
    pruebas: async (clienteId, signal) => {
      const { filas } = await historicoCompleto(
        (cursor) => pedir(pagina(clienteId, "pruebas", cursor), PaginaPruebasSchema, { signal }),
        (leida) => leida.pruebas,
        ordenPruebas,
        signal,
      )
      return { pruebas: filas }
    },
    registrarPrueba: (clienteId, datos) =>
      pedir(`${base(clienteId)}/pruebas`, PruebaFisicaSchema, {
        method: "POST",
        body: JSON.stringify(RegistrarPruebaSchema.parse(datos)),
      }),
    borrarPrueba: (clienteId, pruebaId) =>
      pedir(`${base(clienteId)}/pruebas/${encodeURIComponent(pruebaId)}`, PruebaFisicaSchema, {
        method: "DELETE",
      }),
    fuerza: (clienteId, signal) =>
      pedir(
        `/entrenamiento/clientes/${encodeURIComponent(clienteId)}/fuerza`,
        ProgresionFuerzaSchema,
        { signal, headers: { Prefer: PREFERENCIA_FUERZA_RIR } },
      ),
    consentimiento: (clienteId, signal) =>
      pedir(`${base(clienteId)}/consentimiento`, EstadoConsentimientoSchema, { signal }),
  }
}
