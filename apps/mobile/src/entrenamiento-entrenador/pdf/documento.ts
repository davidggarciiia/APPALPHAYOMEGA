import fontkit from "@pdf-lib/fontkit"
// Metro web resuelve el módulo ESM de tslib 1.x sin su exportación por defecto.
import { PDFDocument, type PDFImage } from "pdf-lib/cjs"
import type { Bloque, SesionEnRutina } from "@alpha-omega/shared"
import {
  fechaCorta,
  NOMBRES_DE_DIA,
  textoDeDeporte,
  textoDeFase,
} from "../../entrenamiento/plan/modelo"
import { sumarDias } from "../../entrenamiento/fechas"
import { textoDeAjustes } from "../../entrenamiento/plan/ajustes-fase"
import { resumenRutina } from "../reutilizar-rutina"
import type { Tematica } from "./fotos"
import { elegirFoto, portadaDe, type Foto, type Ilustracion, type Zona } from "./seleccion-fotos"
import { tecnicaDeSesion, esfuerzoYRegistro, enlaceTecnica } from "./guia"
import { filaDeEjercicio, seccionesDeSesion, type RutinaPdf } from "./modelo"
import { registroEnPapel } from "./registro"
import {
  ALTO,
  ANCHO,
  CAJA,
  FIN,
  LIMITE,
  MARGEN,
  Pagina,
  blanco,
  borde,
  bronce,
  gris,
  lineas,
  numero,
  oro,
  plata,
  tinta,
  type Recursos,
} from "./pagina"

type Archivos = Record<Exclude<keyof Recursos, "foto">, Uint8Array> & {
  tematica: Tematica
  cargarFoto: (id: Foto) => Promise<Uint8Array>
}
type NuevaPagina = (oscuro?: boolean) => Pagina
const dia = (s: SesionEnRutina): string => NOMBRES_DE_DIA[s.diaSemana - 1]!.toUpperCase()

async function portada(p: Pagina, f: Recursos, datos: RutinaPdf): Promise<void> {
  const { imagen } = await f.foto()
  // Las fotos son panorámicas o 3:2. Anclar por la derecha conserva al atleta y
  // cubre hasta la banda de cifras, sin estirar la imagen ni dejar una franja vacía.
  const ancho = Math.max(ANCHO, (396 * imagen.width) / imagen.height)
  p.imagen(imagen, ANCHO - ancho, 0, ancho)
  p.rect(0, 0, ANCHO, 396, tinta, 0.07)
  // Se oscurece la zona de lectura. El borde superior conserva la luz del retrato.
  for (let i = 0; i < 36; i++) {
    const hasta = 32 + 11 * i
    const desde = Math.max(0, (hasta - 160) * 0.56)
    p.rect(0, desde, hasta, 396 - desde, tinta, 0.07)
  }
  // La marca queda en la zona del texto, lejos de las caras.
  p.hoja.drawSvgPath(
    "M500 0 L379 139 H435 L335 269 H386 L290 397 L434 253 H392 L493 122 H438 L531 0Z",
    {
      x: -250,
      y: ALTO,
      color: oro,
      opacity: 0.05,
      borderColor: oro,
      borderOpacity: 0.18,
      borderWidth: 0.6,
    },
  )
  p.imagen(f.logotipo, MARGEN, 24, 132)
  const { plan } = datos
  const cliente = plan?.cliente ?? ""
  const tamCliente = lineas(cliente, f.fuerte, 13, 332).length > 2 ? 11 : 13
  const destinatario = lineas(cliente, f.fuerte, tamCliente, 332)
  const altoNombre = destinatario.length * (tamCliente + 3)
  // El cliente puede tener 80 caracteres de nombre y 120 de apellidos.
  const base = 316 - Math.max(0, altoNombre - 38)
  const texto = datos.nombre.toUpperCase().replace(/[–—−]/g, "-").replace(/\s+/g, " ").trim()
  let tam = 78
  let titulo = lineas(texto, f.titulo, tam, 317)
  while (
    tam > 12 &&
    (titulo.length * tam > Math.min(169, base - 100) || (tam > 28 && titulo.join(" ") !== texto))
  ) {
    tam -= 2
    titulo = lineas(texto, f.titulo, tam, 317)
  }
  const y = base - titulo.length * tam
  p.rect(MARGEN, y - 18, 30, 2, oro)
  p.texto("GUÍA DE EJERCICIOS", MARGEN + 40, y - 14, f.fuerte, 9.5, oro)
  titulo.forEach((v, i) => {
    p.texto(
      v,
      MARGEN - 1.5,
      y + (i + 0.78) * tam,
      f.titulo,
      tam,
      i === titulo.length - 1 ? oro : blanco,
    )
  })
  destinatario.forEach((v, i) =>
    p.texto(v, MARGEN, base + 19 + i * (tamCliente + 3), f.fuerte, tamCliente, blanco),
  )
  if (plan) {
    const inicio = plan.semanaInicial
    const fin = sumarDias(inicio, plan.semanas * 7 - 1)
    const fecha = (d: string): string => fechaCorta(d) + " " + d.slice(0, 4)
    p.texto(
      `${fecha(inicio)} - ${fecha(fin)}    /    ${plan.semanas} ${plan.semanas === 1 ? "semana" : "semanas"}`,
      MARGEN,
      base + 27 + altoNombre,
      f.texto,
      11,
      plata,
    )
  }
  const { sesiones, ejercicios, series } = resumenRutina(datos.patron)
  p.rect(0, 396, ANCHO, 74, oro)
  const cifras = [
    [numero(sesiones), sesiones === 1 ? "SESIÓN" : "SESIONES"],
    [numero(ejercicios), ejercicios === 1 ? "EJERCICIO" : "EJERCICIOS"],
    [numero(series), series === 1 ? "SERIE" : "SERIES"],
  ] as const
  cifras.forEach(([valor, etiqueta], i) => {
    const x = MARGEN + i * 187
    if (i > 0) p.rect(x - 24, 414, 0.65, 38, tinta, 0.35)
    p.texto(valor, x, 446, f.titulo, 36)
    p.texto(etiqueta, x + f.titulo.widthOfTextAtSize(valor, 36) + 9, 440, f.fuerte, 9.5)
  })
}

