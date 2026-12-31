import { randomUUID } from "node:crypto"
import {
  GuardarBorradorDietaSchema,
  PublicarDietaSchema,
  type BorradorDieta,
  type Comida,
  type DietaDelHistorico,
  type DietaPublicada,
  type DocumentoDieta,
  type LecturaBorradorDieta,
  type LecturaDietaVigente,
  type ListadoComidasRegistradas,
  type ListadoDietas,
  type TipoDeDia,
} from "@alpha-omega/shared"
import { z } from "zod"

import { sumarDias } from "../../agenda/fechas.js"
import {
  ErrorDeHerramienta,
  ErrorDeLaApi,
  herramienta,
  validar,
  type ContextoIa,
  type Herramienta,
} from "../herramienta.js"
import {
  Fecha,
  IdCliente,
  SoloComprobar,
  consulta,
  diaDe,
  explicando,
  faltaConsentimiento,
  igualar,
  leerCliente,
  momentoDe,
  operacionDe,
  recortar,
  sinVacios,
  type Persona,
} from "./ayuda-seguimiento.js"
import { calcularAdherencia, dietasDelDia, type DietaVigente } from "./dieta-adherencia.js"
import {
  CalculoDeEntrada,
  CamposDieta,
  ComidaDeEntrada,
  IndicacionesDeEntrada,
  MacrosDeEntrada,
  SemanaDeEntrada,
  SuplementosDeEntrada,
  TipoDeDiaDeEntrada,
  aCalculo,
  aComida,
  aDocumento,
  aMacros,
  aSemana,
  aSuplementos,
  aTipoDeDia,
  buscarPorNombre,
  comprobarDocumento,
  idsDe,
  sinNombresRepetidos,
} from "./dieta-entrada.js"
import { avisosDe, cambiosEntre, dietaEntera, leerDocumento, leerGasto } from "./dieta-lectura.js"
import { contar } from "./texto-entreno.js"
import { siguientePaso } from "./textos-seguimiento.js"

const AMBOS = ["entrenador", "nutricionista"] as const

const Revision = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)

const ruta = (clienteId: string, resto: string): string =>
  `/nutricion/clientes/${clienteId}/${resto}`

type Situacion = {
  cliente: Persona
  borrador: BorradorDieta | null
  vigente: DietaPublicada | null
  deNutricionista: boolean
}

async function leerSituacion(contexto: ContextoIa, clienteId: string): Promise<Situacion> {
  const cliente = await leerCliente(contexto, clienteId)
  const [{ borrador }, { dieta, deNutricionista }] = await Promise.all([
    contexto.pedir<LecturaBorradorDieta>("GET", ruta(clienteId, "borrador")),
    contexto.pedir<LecturaDietaVigente>("GET", ruta(clienteId, "dieta")),
  ])
  return { cliente, borrador, vigente: dieta, deNutricionista }
}

const describirBorrador = ({ documento, actualizadoEn, revision }: BorradorDieta): string =>
  `«${documento.nombre}», cambiado por última vez el ${momentoDe(actualizadoEn)}, revisión ${revision}`

/**
 * Lo que aprueba la persona es este contenido y nada más. La revisión no basta: empieza en 1 en
 * cada borrador, así que un sí antiguo valdría para otro que nadie ha visto.
 */
const codigoDe = (accion: "publicar" | "descartar", { id, revision, documento }: BorradorDieta) =>
  operacionDe(accion, id, revision, JSON.stringify(documento)).slice(0, 8)

const CodigoDeAprobacion = z
  .string()
  .optional()
  .describe(
    "El que devuelve esta misma herramienta al comprobar. Obligatorio con solo_comprobar false. Solo vale para lo que la persona acaba de ver: si el borrador cambia o es otro, deja de servir",
  )

function comprobarCodigo(codigo: string | undefined, bueno: string, que: string): void {
  if (codigo !== bueno)
    throw new ErrorDeHerramienta(
      `No se ha ${que} nada. ${codigo === undefined ? "Falta el código de aprobación." : "Ese código no es del borrador que hay ahora: ha cambiado o es otro."} Llama otra vez con solo_comprobar true, enseña a la persona lo que sale y, si lo aprueba, repite con el código nuevo.`,
    )
}

const BORRADOR_CAMBIADO =
  "El borrador ha cambiado desde que lo leíste: léelo otra vez con ver_dieta y repite el cambio sobre lo que hay ahora."

