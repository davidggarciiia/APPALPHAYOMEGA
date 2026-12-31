import type { Bloque, RegistrarMolestia, SeccionDeSesion } from "@alpha-omega/shared"

import { diaDeLaSemana, type ClaveActiva } from "./contexto-demo.js"

/** Entrenamientos inventados: qué hace cada cliente y cómo le ha ido. Sin escrituras. */

type Medida =
  | { tipo: "repeticiones"; reps: number; repsMax: number }
  | { tipo: "tiempo"; segundos: number }
  | { tipo: "distancia"; metros: number }

/** Un ejercicio de la demo. `carga` es la del primer día y la que se alcanza estos días. */
export type EjercicioDemo = {
  nombre: string
  seccion: SeccionDeSesion
  series: number
  medida: Medida
  carga: { desde: number; hasta: number; paso: number } | null
  rir?: [number, number]
  descanso?: string
  dosis?: string
  nota?: string
  compuesto?: true
  alternativas?: string[]
  /** Esta semana sube de carga: mejor marca reciente. */
  marca?: true
  /** Baja de carga en las dos últimas semanas. */
  descenso?: true
}

export type SesionDemo = {
  nombre: string
  duracion: string
  nota?: string
  circuito?: { nombre: string; vueltas: number; descanso: string }
  ejercicios: EjercicioDemo[]
}

const reps = (min: number, max = min): Medida => ({
  tipo: "repeticiones",
  reps: min,
  repsMax: max,
})
const segundos = (n: number): Medida => ({ tipo: "tiempo", segundos: n })
const metros = (n: number): Medida => ({ tipo: "distancia", metros: n })
const carga = (desde: number, hasta: number, paso: number): EjercicioDemo["carga"] => ({
  desde,
  hasta,
  paso,
})

const calentamiento = (nombre: string, medida: Medida, dosis: string): EjercicioDemo => ({
  nombre,
  seccion: "calentamiento",
  series: 1,
  medida,
  carga: null,
  dosis,
})
const final = (nombre: string, medida: Medida, dosis: string): EjercicioDemo => ({
  ...calentamiento(nombre, medida, dosis),
  seccion: "final",
})
const enCircuito = (
  nombre: string,
  series: number,
  medida: Medida,
  kilos: EjercicioDemo["carga"] = null,
): EjercicioDemo => ({ nombre, seccion: "circuito", series, medida, carga: kilos })

type Extra = Pick<EjercicioDemo, "nota" | "compuesto" | "alternativas" | "marca" | "descenso">
const fuerza = (
  nombre: string,
  series: number,
  medida: Medida,
  kilos: EjercicioDemo["carga"],
  rir: [number, number],
  descanso: string,
  extra: Extra = {},
): EjercicioDemo => ({
  nombre,
  seccion: "principal",
  series,
  medida,
  carga: kilos,
  rir,
  descanso,
  ...extra,
})
const COMPUESTO = { compuesto: true } as const
const BICI = calentamiento("Bicicleta estática", segundos(300), "5 min suaves")
const REMO = calentamiento("Remo en ergómetro", metros(1000), "1.000 m suaves")