function indiceDeSesiones(
  primera: Pagina,
  nueva: NuevaPagina,
  f: Recursos,
  sesiones: SesionEnRutina[],
): ((destino: Pagina) => void)[] {
  let p = primera
  const cabecera = (y: number): number => {
    p.texto("TU SEMANA", MARGEN, y, f.titulo, 27, blanco)
    p.texto("PÁG.", FIN, y - 1, f.fuerte, 9, plata, true)
    p.rect(MARGEN, y + 14, CAJA, 0.65, oro)
    return y + 14
  }
  let y = cabecera(524)
  const alto = Math.min(68, Math.max(33, Math.floor((LIMITE - y) / sesiones.length)))
  return sesiones.map((sesion, i) => {
    const nombre = lineas(sesion.nombre, f.fuerte, 13, 323)
    const h = Math.max(alto, 14 + 17 * nombre.length)
    if (y + h > LIMITE) {
      p = nueva(true)
      y = cabecera(65)
    }
    const centro = y + h / 2
    p.texto(numero(i + 1), MARGEN, centro + 6, f.titulo, 18, oro)
    p.texto(dia(sesion), MARGEN + 43, centro + 4, f.fuerte, 9.5, plata)
    nombre.forEach((v, j) =>
      p.texto(
        v,
        MARGEN + 134,
        centro + 5 + 17 * (j - (nombre.length - 1) / 2),
        f.fuerte,
        13,
        blanco,
      ),
    )
    p.rect(MARGEN, y + h, CAJA, 0.5, plata, 0.28)
    const origen = p
    y += h
    return (destino: Pagina) => {
      origen.texto(numero(destino.numero), FIN, centro + 5, f.fuerte, 13, oro, true)
      origen.enlace(destino, MARGEN, centro - h / 2, CAJA, h)
    }
  })
}

