import type { Alimento, Comida, DocumentoDieta } from "@alpha-omega/shared"

type Opcion = { titulo: string; detalle?: string; alimentos: Alimento[] }
export type GrupoCompra = { id: string; nombre: string; opciones: Opcion[] }
export type DiaCompra = { indice: number; tipo: string; tipoId: string; grupos: GrupoCompra[] }
export type SeleccionCompra = ReadonlyMap<string, number>
export type ProductoCompra = Alimento & { clave: string; veces: number }

/** Cada comida pide un plato entero o un alimento de cada columna. El día
 * identifica la elección incluso cuando se repite el mismo tipo de día. */
function gruposDe(comida: Comida, dia: number): GrupoCompra[] {
  const id = `${dia}-${comida.id}`
  if (comida.forma === "intercambio") {
    return comida.columnas.map((columna, i) => ({
      id: `${id}-${i}`,
      nombre: `${comida.nombre} · ${columna.nombre}`,
      opciones: columna.alimentos.map((a) => ({
        titulo: a.nombre,
        detalle: a.cantidad ?? undefined,
        alimentos: [a],
      })),
    }))
  }
  return [
    {
      id,
      nombre: comida.nombre,
      opciones: comida.grupos.flatMap((grupo) =>
        grupo.alternativas.map((a) => ({
          titulo: a.titulo,
          detalle: [
            grupo.nombre,
            ...a.alimentos.map((ingrediente) =>
              [ingrediente.nombre, ingrediente.cantidad].filter(Boolean).join(" "),
            ),
          ]
            .filter(Boolean)
            .join(" · "),
          alimentos: a.alimentos,
        })),
      ),
    },
  ]
}

export function diasDeCompra(documento: DocumentoDieta): DiaCompra[] {
  return documento.semana.flatMap((id, indice) => {
    const tipo = documento.tiposDeDia.find((t) => t.id === id)
    if (!tipo?.comidas.length) return []
    return [
      {
        indice,
        tipo: tipo.nombre,
        tipoId: tipo.id,
        grupos: tipo.comidas.flatMap((comida) => gruposDe(comida, indice)),
      },
    ]
  })
}

function opcionDe(grupo: GrupoCompra, seleccion: SeleccionCompra): Opcion | undefined {
  const indice = grupo.opciones.length === 1 ? 0 : seleccion.get(grupo.id)
  return indice === undefined ? undefined : grupo.opciones[indice]
}

export function faltanOpciones(dia: DiaCompra, seleccion: SeleccionCompra): number {
  return dia.grupos.filter((g) => opcionDe(g, seleccion) === undefined).length
}

/** La compra no registra ingestas. Cuenta repeticiones idénticas y mantiene
 * la cantidad literal, incluida la ausencia de cantidad, sin convertir unidades. */
export function prepararCompra(
  dias: DiaCompra[],
  seleccion: SeleccionCompra,
): {
  pendientes: number
  productos: ProductoCompra[]
} {
  const pendientes = dias.reduce((n, dia) => n + faltanOpciones(dia, seleccion), 0)
  if (pendientes) return { pendientes, productos: [] }
  const productos = new Map<string, ProductoCompra>()
  for (const dia of dias) {
    for (const grupo of dia.grupos) {
      for (const alimento of opcionDe(grupo, seleccion)!.alimentos) {
        const clave = JSON.stringify([alimento.nombre.toLocaleLowerCase("es"), alimento.cantidad])
        const existente = productos.get(clave)
        if (existente) existente.veces++
        else productos.set(clave, { ...alimento, clave, veces: 1 })
      }
    }
  }
  return {
    pendientes,
    productos: [...productos.values()]
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
      .map((p) => ({ ...p, clave: `${p.clave}:${p.veces}` })),
  }
}