async function guardar(
  contexto: ContextoIa,
  { cliente, borrador }: Situacion,
  documento: DocumentoDieta,
): Promise<Record<string, unknown>> {
  const guardado = await explicando(
    cliente,
    contexto.pedir<BorradorDieta>(
      "PUT",
      ruta(cliente.id, "borrador"),
      validar(GuardarBorradorDietaSchema, { revision: borrador?.revision ?? 0, documento }),
    ),
    BORRADOR_CAMBIADO,
  )
  return sinVacios({
    guardado: `Borrador «${guardado.documento.nombre}» de ${cliente.nombre}`,
    revision: guardado.revision,
    conviene_revisar: avisosDe(guardado.documento),
    siguiente_paso: `${cliente.nombre} todavía no ve nada de esto. Cuando esté lista, llama a publicar_dieta: primero enseña lo que leerá el cliente y da el código para publicarla.`,
  })
}

/** Sobre qué se trabaja al cambiar una parte: el borrador o, si no hay, la dieta publicada. */
function baseParaCambiar({ cliente, borrador, vigente }: Situacion): {
  documento: DocumentoDieta
  origen: string
} {
  if (borrador)
    return {
      documento: borrador.documento,
      origen: `el borrador que ya había: ${describirBorrador(borrador)}. La app no guarda quién lo dejó: si no es de esta conversación, puede ser de otra persona; díselo a quien te habla antes de seguir.`,
    }
  if (vigente) return { documento: vigente.documento, origen: "una copia de la dieta publicada" }
  throw new ErrorDeHerramienta(
    `${cliente.nombre} no tiene dieta ni borrador que cambiar. Créala entera con guardar_borrador_dieta.`,
  )
}

/** Si la IA dice sobre qué revisión trabaja, tiene que seguir siendo la que hay. */
function comprobarRevision({ borrador }: Situacion, revision: number | undefined): void {
  if (revision !== undefined && revision !== (borrador?.revision ?? 0))
    throw new ErrorDeHerramienta(
      borrador
        ? `${BORRADOR_CAMBIADO} Ahora va por la revisión ${borrador.revision}.`
        : "Ese borrador ya no existe: se publicó o se descartó. Omite «revision» para empezar otro.",
    )
}

/** Peso, altura y grasa del cálculo son datos de salud: sin consentimiento no salen hacia la IA. */
function sinDatosCorporales(documento: DocumentoDieta, falta: string | undefined): DocumentoDieta {
  if (!falta) return documento
  const copia = { ...documento }
  delete copia.calculo
  return copia
}

