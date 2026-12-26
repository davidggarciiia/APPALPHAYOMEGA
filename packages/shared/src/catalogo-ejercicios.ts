import { z } from "zod"

export const GRUPOS_MUSCULARES = [
  "pecho",
  "espalda",
  "hombros",
  "biceps",
  "triceps",
  "antebrazos",
  "abdomen",
  "gluteos",
  "cuadriceps",
  "isquiotibiales",
  "gemelos",
] as const
export const GrupoMuscularSchema = z.enum(GRUPOS_MUSCULARES)
export type GrupoMuscular = z.infer<typeof GrupoMuscularSchema>

/** Un consejo de la ficha de técnica: «Respira», «Aproximaciones», «Para si»… */
export const ConsejoSchema = z.strictObject({
  titulo: z.string().trim().min(1).max(40),
  texto: z.string().trim().min(1).max(300),
})
export type Consejo = z.infer<typeof ConsejoSchema>

const CamposEjercicio = {
  nombre: z.string().trim().min(1).max(120),
  grupoPrincipal: GrupoMuscularSchema,
  gruposSecundarios: z.array(GrupoMuscularSchema).max(10),
  instrucciones: z.string().trim().min(1).max(4000),
  /** «Cómo hacerlo», paso a paso. Vacío: la ficha enseña las instrucciones. */
  pasos: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
  /** «Evita»: los errores típicos, en una frase. */
  evita: z.string().trim().max(500).nullable().default(null),
  consejos: z.array(ConsejoSchema).max(6).default([]),
}

function gruposValidos(ejercicio: {
  grupoPrincipal: GrupoMuscular
  gruposSecundarios: GrupoMuscular[]
}): boolean {
  return (
    new Set(ejercicio.gruposSecundarios).size === ejercicio.gruposSecundarios.length &&
    !ejercicio.gruposSecundarios.includes(ejercicio.grupoPrincipal)
  )
}

// Objetos estrictos: no aceptar campos que el formulario no puede editar.
// https://zod.dev/api#zstrictobject
export const CrearEjercicioSchema = z.strictObject(CamposEjercicio).refine(gruposValidos, {
  message: "Los grupos secundarios no pueden repetirse ni incluir el principal",
  path: ["gruposSecundarios"],
})
/** Lo que se envía: pasos, evita y consejos pueden faltar y toman su valor vacío. */
export type CrearEjercicio = z.input<typeof CrearEjercicioSchema>

// La edición envía la ficha textual completa para validar los grupos conjuntamente.
export const EditarEjercicioSchema = CrearEjercicioSchema
export type EditarEjercicio = z.input<typeof EditarEjercicioSchema>

/**
 * Figura animada de un ejercicio. Identifica el medio del índice del servidor,
 * nunca su ruta de almacenamiento: el archivo se pide por el id del ejercicio.
 * `sinConexion` sale de la licencia del medio, no de la pantalla.
 */
export const MedioIdSchema = z.string().regex(/^[a-z]+-[a-z0-9-]{1,60}$/)
export const FiguraSchema = z.strictObject({
  medioId: MedioIdSchema,
  version: z.string().trim().min(1).max(40),
  origen: z.enum(["propio", "licenciado", "provisional"]),
  licencia: z.string().trim().min(1).max(200),
  sinConexion: z.boolean(),
})
export type Figura = z.infer<typeof FiguraSchema>

/** El tutorial propio se pide por ejercicio. Su ubicación es privada del servidor. */
const VersionVideo = z.string().regex(/^[a-f0-9]{24}$/)
export const VideoEjercicioSchema = z
  .strictObject({
    tipo: z.enum(["movimiento", "guia"]),
    version: VersionVideo,
    /** Si coexisten, el movimiento es el principal y la guía conserva su URL. */
    versionGuia: VersionVideo.optional(),
  })
  .refine(
    (v) => v.versionGuia === undefined || (v.tipo === "movimiento" && v.versionGuia !== v.version),
  )
export type VideoEjercicio = z.infer<typeof VideoEjercicioSchema>

