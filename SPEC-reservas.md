# Spec: reservas con bonos y seguimiento

Estado: aprobado por el dueño en sus respuestas del 30-10-2026. Amplía `SPEC.md`.

## Objetivo

El entrenador cobra en efectivo. Sus entrenos personales y sesiones de seguimiento
se gestionan en la app sin pagos dentro de ella: el entrenador carga bonos cuando
cobra y la app descuenta.

**Decisión del dueño (30-10, tras probar la app): RESERVA EL ENTRENADOR.** El
cliente no reserva por sí mismo: el entrenador asigna al cliente un hueco (que
gasta su crédito o su cupo) y el cliente lo ve en su calendario, con su saldo y
cupo visibles. Donde los criterios de abajo dicen «el cliente reserva» o «el
cliente pide cancelar», se entiende que lo hace el entrenador; la pantalla del
cliente es de consulta. Desde el 1-1-2027 también puede **pedir** un entreno personal o un masaje deportivo, que el
entrenador acepta o rechaza (ver «solicitudes de entreno personal y masaje deportivo»).

- **Entreno personal**: va por libre; cada reserva gasta 1 crédito de un bono de
  entrenos personales que el entrenador carga al cobrar (p. ej. 10).
- **Seguimiento**: el entrenador hace medidas, pesos y mide el progreso; incluye
  **2 h gratis al mes** por cliente con seguimiento activo. Las reservas de
  seguimiento descuentan minutos de ese cupo mensual, que se renueva cada mes
  natural y no se acumula.
- **Masaje deportivo** (desde el 1-1-2027; en el modelo estaba previsto como
  quiromasaje): va como el entreno personal, con su propio bono. Cada cita gasta 1
  crédito de masaje, nunca de entreno, y el cliente también puede pedirlo.

| Módulo           | Qué resuelve                                              | Depende de        |
| ---------------- | --------------------------------------------------------- | ----------------- |
| `bonos`          | Servicios, bonos cargados por el entrenador y movimientos | identity          |
| `disponibilidad` | Huecos que abre el entrenador                             | —                 |
| `reservas`       | Reservar, cancelar y la decisión del entrenador           | los dos de arriba |
| `calendario`     | Vistas del cliente y agenda del entrenador                | los tres          |

## Criterios de aceptación

### bonos

1. El entrenador carga a un cliente un bono de un servicio con número de créditos
   y nota opcional (p. ej. «10 entrenos · pagado en efectivo»); queda un movimiento
   de «carga» con autor y fecha. Puede ajustar a mano con motivo.
2. El entrenador marca si un cliente tiene **seguimiento activo**; con él, el cliente
   dispone de 120 min al mes para reservas de seguimiento.
3. El cliente ve sus créditos restantes por servicio y los minutos de seguimiento
   que le quedan este mes; nunca ve los de otros clientes.
4. Todo cambio de saldo es un movimiento (carga, consumo, devolución, ajuste) y el
   saldo es la suma de sus movimientos; no se borran movimientos.

### disponibilidad

5. El entrenador abre huecos: día, hora de inicio, duración (por defecto 60 min) y
   qué servicios admite (entreno personal, masaje deportivo, seguimiento o varios). Puede repetir un
   hueco semanalmente durante N semanas y cerrar huecos libres.
6. El cliente ve solo los huecos libres de los servicios que puede reservar; un hueco
   reservado no revela quién lo reservó.

### reservas

7. El cliente reserva un hueco libre eligiendo el servicio: un entreno personal gasta
   1 crédito; un seguimiento gasta la duración del hueco de su cupo mensual. Sin
   créditos o sin cupo no puede reservar y se le explica por qué.
8. Dos reservas simultáneas del mismo hueco: solo una gana (prueba de concurrencia);
   la otra recibe un error claro y no gasta nada.
9. El cliente puede pedir cancelar una reserva; **el entrenador decide** si devuelve
   el crédito o los minutos. El entrenador también puede cancelar él mismo
   (devolviendo) y marcar asistencia.