const verDieta = herramienta({
  nombre: "ver_dieta",
  titulo: "Ver la dieta de un cliente",
  descripcion:
    "Lee la dieta de un cliente: la publicada (lo que ve el cliente ahora) y el borrador que se esté preparando, con comidas, alimentos, objetivos, semana y suplementos, más la lista de dietas anteriores. Úsala siempre antes de cambiar o publicar una dieta. La forma en que la devuelve es la misma que admite guardar_borrador_dieta. Con «dieta_id» lee una dieta anterior entera.",
  tipo: "lectura",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    cual: z
      .enum(["las_dos", "publicada", "borrador"])
      .default("las_dos")
      .describe("Qué leer. Pide solo una si no necesitas comparar"),
    dieta_id: z
      .uuid()
      .optional()
      .describe("Id de una dieta anterior, de la lista «anteriores», para leerla entera"),
  }),
  async hacer(contexto, { cliente_id, cual, dieta_id }) {
    if (dieta_id !== undefined) {
      const cliente = await leerCliente(contexto, cliente_id)
      const falta = await faltaConsentimiento(contexto, cliente)
      const dieta = await contexto
        .pedir<DietaDelHistorico>("GET", ruta(cliente_id, `dietas/${dieta_id}`))
        .catch((error: unknown) => {
          if (!(error instanceof ErrorDeLaApi) || error.estado !== 404) throw error
          throw new ErrorDeHerramienta(
            `${cliente.nombre} no tiene ninguna dieta con ese id. Los que valen salen en «anteriores» al llamar a ver_dieta sin «dieta_id».`,
          )
        })
      return sinVacios({
        cliente: cliente.nombre,
        estado: dieta.estado,
        publicada: diaDe(dieta.publicadaEn),
        archivada: dieta.archivadaEn && diaDe(dieta.archivadaEn),
        publicada_por: dieta.publicadaPor.nombre,
        dieta: leerDocumento(sinDatosCorporales(dieta.documento, falta)),
        aviso: falta,
      })
    }
    // Primero la situación: comprueba de quién es la ficha y explica por qué no se puede ver.
    const { cliente, borrador, vigente, deNutricionista } = await leerSituacion(
      contexto,
      cliente_id,
    )
    const falta = await faltaConsentimiento(contexto, cliente)
    const historico = await contexto.pedir<ListadoDietas>(
      "GET",
      ruta(cliente_id, "historico?limite=10"),
    )
    const anteriores = historico.dietas.filter((dieta) => dieta.estado === "archivada")
    const totalAnteriores = historico.total - (vigente ? 1 : 0)
    return sinVacios({
      cliente: cliente.nombre,
      publicada:
        cual === "borrador"
          ? undefined
          : vigente
            ? sinVacios({
                desde: diaDe(vigente.publicadaEn),
                publicada_por: deNutricionista ? "nutricionista" : "entrenador",
                dieta: leerDocumento(sinDatosCorporales(vigente.documento, falta)),
                gasto_estimado: falta ? undefined : leerGasto(vigente.documento),
              })
            : "No tiene ninguna dieta publicada: el cliente no ve nada en Nutrición.",
      borrador:
        cual === "publicada"
          ? borrador
            ? `Hay un borrador sin publicar: ${describirBorrador(borrador)}.`
            : undefined
          : borrador
            ? sinVacios({
                revision: borrador.revision,
                ultimo_cambio: momentoDe(borrador.actualizadoEn),
                frente_a_la_publicada:
                  vigente && cambiosEntre(vigente.documento, borrador.documento),
                dieta: leerDocumento(sinDatosCorporales(borrador.documento, falta)),
                gasto_estimado: falta ? undefined : leerGasto(borrador.documento),
                conviene_revisar: avisosDe(borrador.documento),
              })
            : "No hay ningún borrador a medias.",
      anteriores: anteriores.map((dieta) => ({
        dieta_id: dieta.id,
        nombre: dieta.nombre,
        periodo: `${diaDe(dieta.publicadaEn)} a ${dieta.archivadaEn ? diaDe(dieta.archivadaEn) : "?"}`,
      })),
      aviso_anteriores: recortar(anteriores, anteriores.length, totalAnteriores).aviso,
      aviso: falta,
    })
  },
})

const guardarBorradorDieta = herramienta({
  nombre: "guardar_borrador_dieta",
  titulo: "Escribir la dieta de un cliente en borrador",
  descripcion:
    "Escribe la dieta completa de un cliente como borrador: tipos de día con objetivo y comidas, qué tipo toca cada día de la semana, suplementos e indicaciones. El cliente NO la ve hasta que se use publicar_dieta. Sirve para crear una dieta nueva o rehacerla entera; para retocar una parte usa cambiar_comida_dieta o cambiar_pauta_dieta, que no obligan a repetirlo todo. Si ya hay un borrador, léelo antes con ver_dieta y envía su «revision»: se sustituye entero. También vale una dieta solo con objetivos de kcal y macros, sin comidas. No inventes datos del cliente. La app no guarda alergias ni intolerancias, y a un nutricionista no le enseña qué días entrena el cliente: pregúntalo antes de escribir el menú o de repartir días de entreno y de descanso.",
  tipo: "escritura",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    ...CamposDieta,
    revision: Revision.optional().describe(
      "Solo si ya hay un borrador: la revisión que te dio ver_dieta. Confirma que quieres sustituir justo ese",
    ),
    // No es SoloComprobar: un borrador no le llega a nadie, así que por defecto se guarda.
    solo_comprobar: z
      .boolean()
      .default(false)
      .describe("true: no guarda nada, solo enseña cómo quedaría. Por defecto guarda el borrador"),
  }),
  async hacer(contexto, { cliente_id, revision, solo_comprobar, ...entrada }) {
    const situacion = await leerSituacion(contexto, cliente_id)
    const { cliente, borrador, vigente } = situacion
    const documento = aDocumento(
      entrada,
      idsDe(...(borrador?.documento.tiposDeDia ?? []), ...(vigente?.documento.tiposDeDia ?? [])),
    )
    const queHay =
      borrador && `Ya hay un borrador de ${cliente.nombre}: ${describirBorrador(borrador)}.`
    if (solo_comprobar)
      return sinVacios({
        guardado: false,
        cliente: cliente.nombre,
        asi_quedaria: leerDocumento(documento),
        gasto_estimado: leerGasto(documento),
        frente_a_la_publicada: vigente && cambiosEntre(vigente.documento, documento),
        conviene_revisar: avisosDe(documento),
        sustituiria: queHay,
        siguiente_paso: "No se ha guardado nada. Para guardarla, repite sin solo_comprobar.",
      })
    if (borrador && revision === undefined)
      throw new ErrorDeHerramienta(
        `No se ha guardado nada. ${queHay} Puede ser trabajo de otra persona: míralo con ver_dieta y, si hay que sustituirlo entero, repite con revision ${borrador.revision}.`,
      )
    comprobarRevision(situacion, revision)
    return guardar(contexto, situacion, documento)
  },
})

