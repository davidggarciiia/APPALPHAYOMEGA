import {
  PageSizes,
  rgb,
  type PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib/cjs"
import type { Ilustracion, Zona } from "./seleccion-fotos"
import { marca, marfil, tema } from "../../tema"

const color = (hex: string) =>
  rgb(
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  )
export const tinta = color(tema.fondo)
export const blanco = color(tema.texto)
export const papel = color(marfil.fondo)
export const oro = color(marca.luz)
export const bronce = color(marfil.acento)
export const gris = color(marfil.textoTenue)
export const plata = color(tema.textoSecundario)
export const borde = color(marfil.borde)
export const [ANCHO, ALTO] = PageSizes.A4
export const MARGEN = 36
export const FIN = ANCHO - MARGEN
export const CAJA = FIN - MARGEN
export const LIMITE = ALTO - 66

export type Recursos = {
  titulo: PDFFont
  texto: PDFFont
  fuerte: PDFFont
  foto: (zona?: Zona) => Promise<{ id: Ilustracion; imagen: PDFImage }>
  logotipo: PDFImage
  sello: PDFImage
}

export const numero = (n: number): string => String(n).padStart(2, "0")

// Las métricas se guardan por fuente para no maquetar una y otra vez un párrafo
// de hasta 2.000 caracteres. También partimos palabras sin espacios.
const medidas = new WeakMap<PDFFont, Map<string, number>>()
export function lineas(texto: string, fuente: PDFFont, tam: number, ancho: number): string[] {
  const medidasFuente = medidas.get(fuente) ?? new Map<string, number>()
  medidas.set(fuente, medidasFuente)
  const medir = (c: string): number => {
    if (!medidasFuente.has(c)) medidasFuente.set(c, fuente.widthOfTextAtSize(c, 1))
    return medidasFuente.get(c)! * tam
  }
  const resultado: string[] = []
  let linea = "",
    usado = 0
  for (const palabra of texto.normalize("NFC").replace(/[–—−]/g, "-").trim().split(/\s+/)) {
    const anchoPalabra = Array.from(palabra).reduce((s, c) => s + medir(c), 0)
    if (linea && usado + medir(" ") + anchoPalabra > ancho) {
      resultado.push(linea)
      linea = ""
      usado = 0
    }
    if (linea) {
      linea += " "
      usado += medir(" ")
    }
    for (const c of palabra) {
      if (linea && usado + medir(c) > ancho) {
        resultado.push(linea)
        linea = ""
        usado = 0
      }
      linea += c
      usado += medir(c)
    }
  }
  if (linea) resultado.push(linea)
  return resultado
}

/** Coordenadas en puntos desde la esquina superior izquierda de un A4. */
export class Pagina {
  readonly hoja: PDFPage
  readonly numero: number
  constructor(
    doc: PDFDocument,
    readonly oscuro = false,
  ) {
    this.hoja = doc.addPage(PageSizes.A4)
    this.numero = doc.getPageCount()
    this.rect(0, 0, ANCHO, ALTO, oscuro ? tinta : papel)
  }

  rect(x: number, y: number, width: number, height: number, color = tinta, opacity = 1): void {
    this.hoja.drawRectangle({ x, y: ALTO - y - height, width, height, color, opacity })
  }

  imagen(imagen: PDFImage, x: number, y: number, width: number): void {
    const height = (width * imagen.height) / imagen.width
    this.hoja.drawImage(imagen, { x, y: ALTO - y - height, width, height })
  }

  async fotoDeCabecera(f: Recursos, alto: number, zona: Zona): Promise<number> {
    const { id, imagen: foto } = await f.foto(zona)
    if (id === "marca") {
      this.imagen(foto, FIN - 168, (alto - (168 * foto.height) / foto.width) / 2, 168)
      return 316
    }
    // En los gestos horizontales, deja visible el movimiento de lado a lado.
    const centrada = [
      "banda",
      "plancha",
      "rumano",
      "dead-bug",
      "plancha-lateral",
      "banca",
      "remo-polea",
      "cinta",
      "banca-cerrado",
      "banca-inclinada",
      "hip-thrust",
      "remo-barra",
      "aperturas-mancuernas",
      "curl-tumbado",
      "posterior-polea",
      "posterior-maquina",
      "ergometro",
      "patada-polea",
      "extension-cuadriceps",
      "prensa",
    ].includes(id)
    const ancho = centrada ? 284 : Math.max(344, (alto * foto.width) / foto.height)
    const x = ANCHO - ancho
    const recorte = (ancho * foto.height) / foto.width - alto
    this.imagen(foto, x, -recorte * (centrada ? 0.5 : 0.1), ancho)
    this.rect(0, alto, ANCHO, Math.max(0, recorte), papel)
    this.rect(x, 0, ancho, alto, tinta, 0.07)
    for (let i = 0; i < 36; i++)
      this.rect(x, 0, (ancho * (i + 1)) / (centrada ? 660 : 66), alto, tinta, 0.095)
    // El rayo de la portada marca la transición entre el texto y la imagen.
    this.hoja.drawSvgPath("M119 0 L50 75 H81 L0 174 L107 61 H74 L137 0 Z", {
      x: centrada ? 218 : 305,
      y: ALTO,
      scale: Math.min(1.2, alto / 174),
      color: oro,
      opacity: 0.13,
      borderColor: oro,
      borderOpacity: 0.5,
      borderWidth: 0.6,
    })
    return centrada ? 246 : 316
  }

  texto(
    valor: string,
    x: number,
    y: number,
    font: PDFFont,
    size: number,
    color = tinta,
    derecha = false,
  ): void {
    if (!valor) return
    this.hoja.drawText(valor, {
      x: derecha ? x - font.widthOfTextAtSize(valor, size) : x,
      y: ALTO - y,
      font,
      size,
      color,
    })
  }

  enlace(destino: Pagina, x: number, y: number, ancho: number, alto: number): void {
    const { context } = this.hoja.doc
    this.hoja.node.addAnnot(
      context.register(
        context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [x, ALTO - y - alto, x + ancho, ALTO - y],
          Border: [0, 0, 0],
          Dest: [destino.hoja.ref, "Fit"],
        }),
      ),
    )
  }

  pie(f: Recursos, total: number, indice: Pagina): void {
    const acento = this.oscuro ? oro : bronce
    const base = this.oscuro ? plata : gris
    this.rect(MARGEN, ALTO - 49, CAJA, 0.6, base, 0.45)
    this.rect(MARGEN, ALTO - 50, 42, 2.5, this.oscuro ? oro : bronce)
    this.texto("ALPHA & OMEGA    /    TRAINING", MARGEN, ALTO - 26, f.fuerte, 8.5, base)
    if (this !== indice) {
      this.texto("VOLVER AL ÍNDICE", FIN - 77, ALTO - 26, f.fuerte, 8.5, acento, true)
      this.enlace(indice, FIN - 180, ALTO - 47, 111, 40)
    }
    this.texto(
      numero(this.numero) + "   /   " + numero(total),
      FIN,
      ALTO - 26,
      f.fuerte,
      9.5,
      base,
      true,
    )
  }
}
