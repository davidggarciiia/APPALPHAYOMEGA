import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { existsSync } from "node:fs"
import type {
  AsignarFigura,
  BuscarEjercicios,
  CrearEjercicio,
  EditarEjercicio,
  Ejercicio,
  ErrorDeApi,
  Figura,
  IndiceEjercicios,
  ListadoEjercicios,
  ListadoMedios,
  Rol,
} from "@alpha-omega/shared"
import type { Prisma } from "@prisma/client"
import { z } from "zod"
import { ConsejoSchema } from "@alpha-omega/shared"

import { PrismaService } from "../prisma/prisma.service.js"

import {
  carpetaDeMedios,
  mediosDisponibles,
  rutaDelPoster,
  rutaDelVideo,
} from "./almacen-medios.js"
import { ejerciciosFrecuentes } from "./ejercicios-frecuentes.js"
import { medioDelIndice } from "./medios.js"
import { tutorialDe } from "./tutoriales.js"

/**
 * La forma en que se compara un nombre con otro.
 *
 * "Press  de Banca" y "press de banca" son el mismo ejercicio. Sin esto acaban
 * los dos en el selector de rutinas y las series de un cliente se reparten entre
 * ambos. Los acentos distinguen las fichas al crearlas o editarlas. Solo
 * el buscador ignora las tildes al consultar el catálogo.
 */
export function normalizarNombre(nombre: string): string {
  return nombre.trim().replace(/\s+/g, " ").toLocaleLowerCase("es")
}

/**
 * Los secundarios se piden siempre, y siempre en el mismo orden, para que dos
 * lecturas de la misma ficha sean iguales.
 */
const CON_SECUNDARIOS = {
  gruposSecundarios: { select: { grupo: true }, orderBy: { grupo: "asc" } },
  contenidos: { where: { tipo: "figura" } },
} satisfies Prisma.EjercicioInclude

type Fila = Prisma.EjercicioGetPayload<{ include: typeof CON_SECUNDARIOS }>

/**
 * De la fila a lo que viaja.
 *
 * Campo a campo y no con un spread: `nombreNormalizado` y las fechas son asunto
 * del servidor, y el contrato es estricto precisamente para que no se escapen.
 * La figura que el entrenador asocia y el tutorial propio son independientes.
 */
async function aEjercicio(fila: Fila): Promise<Ejercicio> {
  return {
    id: fila.id,
    nombre: fila.nombre,
    grupoPrincipal: fila.grupoPrincipal,
    gruposSecundarios: fila.gruposSecundarios.map((secundario) => secundario.grupo),
    instrucciones: fila.instrucciones,
    pasos: PasosGuardados.parse(fila.pasos),
    evita: fila.evita,
    consejos: ConsejosGuardados.parse(fila.consejos),
    estado: fila.estado,
    figura: aFigura(fila.contenidos[0]),
    video: (await tutorialDe(fila.nombre))?.descriptor ?? null,
  }
}

// Lo guardado ya pasó el contrato; si una fila antigua trae otra cosa, se lee vacía.
const PasosGuardados = z.array(z.string()).catch([])
const ConsejosGuardados = z.array(ConsejoSchema).catch([])

/** La figura asociada, si su medio sigue en el índice. La clave no sale del servidor. */
function aFigura(contenido: Fila["contenidos"][number] | undefined): Figura | null {
  const medio = contenido === undefined ? undefined : medioDelIndice(contenido.claveDeObjeto)
  if (contenido === undefined || medio === undefined) return null
  return {
    medioId: medio.id,
    version: medio.version,
    origen: contenido.origen,
    licencia: contenido.licencia ?? medio.licencia,
    sinConexion: medio.sinConexion,
  }
}

/** La técnica tal como llega del contrato, con sus valores vacíos si faltan. */
function tecnica(
  datos: CrearEjercicio,
): Pick<Prisma.EjercicioCreateInput, "pasos" | "evita" | "consejos"> {
  return { pasos: datos.pasos ?? [], evita: datos.evita ?? null, consejos: datos.consejos ?? [] }
}