function ponerPorHora(comidas: Comida[], nueva: Comida): Comida[] {
  const { hora } = nueva
  const detras = hora === null ? -1 : comidas.findIndex((c) => c.hora !== null && c.hora > hora)
  return detras === -1
    ? [...comidas, nueva]
    : [...comidas.slice(0, detras), nueva, ...comidas.slice(detras)]
}

const tieneComida = (tipo: TipoDeDia, cual: string): boolean =>
  tipo.comidas.some((comida) => comida.id === cual || igualar(comida.nombre) === igualar(cual))

const cambiarComidaDieta = herramienta({
  nombre: "cambiar_comida_dieta",
  titulo: "Cambiar una comida de la dieta",
  descripcion:
    "Sustituye, añade o quita UNA comida de la dieta de un cliente (el desayuno, la merienda…) sin tocar el resto. Trabaja sobre el borrador; si no hay, lo crea copiando la dieta publicada. El cliente no ve el cambio hasta publicar_dieta. Lee antes la dieta con ver_dieta: al sustituir hay que enviar la comida entera, también las opciones que se conservan.",
  tipo: "escritura",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    accion: z.enum(["sustituir", "anadir", "quitar"]),
    tipos_de_dia: z
      .array(z.string())
      .min(1)
      .max(7)
      .optional()
      .describe(
        "Nombres de los tipos de día en los que se cambia: [«Día de entreno»]. Omitido: en todos los que tengan esa comida o, al añadir, en todos",
      ),
    comida: z
      .string()
      .optional()
      .describe("Nombre o id de la comida que se sustituye o se quita: «Cena»"),
    nueva: ComidaDeEntrada.optional().describe(
      "La comida completa, al sustituir o añadir. Si al sustituir omites la hora o la indicación, se quedan las que había",
    ),
    revision: Revision.optional().describe(
      "La del borrador que leíste, para no pisar un cambio que otra persona haya hecho después",
    ),
  }),
  async hacer(contexto, { cliente_id, accion, tipos_de_dia, comida, nueva, revision }) {
    if (accion !== "quitar" && !nueva)
      throw new ErrorDeHerramienta("Falta «nueva»: la comida completa que se pone.")
    if (accion !== "anadir" && !comida)
      throw new ErrorDeHerramienta("Falta «comida»: el nombre de la que se cambia o se quita.")
    const situacion = await leerSituacion(contexto, cliente_id)
    comprobarRevision(situacion, revision)
    const { documento, origen } = baseParaCambiar(situacion)
    const { tiposDeDia } = documento
    const elegidos = tipos_de_dia
      ? tipos_de_dia.map((cual) => buscarPorNombre(tiposDeDia, cual, "tipos de día"))
      : tiposDeDia.filter((tipo) =>
          accion === "anadir" ? tipo.comidas.length > 0 : tieneComida(tipo, comida!),
        )
    if (elegidos.length === 0)
      throw new ErrorDeHerramienta(
        accion === "anadir"
          ? "Esta dieta solo tiene objetivos, sin menú. Di en «tipos_de_dia» dónde añadir la comida."
          : `Ningún tipo de día tiene una comida que se llame «${comida}». Hay: ${tiposDeDia.map((t) => `${t.nombre} (${t.comidas.map((c) => c.nombre).join(", ") || "sin comidas"})`).join("; ")}.`,
      )

    const cambiar = (tipo: TipoDeDia): Comida[] => {
      if (accion === "anadir") {
        if (tieneComida(tipo, nueva!.nombre))
          throw new ErrorDeHerramienta(
            `«${tipo.nombre}» ya tiene una comida que se llama «${nueva!.nombre}». Para cambiarla usa accion «sustituir».`,
          )
        return ponerPorHora(tipo.comidas, aComida(nueva!, tipo.nombre, idsDe()))
      }
      const vieja = buscarPorNombre(tipo.comidas, comida!, `comidas de «${tipo.nombre}»`)
      if (accion === "quitar") return tipo.comidas.filter((c) => c !== vieja)
      const puesta = aComida(nueva!, tipo.nombre, idsDe())
      return tipo.comidas.map((c) =>
        c === vieja
          ? {
              ...puesta,
              // El mismo id: lo que el cliente ya haya marcado hoy sigue siendo de esta comida.
              id: vieja.id,
              hora: nueva!.hora === undefined ? vieja.hora : puesta.hora,
              indicacion: nueva!.indicacion === undefined ? vieja.indicacion : puesta.indicacion,
            }
          : c,
      )
    }
    const cambiado = comprobarDocumento({
      ...documento,
      tiposDeDia: tiposDeDia.map((tipo) =>
        elegidos.includes(tipo) ? { ...tipo, comidas: cambiar(tipo) } : tipo,
      ),
    })
    return {
      cambios: cambiosEntre(documento, cambiado),
      sobre: origen,
      ...(await guardar(contexto, situacion, cambiado)),
    }
  },
})