async function cabecera(
  p: Pagina,
  f: Recursos,
  etiqueta: string,
  nombre: string,
  alto = 166,
  zona: Zona = {},
): Promise<number> {
  const texto = nombre.toUpperCase().replace(/[–—−]/g, "-").replace(/\s+/g, " ").trim()
  p.rect(0, 0, ANCHO, alto)
  const ancho = await p.fotoDeCabecera(f, alto, zona)
  let tam = 48
  let titulo = texto === "GUÍA TÉCNICA" ? texto.split(" ") : lineas(texto, f.titulo, tam, ancho)
  while (tam > 14 && (titulo.length * tam > alto - 57 || titulo.join(" ") !== texto)) {
    tam -= 1
    titulo = lineas(texto, f.titulo, tam, ancho)
  }
  p.imagen(f.sello, MARGEN, 15, 20)
  p.texto(etiqueta, MARGEN + 30, 34, f.fuerte, 9.5, oro)
  const base = (alto + 44 - titulo.length * tam) / 2
  titulo.forEach((v, i) =>
    p.texto(v, MARGEN - 1, base + (i + 0.77) * tam, f.titulo, tam, i ? oro : blanco),
  )
  p.rect(0, alto, ANCHO, 3, oro)
  return alto + 16
}

async function guia(
  f: Recursos,
  nueva: NuevaPagina,
  bloque: Bloque,
  ejercicios: string[],
): Promise<void> {
  const secciones = [
    {
      titulo: "Objetivos",
      textos: [
        ...bloque.objetivos,
        ...(bloque.pasosDiarios ? [bloque.pasosDiarios + " pasos al día"] : []),
      ],
    },
    {
      titulo: "Fases",
      textos: bloque.fases.map((fase) =>
        [textoDeFase(fase), fase.nombre, fase.detalle, textoDeAjustes(fase.ajustes)]
          .filter(Boolean)
          .join(" · "),
      ),
    },
    { titulo: "Otros deportes", textos: bloque.deportes.map(textoDeDeporte) },
    { titulo: "Notas", textos: bloque.notas },
  ]
  let p = nueva()
  let y = await cabecera(p, f, "PLAN DE ENTRENAMIENTO", "Tu bloque", 207, { ejercicios })
  let orden = 0
  for (const { titulo, textos } of secciones) {
    if (!textos.length) continue
    orden++
    for (const [i, texto] of textos.entries()) {
      const t = lineas(texto, f.texto, 11.5, CAJA - 162)
      const alto = 17 + 16 * t.length
      const salto = y + alto > LIMITE
      if (salto) {
        p = nueva()
        y = await cabecera(p, f, "PLAN DE ENTRENAMIENTO    /    CONTINUACIÓN", "Tu bloque")
      }
      if (!i || salto) {
        p.rect(MARGEN, y, CAJA, 1, borde)
        p.rect(MARGEN, y, 42, 3, oro)
        p.texto(numero(orden), MARGEN, y + 28, f.titulo, 24, bronce)
        p.texto(titulo.toUpperCase(), MARGEN + 37, y + 26, f.titulo, 14)
      }
      t.forEach((v, j) => p.texto(v, MARGEN + 162, y + 22 + j * 16, f.texto, 11.5))
      y += alto
    }
    y += 28
  }
}

