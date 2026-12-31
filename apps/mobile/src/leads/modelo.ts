import type { EstadoLead, Lead, ListadoLeads } from "@alpha-omega/shared"

/** Hasta dónde se ha leído un estado: `ultimo` es el lead más antiguo que dio el servidor. */
type Tramo = { hayMas: boolean; ultimo: Lead | undefined }

export type DatosLeads = {
  /** Los de todos los estados ya leídos, del más reciente al más antiguo. */
  leads: Lead[]
  tramos: Partial<Record<EstadoLead, Tramo>>
  recuento: ListadoLeads["recuento"] | null
}

export const SIN_LEADS: DatosLeads = { leads: [], tramos: {}, recuento: null }

/** Negativo si `a` entró después que `b`, que es como se muestran. */
const porEntrada = (a: Lead, b: Lead): number =>
  b.creadoEn.localeCompare(a.creadoEn) || b.id.localeCompare(a.id)

/** Pone un lead con sus datos nuevos y pasa su cuenta de un estado a otro. */
export function poner(datos: DatosLeads, lead: Lead): DatosLeads {
  const previo = datos.leads.find(({ id }) => id === lead.id)
  const { recuento } = datos
  return {
    ...datos,
    leads: [...datos.leads.filter(({ id }) => id !== lead.id), lead].sort(porEntrada),
    recuento:
      recuento && previo && previo.estado !== lead.estado
        ? {
            ...recuento,
            [previo.estado]: Math.max(0, recuento[previo.estado] - 1),
            [lead.estado]: recuento[lead.estado] + 1,
          }
        : recuento,
  }
}

export function quitar(datos: DatosLeads, id: string): DatosLeads {
  const previo = datos.leads.find((lead) => lead.id === id)
  if (!previo) return datos
  return {
    ...datos,
    leads: datos.leads.filter((lead) => lead !== previo),
    recuento: datos.recuento && {
      ...datos.recuento,
      [previo.estado]: Math.max(0, datos.recuento[previo.estado] - 1),
    },
  }
}

/**
 * El lead tras el que sigue la página siguiente. Se busca entre los que quedan en el tramo
 * leído: el último pudo cambiar de estado o borrarse, y uno más antiguo que llegó desde otra
 * pestaña saltaría los que aún no se han leído.
 */
export function cursor({ leads, tramos }: DatosLeads, estado: EstadoLead): Lead | undefined {
  const ultimo = tramos[estado]?.ultimo
  return ultimo && leads.findLast((l) => l.estado === estado && porEntrada(l, ultimo) <= 0)
}

/** Sustituye lo que abarca la página recibida y conserva lo que ya se leyó más atrás. */
export function incorporar(
  datos: DatosLeads,
  estado: EstadoLead,
  pagina: ListadoLeads,
  desde?: Lead,
): DatosLeads {
  const ultimo = pagina.leads.at(-1)
  const recibidos = new Set(pagina.leads.map(({ id }) => id))
  const abarcado = (lead: Lead): boolean =>
    lead.estado === estado &&
    (!desde || porEntrada(desde, lead) < 0) &&
    (!pagina.hayMas || !ultimo || porEntrada(lead, ultimo) <= 0)
  const previo = datos.tramos[estado]
  // Refrescar solo repite la primera página: si ya se había leído más allá, ese final sigue valiendo.
  const leidoMasAtras =
    pagina.hayMas && previo?.ultimo && ultimo && porEntrada(ultimo, previo.ultimo) < 0
  return {
    leads: [
      ...datos.leads.filter((lead) => !recibidos.has(lead.id) && !abarcado(lead)),
      ...pagina.leads,
    ].sort(porEntrada),
    tramos: {
      ...datos.tramos,
      [estado]: leidoMasAtras
        ? previo
        : // Una página vacía que promete más se pediría sin fin.
          { hayMas: pagina.hayMas && !!ultimo, ultimo: ultimo ?? desde },
    },
    recuento: pagina.recuento,
  }
}