const cambiarPautaDieta = herramienta({
  nombre: "cambiar_pauta_dieta",
  titulo: "Cambiar objetivos, semana o suplementos de la dieta",
  descripcion:
    "Cambia partes de la dieta de un cliente que no son una comida suelta: calorías y macros, qué tipo de día toca cada día, título, nota, indicaciones, suplementos, o añadir, renombrar, rehacer y quitar un tipo de día entero. Solo cambia lo que envíes. Trabaja sobre el borrador; si no hay, lo crea copiando la dieta publicada. El cliente no ve el cambio hasta publicar_dieta. Lee antes la dieta con ver_dieta.",
  tipo: "escritura",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    nombre: z.string().optional().describe("Nuevo título de la dieta"),
    renombrar_tipos_de_dia: z
      .array(
        z.strictObject({
          tipo_de_dia: z.string().describe("Nombre actual"),
          nombre: z.string().describe("Nombre nuevo"),
        }),
      )
      .max(7)
      .optional()
      .describe("Se hace lo primero: en el resto de la llamada usa ya los nombres nuevos"),
    objetivos: z
      .array(
        z.strictObject({
          tipo_de_dia: z
            .string()
            .optional()
            .describe("Nombre del tipo de día. Omitido: todos los tipos"),
          objetivo: MacrosDeEntrada.describe("Solo las cifras que cambian; null borra una"),
          margen_kcal: z.number().int().min(0).max(1000).optional(),
        }),
      )
      .max(7)
      .optional()
      .describe("Cambios de kcal y macros"),
    poner_tipos_de_dia: z
      .array(TipoDeDiaDeEntrada)
      .max(7)
      .optional()
      .describe(
        "Tipos de día completos. Si ya hay uno con ese nombre se sustituye; si no, se añade",
      ),
    quitar_tipos_de_dia: z
      .array(z.string())
      .max(7)
      .optional()
      .describe("Nombres. Los días que lo usaban deben recibir otro en «semana»"),
    semana: SemanaDeEntrada.optional().describe(
      "Solo los días que cambian: { sabado: «Día libre» }",
    ),
    suplementos: SuplementosDeEntrada.optional().describe(
      "La lista COMPLETA que queda, como «Creatina monohidrato · 3 g al día». [] los quita todos",
    ),
    indicaciones: IndicacionesDeEntrada.optional().describe(
      "La lista COMPLETA que queda. [] las quita todas",
    ),
    nota: z
      .string()
      .nullable()
      .optional()
      .describe("Mensaje que el cliente lee arriba de Nutrición; null lo quita"),
    registrar_comidas: z
      .boolean()
      .optional()
      .describe("Si el cliente puede marcar sus comidas como hechas"),
    calculo: CalculoDeEntrada.optional(),
    revision: Revision.optional().describe(
      "La del borrador que leíste, para no pisar un cambio que otra persona haya hecho después",
    ),
  }),
  async hacer(contexto, { cliente_id, revision, ...cambios }) {
    if (Object.values(cambios).every((valor) => valor === undefined))
      throw new ErrorDeHerramienta("Di qué hay que cambiar de la dieta.")
    const situacion = await leerSituacion(contexto, cliente_id)
    comprobarRevision(situacion, revision)
    const { documento, origen } = baseParaCambiar(situacion)

    const nombres = new Map(
      (cambios.renombrar_tipos_de_dia ?? []).map(({ tipo_de_dia, nombre }) => [
        buscarPorNombre(documento.tiposDeDia, tipo_de_dia, "tipos de día"),
        nombre,
      ]),
    )
    let tipos = documento.tiposDeDia.map((tipo) => ({
      ...tipo,
      nombre: nombres.get(tipo) ?? tipo.nombre,
    }))
    if (nombres.size > 0) sinNombresRepetidos(tipos)
    sinNombresRepetidos(cambios.poner_tipos_de_dia ?? [])
    for (const entrada of cambios.poner_tipos_de_dia ?? []) {
      const previo = tipos.find(({ nombre }) => igualar(nombre) === igualar(entrada.nombre))
      const puesto = aTipoDeDia({ ...entrada, id: previo?.id }, previo ? idsDe(previo) : idsDe())
      tipos = previo ? tipos.map((tipo) => (tipo === previo ? puesto : tipo)) : [...tipos, puesto]
    }
    for (const { tipo_de_dia, objetivo, margen_kcal } of cambios.objetivos ?? []) {
      const destino =
        tipo_de_dia === undefined ? null : buscarPorNombre(tipos, tipo_de_dia, "tipos de día")
      tipos = tipos.map((tipo) =>
        destino === null || tipo === destino
          ? {
              ...tipo,
              objetivo: aMacros(objetivo, tipo.objetivo),
              ...(margen_kcal !== undefined && { margenKcal: margen_kcal }),
            }
          : tipo,
      )
    }
    const quitados = (cambios.quitar_tipos_de_dia ?? []).map((cual) =>
      buscarPorNombre(tipos, cual, "tipos de día"),
    )
    tipos = tipos.filter((tipo) => !quitados.includes(tipo))
    if (tipos.length === 0)
      throw new ErrorDeHerramienta("La dieta se quedaría sin ningún tipo de día.")

    const cambiado = comprobarDocumento({
      ...documento,
      nombre: cambios.nombre ?? documento.nombre,
      tiposDeDia: tipos,
      semana: aSemana(cambios.semana, tipos, documento.semana),
      indicaciones: cambios.indicaciones ?? documento.indicaciones,
      ...(cambios.suplementos && { suplementos: aSuplementos(cambios.suplementos) }),
      ...(cambios.nota !== undefined && { nota: cambios.nota }),
      ...(cambios.registrar_comidas !== undefined && {
        registroComidas: cambios.registrar_comidas,
      }),
      ...(cambios.calculo && { calculo: aCalculo(cambios.calculo) }),
    })
    return {
      cambios: cambiosEntre(documento, cambiado),
      sobre: origen,
      ...(await guardar(contexto, situacion, cambiado)),
    }
  },
})