const PIERNA_FUERZA: SesionDemo = {
  nombre: "Pierna · fuerza",
  duracion: "60–70 min",
  nota: "Sentadilla: si la barra se frena en la última serie, no subas carga.",
  ejercicios: [
    BICI,
    fuerza(
      "Sentadilla trasera con barra",
      4,
      reps(6, 8),
      carga(37.5, 57.5, 2.5),
      [2, 3],
      "2 min 30 s",
      COMPUESTO,
    ),
    fuerza("Peso muerto rumano con barra", 3, reps(8, 10), carga(35, 55, 2.5), [2, 3], "2 min", {
      compuesto: true,
      nota: "Espalda neutra; baja hasta media tibia.",
    }),
    fuerza("Prensa de piernas", 3, reps(10, 12), carga(70, 110, 10), [2, 3], "90 s"),
    fuerza(
      "Curl femoral tumbado en máquina",
      3,
      reps(10, 12),
      carga(20, 32.5, 2.5),
      [1, 2],
      "75 s",
    ),
    fuerza("Elevación de gemelos de pie", 3, reps(12, 15), carga(25, 40, 5), [1, 2], "60 s"),
  ],
}
const TORSO_FUERZA: SesionDemo = {
  nombre: "Torso · fuerza",
  duracion: "60–65 min",
  ejercicios: [
    REMO,
    fuerza("Press de banca con barra", 4, reps(6, 8), carga(27.5, 40, 2.5), [1, 2], "2 min", {
      compuesto: true,
      marca: true,
    }),
    fuerza("Remo sentado en polea", 3, reps(8, 10), carga(27.5, 42.5, 2.5), [2, 3], "90 s"),
    fuerza(
      "Press de hombros con mancuernas",
      3,
      reps(8, 10),
      carga(6, 10, 1),
      [2, 3],
      "90 s",
      COMPUESTO,
    ),
    fuerza(
      "Jalón al pecho en polea con barra",
      3,
      reps(10, 12),
      carga(25, 40, 2.5),
      [2, 3],
      "90 s",
    ),
    fuerza("Elevaciones laterales con mancuernas", 3, reps(12, 15), carga(4, 7, 1), [1, 2], "60 s"),
  ],
}
const PIERNA_GLUTEO: SesionDemo = {
  nombre: "Pierna y glúteo",
  duracion: "60–70 min",
  nota: "Hip thrust: pausa de un segundo arriba en cada repetición.",
  ejercicios: [
    BICI,
    fuerza("Hip thrust con barra", 4, reps(8, 10), carga(45, 80, 5), [1, 2], "2 min", COMPUESTO),
    fuerza("Sentadilla búlgara con mancuernas", 3, reps(8, 10), carga(6, 12, 2), [2, 3], "90 s", {
      compuesto: true,
      nota: "Repeticiones por pierna.",
    }),
    fuerza("Extensión de cuádriceps en máquina", 3, reps(12, 15), carga(25, 40, 5), [1, 2], "75 s"),
    fuerza("Abducción de cadera en máquina", 3, reps(12, 15), carga(35, 50, 5), [1, 2], "60 s"),
    final("Caminar en cinta", segundos(600), "10 min a paso vivo con un 8 % de pendiente"),
  ],
}
const TORSO_CORE: SesionDemo = {
  nombre: "Torso y core",
  duracion: "55–60 min",
  circuito: { nombre: "Core", vueltas: 3, descanso: "60 s entre vueltas" },
  ejercicios: [
    REMO,
    fuerza(
      "Press inclinado con mancuernas",
      3,
      reps(8, 10),
      carga(8, 14, 2),
      [2, 3],
      "2 min",
      COMPUESTO,
    ),
    fuerza("Dominadas", 3, reps(3, 6), null, [1, 2], "2 min", {
      compuesto: true,
      nota: "Con banda elástica mientras haga falta.",
      alternativas: ["Jalón al pecho en polea con barra"],
    }),
    fuerza("Curl de bíceps con mancuernas", 3, reps(10, 12), carga(5, 8, 1), [1, 2], "60 s"),
    fuerza(
      "Extensión de tríceps en polea con cuerda",
      3,
      reps(10, 12),
      carga(10, 17.5, 2.5),
      [1, 2],
      "60 s",
    ),
    enCircuito("Plancha RKC", 3, segundos(30)),
    enCircuito("Dead bug", 3, reps(10)),
    enCircuito("Swing con kettlebell", 3, reps(15), carga(12, 16, 4)),
  ],
}

const EMPUJE: SesionDemo = {
  nombre: "Empuje",
  duracion: "65 min",
  ejercicios: [
    REMO,
    fuerza(
      "Press de banca con barra",
      4,
      reps(4, 6),
      carga(82.5, 95, 2.5),
      [1, 2],
      "3 min",
      COMPUESTO,
    ),
    fuerza(
      "Press militar de pie con barra",
      3,
      reps(6, 8),
      carga(42.5, 52.5, 2.5),
      [1, 2],
      "2 min",
      COMPUESTO,
    ),
    fuerza("Fondos de pecho", 3, reps(8, 10), null, [1, 2], "2 min"),
    fuerza(
      "Elevaciones laterales con mancuernas",
      3,
      reps(12, 15),
      carga(8, 12, 2),
      [1, 2],
      "60 s",
    ),
    fuerza(
      "Extensión de tríceps en polea con cuerda",
      3,
      reps(10, 12),
      carga(25, 32.5, 2.5),
      [1, 2],
      "60 s",
    ),
  ],
}
const TIRON: SesionDemo = {
  nombre: "Tirón",
  duracion: "70 min",
  ejercicios: [
    REMO,
    fuerza("Peso muerto con barra", 4, reps(3, 5), carga(125, 150, 5), [1, 2], "3 min", COMPUESTO),
    fuerza("Dominadas", 4, reps(6, 9), null, [1, 2], "2 min", COMPUESTO),
    fuerza("Remo inclinado con barra", 3, reps(6, 8), carga(62.5, 75, 2.5), [2, 2], "2 min"),
    fuerza("Curl con barra", 3, reps(8, 10), carga(30, 37.5, 2.5), [1, 2], "75 s"),
    fuerza("Face pull en polea", 3, reps(12, 15), carga(15, 22.5, 2.5), [2, 2], "60 s"),
  ],
}
const PIERNA_PESADA: SesionDemo = {
  nombre: "Pierna",
  duracion: "75 min",
  ejercicios: [
    BICI,
    fuerza(
      "Sentadilla trasera con barra",
      4,
      reps(4, 6),
      carga(102.5, 120, 2.5),
      [1, 2],
      "3 min",
      COMPUESTO,
    ),
    fuerza("Prensa de piernas", 3, reps(8, 10), carga(160, 200, 10), [2, 2], "2 min"),
    fuerza("Extensión de cuádriceps en máquina", 3, reps(10, 12), carga(50, 65, 5), [1, 2], "75 s"),
    fuerza("Curl femoral sentado en máquina", 3, reps(10, 12), carga(40, 50, 5), [1, 2], "75 s"),
    fuerza("Elevación de gemelos de pie", 4, reps(10, 12), carga(60, 80, 5), [1, 2], "60 s"),
  ],
}

