import { randomUUID } from "node:crypto"
import {
  GuardarConfiguracionSeguimientoSchema,
  GuardarProximaRevisionSchema,
  PesoCorporalSchema,
  RegistrarMedidaSchema,
  RegistrarPruebaSchema,
  type BloqueValoracion,
  type ConfiguracionSeguimiento,
  type Evolucion,
  type ListadoDias,
  type ListadoSolicitudesFotos,
  type Medida,
  type PaginaMedidas,
  type PaginaPruebas,
  type ProximaRevision,
  type PruebaFisica,
} from "@alpha-omega/shared"
import { z } from "zod"

import { sumarDias } from "../../agenda/fechas.js"
import { ErrorDeHerramienta, herramienta, validar, type Herramienta } from "../herramienta.js"
import {
  DIAS,
  Fecha,
  IdCliente,
  SoloComprobar,
  consulta,
  explicando,
  faltaConsentimiento,
  igualar,
  leerCliente,
  operacionDe,
  recortar,
  sinVacios,
  unDecimal,
} from "./ayuda-seguimiento.js"
import {
  esPeso,
  horas,
  pesosDe,
  quienPeso,
  resumirHabito,
  resumirPeso,
  resumirSerie,
  saltoDePeso,
} from "./seguimiento-calculos.js"
import { numero } from "./texto-entreno.js"
import { conTilde, siguientePaso } from "./textos-seguimiento.js"

const AMBOS = ["entrenador", "nutricionista"] as const
const SOLO_ENTRENADOR = ["entrenador"] as const

const ruta = (clienteId: string, resto: string): string =>
  `/seguimiento/clientes/${clienteId}/${resto}`

const DATOS = ["peso", "pasos", "sueno", "cintura"] as const
const NOMBRE_DATO = { peso: "peso", pasos: "pasos", sueno: "sueño", cintura: "cintura" } as const
const BLOQUES = ["medidas", "pliegues", "bioimpedancia", "pruebas", "fotos"] as const

// ─── Lectura de lo configurado ───

function leerConfiguracion(c: ConfiguracionSeguimiento): Record<string, unknown> {
  const { objetivoPeso } = c
  const rango = objetivoPeso?.rangoKg
  return sinVacios({
    objetivo_de_peso: objetivoPeso
      ? `${objetivoPeso.direccion}${rango ? `, entre ${numero(rango.minimo)} y ${numero(rango.maximo)} kg` : ""}`
      : "sin fijar",
    se_le_pide_apuntar: c.registrosSolicitados.map(
      ({ indicador, diaSemana }) =>
        `${NOMBRE_DATO[indicador]}, ${diaSemana === null ? "cada día" : `cada ${conTilde(DIAS[diaSemana - 1]!)}`}`,
    ),
    pruebas_pautadas: c.pruebasPrescritas.map(({ nombre, unidad }) => `${nombre} (${unidad})`),
    ve_en_su_progreso: c.indicadores,
  })
}

function leerRevision({ pauta, cumplidaPorId }: ProximaRevision, hoy: string): string {
  if (!pauta) return "sin programar"
  const bloques = `, con ${pauta.bloques.join(", ")}`
  if (pauta.fecha === null)
    return `cada ${pauta.intervaloSemanas} semanas${bloques}${cumplidaPorId ? " (la última ya se hizo)" : ""}`
  const estado = cumplidaPorId ? " (ya se hizo)" : pauta.fecha < hoy ? " (se ha pasado)" : ""
  return `${pauta.fecha}${estado}${bloques}`
}

// ─── Herramientas ───