const publicarDieta = herramienta({
  nombre: "publicar_dieta",
  titulo: "Publicar la dieta para el cliente",
  descripcion:
    "Publica el borrador: el cliente pasa a ver esa dieta en su app al momento y recibe un aviso; la anterior queda archivada. No se puede despublicar, solo publicar otra. La primera llamada solo comprueba: devuelve lo que leerá el cliente, lo que conviene revisar y un código. Enséñaselo a la persona y, cuando lo apruebe, repite con solo_comprobar false y ese código.",
  tipo: "delicada",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    codigo: CodigoDeAprobacion,
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { cliente_id, codigo, solo_comprobar }) {
    const { cliente, borrador, vigente } = await leerSituacion(contexto, cliente_id)
    if (!borrador)
      throw new ErrorDeHerramienta(
        `${cliente.nombre} no tiene ningún borrador que publicar.` +
          (vigente
            ? ` La dieta que ve ahora es «${vigente.documento.nombre}», publicada el ${momentoDe(vigente.publicadaEn)}.`
            : " Escríbelo antes con guardar_borrador_dieta."),
      )
    const { documento, revision } = borrador
    const aprobacion = codigoDe("publicar", borrador)
    if (solo_comprobar) {
      // El peso y la edad del cálculo son datos de salud: la API no los publica sin permiso.
      const impedimento = documento.calculo && (await faltaConsentimiento(contexto, cliente))
      return sinVacios({
        publicada: false,
        cliente: cliente.nombre,
        borrador: describirBorrador(borrador),
        ...(vigente
          ? {
              sustituiria_a: vigente.documento.nombre,
              cambios_para_el_cliente: cambiosEntre(vigente.documento, documento),
            }
          : { es_su_primera_dieta: dietaEntera(documento) }),
        conviene_revisar: avisosDe(documento),
        impedimento,
        codigo: impedimento ? null : aprobacion,
        siguiente_paso: impedimento
          ? siguientePaso(impedimento)
          : `No se ha publicado nada. Enséñale a la persona todo lo anterior y, si lo aprueba, repite con solo_comprobar false y codigo ${aprobacion}.`,
      })
    }
    comprobarCodigo(codigo, aprobacion, "publicado")
    const publicada = await explicando(
      cliente,
      contexto.pedir<DietaPublicada>(
        "POST",
        ruta(cliente_id, "borrador/publicar"),
        validar(PublicarDietaSchema, { operacionId: randomUUID(), revision }),
      ),
      BORRADOR_CAMBIADO,
    )
    return sinVacios({
      publicada: true,
      cliente: cliente.nombre,
      dieta: publicada.documento.nombre,
      cuando: momentoDe(publicada.publicadaEn),
      aviso:
        cliente.estado === "pendiente"
          ? "Aún no ha activado su cuenta: la verá cuando entre por primera vez."
          : "Ya la ve en su app y ha recibido un aviso.",
    })
  },
})