/** El codigo de un error conocido de Prisma, o nada si es otra cosa. */
function codigoDePrisma(error: unknown): string | undefined {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : undefined
}

const NOMBRE_REPETIDO = "P2002"
const FILA_INEXISTENTE = "P2025"

/**
 * El catalogo unico de ejercicios.
 *
 * No hay ningun metodo que borre: un ejercicio se retira, y el historico de
 * entrenos sigue apuntando a su fila. El rol da acceso al catálogo. La lista
 * de frecuentes usa además la identidad del entrenador que hace la consulta.
 */
@Injectable()
export class CatalogoEjerciciosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Busca en el catalogo. Devuelve el total ademas de la pagina, para que la
   * app pueda decir "mostrando 30 de 140" en lugar de cortar en silencio.
   */
  async buscar(rol: Rol, filtros: BuscarEjercicios): Promise<ListadoEjercicios> {
    const { filas, total } = await this.pagina(rol, filtros, (args) =>
      this.prisma.ejercicio.findMany({ ...args, include: CON_SECUNDARIOS }),
    )
    return { ejercicios: await Promise.all(filas.map(aEjercicio)), total }
  }

  /** No se leen instrucciones, archivos ni contenido multimedia al desplazarse. */
  async indice(rol: Rol, filtros: BuscarEjercicios): Promise<IndiceEjercicios> {
    const { filas, total } = await this.pagina(rol, filtros, (args) =>
      this.prisma.ejercicio.findMany({
        ...args,
        select: {
          id: true,
          nombre: true,
          grupoPrincipal: true,
          estado: true,
          gruposSecundarios: CON_SECUNDARIOS.gruposSecundarios,
        },
      }),
    )
    const ejercicios = filas.map(({ gruposSecundarios, ...fila }) => ({
      ...fila,
      gruposSecundarios: gruposSecundarios.map((secundario) => secundario.grupo),
    }))
    return { ejercicios, total }
  }

  frecuentes(entrenadorId: string): Promise<IndiceEjercicios> {
    return ejerciciosFrecuentes(this.prisma, entrenadorId)
  }

  /** Una rutina guardada puede contener retirados. O se resuelve el lote entero o se avisa. */
  async fichas(ids: string[]): Promise<ListadoEjercicios> {
    const filas = await this.prisma.ejercicio.findMany({
      where: { id: { in: ids } },
      include: CON_SECUNDARIOS,
    })
    const porId = new Map(filas.map((fila) => [fila.id, fila]))
    const ordenadas = ids.map((id) => {
      const fila = porId.get(id)
      if (!fila) throw new NotFoundException("Falta un ejercicio de la rutina")
      return fila
    })
    return { ejercicios: await Promise.all(ordenadas.map(aEjercicio)), total: filas.length }
  }

  private async pagina<T extends { id: string }>(
    rol: Rol,
    filtros: BuscarEjercicios,
    leer: (
      args: Pick<Prisma.EjercicioFindManyArgs, "where" | "orderBy" | "skip" | "take">,
    ) => Promise<T[]>,
  ): Promise<{ filas: T[]; total: number }> {
    if (rol === "cliente" && filtros.estado !== "publicado") {
      // Ver los retirados es del entrenador. Se deniega en voz alta en lugar de
      // devolver los publicados: una lista que ignora el filtro parece correcta.
      throw new ForbiddenException("Tu perfil solo puede ver ejercicios publicados")
    }

    const donde: Prisma.EjercicioWhereInput = {
      ...(filtros.estado !== "todos" && { estado: filtros.estado }),
      ...(filtros.grupoPrincipal && { grupoPrincipal: filtros.grupoPrincipal }),
      // El principal decide donde sale en el mapa muscular; los secundarios
      // solo amplian la busqueda (requisito 6), asi que el filtro mira los dos.
      ...(filtros.grupo !== undefined && {
        OR: [
          { grupoPrincipal: filtros.grupo },
          { gruposSecundarios: { some: { grupo: filtros.grupo } } },
        ],
      }),
    }

    if (filtros.buscar) {
      // Los nombres alternativos de la biblioteca se cargan solo al buscar texto.
      const { paginaPorNombre } = await import("./busqueda.js")
      const [pagina] = await this.prisma.$queryRaw<{ ids: string[]; total: number }[]>(
        paginaPorNombre(filtros, filtros.buscar),
      )
      if (!pagina?.ids.length) return { filas: [], total: pagina?.total ?? 0 }
      // Mantener los permisos en la lectura final, incluso si el entrenador retira
      // una ficha entre ambas consultas. El orden es el de la página, no el del IN.
      const filas = await leer({ where: { ...donde, id: { in: pagina.ids } } })
      const porId = new Map(filas.map((fila) => [fila.id, fila]))
      const ordenadas = pagina.ids.flatMap((id) => {
        const fila = porId.get(id)
        return fila ? [fila] : []
      })
      return { filas: ordenadas, total: pagina.total }
    }

    const [filas, total] = await Promise.all([
      leer({
        where: donde,
        // El id desempata para que paginar no repita ni se salte filas.
        orderBy: [{ nombreNormalizado: "asc" }, { id: "asc" }],
        skip: filtros.desplazamiento,
        take: filtros.limite,
      }),
      this.prisma.ejercicio.count({ where: donde }),
    ])

    return { filas, total }
  }

  /** La ficha por su id. Un retirado se sigue abriendo: su `estado` lo dice. */
  async leer(id: string): Promise<Ejercicio> {
    const fila = await this.prisma.ejercicio.findUnique({
      where: { id },
      include: CON_SECUNDARIOS,
    })

    if (fila === null) {
      throw new NotFoundException("Este ejercicio no existe")
    }

    return aEjercicio(fila)
  }

  async crear(datos: CrearEjercicio): Promise<Ejercicio> {
    try {
      const fila = await this.prisma.ejercicio.create({
        data: {
          nombre: datos.nombre,
          nombreNormalizado: normalizarNombre(datos.nombre),
          grupoPrincipal: datos.grupoPrincipal,
          instrucciones: datos.instrucciones,
          ...tecnica(datos),
          gruposSecundarios: { create: datos.gruposSecundarios.map((grupo) => ({ grupo })) },
        },
        include: CON_SECUNDARIOS,
      })

      return aEjercicio(fila)
    } catch (error) {
      throw this.traducir(error)
    }
  }

  /**
   * Sustituye la ficha de texto entera. No toca el estado: editar un ejercicio
   * retirado no lo repone.
   */
  async editar(id: string, datos: EditarEjercicio): Promise<Ejercicio> {
    try {
      const fila = await this.prisma.ejercicio.update({
        where: { id },
        data: {
          nombre: datos.nombre,
          nombreNormalizado: normalizarNombre(datos.nombre),
          grupoPrincipal: datos.grupoPrincipal,
          instrucciones: datos.instrucciones,
          ...tecnica(datos),
          // Una sola escritura anidada: o cambian ficha y secundarios, o nada.
          gruposSecundarios: {
            deleteMany: {},
            create: datos.gruposSecundarios.map((grupo) => ({ grupo })),
          },
        },
        include: CON_SECUNDARIOS,
      })

      return aEjercicio(fila)
    } catch (error) {
      throw this.traducir(error)
    }
  }

  /**
   * Saca el ejercicio del presente sin tocar el pasado: deja de salir en la
   * busqueda y en el selector, y los entrenos que lo citan lo siguen abriendo.
   */
  async retirar(id: string): Promise<Ejercicio> {
    return this.cambiarEstado(id, "publicado", { estado: "retirado", retiradoEn: new Date() })
  }

  /** Retirar por error no puede exigir entrar en la base de datos a mano. */
  async reponer(id: string): Promise<Ejercicio> {
    return this.cambiarEstado(id, "retirado", { estado: "publicado", retiradoEn: null })
  }

  async archivoDeVideo(id: string, parte: "video" | "poster", version?: string): Promise<string> {
    const ejercicio = await this.prisma.ejercicio.findUnique({
      where: { id },
      select: { nombre: true },
    })
    const tutorial = ejercicio && (await tutorialDe(ejercicio.nombre, version))
    if (!tutorial) throw new NotFoundException("Este vídeo ya no está disponible")
    return tutorial[parte]
  }

  /** Las figuras del índice que este servidor tiene importadas. */
  medios(): ListadoMedios {
    const medios = mediosDisponibles().map((medio) => ({
      id: medio.id,
      nombre: medio.nombre,
      fuente: medio.fuente,
      licencia: medio.licencia,
      sinConexion: medio.sinConexion,
    }))
    return { medios, total: medios.length }
  }

  /**
   * Asocia una figura del índice, o la quita con `null`. Solo se aceptan medios
   * importados en este servidor: nunca una URL ni un archivo arbitrario.
   */
  async asignarFigura(id: string, datos: AsignarFigura): Promise<Ejercicio> {
    await this.leer(id)
    if (datos.medioId === null) {
      await this.prisma.contenidoDeEjercicio.deleteMany({
        where: { ejercicioId: id, tipo: "figura" },
      })
      return this.leer(id)
    }
    const medio = mediosDisponibles().find((disponible) => disponible.id === datos.medioId)
    if (medio === undefined) {
      throw new ConflictException({
        statusCode: 409,
        codigo: "operacion_incompatible",
        message: "Esa figura no está disponible en este servidor",
      } satisfies ErrorDeApi)
    }
    const contenido = {
      claveDeObjeto: medio.id,
      origen: "licenciado" as const,
      licencia: medio.licencia,
      subidoEn: new Date(),
    }
    await this.prisma.contenidoDeEjercicio.upsert({
      where: { ejercicioId_tipo: { ejercicioId: id, tipo: "figura" } },
      create: { ejercicioId: id, tipo: "figura", ...contenido },
      update: contenido,
    })
    return this.leer(id)
  }

  /**
   * El archivo de la figura de un ejercicio, publicado o retirado (el histórico
   * la sigue enseñando). 404 si no tiene figura o el archivo no está.
   */
  async archivoDeFigura(id: string, parte: "video" | "poster"): Promise<string> {
    const figura = (await this.leer(id)).figura
    const carpeta = carpetaDeMedios()
    const medio = figura === null ? undefined : medioDelIndice(figura.medioId)
    const ruta =
      carpeta === null || medio === undefined
        ? null
        : parte === "video"
          ? rutaDelVideo(carpeta, medio)
          : rutaDelPoster(carpeta, medio)
    if (ruta === null || !existsSync(ruta)) {
      throw new NotFoundException("Este ejercicio no tiene figura disponible")
    }
    return ruta
  }

  /**
   * Solo escribe si el ejercicio esta en el estado de partida. Repetir la
   * operacion no toca nada, asi que no mueve `retiradoEn`, y dos peticiones a
   * la vez acaban igual que una. Despues se lee la fila: si no existe, 404.
   */
  private async cambiarEstado(
    id: string,
    desde: Ejercicio["estado"],
    cambio: Pick<Prisma.EjercicioUpdateManyMutationInput, "estado" | "retiradoEn">,
  ): Promise<Ejercicio> {
    await this.prisma.ejercicio.updateMany({ where: { id, estado: desde }, data: cambio })

    return this.leer(id)
  }

  /**
   * El nombre unico lo impone la base, no una consulta previa: dos altas a la
   * vez pasarian las dos por un "¿existe ya?" y solo el indice las distingue.
   */
  private traducir(error: unknown): unknown {
    const codigo = codigoDePrisma(error)

    if (codigo === NOMBRE_REPETIDO) {
      // Con `codigo`, como fija el contrato de errores: el formulario pinta este
      // rechazo en el campo del nombre sin interpretar el texto.
      return new ConflictException({
        statusCode: 409,
        codigo: "nombre_duplicado",
        message: "Ya existe un ejercicio con ese nombre",
      } satisfies ErrorDeApi)
    }

    if (codigo === FILA_INEXISTENTE) {
      return new NotFoundException("Este ejercicio no existe")
    }

    return error
  }
}