const verSeguimiento = herramienta({
  nombre: "ver_seguimiento",
  titulo: "Ver el seguimiento de un cliente",
  descripcion:
    "Resumen de cómo va un cliente en una sola llamada: su peso con quién apuntó cada dato y las medias semanales de lo que apunta el cliente, pasos, sueño y creatina de cada día, medidas corporales con su cambio desde la primera toma, objetivo de peso y si ha dado el consentimiento de salud. Sin ese consentimiento no enseña ningún dato de salud. El entrenador recibe además las pruebas físicas, la próxima revisión y si hay fotos pendientes. Empieza por aquí para preparar una revisión o ajustar una dieta. Solo hay lo que se ha apuntado: si falta algo, dilo, no lo supongas. No dice qué días entrena ni si tiene alergias o intolerancias.",
  tipo: "lectura",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    dias: z
      .number()
      .int()
      .min(7)
      .max(365)
      .default(28)
      .describe("Cuántos días de registro diario resumir, contando hoy"),
  }),
  async hacer(contexto, { cliente_id, dias: cuantos }) {
    const { hoy, usuario } = contexto
    const cliente = await leerCliente(contexto, cliente_id)
    const pedir = <T>(resto: string) => contexto.pedir<T>("GET", ruta(cliente_id, resto))
    const delEntrenador = <T>(resto: string) =>
      usuario.rol === "entrenador" ? pedir<T>(resto) : undefined
    const [sinConsentimiento, revision, fotos] = await Promise.all([
      faltaConsentimiento(contexto, cliente),
      delEntrenador<ProximaRevision>("proxima-revision"),
      delEntrenador<ListadoSolicitudesFotos>("solicitudes-fotos"),
    ])
    const abiertas = fotos?.solicitudes.filter((s) => s.estado !== "revisada") ?? []
    const general = {
      cliente: cliente.nombre,
      cuenta: cliente.estado === "activo" ? null : cliente.estado,
      consentimiento_de_salud: sinConsentimiento
        ? `${sinConsentimiento} Mientras tanto no se enseña ningún dato de salud suyo.`
        : "dado",
      proxima_revision: revision && leerRevision(revision, hoy),
      fotos: abiertas.map((s) =>
        s.estado === "recibida" ? "por revisar en la app" : "pedidas, sin subir",
      ),
      hay_que_preguntar:
        usuario.rol === "nutricionista"
          ? "La app no te enseña qué días entrena ni guarda alergias o intolerancias."
          : null,
    }
    if (sinConsentimiento) return sinVacios(general)

    const desde = sumarDias(hoy, 1 - cuantos)
    const [{ dias }, { series }, configuracion] = await Promise.all([
      pedir<ListadoDias>(`dias${consulta({ desde, hasta: hoy })}`),
      pedir<Evolucion>("evolucion"),
      pedir<ConfiguracionSeguimiento>("configuracion"),
    ])
    // El peso se cuenta aparte, junto, venga de donde venga.
    const conDatos = series.filter((s) => s.puntos.length > 0 && !esPeso(s))
    const esPrueba = ({ bloque, clave }: (typeof series)[number]) =>
      bloque === "pruebas" || clave.startsWith("h:prueba")
    const medidas = recortar(conDatos.filter((s) => !esPrueba(s)).map(resumirSerie), 25)
    const pruebas = recortar(conDatos.filter(esPrueba).map(resumirSerie), 15)
    const creatina = dias.filter((dia) => dia.creatina !== null)
    return sinVacios({
      ...general,
      registro_diario: `Del ${desde} al ${hoy}: ${dias.length} de ${cuantos} días con algo apuntado.`,
      peso: resumirPeso(pesosDe(series), desde, hoy) ?? "Todavía no hay ningún peso.",
      pasos: resumirHabito(
        dias,
        (dia) => dia.pasos,
        (valor) => `${Math.round(valor)} pasos`,
        hoy,
      ),
      sueño: resumirHabito(dias, (dia) => dia.suenoMin, horas, hoy),
      creatina: creatina.length
        ? `tomada ${creatina.filter((dia) => dia.creatina).length} de ${creatina.length} días apuntados`
        : null,
      medidas: medidas.visibles.length ? medidas.visibles : "Todavía no hay otras medidas.",
      aviso_medidas: medidas.aviso,
      pruebas_fisicas: pruebas.visibles,
      aviso_pruebas: pruebas.aviso,
      objetivos: leerConfiguracion(configuracion),
    })
  },
})

