import { Asset } from "expo-asset"
import { randomUUID } from "expo-crypto"
import { Directory, File, Paths } from "expo-file-system"
import { Platform } from "react-native"
import deporte from "../../../assets/fonts/ArchivoCondensedBlack.ttf"
import regular from "../../../assets/fonts/Inter400.ttf"
import negrita from "../../../assets/fonts/Inter700.ttf"
import { RECURSO_FOTO, type Tematica } from "./fotos"
import logo from "../../../assets/logotipo.png"
import emblema from "../../../assets/emblema.png"
import type { RutinaPdf } from "./modelo"

async function recurso(
  modulo: typeof deporte | typeof logo,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  if (signal?.aborted) throw new Error("Exportación cancelada.")
  const asset = Asset.fromModule(modulo as Parameters<typeof Asset.fromModule>[0])
  if (Platform.OS === "web") {
    const respuesta = await fetch(asset.uri, { signal })
    if (!respuesta.ok) throw new Error("No se pudo cargar un recurso del PDF.")
    return new Uint8Array(await respuesta.arrayBuffer())
  }
  // En Android una imagen empaquetada puede ser un nombre de recurso, sin URI de archivo.
  const origen = asset.localUri && !asset.localUri.includes(":") ? Asset.fromURI(asset.uri) : asset
  const { localUri } = await origen.downloadAsync()
  if (!localUri) throw new Error("Recurso del PDF no disponible.")
  return new File(localUri).bytes()
}

export async function entregarPdf(
  nombre: string,
  contenido: Uint8Array,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) return
  const base = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-|-$/g, "")
  const archivo = `Alpha-Omega-${base || "Rutina"}.pdf`
  const mimeType = "application/pdf"
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([new Uint8Array(contenido)], { type: mimeType }))
    const enlace = document.createElement("a")
    try {
      enlace.download = archivo
      enlace.href = url
      document.body.appendChild(enlace)
      enlace.click()
    } finally {
      enlace.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    }
    return
  }
  // Las versiones instaladas sin Expo Sharing aún pueden abrir el visor local.
  const compartir = await import("expo-sharing").catch(() => null)
  return entregarEnMovil(archivo, contenido, compartir, signal)
}

export async function entregarEnMovil(
  archivo: string,
  contenido: Uint8Array,
  compartir: Pick<typeof import("expo-sharing"), "isAvailableAsync" | "shareAsync"> | null,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) return
  const mimeType = "application/pdf"
  const carpeta = new Directory(Paths.cache, "rutina-" + randomUUID())
  carpeta.create()
  const pdf = new File(carpeta, archivo)
  let abierta = false
  try {
    await pdf.write(contenido)
    if (signal?.aborted) return
    const disponible = compartir && (await compartir.isAvailableAsync())
    if (signal?.aborted) return
    abierta = true
    if (compartir && disponible) {
      await compartir.shareAsync(pdf.uri, {
        mimeType,
        UTI: "com.adobe.pdf",
        dialogTitle: "Exportar rutina",
      })
    } else {
      await pdf.preview({ mimeType })
    }
  } finally {
    // El selector de Android puede cerrarse antes de que el destino lea el archivo.
    const limpiar = () => {
      try {
        if (carpeta.exists) carpeta.delete()
      } catch {
        // El sistema puede retirar una carpeta de caché entre la consulta y el borrado.
      }
    }
    if (abierta) setTimeout(limpiar, 5 * 60_000)
    else limpiar()
  }
}

export async function exportarRutina(
  datos: RutinaPdf,
  tematica: Tematica,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) return
  // La carga del motor y de la foto se difiere hasta la primera exportación.
  const [{ generarPdf }, titulo, texto, fuerte, logotipo, sello] = await Promise.all([
    import("./documento"),
    recurso(deporte, signal),
    recurso(regular, signal),
    recurso(negrita, signal),
    recurso(logo, signal),
    recurso(emblema, signal),
  ])
  if (signal?.aborted) return
  const contenido = await generarPdf(datos, {
    titulo,
    texto,
    fuerte,
    tematica,
    cargarFoto: (id) => recurso(RECURSO_FOTO[id], signal),
    logotipo,
    sello,
  })
  await entregarPdf(datos.nombre, contenido, signal)
}
