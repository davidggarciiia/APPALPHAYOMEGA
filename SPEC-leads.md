# Spec: leads del formulario público

Estado: contrato en `packages/shared/src/leads.ts` y servidor en `apps/api/src/leads/`.
**La base jurídica y la retención están pendientes de revisión legal.**

## Objetivo

Quien llega desde el Instagram del entrenador deja sus datos con los mínimos toques
posibles. El entrenador lo ve en la app, le escribe y anota en qué quedó.

Un lead no es un cliente ni tiene cuenta: su tabla no se relaciona con ninguna otra.

## Qué se recoge

- Obligatorio: nombre, teléfono y al menos un interés.
- Opcional: nivel, edad (14–99) y la etiqueta de campaña del enlace (`origen`, `campana`).
- Nunca: correo, dirección, lesiones ni texto libre. Es lo justo para responder, y así
  nadie cuenta su salud en un formulario abierto. La IP solo se usa en memoria, para el límite.

## Flujo y permisos

| Ruta                | Quién      | Qué hace                                                        |
| ------------------- | ---------- | --------------------------------------------------------------- |
| `POST /leads`       | cualquiera | Guarda el envío. Responde siempre `201 {}`, sin datos           |
| `GET /leads`        | entrenador | Páginas de 50, más recientes primero, con recuento por estado   |
| `PATCH /leads/:id`  | entrenador | Cambia estado y nota. `contactadoEn` guarda solo la primera vez |
| `DELETE /leads/:id` | entrenador | Borra la fila de verdad                                         |

Estados: `nuevo`, `contactado`, `cliente` y `descartado`. Los demás roles reciben 403.

## Duplicados

1. Un teléfono tiene como mucho un lead abierto (`nuevo` o `contactado`); lo garantiza un
   índice único parcial, también con envíos simultáneos.
2. Si vuelve a escribir, se unen los intereses, se actualiza lo que traiga, vuelve a `nuevo`
   y sube en la lista. Se conservan la nota y la primera fecha de contacto.
3. Con el lead anterior cerrado se crea otro. Reabrir el viejo responde 409 mientras haya
   uno abierto con ese teléfono.
4. Repetir el último envío (`operacionId`) no cambia nada. Si la persona corrige un dato
   después de enviar, el formulario debe usar un `operacionId` nuevo.

## Límites contra el abuso

- 5 envíos por dirección y 100 en total cada 10 minutos; después, 429 con
  `reintentarEnSegundos`. Los rechazados por validación no cuentan.
- El contador vive en memoria: vale para una sola instancia. Detrás de un proxy hay que
  definir `API_PROXIES_CONFIABLES`; si no, todo el mundo comparte los 5 envíos.
- Campo trampa `web`, invisible para las personas: con contenido se responde 201 sin guardar.
- Los logs nunca llevan nombre ni teléfono, tampoco cuando falla la base.

## Privacidad (pendiente de revisión legal)

- Base prevista: responder a quien pide información. Por eso no hay casilla; el formulario
  dice quién responde y para qué, y enlaza a la política de privacidad.
- Los datos no se usan para publicidad ni se ceden. Otro uso exigiría un permiso aparte.
- Retención: de momento, el entrenador borra a mano. Falta decidir un plazo automático.
- Quien pida que se borren sus datos: se eliminan todas sus filas. Las copias de seguridad
  conservan lo borrado hasta que caducan.