const INICIACION: SesionDemo[] = [
  {
    nombre: "Cuerpo completo A",
    duracion: "50 min",
    nota: "Prioriza la técnica: si una repetición sale fea, para ahí.",
    ejercicios: [
      calentamiento("Caminar en cinta", segundos(300), "5 min a paso vivo"),
      fuerza(
        "Sentadilla goblet con mancuerna",
        3,
        reps(10, 12),
        carga(8, 14, 2),
        [3, 3],
        "90 s",
        COMPUESTO,
      ),
      fuerza(
        "Press de pecho en máquina",
        3,
        reps(10, 12),
        carga(10, 17.5, 2.5),
        [3, 3],
        "75 s",
        COMPUESTO,
      ),
      fuerza("Remo sentado en polea", 3, reps(10, 12), carga(17.5, 25, 2.5), [3, 3], "75 s"),
      fuerza("Hip thrust con barra", 3, reps(10, 12), carga(20, 35, 5), [3, 3], "90 s", COMPUESTO),
    ],
  },
  {
    nombre: "Cuerpo completo B",
    duracion: "50 min",
    ejercicios: [
      BICI,
      fuerza("Prensa de piernas", 3, reps(10, 12), carga(40, 60, 10), [3, 3], "90 s", COMPUESTO),
      fuerza(
        "Jalón al pecho en polea con barra",
        3,
        reps(10, 12),
        carga(20, 27.5, 2.5),
        [2, 3],
        "75 s",
        COMPUESTO,
      ),
      fuerza("Press de hombros con mancuernas", 3, reps(10, 12), carga(4, 6, 1), [3, 3], "75 s"),
      fuerza("Curl femoral sentado en máquina", 3, reps(12, 15), carga(20, 30, 5), [2, 3], "60 s"),
      final("Elíptica en intervalos", segundos(600), "10 min a ritmo cómodo"),
    ],
  },
]

const MAYORES: SesionDemo[] = [
  {
    nombre: "Fuerza y equilibrio",
    duracion: "45 min",
    nota: "Descansa lo que necesites y avisa si algo molesta.",
    ejercicios: [
      calentamiento("Caminar en cinta", segundos(480), "8 min a paso cómodo"),
      fuerza("Prensa de piernas", 3, reps(12, 15), carga(25, 45, 5), [3, 4], "2 min", COMPUESTO),
      fuerza(
        "Press de pecho en máquina",
        3,
        reps(12, 15),
        carga(7.5, 15, 2.5),
        [3, 4],
        "90 s",
        COMPUESTO,
      ),
      fuerza("Remo sentado en máquina", 3, reps(12, 15), carga(12.5, 22.5, 2.5), [3, 4], "90 s"),
      fuerza("Farmer carry", 3, metros(30), carga(4, 8, 2), [3, 4], "90 s", {
        nota: "Paso firme y mirada al frente.",
      }),
    ],
  },
  {
    nombre: "Movilidad y pierna",
    duracion: "45 min",
    ejercicios: [
      BICI,
      fuerza(
        "Sentadilla al banco con mancuernas",
        3,
        reps(8, 10),
        carga(2, 6, 1),
        [3, 4],
        "2 min",
        COMPUESTO,
      ),
      fuerza("Abducción de cadera en máquina", 3, reps(12, 15), carga(15, 25, 5), [3, 4], "75 s"),
      fuerza("Elevación de gemelos de pie", 3, reps(12, 15), null, [3, 4], "60 s", {
        nota: "Con una mano apoyada en la pared.",
      }),
      fuerza("Pallof press con banda", 3, reps(10), null, [3, 4], "60 s"),
    ],
  },
]