// Con los límites del contrato aquí, un fallo nombra el campo de la herramienta y no el de la API.
const { pesoKg, cinturaCm, grasaPct, alturaCm } = RegistrarMedidaSchema.shape
const CIFRAS = {
  peso_kg: pesoKg.unwrap().optional().describe("Peso en kg, con un decimal como máximo"),
  cintura_cm: cinturaCm.unwrap().optional().describe("Perímetro de cintura en cm, un decimal"),
  grasa_pct: grasaPct.unwrap().optional().describe("Grasa corporal en %, un decimal"),
  altura_cm: alturaCm.unwrap().optional().describe("Altura en cm"),
}

/** Un dedazo típico es 62 por 82. No impide guardar: lo decide la persona. */
const CAMBIO_RARO = { cinturaCm: 8, grasaPct: 6, alturaCm: 2 } as const
const CAMPOS = [
  ["pesoKg", "peso", "kg"],
  ["cinturaCm", "cintura", "cm"],
  ["grasaPct", "grasa", "%"],
  ["alturaCm", "altura", "cm"],
] as const

const registrarMedida = herramienta({
  nombre: "registrar_medida",
  titulo: "Apuntar peso o medidas de un cliente",
  descripcion:
    "Apunta en la ficha de un cliente una toma hecha por su equipo: peso, cintura, grasa o altura. No se puede corregir ni borrar después: por defecto solo comprueba. Enseña los datos frente a los últimos conocidos y, con el visto bueno, repite con solo_comprobar false. Necesita que el cliente haya dado su consentimiento de salud. No sirve para lo que el propio cliente apunta cada día ni para una valoración completa con pliegues, que se hace en la app.",
  tipo: "delicada",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    fecha: Fecha.optional().describe("Día de la toma. Si se omite, hoy"),
    ...CIFRAS,
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, entrada) {
    const { cliente_id, solo_comprobar } = entrada
    const cliente = await leerCliente(contexto, cliente_id)
    const fecha = entrada.fecha ?? contexto.hoy
    if (fecha > contexto.hoy)
      throw new ErrorDeHerramienta("No se puede apuntar una medida de un día que no ha llegado.")
    const valores = {
      pesoKg: entrada.peso_kg ?? null,
      cinturaCm: entrada.cintura_cm ?? null,
      grasaPct: entrada.grasa_pct ?? null,
      alturaCm: entrada.altura_cm ?? null,
    }
    const datos = validar(RegistrarMedidaSchema, {
      operacionId: operacionDe("medida", cliente_id, fecha, ...Object.values(valores)),
      fecha,
      ...valores,
    })
    const impedimento = solo_comprobar ? await faltaConsentimiento(contexto, cliente) : undefined
    // Sin consentimiento tampoco se enseña lo que ya había.
    const [medidas, pesos] = impedimento
      ? [[], []]
      : await Promise.all([
          contexto
            .pedir<PaginaMedidas>("GET", ruta(cliente_id, "medidas/pagina?limite=100"))
            .then((pagina) => pagina.medidas),
          contexto
            .pedir<Evolucion>("GET", ruta(cliente_id, `evolucion${consulta({ hasta: fecha })}`))
            .then(({ series }) => pesosDe(series)),
        ])
    const comparadas = CAMPOS.flatMap(([campo, nombre, unidad]) => {
      const valor = datos[campo]
      if (valor === null) return []
      const texto = `${nombre} ${numero(valor)} ${unidad}`
      if (campo === "pesoKg") {
        const previo = pesos.at(-1)
        if (!previo) return [{ texto, raro: false }]
        return [
          {
            texto: `${texto} (antes ${numero(previo.valor)}, el ${previo.fecha}, ${quienPeso(previo)})`,
            raro: saltoDePeso(previo, { fecha, valor }).raro,
          },
        ]
      }
      const previa = medidas.find((m) => m[campo] !== null && m.fecha <= fecha)
      const antes = previa?.[campo] ?? null
      if (antes === null) return [{ texto, raro: false }]
      return [
        {
          texto: `${texto} (antes ${numero(antes)}, el ${previa!.fecha})`,
          raro: Math.abs(valor - antes) > CAMBIO_RARO[campo],
        },
      ]
    })
    const resumen = {
      cliente: cliente.nombre,
      fecha,
      medida: comparadas.map(({ texto }) => texto),
    }
    if (solo_comprobar)
      return sinVacios({
        guardada: false,
        ...resumen,
        conviene_revisar: comparadas
          .filter(({ raro }) => raro)
          .map(({ texto }) => `Mucho cambio, comprueba la cifra: ${texto}.`),
        impedimento,
        siguiente_paso: siguientePaso(impedimento),
      })
    const guardada = await explicando(
      cliente,
      contexto.pedir<Medida>("POST", ruta(cliente_id, "medidas"), datos),
    )
    return {
      guardada: true,
      ...resumen,
      ...(medidas.some(({ id }) => id === guardada.id) && {
        aviso: "Esta misma toma ya estaba apuntada: no se ha duplicado.",
      }),
    }
  },
})