const descartarBorradorDieta = herramienta({
  nombre: "descartar_borrador_dieta",
  titulo: "Descartar el borrador de la dieta",
  descripcion:
    "Tira el borrador de la dieta de un cliente. La dieta publicada no se toca. No se puede deshacer en la app, por eso devuelve lo que contenía: si fue un error, se vuelve a escribir con guardar_borrador_dieta. Para corregir un borrador no hace falta descartarlo. La primera llamada solo comprueba y da un código; cuando la persona lo apruebe, repite con solo_comprobar false y ese código.",
  tipo: "delicada",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    codigo: CodigoDeAprobacion,
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { cliente_id, codigo, solo_comprobar }) {
    const { cliente, borrador, vigente } = await leerSituacion(contexto, cliente_id)
    if (!borrador)
      throw new ErrorDeHerramienta(`${cliente.nombre} no tiene ningún borrador que descartar.`)
    const aprobacion = codigoDe("descartar", borrador)
    if (!solo_comprobar) {
      comprobarCodigo(codigo, aprobacion, "descartado")
      await explicando(
        cliente,
        contexto.pedir("POST", ruta(cliente_id, "borrador/descartar"), {
          revision: borrador.revision,
        }),
        BORRADOR_CAMBIADO,
      )
    }
    return {
      descartado: !solo_comprobar,
      cliente: cliente.nombre,
      borrador: describirBorrador(borrador),
      se_queda_con: vigente
        ? `la dieta publicada «${vigente.documento.nombre}»`
        : "ninguna dieta: no hay otra publicada",
      contenido: leerDocumento(borrador.documento),
      ...(solo_comprobar && {
        codigo: aprobacion,
        siguiente_paso: `No se ha descartado nada. Confirma con la persona que quiere tirarlo y repite con solo_comprobar false y codigo ${aprobacion}.`,
      }),
    }
  },
})

const MAX_DIAS_ADHERENCIA = 90
const DIAS_CON_DETALLE = 14