const BOXEO: SesionDemo[] = [
  {
    nombre: "Fuerza máxima",
    duracion: "60 min",
    ejercicios: [
      calentamiento("Remo en ergómetro", metros(500), "500 m suaves y movilidad de hombro"),
      fuerza("Peso muerto con barra", 4, reps(4, 6), carga(90, 115, 5), [2, 2], "3 min", {
        compuesto: true,
        marca: true,
      }),
      fuerza(
        "Press de banca con barra",
        4,
        reps(5, 6),
        carga(65, 77.5, 2.5),
        [1, 2],
        "2 min 30 s",
        COMPUESTO,
      ),
      fuerza("Dominadas", 4, reps(6, 10), null, [1, 2], "2 min", COMPUESTO),
      fuerza("Face pull en polea", 3, reps(12, 15), carga(12.5, 20, 2.5), [2, 2], "60 s"),
    ],
  },
  {
    nombre: "Acondicionamiento",
    duracion: "45 min",
    circuito: { nombre: "Asaltos", vueltas: 5, descanso: "60 s entre vueltas" },
    ejercicios: [
      calentamiento("Bicicleta estática", segundos(300), "5 min y sombra suave"),
      enCircuito("Ondas con cuerda", 5, segundos(30)),
      enCircuito("Swing con kettlebell", 5, reps(15), carga(16, 24, 4)),
      enCircuito("Flexiones", 5, reps(15)),
      enCircuito("Mountain climber cruzado", 5, segundos(30)),
      final("Sprint en bicicleta de aire", segundos(240), "4 min: 20 s fuerte, 40 s suave"),
    ],
  },
  {
    nombre: "Potencia",
    duracion: "50 min",
    ejercicios: [
      BICI,
      fuerza("Sentadilla con salto y mancuernas", 4, reps(6), carga(6, 12, 2), [3, 3], "2 min", {
        nota: "Aterriza suave y en silencio.",
      }),
      fuerza(
        "Press militar de pie con barra",
        4,
        reps(5, 6),
        carga(35, 45, 2.5),
        [2, 2],
        "2 min",
        COMPUESTO,
      ),
      fuerza("Remo inclinado con barra", 3, reps(6, 8), carga(50, 62.5, 2.5), [2, 2], "2 min"),
      fuerza("Pallof press en polea", 3, reps(10), carga(10, 15, 2.5), [2, 2], "60 s"),
    ],
  },
]

const HOMBRO: SesionDemo[] = [
  {
    nombre: "Hombro y espalda",
    duracion: "45 min",
    nota: "Todo sin dolor: si pasa de 3 sobre 10, baja la carga.",
    ejercicios: [
      calentamiento("Rotación externa con goma", reps(15), "2 vueltas de 15 por lado"),
      fuerza("Press inclinado con mancuernas", 3, reps(10, 12), carga(3, 7, 1), [3, 3], "90 s", {
        compuesto: true,
        nota: "Codos a 45 grados del cuerpo.",
      }),
      fuerza(
        "Jalón al pecho neutro de anchura media",
        3,
        reps(10, 12),
        carga(17.5, 27.5, 2.5),
        [3, 3],
        "90 s",
      ),
      fuerza("Face pull en polea", 3, reps(12, 15), carga(5, 10, 2.5), [2, 3], "60 s"),
      fuerza("Flexiones escapulares en plancha", 3, reps(10, 12), null, [3, 3], "60 s"),
    ],
  },
  {
    nombre: "Pierna y core",
    duracion: "50 min",
    ejercicios: [
      BICI,
      fuerza(
        "Sentadilla goblet con mancuerna",
        3,
        reps(10, 12),
        carga(10, 16, 2),
        [2, 3],
        "90 s",
        COMPUESTO,
      ),
      fuerza("Hip thrust con barra", 3, reps(10, 12), carga(40, 55, 5), [2, 3], "90 s", COMPUESTO),
      fuerza("Dead bug", 3, reps(10), null, [3, 3], "45 s"),
      fuerza("Plancha lateral estática", 3, segundos(25), null, [2, 3], "45 s"),
    ],
  },
]