const registrarPrueba = herramienta({
  nombre: "registrar_prueba_fisica",
  titulo: "Apuntar una prueba física",
  descripcion:
    "Apunta el resultado de una prueba física de un cliente: dominadas, plancha, test de Cooper… Si coincide con una prueba pautada en su seguimiento, la enlaza y usa su unidad. No se puede corregir ni borrar después: por defecto solo comprueba; con el visto bueno, repite con solo_comprobar false. Necesita el consentimiento de salud del cliente. Los pesos y repeticiones de un entreno no van aquí.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    prueba: z.string().describe("Nombre: «Dominadas», «Plancha»…"),
    valor: z.number().min(0),
    unidad: z
      .string()
      .optional()
      .describe("«reps», «s», «m», «kg»… Obligatoria si la prueba no está pautada"),
    fecha: Fecha.optional().describe("Día de la prueba. Si se omite, hoy"),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { cliente_id, prueba, valor, unidad, solo_comprobar, ...resto }) {
    const cliente = await leerCliente(contexto, cliente_id)
    const fecha = resto.fecha ?? contexto.hoy
    if (fecha > contexto.hoy)
      throw new ErrorDeHerramienta("No se puede apuntar una prueba de un día que no ha llegado.")
    const [{ pruebasPrescritas }, { pruebas }] = await Promise.all([
      contexto.pedir<ConfiguracionSeguimiento>("GET", ruta(cliente_id, "configuracion")),
      contexto.pedir<PaginaPruebas>("GET", ruta(cliente_id, "pruebas/pagina?limite=200")),
    ])
    const pautada = pruebasPrescritas.find((p) => igualar(p.nombre) === igualar(prueba))
    if (pautada && unidad !== undefined && igualar(unidad) !== igualar(pautada.unidad))
      throw new ErrorDeHerramienta(
        `«${pautada.nombre}» está pautada en ${pautada.unidad}, no en ${unidad}. Convierte el valor o usa otro nombre.`,
      )
    if (!pautada && unidad === undefined)
      throw new ErrorDeHerramienta(
        `«${prueba}» no está pautada para ${cliente.nombre}: di en qué unidad se mide. Pautadas: ${pruebasPrescritas.map((p) => `${p.nombre} (${p.unidad})`).join(", ") || "ninguna"}.`,
      )
    const datos = validar(RegistrarPruebaSchema, {
      operacionId: operacionDe("prueba", cliente_id, fecha, igualar(prueba), valor, unidad ?? null),
      fecha,
      valor,
      ...(pautada ? { pruebaId: pautada.id } : { nombre: prueba, unidad }),
    })
    const nombre = pautada?.nombre ?? prueba
    const medida = pautada?.unidad ?? unidad
    const impedimento = solo_comprobar ? await faltaConsentimiento(contexto, cliente) : undefined
    // Sin consentimiento tampoco se enseña lo que ya había.
    const previa = impedimento
      ? undefined
      : pruebas.find(
          (p) => p.fecha <= fecha && p.unidad === medida && igualar(p.nombre) === igualar(nombre),
        )
    const resumen = sinVacios({
      cliente: cliente.nombre,
      fecha,
      prueba: `${nombre}: ${valor} ${medida}`,
      anterior: previa && `${numero(previa.valor)} ${previa.unidad} el ${previa.fecha}`,
      cambio: previa && `${valor >= previa.valor ? "+" : ""}${unDecimal(valor - previa.valor)}`,
      pautada: pautada !== undefined,
    })
    if (solo_comprobar)
      return sinVacios({
        guardada: false,
        ...resumen,
        impedimento,
        siguiente_paso: siguientePaso(impedimento),
      })
    const guardada = await explicando(
      cliente,
      contexto.pedir<PruebaFisica>("POST", ruta(cliente_id, "pruebas"), datos),
    )
    return {
      guardada: true,
      ...(pruebas.some(({ id }) => id === guardada.id)
        ? {
            cliente: cliente.nombre,
            prueba: resumen.prueba,
            aviso: "Este mismo resultado ya estaba apuntado: no se ha duplicado.",
          }
        : resumen),
    }
  },
})

