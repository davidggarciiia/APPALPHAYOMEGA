import {
  EnviarEntrenamientoSchema,
  type EstadoSesionCliente,
  type SesionCliente,
  type ResultadoEntrenamiento,
} from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "./api"
import { ConflictoDeEdicionLocal, ErrorDeCopiaLocal, type AlmacenLocal } from "./almacen-local"
import {
  DocumentoSesionSchema,
  claveSesion,
  nuevoDocumento,
  type DocumentoSesion,
} from "./documento-local"
import {
  desdePrescripcion,
  edicionRecuperada,
  registroParaEnviar,
  type EdicionRegistro,
} from "./registro-modelo"
import { pausarTramo } from "./sesion/tiempo"
import { ErrorDePeticion, ErrorDeRed, ErrorDelServidor } from "../lib/http"

export type VistaSesion = Pick<
  DocumentoSesion,
  | "ejercicioElegidoId"
  | "descansoHasta"
  | "descansoTotal"
  | "descansoSerieId"
  | "descansoDesde"
  | "pausaAlSalir"
  | "descansoElegido"
>
type CopiaLocal = NonNullable<DocumentoSesion["respaldo"]>

function copiasUnicas(copias: CopiaLocal[], excluir: CopiaLocal[]): CopiaLocal[] {
  const vistas = new Set(excluir.map((copia) => JSON.stringify(copia)))
  return copias.filter((copia) => {
    const firma = JSON.stringify(copia)
    if (vistas.has(firma)) return false
    vistas.add(firma)
    return true
  })
}
const copiaDe = (documento: DocumentoSesion): CopiaLocal => ({
  edicion: documento.edicion,
  prescripcion: documento.sesion.prescripcion,
})

function coincide(estado: EstadoSesionCliente, local: DocumentoSesion): boolean {
  const { sesion } = local
  if (local.resultado) {
    // Tras confirmar solo puede cambiar la revisión del entrenador.
    return (
      estado.enviadoEn === local.resultado.enviadoEn &&
      estado.revisadaEn === (sesion.revisadaEn ?? null)
    )
  }
  return (
    !estado.enviadoEn &&
    estado.revisionAgenda === sesion.agenda.revision &&
    estado.revisionPrescripcion === sesion.revisionPrescripcion &&
    estado.revisionBorrador === local.revisionBorrador &&
    estado.permiteAjuste === sesion.permiteAjuste &&
    estado.revisadaEn === (sesion.revisadaEn ?? null)
  )
}

/** Una instancia por pantalla; al cerrarla ninguna respuesta puede escribir detrás de la siguiente. */
const yaNoExiste = (error: unknown): boolean =>
  error instanceof ErrorDelServidor && error.codigo === 404

export class RegistroControl {
  documento: DocumentoSesion | null = null
  guardando = 0
  errorLocal = false
  conflicto = false
  /** El servidor rechaza guardar porque el consentimiento de salud no está vigente. */
  sinConsentimiento = false
  sinRed = false
  /** El entrenador la sustituyó por otra: el servidor ya no la tiene y no la aceptará. */
  retirada = false
  private vigente = true
  private enCurso: Promise<void> | null = null
  private revisionEnCurso: Promise<void> | null = null
  private readonly salida = new AbortController()
  reintentando = false
  private enviando = false
  private lectura = 0
  private versionLocal: unknown | null = null
  private colaLocal: Promise<void> = Promise.resolve()
  private readonly avisosGuardado = new Set<() => void>()

  readonly suscribirGuardado = (avisar: () => void): (() => void) => {
    this.avisosGuardado.add(avisar)
    return () => {
      this.avisosGuardado.delete(avisar)
    }
  }
  readonly estadoGuardado = (): string =>
    this.errorLocal ? "Error de guardado" : this.guardando > 0 ? "Guardando…" : "Guardado"

  constructor(
    private cuenta: string,
    private id: string,
    private api: ApiEntrenamiento,
    private almacen: AlmacenLocal,
    private uuid: () => string,
    private cambio: () => void,
  ) {}

