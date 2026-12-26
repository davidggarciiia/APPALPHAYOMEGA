import { crearPruebaEstandar } from "./pruebas-valoracion"
import type {
  BloqueValoracion,
  DefinicionCorporal,
  DefinicionesValoracion,
  DefinicionPrueba,
  UnidadDePrueba,
} from "./valoraciones"

export const PASOS_INICIALES = [
  "fotos",
  "bioimpedancia",
  "medidas",
  "pliegues",
  "pruebas",
] as const satisfies readonly BloqueValoracion[]

/** Una identidad por campo y cliente, compartida por sus revisiones posteriores. */
export function protocoloInicial(id: () => string): DefinicionesValoracion {
  const campo = (
    nombre: string,
    bloque: DefinicionCorporal["bloque"],
    lateralidad: DefinicionCorporal["lateralidad"] = null,
  ): DefinicionCorporal => ({
    id: id(),
    version: 1,
    activa: true,
    bloque,
    nombre,
    lateralidad,
    zona: null,
    protocolo: null,
    ...(bloque === "medidas"
      ? { magnitud: "perimetro", unidad: "cm", instrumento: "Cinta métrica" }
      : bloque === "pliegues"
        ? { magnitud: "pliegue", unidad: "mm", instrumento: "Plicómetro" }
        : { magnitud: "peso", unidad: "kg", instrumento: "Báscula de bioimpedancia" }),
  })
  const personalizada = (nombre: string, unidad?: UnidadDePrueba): DefinicionPrueba => ({
    id: id(),
    version: 1,
    activa: true,
    tipo: "personalizada",
    nombre,
    variante: null,
    protocolo: null,
    duracionPrescritaS: null,
    instrumento: null,
    ...(unidad
      ? {
          metricas: [
            {
              clave: "resultado",
              nombre: unidad === "s" ? "Tiempo máximo" : "Palier alcanzado",
              unidad,
              principal: true,
              opcional: false,
            },
          ],
        }
      : { observacional: true, metricas: [] }),
  })
  const cooper = crearPruebaEstandar("cooper", id())
  return {
    corporales: [
      campo("Peso", "bioimpedancia"),
      campo("Brazo", "medidas", "derecha"),
      campo("Brazo", "medidas", "izquierda"),
      campo("Pecho", "medidas"),
      campo("Abdomen", "medidas"),
      campo("Cadera", "medidas"),
      campo("Glúteo", "medidas"),
      campo("Pierna", "medidas", "derecha"),
      campo("Pierna", "medidas", "izquierda"),
      ...["Brazo", "Tríceps", "Subescapular", "Suprailíaco"].map((nombre) =>
        campo(nombre, "pliegues", "derecha"),
      ),
    ],
    pruebas: [
      crearPruebaEstandar("flexiones1min", id()),
      crearPruebaEstandar("dominadas", id()),
      { ...crearPruebaEstandar("suspension", id(), "Extensión"), nombre: "Suspensión en barra" },
      { ...crearPruebaEstandar("suspension", id(), "Flexión"), nombre: "Suspensión en barra" },
      personalizada("Plancha", "s"),
      crearPruebaEstandar("sentadillas1min", id()),
      crearPruebaEstandar("pressBanca1rm", id()),
      personalizada("Sentadilla profunda"),
      personalizada("Levantarse sin apoyos"),
      personalizada("Abd Cristo"),
      {
        ...cooper,
        instrumento: null,
        metricas: [
          ...cooper.metricas.slice(0, 4),
          {
            clave: "ritmoMedio",
            nombre: "Ritmo medio por km",
            unidad: "s",
            principal: false,
            opcional: true,
          },
        ],
      },
      personalizada("Course navette", "puntos"),
    ],
  }
}