const configurarSeguimiento = herramienta({
  nombre: "configurar_seguimiento",
  titulo: "Fijar objetivos y qué apunta el cliente",
  descripcion:
    "Cambia lo que un cliente ve y apunta en su seguimiento: objetivo de peso, qué datos se le piden y cada cuánto, qué pruebas físicas tiene pautadas y qué gráficas ve. Solo cambia lo que envíes. El cliente lo nota en su app la próxima vez que la abra. Mira antes lo que tiene con ver_seguimiento.",
  tipo: "escritura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    objetivo_peso: z
      .strictObject({
        direccion: z.enum(["bajar", "mantener", "subir"]),
        minimo_kg: PesoCorporalSchema.optional().describe("Rango deseado: va junto a maximo_kg"),
        maximo_kg: PesoCorporalSchema.optional(),
      })
      .nullable()
      .optional()
      .describe("null lo quita"),
    pedir_registros: z
      .array(
        z.strictObject({
          dato: z.enum(DATOS),
          cada: z
            .preprocess(
              (cada) => (typeof cada === "string" ? igualar(cada) : cada),
              z.enum(["dia", ...DIAS]),
            )
            .describe("«dia» o el día de la semana en que toca"),
        }),
      )
      .max(4)
      .optional()
      .describe("La lista COMPLETA de lo que se le pide apuntar; [] deja de pedirle nada"),
    anadir_pruebas: z
      .array(
        z.strictObject({
          nombre: z.string().describe("«Dominadas»"),
          unidad: z.string().describe("«reps», «s», «m», «kg»… hasta 12 letras"),
        }),
      )
      .max(20)
      .optional()
      .describe("Pruebas físicas que pasa a tener pautadas"),
    quitar_pruebas: z
      .array(z.string())
      .max(20)
      .optional()
      .describe("Nombres de pruebas que deja de tener. Los resultados apuntados se conservan"),
    graficas: z
      .array(z.enum(["peso", "pasos", "sueno", "cintura", "fuerza", "pruebas"]))
      .max(6)
      .optional()
      .describe("La lista COMPLETA y en orden de lo que ve en Progreso"),
  }),
  async hacer(contexto, { cliente_id, ...cambios }) {
    if (Object.values(cambios).every((valor) => valor === undefined))
      throw new ErrorDeHerramienta("Di qué hay que cambiar del seguimiento.")
    const cliente = await leerCliente(contexto, cliente_id)
    const actual = await contexto.pedir<ConfiguracionSeguimiento>(
      "GET",
      ruta(cliente_id, "configuracion"),
    )
    const { objetivo_peso: objetivo } = cambios
    if (objetivo && (objetivo.minimo_kg === undefined) !== (objetivo.maximo_kg === undefined))
      throw new ErrorDeHerramienta("El rango de peso necesita las dos cifras, mínimo y máximo.")
    const quitar = (cambios.quitar_pruebas ?? []).map((nombre) => {
      const prueba = actual.pruebasPrescritas.find((p) => igualar(p.nombre) === igualar(nombre))
      if (!prueba)
        throw new ErrorDeHerramienta(
          `No tiene pautada «${nombre}». Tiene: ${actual.pruebasPrescritas.map((p) => p.nombre).join(", ") || "ninguna"}.`,
        )
      return prueba.id
    })
    const quedan = actual.pruebasPrescritas.filter(({ id }) => !quitar.includes(id))
    const nuevas = (cambios.anadir_pruebas ?? []).filter(({ nombre, unidad }) => {
      const ya = quedan.find((p) => igualar(p.nombre) === igualar(nombre))
      if (ya && igualar(ya.unidad) !== igualar(unidad))
        throw new ErrorDeHerramienta(
          `Ya tiene «${ya.nombre}» en ${ya.unidad}. Para medirla en ${unidad}, quita esa en la misma llamada.`,
        )
      return !ya
    })
    const guardada = await explicando(
      cliente,
      contexto.pedir<ConfiguracionSeguimiento>(
        "PUT",
        ruta(cliente_id, "configuracion"),
        validar(GuardarConfiguracionSeguimientoSchema, {
          revision: actual.revision,
          indicadores: cambios.graficas ?? actual.indicadores,
          registrosSolicitados:
            cambios.pedir_registros?.map(({ dato, cada }) => ({
              indicador: dato,
              frecuencia: cada === "dia" ? "diaria" : "semanal",
              diaSemana: cada === "dia" ? null : DIAS.indexOf(cada) + 1,
            })) ?? actual.registrosSolicitados,
          objetivoPeso:
            objetivo === undefined
              ? actual.objetivoPeso
              : objetivo && {
                  direccion: objetivo.direccion,
                  rangoKg:
                    objetivo.minimo_kg === undefined
                      ? null
                      : { minimo: objetivo.minimo_kg, maximo: objetivo.maximo_kg },
                },
          pruebasPrescritas: [...quedan, ...nuevas.map((p) => ({ id: randomUUID(), ...p }))],
        }),
      ),
    )
    return {
      guardado: true,
      cliente: cliente.nombre,
      antes: leerConfiguracion(actual),
      ahora: leerConfiguracion(guardada),
    }
  },
})