  cerrar(): void {
    this.vigente = false
    this.salida.abort()
  }
  private exigir(): DocumentoSesion {
    if (!this.vigente || !this.documento) throw new Error("La sesión no está abierta")
    return this.documento
  }
  private async persistir(): Promise<void> {
    const datos = this.exigir()
    this.guardando++
    this.cambio()
    if (this.guardando === 1) this.avisosGuardado.forEach((avisar) => avisar())
    const guardar = async (): Promise<void> => {
      const errorPrevio = this.errorLocal
      const superadaPorConflicto =
        this.conflicto && this.documento?.conflictoLocal && datos !== this.documento
      try {
        if (superadaPorConflicto) throw new ConflictoDeEdicionLocal()
        await this.almacen.guardar(this.cuenta, claveSesion(this.id), datos, {
          anterior: this.versionLocal,
        })
        this.versionLocal = JSON.parse(JSON.stringify(datos)) as unknown
        this.errorLocal = false
      } catch (error) {
        if (superadaPorConflicto) {
          // Una operación anterior ya rescató la edición más reciente y las
          // copias concurrentes. Una escritura vieja de esta cola no las reemplaza.
          this.errorLocal = false
          throw error
        }
        if (error instanceof ConflictoDeEdicionLocal) {
          this.conflicto = true
          try {
            await this.conservarEdicionesLocales()
            this.errorLocal = false
          } catch (fallo) {
            this.errorLocal = true
            throw fallo instanceof ErrorDeCopiaLocal
              ? fallo
              : new ErrorDeCopiaLocal("guardar", fallo)
          }
        } else {
          this.errorLocal = true
          throw error instanceof ErrorDeCopiaLocal ? error : new ErrorDeCopiaLocal("guardar", error)
        }
        throw error
      } finally {
        this.guardando--
        if (this.vigente) {
          const errorCambia = this.errorLocal !== errorPrevio
          if (!this.guardando || errorCambia) this.avisosGuardado.forEach((avisar) => avisar())
          // Una escritura normal solo cambia el indicador. Los errores y el envío sí
          // afectan al resto de la pantalla y a las acciones que se pueden realizar.
          if (
            errorCambia ||
            this.conflicto ||
            this.documento?.intencionEnvio ||
            this.documento?.envioPendiente
          )
            this.cambio()
        }
      }
    }
    const siguiente = this.colaLocal.then(guardar)
    this.colaLocal = siguiente.catch(() => undefined)
    await siguiente
  }
  private async conservarEdicionesLocales(): Promise<void> {
    // Cada intento vuelve a leer la versión a comparar. El candado y el CAS del
    // almacén impiden que una tercera pestaña desaparezca durante la recuperación.
    while (this.vigente) {
      const otra = await this.almacen.leer(this.cuenta, claveSesion(this.id), DocumentoSesionSchema)
      const local = this.exigir()
      const respaldo = otra ? copiaDe(otra) : local.respaldo
      const anteriores = [
        ...(local.respaldosLocales ?? []),
        ...(otra?.respaldosLocales ?? []),
        ...(local.respaldo ? [local.respaldo] : []),
        ...(otra?.respaldo ? [otra.respaldo] : []),
      ]
      this.documento = {
        ...local,
        respaldo,
        conflictoLocal: true,
        respaldosLocales: copiasUnicas(anteriores, [
          copiaDe(local),
          ...(respaldo ? [respaldo] : []),
        ]),
      }
      try {
        await this.almacen.guardar(this.cuenta, claveSesion(this.id), this.documento, {
          anterior: otra,
        })
        this.versionLocal = JSON.parse(JSON.stringify(this.documento)) as unknown
        return
      } catch (error) {
        if (!(error instanceof ConflictoDeEdicionLocal)) throw error
      }
    }
  }
  async abrir(): Promise<void> {
    const local = await this.almacen.leer(this.cuenta, claveSesion(this.id), DocumentoSesionSchema)
    if (!this.vigente) return
    this.versionLocal = local
    if (local) {
      this.documento = local
      this.conflicto = local.conflictoLocal ?? false
      this.cambio()
    }
    try {
      await this.actualizar()
    } catch (error) {
      if (!local) throw error
      this.falloRemoto(error)
    }
  }
  /** La apertura y la recuperación manual siempre traen el detalle. Solo el sondeo es condicional. */
  async actualizar(sondeo?: AbortSignal): Promise<void> {
    if (!this.vigente || sondeo?.aborted) return
    const lectura = ++this.lectura
    const obsoleta = () => !this.vigente || lectura !== this.lectura || sondeo?.aborted
    let sesion: SesionCliente | undefined
    try {
      if (sondeo && this.documento && !this.errorLocal && this.api.estadoCliente) {
        const estado = await this.api.estadoCliente(this.id, sondeo)
        if (obsoleta()) return
        if ("prescripcion" in estado) sesion = estado
        else if (coincide(estado, this.documento)) {
          if (this.sinRed) {
            this.sinRed = false
            this.cambio()
          }
          return
        }
      }
      sesion ??= sondeo
        ? await this.api.leerCliente(this.id, sondeo)
        : await this.api.leerCliente(this.id)
    } catch (error) {
      if (obsoleta()) return
      if (sondeo && ((error instanceof ErrorDeRed && !this.sinRed) || yaNoExiste(error)))
        this.falloRemoto(error)
      throw error
    }
    if (obsoleta()) return
    const conocido = this.documento
    if (conocido?.resultado) {
      if (sesion.revisadaEn !== conocido.sesion.revisadaEn) {
        this.documento = {
          ...conocido,
          sesion: { ...conocido.sesion, revisadaEn: sesion.revisadaEn },
        }
        await this.persistir()
      }
      return
    }
    if (
      conocido &&
      (sesion.revisionPrescripcion < conocido.sesion.revisionPrescripcion ||
        sesion.agenda.revision < conocido.sesion.agenda.revision ||
        (!sesion.enviadoEn && (sesion.borrador?.revision ?? 0) < conocido.revisionBorrador))
    )
      return
    const recuperado = this.sinRed || this.sinConsentimiento
    const conflictoAnterior = this.conflicto
    this.sinRed = false
    this.sinConsentimiento = false
    if (sesion.enviadoEn) {
      if (conocido?.envioPendiente) {
        try {
          await this.confirmarResultado(await this.api.enviar(this.id, conocido.envioPendiente))
          return
        } catch (error) {
          if (!(error instanceof ErrorDelServidor) || error.codigo !== 409) throw error
        }
      }
      const resultado = await this.api.resultado(this.id)
      if (obsoleta()) return
      await this.confirmarResultado(resultado, true)
      return
    }
    const local = this.documento
    if (
      local &&
      (local.secuencia > local.sincronizada ||
        local.pendiente ||
        local.intencionEnvio ||
        local.envioPendiente)
    ) {
      // El replay pendiente resuelve si este incremento remoto es nuestro.
      if (
        !local.pendiente &&
        !local.envioPendiente &&
        (sesion.revisionPrescripcion !== local.sesion.revisionPrescripcion ||
          (sesion.borrador?.revision ?? 0) !== local.revisionBorrador)
      ) {
        this.conflicto = true
      }
      this.documento = { ...local, sesion: { ...local.sesion, agenda: sesion.agenda } }
    } else {
      const nuevo = nuevoDocumento(sesion)
      const mismoBorrador =
        local &&
        local.sesion.revisionPrescripcion === sesion.revisionPrescripcion &&
        local.revisionBorrador === (sesion.borrador?.revision ?? 0)
      this.documento = {
        ...nuevo,
        // El servidor conserva el tiempo acumulado, pero el tramo abierto solo existe
        // en el dispositivo. Una lectura del mismo borrador no debe pausarlo.
        edicion: mismoBorrador
          ? {
              ...nuevo.edicion,
              ...(local.edicion.tiempoActivoSegundos !== undefined && {
                tiempoActivoSegundos: local.edicion.tiempoActivoSegundos,
              }),
              ...(local.edicion.tramoActivoDesde !== undefined && {
                tramoActivoDesde: local.edicion.tramoActivoDesde,
              }),
            }
          : nuevo.edicion,
        respaldo: local?.respaldo ?? null,
        ...(local?.respaldosLocales && { respaldosLocales: local.respaldosLocales }),
        ...(local?.conflictoLocal && { conflictoLocal: true }),
        // Los identificadores y el descanso pertenecen al borrador de este dispositivo.
        ...(mismoBorrador && {
          ejercicioElegidoId: local.ejercicioElegidoId ?? null,
          descansoHasta: local.descansoHasta ?? null,
          descansoTotal: local.descansoTotal ?? null,
          descansoSerieId: local.descansoSerieId ?? null,
          ...(local.descansoDesde !== undefined && { descansoDesde: local.descansoDesde }),
          ...(local.pausaAlSalir !== undefined && { pausaAlSalir: local.pausaAlSalir }),
          ...(local.descansoElegido !== undefined && { descansoElegido: local.descansoElegido }),
        }),
      }
    }
    if (!this.errorLocal && JSON.stringify(this.documento) === JSON.stringify(local)) {
      this.documento = local
      if (recuperado || this.conflicto !== conflictoAnterior) this.cambio()
      return
    }
    await this.persistir()
  }
  async editar(edicion: EdicionRegistro, vista: Partial<VistaSesion> = {}): Promise<void> {
    const local = this.exigir()
    if (
      local.resultado ||
      local.intencionEnvio ||
      local.envioPendiente ||
      this.enviando ||
      this.conflicto
    )
      throw new Error("Resuelve la operación pendiente antes de editar")
    this.documento = { ...local, ...vista, edicion, secuencia: local.secuencia + 1 }
    await this.persistir()
  }
  async guardarVista(vista: Partial<VistaSesion>): Promise<void> {
    const local = this.exigir()
    this.documento = { ...local, ...vista }
    await this.persistir()
  }
  /** `alSalir`: la pausa no la ha pedido la persona, sino que ha dejado la pantalla. */
  async pausar(instante: string, alSalir = false): Promise<void> {
    const local = this.exigir()
    if (
      !local.edicion.tramoActivoDesde ||
      local.resultado ||
      local.intencionEnvio ||
      local.envioPendiente
    )
      return
    this.documento = {
      ...local,
      edicion: pausarTramo(local.edicion, instante),
      pausaAlSalir: alSalir,
      secuencia: local.secuencia + 1,
    }
    await this.persistir()
  }
  async reintentarGuardado(): Promise<void> {
    await this.persistir()
  }
  /** El reloj y el botón pueden coincidir. Comparten la lectura y los acuses. */
  comprobar(signal: AbortSignal = this.salida.signal): Promise<void> {
    if (!this.vigente || signal.aborted || !this.documento) return Promise.resolve()
    if (this.revisionEnCurso) return this.revisionEnCurso
    const avisar = this.sinRed
    if (avisar) this.reintentando = true
    this.revisionEnCurso = this.verificarCambios(signal).finally(() => {
      this.revisionEnCurso = null
      if (avisar) {
        this.reintentando = false
        if (this.vigente && !signal.aborted) this.cambio()
      }
    })
    if (avisar) this.cambio()
    return this.revisionEnCurso
  }
  private async verificarCambios(signal: AbortSignal): Promise<void> {
    const local = this.exigir()
    if (this.retirada || local.intencionEnvio || local.envioPendiente || this.enviando) return
    await this.sincronizar()
    if (!this.vigente || signal.aborted || this.enviando) return
    // Se puede haber repetido un borrador de antes del corte. Guarda la versión más
    // reciente una vez, sin encadenar peticiones indefinidamente mientras se edita.
    const actual = this.exigir()
    if (
      !actual.resultado &&
      !actual.intencionEnvio &&
      !actual.envioPendiente &&
      actual.secuencia > actual.sincronizada
    ) {
      await this.sincronizar()
      if (!this.vigente || signal.aborted || this.enviando) return
    }
    await this.actualizar(signal)
  }
  sincronizar(): Promise<void> {
    this.enCurso ??= this.guardar().finally(() => {
      this.enCurso = null
    })
    return this.enCurso
  }
  private async guardar(): Promise<void> {
    let local = this.exigir()
    if (local.resultado || local.envioPendiente) return
    if (this.conflicto)
      throw new Error("Hay otra versión del entrenamiento. Elige cómo recuperarla.")
    if (this.errorLocal) {
      await this.persistir()
      local = this.exigir()
    }
    if (!local.pendiente && local.secuencia === local.sincronizada) return
    if (!local.pendiente) {
      const registro = registroParaEnviar(local.sesion.prescripcion, local.edicion)
      this.documento = {
        ...local,
        pendiente: {
          secuencia: local.secuencia,
          peticion: {
            operacionId: this.uuid(),
            revisionPrescripcion: local.sesion.revisionPrescripcion,
            revisionBorrador: local.revisionBorrador,
            registro,
          },
        },
      }
      await this.persistir()
      local = this.exigir()
    }
    const pendiente = local.pendiente!
    try {
      const borrador = await this.api.guardar(this.id, pendiente.peticion)
      if (!this.vigente) return
      const actual = this.exigir()
      this.documento = {
        ...actual,
        // Conserva cualquier edición más reciente. Solo la copia remota es la del acuse.
        sesion: { ...actual.sesion, borrador, permiteAjuste: false },
        pendiente: null,
        revisionBorrador: borrador.revision,
        sincronizada: pendiente.secuencia,
      }
      this.sinRed = false
      this.sinConsentimiento = false
      await this.persistir()
    } catch (error) {
      this.falloRemoto(error)
      throw error
    }
  }
  private falloRemoto(error: unknown): void {
    if (!this.vigente) return
    if (error instanceof ErrorDeCopiaLocal || error instanceof ConflictoDeEdicionLocal) return
    // Un 409 de consentimiento no es otra versión de la sesión: recuperarla no lo arregla.
    if (error instanceof ErrorDePeticion && error.detalle.codigo === "consentimiento_pendiente")
      this.sinConsentimiento = true
    else if (error instanceof ErrorDelServidor && error.codigo === 409) this.conflicto = true
    else if (yaNoExiste(error)) {
      this.retirada = true
      this.sinRed = false
    } else this.sinRed = true
    this.cambio()
  }
  async recuperarServidor(): Promise<void> {
    const remoto = await this.api.leerCliente(this.id)
    if (!this.vigente) return
    if (remoto.enviadoEn) {
      await this.actualizar()
      return
    }
    const local = this.exigir()
    this.documento = {
      ...nuevoDocumento(remoto),
      respaldo: copiaDe(local),
      ...(local.respaldosLocales || local.respaldo
        ? {
            respaldosLocales: copiasUnicas(
              [...(local.respaldosLocales ?? []), ...(local.respaldo ? [local.respaldo] : [])],
              [copiaDe(local)],
            ),
          }
        : {}),
    }
    this.conflicto = false
    this.sinRed = false
    this.sinConsentimiento = false
    await this.persistir()
  }
  async recuperarCopia(): Promise<void> {
    const local = this.exigir()
    if (!local.respaldo) return
    if (local.conflictoLocal) throw new Error("Elige la edición local antes de recuperar una copia")
    if (local.respaldosLocales) {
      this.documento = {
        ...local,
        respaldosLocales: copiasUnicas(
          [...local.respaldosLocales, copiaDe(local)],
          [local.respaldo],
        ),
      }
    }
    // Una serie cuya unidad cambió queda pendiente; el respaldo se conserva.
    await this.editar(edicionRecuperada(local.respaldo, local.sesion.prescripcion))
  }
  async continuarEdicionLocal(): Promise<void> {
    const local = this.exigir()
    if (!local.conflictoLocal) return
    this.documento = { ...local, conflictoLocal: false }
    this.conflicto = false
    await this.persistir()
  }
  async elegirCopiaLocal(indice: number): Promise<void> {
    const local = this.exigir()
    const elegida = local.respaldosLocales?.[indice]
    if (!elegida) return
    this.documento = {
      ...local,
      respaldo: elegida,
      respaldosLocales: [
        ...(local.respaldo ? [local.respaldo] : []),
        ...(local.respaldosLocales ?? []).filter((_, n) => n !== indice),
      ],
    }
    await this.persistir()
  }
  async enviar(): Promise<void> {
    if (this.enviando) return
    this.enviando = true
    try {
      await this.pausar(new Date().toISOString())
      let local = this.exigir()
      if (!local.intencionEnvio && !local.envioPendiente) {
        const registro = registroParaEnviar(local.sesion.prescripcion, local.edicion)
        const peticion = EnviarEntrenamientoSchema.parse({
          operacionId: this.uuid(),
          revisionPrescripcion: local.sesion.revisionPrescripcion,
          revisionBorrador: local.revisionBorrador,
          registro,
        })
        this.documento = {
          ...local,
          intencionEnvio: {
            operacionId: peticion.operacionId,
            revisionPrescripcion: peticion.revisionPrescripcion,
            registro: peticion.registro,
          },
        }
        await this.persistir()
      }
      await this.sincronizar()
      local = this.exigir()
      if (this.conflicto) throw new Error("Recupera la versión del servidor antes de enviar")
      if (!local.envioPendiente) {
        const intencion = local.intencionEnvio!
        const peticion = EnviarEntrenamientoSchema.parse({
          operacionId: intencion.operacionId,
          revisionPrescripcion: intencion.revisionPrescripcion,
          revisionBorrador: local.revisionBorrador,
          registro: intencion.registro,
        })
        this.documento = { ...local, envioPendiente: peticion }
        await this.persistir()
        local = this.exigir()
      }
      await this.confirmarResultado(await this.api.enviar(this.id, local.envioPendiente!))
    } catch (error) {
      if (this.documento?.intencionEnvio || this.documento?.envioPendiente) this.falloRemoto(error)
      throw error
    } finally {
      this.enviando = false
    }
  }
  async descartarCopia(): Promise<void> {
    const local = this.exigir()
    this.documento = {
      ...local,
      respaldo: local.respaldosLocales?.[0] ?? null,
      ...(local.respaldosLocales && { respaldosLocales: local.respaldosLocales.slice(1) }),
    }
    await this.persistir()
  }
  private async confirmarResultado(
    resultado: ResultadoEntrenamiento,
    cierreRemoto = false,
  ): Promise<void> {
    if (!this.vigente) return
    // La confirmación sustituye la edición enviada, pero conserva las copias
    // alternativas que se rescataron de otros editores locales.
    let local = this.documento
    if (!local) {
      local = nuevoDocumento(await this.api.leerCliente(this.id))
      if (!this.vigente) return
    }
    this.documento = {
      ...local,
      resultado,
      pendiente: null,
      intencionEnvio: null,
      envioPendiente: null,
      respaldo: cierreRemoto
        ? local.secuencia > local.sincronizada ||
          local.pendiente ||
          local.intencionEnvio ||
          local.envioPendiente
          ? { edicion: local.edicion, prescripcion: local.sesion.prescripcion }
          : local.respaldo
        : local.respaldosLocales !== undefined
          ? local.respaldo
          : null,
      ...(cierreRemoto && local.respaldosLocales
        ? {
            respaldosLocales: copiasUnicas(
              [...local.respaldosLocales, ...(local.respaldo ? [local.respaldo] : [])],
              [copiaDe(local)],
            ),
          }
        : {}),
      sincronizada: local.secuencia,
      edicion: desdePrescripcion(resultado.prescripcion),
      sesion: {
        ...local.sesion,
        enviadoEn: resultado.enviadoEn,
        borrador: null,
        permiteAjuste: false,
        agenda: { ...local.sesion.agenda, estado: "cerrada" },
      },
    }
    this.conflicto = false
    this.sinRed = false
    this.sinConsentimiento = false
    await this.persistir()
  }
}