const HIPERTROFIA: SesionDemo[] = [
  {
    nombre: "Pecho y tríceps",
    duracion: "65 min",
    ejercicios: [
      REMO,
      fuerza(
        "Press de banca con barra",
        4,
        reps(6, 8),
        carga(75, 87.5, 2.5),
        [1, 2],
        "2 min 30 s",
        {
          compuesto: true,
          descenso: true,
        },
      ),
      fuerza(
        "Press inclinado con mancuernas",
        3,
        reps(8, 10),
        carga(24, 30, 2),
        [1, 2],
        "2 min",
        COMPUESTO,
      ),
      fuerza("Aperturas en polea", 3, reps(12, 15), carga(10, 15, 2.5), [1, 1], "60 s"),
      fuerza(
        "Extensión de tríceps en polea con cuerda",
        4,
        reps(10, 12),
        carga(22.5, 30, 2.5),
        [1, 1],
        "60 s",
      ),
    ],
  },
  { ...PIERNA_PESADA, nombre: "Cuádriceps y gemelo" },
  { ...TIRON, nombre: "Espalda y bíceps" },
  {
    nombre: "Hombro y brazo",
    duracion: "55 min",
    ejercicios: [
      REMO,
      fuerza(
        "Press de hombros con mancuernas",
        4,
        reps(8, 10),
        carga(20, 26, 2),
        [1, 2],
        "2 min",
        COMPUESTO,
      ),
      fuerza(
        "Elevaciones laterales con mancuernas",
        4,
        reps(12, 15),
        carga(9, 13, 1),
        [1, 1],
        "60 s",
      ),
      fuerza("Curl inclinado con mancuernas", 3, reps(10, 12), carga(10, 14, 1), [1, 1], "60 s"),
      fuerza("Curl martillo con mancuernas", 3, reps(10, 12), carga(12, 16, 1), [1, 1], "60 s"),
    ],
  },
]

const VUELTA: SesionDemo[] = [
  {
    ...INICIACION[0]!,
    nombre: "Tren inferior",
    nota: "Si vas justa de tiempo, haz solo los dos primeros ejercicios.",
  },
  { ...INICIACION[1]!, nombre: "Tren superior" },
]

const CORREDOR: SesionDemo[] = [
  {
    nombre: "Fuerza de pierna",
    duracion: "60 min",
    ejercicios: [
      calentamiento("Correr en cinta", segundos(600), "10 min de trote suave"),
      fuerza(
        "Sentadilla trasera con barra",
        4,
        reps(5, 6),
        carga(62.5, 77.5, 2.5),
        [2, 2],
        "2 min 30 s",
        COMPUESTO,
      ),
      fuerza(
        "Sentadilla búlgara con mancuernas",
        3,
        reps(8, 10),
        carga(12, 18, 2),
        [2, 2],
        "90 s",
        { nota: "Repeticiones por pierna." },
      ),
      fuerza("Peso muerto rumano con barra", 3, reps(6, 8), carga(55, 70, 2.5), [2, 2], "2 min", {
        compuesto: true,
      }),
      fuerza("Elevación de gemelos de pie", 4, reps(12, 15), carga(40, 55, 5), [1, 2], "60 s"),
    ],
  },
  {
    nombre: "Series en cinta",
    duracion: "45 min",
    ejercicios: [
      calentamiento("Caminar en cinta", segundos(300), "5 min y movilidad de tobillo"),
      {
        nombre: "Correr en cinta",
        seccion: "principal",
        series: 6,
        medida: segundos(180),
        carga: null,
        descanso: "90 s",
        nota: "A 4:20 el kilómetro.",
      },
      final("Caminar en cinta", segundos(300), "5 min para soltar"),
    ],
  },
  {
    nombre: "Potencia y core",
    duracion: "45 min",
    ejercicios: [
      BICI,
      fuerza("Swing con kettlebell", 4, reps(15), carga(16, 24, 4), [3, 3], "90 s"),
      fuerza("Subidas al cajón con peso", 3, reps(8, 10), carga(10, 16, 2), [2, 3], "90 s"),
      fuerza("Plancha RKC", 3, segundos(40), null, [2, 2], "60 s"),
      fuerza("Plancha lateral estática", 3, segundos(35), null, [2, 2], "45 s"),
    ],
  },
]

export type MolestiaDemo = Omit<
  RegistrarMolestia,
  "operacionId" | "ejercicioPrescritoId" | "serie"
> & {
  /** Avisa en la primera o en la última sesión hecha con uno de estos ejercicios. */
  cuando: "primera" | "ultima"
  ejercicios: string[]
  respuesta?: string
}

export type PlanDemo = {
  clave: ClaveActiva
  nombre: string
  /** Semanas completas antes de la actual en que empezó. */
  semanasAtras: number
  semanas: number
  /** Semana del plan (desde 0) con un 10 % menos de carga. */
  descarga?: number
  /** Día de cada sesión, contado desde hoy: 0 es hoy, −1 ayer. Se repite cada semana. */
  desdeHoy: number[]
  /** Hora local a la que entrena. */
  hora: [number, number]
  sesiones: SesionDemo[]
  bloque: Bloque
  /** Probabilidad de haber hecho cada sesión de las semanas anteriores. */
  adherencia: number
  /** Días recientes sin entrenar; sin ellos, lo previsto esta semana está hecho hasta ayer. */
  pausaDias?: number
  /** Las últimas N sesiones enviadas quedan sin revisar. */
  sinRevisarUltimas: number
  /** Cada cuántas sesiones revisadas comenta el entrenador. */
  comentarCada: number
  comentarios: string[]
  /** Comentario a la última sesión, que el cliente aún no ha leído. */
  comentarioFinal?: string
  notasCliente: string[]
  molestia?: MolestiaDemo
  /** Pregunta del cliente sobre su última sesión, aún sin leer. */
  preguntaFinal?: { ejercicio: string; texto: string }
}