export const EjercicioSchema = z
  .strictObject({
    id: z.uuid(),
    ...CamposEjercicio,
    estado: z.enum(["publicado", "retirado"]),
    figura: FiguraSchema.nullable(),
    video: VideoEjercicioSchema.nullable(),
  })
  .refine(gruposValidos)
export type Ejercicio = z.infer<typeof EjercicioSchema>

/** Un medio del índice que el entrenador puede asociar a un ejercicio. */
export const MedioDisponibleSchema = z.strictObject({
  id: MedioIdSchema,
  nombre: z.string().trim().min(1).max(120),
  fuente: z.string().trim().min(1).max(40),
  licencia: z.string().trim().min(1).max(200),
  sinConexion: z.boolean(),
})
export type MedioDisponible = z.infer<typeof MedioDisponibleSchema>
export const ListadoMediosSchema = z.strictObject({
  medios: z.array(MedioDisponibleSchema).max(500),
  total: z.number().int().nonnegative(),
})
export type ListadoMedios = z.infer<typeof ListadoMediosSchema>

/** `null` quita la figura. No hay ruta DELETE en el catálogo. */
export const AsignarFiguraSchema = z.strictObject({ medioId: MedioIdSchema.nullable() })
export type AsignarFigura = z.infer<typeof AsignarFiguraSchema>

export const BuscarEjerciciosSchema = z
  .strictObject({
    buscar: z
      .string()
      .trim()
      .max(120)
      .refine((valor) => !valor.includes("\0"))
      .optional(),
    /** Grupo que participa, como principal o como secundario. */
    grupo: GrupoMuscularSchema.optional(),
    /** El mapa identifica cada movimiento en una sola zona. */
    grupoPrincipal: GrupoMuscularSchema.optional(),
    estado: z.enum(["publicado", "retirado", "todos"]).default("publicado"),
    limite: z.coerce.number().int().min(1).max(100).default(30),
    desplazamiento: z.coerce.number().int().nonnegative().max(100000).default(0),
  })
  .refine(({ grupo, grupoPrincipal }) => grupo === undefined || grupoPrincipal === undefined, {
    path: ["grupoPrincipal"],
    message: "Elige un filtro muscular, por participación o por grupo principal.",
  })
export type BuscarEjercicios = z.infer<typeof BuscarEjerciciosSchema>
export const ListadoEjerciciosSchema = z.strictObject({
  ejercicios: z.array(EjercicioSchema).max(100),
  total: z.number().int().nonnegative(),
})
export type ListadoEjercicios = z.infer<typeof ListadoEjerciciosSchema>

/** Índice virtualizado. La técnica completa se lee al abrir la ficha. */
export const FilaDeCatalogoSchema = z
  .strictObject({
    id: z.uuid(),
    nombre: CamposEjercicio.nombre,
    grupoPrincipal: CamposEjercicio.grupoPrincipal,
    gruposSecundarios: CamposEjercicio.gruposSecundarios,
    estado: EjercicioSchema.shape.estado,
  })
  .refine(gruposValidos)
export type FilaDeCatalogo = z.infer<typeof FilaDeCatalogoSchema>
export const IndiceEjerciciosSchema = z.strictObject({
  ejercicios: z.array(FilaDeCatalogoSchema).max(100),
  total: z.number().int().nonnegative(),
})
export type IndiceEjercicios = z.infer<typeof IndiceEjerciciosSchema>

/** Cuarenta UUID caben en la URL aun con las comas codificadas. */
export const MAX_FICHAS_POR_LOTE = 40
export const LoteDeFichasSchema = z.strictObject({
  ids: z
    .string()
    .max(37 * MAX_FICHAS_POR_LOTE - 1)
    .transform((valor) => valor.split(","))
    .pipe(z.array(z.uuid()).min(1).max(MAX_FICHAS_POR_LOTE))
    .refine((ids) => new Set(ids).size === ids.length, "Los identificadores deben ser únicos"),
})
export type LoteDeFichas = z.infer<typeof LoteDeFichasSchema>