const programarRevision = herramienta({
  nombre: "programar_revision",
  titulo: "Programar la próxima revisión",
  descripcion:
    "Fija cuándo toca la próxima revisión de un cliente (una fecha, o cada cuántas semanas) y qué se le medirá, o la quita. El cliente la ve en su app. No reserva una cita en la agenda: para eso está reservar_cita.",
  tipo: "escritura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    fecha: Fecha.optional().describe("Día de la revisión. Usa esto o cada_semanas"),
    cada_semanas: z.number().int().min(1).max(52).optional().describe("Intervalo en semanas"),
    bloques: z
      .array(z.enum(BLOQUES))
      .min(1)
      .optional()
      .describe("Qué se repetirá. Si se omite, lo que ya tuviera pautado o solo medidas"),
    quitar: z.boolean().default(false).describe("true: la deja sin programar"),
  }),
  async hacer(contexto, { cliente_id, fecha, cada_semanas, bloques, quitar }) {
    if ([fecha !== undefined, cada_semanas !== undefined, quitar].filter(Boolean).length !== 1)
      throw new ErrorDeHerramienta("Di una sola cosa: «fecha», «cada_semanas» o «quitar».")
    if (fecha !== undefined && fecha < contexto.hoy)
      throw new ErrorDeHerramienta(`Esa fecha ya ha pasado: hoy es ${contexto.hoy}.`)
    const cliente = await leerCliente(contexto, cliente_id)
    const actual = await contexto.pedir<ProximaRevision>(
      "GET",
      ruta(cliente_id, "proxima-revision"),
    )
    const elegidos: BloqueValoracion[] = bloques ?? actual.pauta?.bloques ?? ["medidas"]
    const guardada = await explicando(
      cliente,
      contexto.pedir<ProximaRevision>(
        "PUT",
        ruta(cliente_id, "proxima-revision"),
        validar(GuardarProximaRevisionSchema, {
          revision: actual.revision,
          pauta: quitar
            ? null
            : { fecha: fecha ?? null, intervaloSemanas: cada_semanas ?? null, bloques: elegidos },
        }),
      ),
    )
    return {
      guardada: true,
      cliente: cliente.nombre,
      antes: leerRevision(actual, contexto.hoy),
      ahora: leerRevision(guardada, contexto.hoy),
    }
  },
})

export const HERRAMIENTAS_DE_MEDIDAS: Herramienta[] = [
  verSeguimiento,
  registrarMedida,
  registrarPrueba,
  configurarSeguimiento,
  programarRevision,
]