async function paginaDeSesion(
  nueva: NuevaPagina,
  f: Recursos,
  sesion: SesionEnRutina,
  n: number,
  datos: RutinaPdf,
): Promise<Pagina> {
  const primera = nueva()
  let p = primera
  const ajustes = datos.plan?.bloque?.fases.some((fase) => fase.ajustes)
  const etiqueta = [dia(sesion), "SESIÓN " + numero(n), ajustes && "PAUTA BASE"]
    .filter(Boolean)
    .join("    /    ")
  const ejercicios = sesion.ejercicios.map((e) => datos.nombres[e.ejercicioId]!)
  let y = await cabecera(p, f, etiqueta, sesion.nombre, undefined, { dia: n, ejercicios })
  if (sesion.nota) {
    const nota = lineas(sesion.nota, f.texto, 11, CAJA - 28)
    p.rect(MARGEN, y, 3, 8 + nota.length * 15, oro)
    nota.forEach((v, j) => p.texto(v, MARGEN + 13, y + 16 + j * 15, f.texto, 11))
    y += 14 + nota.length * 15
  }
  let orden = 0
  const secciones = seccionesDeSesion(sesion)
  for (const grupo of secciones) {
    const titulo = lineas(grupo.titulo.toUpperCase(), f.titulo, 17, CAJA - 142)
    const tiempo = lineas(grupo.minutos, f.fuerte, 10.5, 120)
    const detalle = lineas(grupo.detalle, f.fuerte, 10, CAJA - 28)
    const altoTitulo = 11 + Math.max(titulo.length, tiempo.length) * 19 + detalle.length * 14
    const encabezado = (): void => {
      p.rect(MARGEN, y, CAJA, altoTitulo, tinta)
      p.rect(MARGEN, y, 4, altoTitulo, oro)
      titulo.forEach((v, j) => p.texto(v, MARGEN + 13, y + 21 + 19 * j, f.titulo, 17, blanco))
      tiempo.forEach((v, j) => p.texto(v, FIN - 12, y + 19 + 19 * j, f.fuerte, 10.5, oro, true))
      detalle.forEach((v, j) =>
        p.texto(
          v,
          MARGEN + 13,
          y + altoTitulo - 8 - (detalle.length - j - 1) * 14,
          f.fuerte,
          10,
          oro,
        ),
      )
      y += altoTitulo
    }
    const continuar = async (): Promise<void> => {
      p = nueva()
      y = await cabecera(p, f, etiqueta + "    /    CONTINUACIÓN", sesion.nombre)
      encabezado()
    }
    if (!grupo.ejercicios.length) {
      if (y + altoTitulo > LIMITE) await continuar()
      else encabezado()
    }
    for (const [i, ejercicio] of grupo.ejercicios.entries()) {
      orden++
      const { celdas, notas } = filaDeEjercicio(ejercicio, datos.nombres, sesion.circuito?.vueltas)
      const nombre = lineas(celdas[0]!, f.fuerte, 12, CAJA - 208)
      const pauta = lineas(celdas[1]!, f.titulo, 16, 158)
      const etiquetaRir = ejercicio.modoRir === "alFinalizarEjercicio" ? "RIR final" : "RIR"
      const prescripcion = [etiquetaRir, "Descanso", "Carga inicial", "Subida"]
        .flatMap((etiqueta, i) => {
          const valor = celdas[i + 2]
          return !valor || valor === "-" ? [] : [etiqueta + " " + valor]
        })
        .join("    /    ")
      const datosExtra = lineas(prescripcion, f.fuerte, 10, CAJA - 44)
      const indicaciones = notas.flatMap((n) =>
        n.split(/\r?\n/).flatMap((v) => lineas(v, f.texto, 10.5, CAJA - 44)),
      )
      const alto = Math.max(15 * nombre.length, 17 * pauta.length) + 15
      const espacio = alto + 14 * datosExtra.length + 14 * indicaciones.length
      if (y + (i ? 0 : altoTitulo) + Math.min(espacio, alto + 140) > LIMITE) await continuar()
      else if (!i) encabezado()
      p.texto(numero(orden), MARGEN + 1, y + 24, f.titulo, 22, bronce)
      nombre.forEach((v, j) => p.texto(v, MARGEN + 40, y + 21 + j * 15, f.fuerte, 12))
      pauta.forEach((v, j) => p.texto(v, FIN - 3, y + 22 + 17 * j, f.titulo, 16, tinta, true))
      y += alto
      datosExtra.forEach((v, j) => p.texto(v, MARGEN + 40, y + 3 + j * 14, f.fuerte, 10, bronce))
      y += datosExtra.length * 14
      for (const v of indicaciones) {
        if (y + 14 > LIMITE) {
          await continuar()
          p.texto(numero(orden), MARGEN + 1, y + 24, f.titulo, 22, bronce)
          nombre.forEach((v, j) => p.texto(v, MARGEN + 40, y + 21 + j * 15, f.fuerte, 12))
          y += 18 + nombre.length * 15
        }
        p.texto(v, MARGEN + 40, y + 3, f.texto, 10.5, gris)
        y += 14
      }
      if (i + 1 < grupo.ejercicios.length) p.rect(MARGEN, y, CAJA, 0.6, borde)
    }
    y += 6
  }
  if (p === primera)
    registroEnPapel(
      p,
      f,
      y,
      secciones.flatMap((g) => g.ejercicios),
      datos.nombres,
    )
  return primera
}