10. Notificaciones: el entrenador se entera de reservas nuevas y peticiones de
    cancelación; el cliente, de la decisión. Usan la campana existente.

### calendario

11. En el calendario expandido del cliente (Hoy) se ven sus sesiones del plan y sus
    reservas, y una acción «Reservar» que lista los huecos libres por día y servicio,
    con su saldo visible.
12. El entrenador tiene una agenda por día y semana con huecos libres y reservas, que
    **distingue entreno personal y seguimiento** a simple vista; desde ella abre
    huecos, cancela y decide cancelaciones. Desde la ficha del cliente («Datos del
    cliente» o una fila «Bonos») carga bonos y activa el seguimiento.
13. Diseño del ESPEC móvil, mobile-first, sin animaciones de entrada con desplazamiento.

### solicitudes de entreno personal y masaje deportivo

Petición del dueño del 1-1-2027: que nadie tenga que recordar a los clientes que les quedan
entrenos, sin abrirles un calendario. Al no tener local, las reservas directas se solaparían.
**Sigue reservando el entrenador**: el cliente solo pide.

- El cliente ve en Inicio y en «Mis citas» cuántos entrenos personales y cuántos masajes deportivos
  le quedan, los que ha usado este mes y los que tiene confirmados. «Usado» cuenta las citas del mes que gastaron crédito,
  también las que aún no han llegado.
- Si tiene saldo de los dos servicios elige cuál pide; con uno solo no se le pregunta. Un masaje solo
  gasta del bono de masajes y un entreno del de entrenos.
- Pide uno con un día (la app ofrece de mañana a 60 días), un momento (mañana, mediodía, tarde o le da igual) y una
  nota opcional. Pedir no aparta hora ni gasta crédito. No puede tener más solicitudes pendientes
  que créditos de ese servicio, y puede retirarlas mientras no tengan respuesta.
- El entrenador ve las pendientes en su Inicio y arriba de la Agenda, con el saldo y la nota. Acepta
  poniendo día, hora y duración, rechaza con un mensaje opcional o escribe por WhatsApp con el
  texto preparado. Al elegir el día ve las citas que ya tiene, y las horas ocupadas o ya pasadas no se ofrecen.
- Aceptar crea la cita, gasta 1 crédito y avisa al cliente, todo o nada. No hace falta haber abierto
  un hueco. **Nunca quedan dos citas a la misma hora**, aunque se acepten a la vez.
- El entrenador puede cambiar el día o la hora de una cita confirmada sin asistencia marcada. No toca
  el saldo y el cliente recibe un aviso. Un seguimiento no puede pasar a otro mes, porque se
  descuenta del cupo del suyo.
- Un hueco que abrió el entrenador vuelve a ofrecerse al mover o cancelar su cita, también si se usó
  para aceptar una solicitud a esa misma hora; el que nació con la cita se cierra con ella.
- Con la IA conectada: `ver_solicitudes_entreno`, `responder_solicitud_entreno` y
  `cambiar_hora_cita`.

### Para todos

14. Migraciones Prisma aditivas; contratos en `packages/shared`; e2e de permisos
    (un cliente no ve ni reserva por otro), saldo, concurrencia y cancelación.
15. Suites del móvil, la API, el paquete compartido y las e2e, typecheck y lint en verde.

## Límites

- Siempre: sin pagos en la app; saldos por movimientos; privacidad entre clientes.
- Preguntar antes: cobros online, caducidad de bonos, penalizaciones automáticas.
- Nunca: borrar movimientos de saldo; reservar sin crédito ni cupo.

## Supuestos (cambiables)

- El cupo de seguimiento son 120 min por mes natural, sin acumular.
- La duración por defecto de un hueco es 60 min.
- Los bonos no caducan.
- Las fechas y horas de agenda son de Europe/Madrid; repetir semanalmente conserva la hora local.
- El seguimiento se descuenta del mes de la cita. Una devolución vuelve a ese mismo mes, sin trasladar minutos al mes actual.