const fases = (...lista: [number, number, string, string][]): Bloque["fases"] =>
  lista.map(([desde, hasta, nombre, detalle]) => ({ desde, hasta, nombre, detalle }))

/** Los días de esta semana que ya han pasado, primero y último; en lunes, los de la anterior. */
function yaPasados(hoy: string): [number, number] {
  const pasados = diaDeLaSemana(hoy) - 1
  return pasados >= 2 ? [-pasados, -1] : [-3, -1]
}

/** Lucía entrena hoy y mañana; el resto de su semana cae en los días anteriores. */
export const DIAS_LUCIA = [-3, -2, 0, 1]

export function planesDemo(hoy: string): PlanDemo[] {
  return [
    {
      clave: "lucia",
      nombre: "Recomposición · 16 semanas",
      semanasAtras: 12,
      semanas: 16,
      descarga: 7,
      desdeHoy: DIAS_LUCIA,
      hora: [18, 30],
      sesiones: [PIERNA_FUERZA, TORSO_FUERZA, PIERNA_GLUTEO, TORSO_CORE],
      bloque: {
        objetivos: [
          "Bajar grasa conservando la fuerza",
          "Tres dominadas seguidas con la banda fina",
          "8.000 pasos al día de media",
        ],
        fases: fases(
          [1, 4, "Adaptación", "RIR 3 · técnica y cargas de partida"],
          [5, 7, "Hipertrofia", "RIR 2 · subir repeticiones antes que carga"],
          [8, 8, "Descarga", "Un 10 % menos de carga"],
          [9, 13, "Fuerza", "RIR 1–2 · doble progresión"],
          [14, 16, "Consolidar", "RIR 2 · mantener cargas con menos volumen"],
        ),
        deportes: [{ nombre: "Pádel", dias: [7], minutos: 90 }],
        notas: [
          "Si duermes menos de 6 horas, deja un RIR más en los ejercicios principales.",
          "Calienta cinco minutos antes de empezar.",
        ],
        pasosDiarios: 8000,
      },
      adherencia: 0.95,
      sinRevisarUltimas: 0,
      comentarCada: 5,
      comentarios: [
        "Muy buena sesión. Las repeticiones salen limpias hasta el final.",
        "Se nota la constancia. La próxima semana, sube un poco el hip thrust.",
        "Bien el peso muerto rumano; sigue bajando controlado.",
        "Buen trabajo. En las laterales, sube despacio y sin impulso.",
        "Perfecta la dominada con banda: pronto probamos con la fina.",
      ],
      comentarioFinal:
        "¡Vaya press de banca! Es tu mejor marca desde que empezamos. La próxima semana repetimos carga y buscamos una repetición más.",
      notasCliente: [
        "Me he notado muy fuerte hoy.",
        "Algo cansada del trabajo, pero ha salido bien.",
        "El último ejercicio se me ha hecho largo.",
      ],
      molestia: {
        cuando: "primera",
        zona: "hombro",
        intensidad: 3,
        sintomas: ["rigidez"],
        nota: "Rigidez en el hombro derecho en las últimas repeticiones del press.",
        ejercicios: ["Press de hombros con mancuernas"],
        respuesta:
          "Baja un kilo esta semana y haz dos series de rotación externa con goma antes del press. Si no mejora, lo vemos en la próxima sesión.",
      },
    },
    {
      clave: "marcos",
      nombre: "Bloque de fuerza · 12 semanas",
      semanasAtras: 7,
      semanas: 12,
      desdeHoy: [-3, 1, -1],
      hora: [7, 15],
      sesiones: [EMPUJE, TIRON, PIERNA_PESADA],
      bloque: {
        objetivos: ["Sentadilla de 120 kg a cinco repeticiones", "Mantener el peso corporal"],
        fases: fases(
          [1, 4, "Base", "RIR 2 · volumen moderado"],
          [5, 9, "Intensificación", "RIR 1–2 · series de 4 a 6"],
          [10, 11, "Pico", "RIR 1 · menos volumen"],
          [12, 12, "Descarga", "Mitad de series, misma técnica"],
        ),
        deportes: [{ nombre: "Fútbol sala", dias: [7], minutos: 60 }],
        notas: ["El día de fútbol sala no entrenes pierna."],
        pasosDiarios: 9000,
      },
      adherencia: 0.9,
      sinRevisarUltimas: 1,
      comentarCada: 4,
      comentarios: [
        "Sentadilla sólida. Si la última serie sale con RIR 2, sube 2,5 kg.",
        "Bien el press militar: aprieta el glúteo para no arquear.",
        "Buen ritmo de trabajo, sigue así.",
      ],
      notasCliente: ["Dormí poco, pero he aguantado bien.", "Hoy ha ido todo muy fluido."],
      molestia: {
        cuando: "ultima",
        zona: "lumbar",
        intensidad: 5,
        sintomas: ["va_a_mas"],
        nota: "Carga en la zona lumbar en las últimas series de sentadilla. Hoy lo noto al agacharme.",
        ejercicios: ["Sentadilla trasera con barra"],
      },
    },
    {
      clave: "sara",
      nombre: "Iniciación · 8 semanas",
      semanasAtras: 4,
      semanas: 8,
      desdeHoy: yaPasados(hoy),
      hora: [19, 0],
      sesiones: INICIACION,
      bloque: {
        objetivos: ["Aprender la técnica de los básicos", "Dos sesiones por semana sin fallar"],
        fases: fases(
          [1, 4, "Técnica", "RIR 3 · cargas cómodas"],
          [5, 8, "Progresión", "RIR 2 · subir cargas poco a poco"],
        ),
        deportes: [],
        notas: ["Apunta las cargas aunque sean ligeras: nos sirven para progresar."],
        pasosDiarios: 7000,
      },
      adherencia: 1,
      sinRevisarUltimas: 1,
      comentarCada: 2,
      comentarios: [
        "Muy bien para ser las primeras semanas. Técnica cada vez mejor.",
        "Genial la sentadilla: el pecho arriba en todo el recorrido.",
      ],
      notasCliente: ["¡Me está gustando mucho!"],
    },
    {
      clave: "nerea",
      nombre: "Vuelta a la rutina · 12 semanas",
      semanasAtras: 8,
      semanas: 12,
      desdeHoy: yaPasados(hoy),
      hora: [20, 0],
      sesiones: VUELTA,
      bloque: {
        objetivos: ["Recuperar el hábito: dos sesiones por semana", "Ganar movilidad de cadera"],
        fases: fases([1, 6, "Hábito", "RIR 3 · sesiones cortas"], [7, 12, "Progresión", "RIR 2"]),
        deportes: [],
        notas: ["Si una semana no puedes venir, haz al menos la sesión de tren inferior."],
      },
      adherencia: 0.55,
      pausaDias: 13,
      sinRevisarUltimas: 0,
      comentarCada: 2,
      comentarios: [
        "¡Bien por venir! Lo importante ahora es la constancia.",
        "Buen día. ¿Buscamos otro horario que te venga mejor?",
      ],
      notasCliente: ["Semana complicada en el trabajo."],
    },
    {
      clave: "pablo",
      nombre: "Fuerza para corredor · 8 semanas",
      semanasAtras: 7,
      semanas: 8,
      desdeHoy: [-3, -1, 2],
      hora: [6, 45],
      sesiones: CORREDOR,
      bloque: {
        objetivos: ["Media maratón por debajo de 1 h 45 min", "Pierna fuerte para evitar lesiones"],
        fases: fases(
          [1, 4, "Base", "Fuerza general y rodajes suaves"],
          [5, 8, "Específico", "Potencia y series en cinta"],
        ),
        deportes: [{ nombre: "Carrera continua", dias: [7], minutos: 80 }],
        notas: ["El día después de la tirada larga, solo movilidad."],
        pasosDiarios: 10000,
      },
      adherencia: 0.85,
      sinRevisarUltimas: 2,
      comentarCada: 4,
      comentarios: [
        "Buen trabajo de fuerza; esto se va a notar en los últimos kilómetros.",
        "Swing potente. Cuida que la cadera empuje y no los brazos.",
      ],
      notasCliente: ["Hecho antes de trabajar, a primera hora."],
      preguntaFinal: {
        ejercicio: "Correr en cinta",
        texto: "Esta semana acabo el plan. ¿Seguimos con otro bloque hasta la media de marzo?",
      },
    },
    {
      clave: "carmen",
      nombre: "Fuerza y equilibrio · 12 semanas",
      semanasAtras: 6,
      semanas: 12,
      desdeHoy: [-2, 1],
      hora: [11, 0],
      sesiones: MAYORES,
      bloque: {
        objetivos: ["Levantarse del suelo sin ayuda", "Subir escaleras con seguridad"],
        fases: fases(
          [1, 4, "Confianza", "Cargas ligeras y buena técnica"],
          [5, 12, "Fuerza", "Subir la carga poco a poco"],
        ),
        deportes: [{ nombre: "Paseo", dias: [3, 6], minutos: 45 }],
        notas: ["Trae agua y la medicación apuntada."],
        pasosDiarios: 6000,
      },
      adherencia: 0.95,
      sinRevisarUltimas: 0,
      comentarCada: 3,
      comentarios: [
        "¡Qué bien, Carmen! La prensa ya la mueves con mucha seguridad.",
        "Muy buen equilibrio hoy. Seguimos así.",
      ],
      notasCliente: ["He subido las escaleras de casa sin parar."],
    },
    {
      clave: "hugo",
      nombre: "Preparación para boxeo · 10 semanas",
      semanasAtras: 6,
      semanas: 10,
      desdeHoy: [-2, 0, 2],
      hora: [20, 15],
      sesiones: BOXEO,
      bloque: {
        objetivos: ["Aguantar cuatro asaltos sin bajar el ritmo", "Ganar pegada"],
        fases: fases(
          [1, 4, "Base", "Fuerza general"],
          [5, 8, "Fuerza y potencia", "RIR 2 · intención de velocidad"],
          [9, 10, "Afinar", "Menos volumen, misma intensidad"],
        ),
        deportes: [{ nombre: "Boxeo", dias: [6], minutos: 60 }],
        notas: ["Si has hecho guantes, deja la sesión de potencia para el día siguiente."],
      },
      adherencia: 0.9,
      sinRevisarUltimas: 1,
      comentarCada: 4,
      comentarios: [
        "Gran sesión. El peso muerto sube con la espalda en su sitio.",
        "Buen ritmo en el circuito: la próxima, un poco menos de descanso.",
      ],
      notasCliente: ["Con guantes ayer y aun así bien.", "He acabado muerto, pero contento."],
    },
    {
      clave: "elena",
      nombre: "Readaptación de hombro · 8 semanas",
      semanasAtras: 5,
      semanas: 8,
      desdeHoy: [-2, 1],
      hora: [9, 30],
      sesiones: HOMBRO,
      bloque: {
        objetivos: ["Levantar el brazo sin molestia", "Volver a nadar en primavera"],
        fases: fases(
          [1, 3, "Movilidad y control", "Sin dolor"],
          [4, 8, "Fuerza progresiva", "RIR 3 · subir de kilo en kilo"],
        ),
        deportes: [],
        notas: ["Si por la noche molesta más, avisa antes de la siguiente sesión."],
        pasosDiarios: 7500,
      },
      adherencia: 0.95,
      sinRevisarUltimas: 0,
      comentarCada: 3,
      comentarios: [
        "Muy buen control del hombro. Seguimos sin prisa.",
        "Ya llegas arriba sin compensar. ¡Bien!",
      ],
      notasCliente: ["Hoy no me ha molestado nada."],
      molestia: {
        cuando: "primera",
        zona: "hombro",
        intensidad: 4,
        sintomas: ["rigidez"],
        nota: "Me tira al bajar las mancuernas del todo.",
        ejercicios: ["Press inclinado con mancuernas"],
        respuesta: "Recorta el recorrido un par de dedos y mantén el peso. Lo revisamos juntos.",
      },
    },
    {
      clave: "ruben",
      nombre: "Hipertrofia · 10 semanas",
      semanasAtras: 6,
      semanas: 10,
      desdeHoy: [-1, -3, 1, 2],
      hora: [17, 0],
      sesiones: HIPERTROFIA,
      bloque: {
        objetivos: ["Ganar 2 kg de masa muscular", "Press de banca de 90 kg a ocho repeticiones"],
        fases: fases(
          [1, 5, "Acumulación", "RIR 1–2 · mucho volumen"],
          [6, 6, "Ajuste", "Revisar descanso y comida"],
          [7, 10, "Intensificación", "RIR 1 · menos series, más carga"],
        ),
        deportes: [],
        notas: ["Duerme al menos siete horas los días de pierna."],
      },
      adherencia: 0.9,
      sinRevisarUltimas: 2,
      comentarCada: 5,
      comentarios: ["Buen volumen esta semana.", "Controla la bajada en el press inclinado."],
      notasCliente: ["Dos semanas durmiendo mal, voy flojo de fuerza."],
    },
  ]
}

/** El plan de Javier, que aún no ha activado la cuenta: empieza el lunes que viene. */
export const PLAN_JAVIER = {
  nombre: "Primeras semanas",
  semanas: 6,
  sesiones: INICIACION,
  dias: [1, 4],
  bloque: {
    objetivos: ["Empezar con buena técnica", "Crear el hábito"],
    fases: fases([1, 3, "Técnica", "RIR 3"], [4, 6, "Progresión", "RIR 2"]),
    deportes: [],
    notas: ["Activa tu cuenta para ver las sesiones en la app."],
  } satisfies Bloque,
}