export async function generarPdf(datos: RutinaPdf, archivos: Archivos): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(datos.nombre)
  doc.setAuthor("Alpha & Omega Training")
  doc.setLanguage("es")
  doc.registerFontkit(fontkit)
  // Evita variantes contextuales sin correspondencia Unicode al copiar pautas y cargas.
  const fuente = { features: { calt: false, liga: false, kern: false, case: false } }
  // Cada JPG se lee e incrusta una sola vez, al encontrar la primera página que lo usa.
  const fotos = new Map<Foto, PDFImage>()
  const anteriores: Ilustracion[] = []
  const f: Recursos = {
    foto: async (zona) => {
      const id = zona
        ? elegirFoto(archivos.tematica, anteriores, zona)
        : portadaDe(archivos.tematica)
      anteriores.unshift(id)
      if (id === "marca") return { id, imagen: f.logotipo }
      let imagen = fotos.get(id)
      if (!imagen) {
        imagen = await doc.embedJpg(await archivos.cargarFoto(id))
        fotos.set(id, imagen)
      }
      return { id, imagen }
    },
    titulo: await doc.embedFont(archivos.titulo, fuente),
    texto: await doc.embedFont(archivos.texto, fuente),
    fuerte: await doc.embedFont(archivos.fuerte, fuente),
    logotipo: await doc.embedPng(archivos.logotipo),
    sello: await doc.embedPng(archivos.sello),
  }
  const paginas: Pagina[] = []
  const nueva = (oscuro = false): Pagina => {
    const p = new Pagina(doc, oscuro)
    paginas.push(p)
    return p
  }
  const inicio = nueva(true)
  await portada(inicio, f, datos)
  const sesiones = [...datos.patron.sesiones].sort((a, b) => a.diaSemana - b.diaSemana)
  const enlazar = indiceDeSesiones(inicio, nueva, f, sesiones)
  if (datos.plan?.bloque) {
    const posicion = paginas.length
    const movimientos =
      archivos.tematica === "Gimnasio"
        ? sesiones.flatMap((s) => s.ejercicios.map((e) => datos.nombres[e.ejercicioId]!))
        : []
    await guia(f, nueva, datos.plan.bloque, movimientos)
    const bloque = paginas[posicion]!
    inicio.texto(
      "VER BLOQUE    /    " + numero(bloque.numero),
      FIN - 55,
      523,
      f.fuerte,
      9,
      oro,
      true,
    )
    inicio.enlace(bloque, FIN - 170, 500, 130, 38)
  }
  const abrir =
    (etiqueta: string, nombre: string) =>
    async (continuacion: boolean, alto?: number, ejercicios?: string[]) => {
      const p = nueva()
      const y = await cabecera(
        p,
        f,
        etiqueta + (continuacion ? "    /    CONTINUACIÓN" : ""),
        nombre,
        alto,
        { ejercicios },
      )
      return { p, y }
    }
  for (const [i, sesion] of sesiones.entries()) {
    const pagina = await paginaDeSesion(nueva, f, sesion, i + 1, datos)
    enlazar[i]!(pagina)
    const tecnica = await tecnicaDeSesion(
      datos,
      sesion,
      f,
      abrir(dia(sesion) + "    /    SESIÓN " + numero(i + 1), "Guía técnica"),
    )
    if (tecnica) enlaceTecnica(pagina, tecnica, f)
  }
  const registro = await esfuerzoYRegistro(
    datos,
    f,
    abrir("AL FINAL DEL ENTRENAMIENTO", "Esfuerzo y registro"),
  )
  if (registro) {
    inicio.texto("REGISTRO    /    " + numero(registro.numero), MARGEN + 188, 523, f.fuerte, 9, oro)
    inicio.enlace(registro, MARGEN + 178, 500, 118, 38)
  }
  paginas.forEach((p) => p.pie(f, paginas.length, inicio))
  return doc.save()
}