const verAdherenciaDieta = herramienta({
  nombre: "ver_adherencia_dieta",
  titulo: "Ver cómo sigue la dieta",
  descripcion:
    "Dice cuántas comidas ha marcado como hechas el cliente frente a las que tocaban, día a día y por comida, y qué opción eligió. Úsala para preparar una revisión o decidir qué ajustar. Cuenta lo que el cliente marca en la app, desde el primer día del periodo en que marcó algo: una comida sin marcar puede haberse hecho igual, así que no lo des por incumplido.",
  tipo: "lectura",
  roles: AMBOS,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    desde: Fecha.optional().describe("Primer día. Si se omite, los últimos 14 días"),
    hasta: Fecha.optional().describe("Último día. Si se omite, hoy"),
  }),
  async hacer(contexto, entrada) {
    const { cliente_id } = entrada
    const { hoy } = contexto
    const hasta = entrada.hasta === undefined || entrada.hasta > hoy ? hoy : entrada.hasta
    const desde = entrada.desde ?? sumarDias(hasta, -13)
    const dias = (Date.parse(hasta) - Date.parse(desde)) / 86_400_000 + 1
    if (dias < 1 || dias > MAX_DIAS_ADHERENCIA)
      throw new ErrorDeHerramienta(
        `Elige un periodo que no empiece en el futuro ni pase de ${MAX_DIAS_ADHERENCIA} días.`,
      )
    const fechas = Array.from({ length: dias }, (_, i) => sumarDias(desde, i))
    const cliente = await leerCliente(contexto, cliente_id)
    const falta = await faltaConsentimiento(contexto, cliente)
    if (falta) return { cliente: cliente.nombre, resultado: `No se enseña: ${falta}` }
    const [{ comidas }, historico] = await Promise.all([
      contexto.pedir<ListadoComidasRegistradas>(
        "GET",
        ruta(
          cliente_id,
          `comidas${consulta({ desde: sumarDias(desde, -MAX_DIAS_ADHERENCIA), hasta })}`,
        ),
      ),
      contexto.pedir<ListadoDietas>("GET", ruta(cliente_id, "historico?limite=50")),
    ])
    const enVigor = historico.dietas.filter((dieta) =>
      fechas.some((fecha) => dietasDelDia([dieta], fecha).length > 0),
    )
    if (enVigor.length === 0)
      return {
        cliente: cliente.nombre,
        periodo: `${desde} a ${hasta}`,
        resultado: "No tenía ninguna dieta publicada en ese periodo.",
      }
    const dietas = await Promise.all(
      enVigor.map(async ({ id }): Promise<DietaVigente> => {
        const { documento, publicadaEn, archivadaEn } = await contexto.pedir<DietaDelHistorico>(
          "GET",
          ruta(cliente_id, `dietas/${id}`),
        )
        return { id, documento, publicadaEn, archivadaEn }
      }),
    )
    const {
      desde: primero,
      sinContar,
      total,
      hoy: deHoy,
      dias: cerrados,
      porComida,
    } = calcularAdherencia(dietas, comidas, fechas, hoy)
    const antes = comidas.some(({ fecha }) => fecha < desde)
      ? "Antes de este periodo ya marcaba comidas."
      : `No hay ninguna marca en los ${MAX_DIAS_ADHERENCIA} días anteriores al periodo.`
    const ocultos = cerrados.slice(0, -DIAS_CON_DETALLE)
    return sinVacios({
      cliente: cliente.nombre,
      periodo: `${desde} a ${hasta}`,
      dietas: dietas.map((dieta) => dieta.documento.nombre),
      se_cuenta: primero
        ? `Desde el ${primero}, el primer día del periodo con algo marcado.${sinContar ? ` No se ${sinContar === 1 ? "cuenta" : "cuentan"} ${contar(sinContar, "día")} de antes con menú y sin ninguna marca.` : ""} ${antes}`
        : sinContar
          ? antes
          : null,
      resultado:
        total.previstas === 0
          ? sinContar && !primero
            ? `No marcó ninguna comida en el periodo, con ${contar(sinContar, "día")} de menú: no se sabe si siguió la dieta.`
            : dietas.every((dieta) => dieta.documento.registroComidas === false)
              ? "No hay datos: su dieta no le pide marcar las comidas (registrar_comidas: false)."
              : "Sin días cerrados que contar: la dieta solo tiene objetivos, se acaba de publicar o ha empezado a marcar hoy."
          : `${total.marcadas} de ${total.previstas} comidas marcadas (${Math.round((total.marcadas / total.previstas) * 100)} %); ${total.dias_completos} de ${total.dias_con_menu} días completos. Hoy no cuenta.`,
      por_comida: porComida.map((c) => `${c.comida}: ${c.marcadas} de ${c.previstas}`),
      hoy_hasta_ahora: deHoy,
      dias: cerrados.slice(-DIAS_CON_DETALLE).reverse(),
      aviso_dias: ocultos.length
        ? `${contar(ocultos.length, "día")} más sin enseñar: para verlos, pide desde ${ocultos[0]!.fecha} hasta ${ocultos.at(-1)!.fecha}.`
        : null,
    })
  },
})

export const HERRAMIENTAS_DE_DIETAS: Herramienta[] = [
  verDieta,
  guardarBorradorDieta,
  cambiarComidaDieta,
  cambiarPautaDieta,
  publicarDieta,
  descartarBorradorDieta,
  verAdherenciaDieta,
]
