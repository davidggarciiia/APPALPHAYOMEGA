# Entrenador y fotos de progreso

## Objetivo de uso

Al abrir Inicio, el entrenador necesita localizar un cliente, detectar una molestia o un descenso y consultar la serie que lo explica. En una revisión quiere saber qué vistas ha recibido, cuáles faltan y comparar dos tomas de la misma vista. En el móvil de un cliente, elegir una foto debe dejar margen para comprobarla y repetirla antes de enviarla.

## Decisiones de diseño

- El panel semanal conserva su intervalo, el resumen de sesiones, los filtros y la búsqueda. El acceso a las fotos va junto a la agenda. Consultar el entrenamiento no descarga fotos ni enlaces.
- La bandeja se abre bajo demanda. Primero se ven los envíos por revisar, después las vistas con plazo vencido y el resto de la cartera. Cada persona aparece una vez. Los filtros y la búsqueda operan sobre la lista ya cargada.
- La ficha da prioridad a **Hacer fotos** durante la visita. También permite pedirlas, revisar envíos y comparar fechas. Abrir la ficha no revela imágenes. Revisar requiere una acción explícita. Si faltan vistas se explica qué quedará fuera antes de cerrar.
- Se mantienen los temas negro y marfil, oro de lectura y de relleno diferenciados, tipografías de la app, controles de 44 puntos y alternativas al arrastre. Los estados de vacío, error y acceso denegado se muestran sin inventar actividad. Se comprueba a partir de 320 px.
- La fotografía editorial es ficticia y se distribuye separada de las imágenes privadas. Se conservan el emblema y la identidad existentes. No se toca el lanzamiento ni el trabajo 3D.

## Referencias

La separación de galería y registro en [wger](https://github.com/wger-project/wger) y la cartera con estado por persona de [openGymTrainer](https://github.com/acjoell/openGymTrainer) orientaron la navegación. La opción de ocultar previsualizaciones de [Ente](https://github.com/ente/ente/blob/main/docs/docs/photos/faq/security-and-privacy.md) ayudó a revisar la salida al segundo plano. El [comparador accesible de imágenes](https://github.com/sneas/img-comparison-slider) sirve de referencia para conservar controles además del gesto. Se reutilizan las piezas de Alpha & Omega, sin incorporar código ni datos de esos proyectos.

## Flujo de revisión

1. En **Inicio**, el número de sesiones y los motivos de atención siguen visibles. **Marcas** despliega a una persona en la lista compacta. El botón global sigue permitiendo verlas todas. Una marca abre el entrenamiento con el ejercicio correspondiente delante y señala la mejor serie. **Orden original** recupera la secuencia completa sin perder un comentario en curso. **Ver todos** lleva directamente al progreso.
2. En **Fotos**, los contadores se refieren a personas. Un envío parcial puede aparecer tanto en **Por revisar** como en **En espera**. La lista muestra cada persona solo una vez, con las vistas disponibles, las que faltan y el plazo más próximo que aún aplica. El buscador admite palabras en cualquier orden y sin tildes.
3. En **Fotos de progreso**, abrir la ficha consulta el perfil y las solicitudes. Solo se piden enlaces temporales al pulsar **Revisar**, **Ver foto** o **Comparar fotos**. **Anterior** y **Siguiente** recorren la solicitud por vista, saltándose las retiradas. Se conserva el acceso a la visita para incorporar fotos si hay una valoración abierta.
4. Si faltan vistas al revisar, aparece una segunda confirmación. El historial está plegado y conserva las 50 últimas revisiones por fecha de creación de la solicitud. Una solicitud abierta sigue visible aunque sea anterior a ese límite.
5. Se puede repetir la selección de vistas o pedir las cuatro. Los atajos de plazo usan fechas de calendario. Una foto de galería admite indicar cuándo se tomó. La vista previa se puede descartar antes del envío. Al volver del segundo plano hay que revelar las fotos otra vez.
6. La comparación solo mezcla fechas dentro de la misma vista. Se puede comparar el inicio y la última toma, las dos últimas fechas distintas o elegirlas manualmente. El deslizador conserva las alternativas por pulsación, las flechas y las teclas Inicio y Fin.

## Dos formas de hacer una foto

- Durante la sesión, el profesional abre **Fotos** y elige una persona. **Hacer fotos** abre la toma directa sin tener que preparar una solicitud ni abrir una valoración.
- Desde **Progreso**, la persona puede pulsar **Añadir fotos** cuando quiera. Si le han pedido unas vistas concretas, puede responder desde la solicitud. Una toma suelta no completa una petición por accidente.
- Ambos recorridos admiten cámara y galería. La persona que hace la foto elige una vista, comprueba la previsualización, puede repetirla y confirma expresamente **Guardar y compartir**. La aplicación propone la siguiente vista que falta. Las fotos ya enviadas quedan guardadas si se sale antes de terminar las cuatro.
- La ficha explica quién podrá ver la imagen. Una toma directa confirmada aparece para la persona y para el entrenador con acceso. En la comparación figura quién la aportó. Una foto profesional de una valoración conserva su publicación independiente. El cliente solo puede retirar las fotos que aportó personalmente.
- Si el cliente aporta una foto por iniciativa propia, la bandeja lo incluye en **Por revisar**. La ficha agrupa las fotos nuevas por separado de las solicitudes. Abrir la imagen y cerrar el visor la deja pendiente. **Marcar revisada** solo se habilita cuando se ha mostrado la foto elegida. La revisión afecta solo a esa foto, que se conserva en **Comparar fotos**. Las tomas directas hechas por el profesional no generan trabajo de revisión.
- Las pruebas usan personas inventadas. Las fotos de muestra de la galería de entrega no forman parte del catálogo de clientes ni se distribuyen en la aplicación.

## Contrato y compatibilidad

- `GET /seguimiento/bandeja-fotos` requiere el rol de entrenador. La respuesta incluye el identificador, nombre, apellidos, número de vistas recibidas en solicitudes abiertas, número de vistas pendientes, número de fotos directas del cliente por revisar si hay alguna, plazo aplicable y fecha de la última foto disponible de cada cliente activo. No contiene rutas de almacenamiento, enlaces temporales, texto de solicitudes o contactos. La respuesta indica `private, no-store`.
- El contrato se valida en el servidor y en la aplicación con `BandejaFotosSchema`. Si la API todavía no dispone del recurso, la app enlaza con la cartera y mantiene las vías anteriores de consulta.
- Las rutas de solicitud y valoración anteriores siguen disponibles. En la petición de subida se admite además `destino: { tipo: "progreso" }`. El servidor deduce la autoría de la sesión, valida el destinatario activo, verifica el alcance de acceso y comprueba el destino al reintentar la operación. Una subida pendiente no aparece en la comparación.
- La migración `20261226190000_fotos_progreso_directas` agrega el indicador `progresoDirecto` a `medios_fotos`, con valor falso para los datos anteriores. Ajusta dos restricciones. La aplicación de esta migración precede a la API de fotos directas. La reversión en `apps/api/prisma/rollback/fotos_progreso_directas.sql` se detiene si quedan tomas directas. Se probó en una copia de tabla temporal, con y sin tomas directas.
- La segunda migración, `20261226204000_revision_foto_directa`, añade `revisadaDirectaEn`, una restricción de coherencia y un índice parcial de las fotos pendientes. Ambas migraciones deben estar presentes para usar esta versión del servidor. Si hiciera falta revertirlas, se comienza por `apps/api/prisma/rollback/revision_foto_directa.sql`. La reversión se bloquea si existen revisiones. Se comprobó en una tabla temporal con 17 fotos y con dos revisiones simuladas.
- La ficha del entrenador usa `GET /seguimiento/clientes/:clienteId/solicitudes-fotos?directas=1`. Devuelve como máximo 20 fotos pendientes, las más antiguas primero, y señala si quedan más. Solo entrega identificador, vista, etiqueta y fecha de cada foto. La consulta habitual sin el parámetro conserva su respuesta. La API rechaza la cola de revisión para cuentas de cliente.
- `POST /seguimiento/clientes/:clienteId/solicitudes-fotos/directas/:medioId/revision` exige rol de entrenador, cliente activo y foto directa del cliente confirmada y disponible. Dos confirmaciones simultáneas conservan una sola fecha. Una retirada, una foto propia del profesional o una foto de otra ficha no se puede revisar por esta vía.
- Las dependencias y la configuración de publicación se conservan. Es una rama de desarrollo sin remoto y sin credenciales de despliegue. La selección en color suma 3 094 605 bytes en 89 imágenes principales y 317 266 bytes en 85 miniaturas. Las cuatro fotos editoriales no necesitan una segunda versión en las listas. Los originales destinados a campañas se conservan fuera del paquete móvil.
- [Registro de pesos y esfuerzo](registro-de-pesos.md) explica el recorrido de la persona y el acceso a referencias. [Catálogo y preparación de sesiones](catalogo-y-preparacion.md) explica la carga de fichas y la prueba del plan como cliente.

## Identidad de la sesión

La app del entrenador pide `GET /entrenamiento/sesiones/:id?identificar=1`. La respuesta añade únicamente `nombreCliente` a la sesión pública. El servidor obtiene nombre y apellidos de la persona de la agenda. Para esta lectura no selecciona el resultado ni el borrador. El resultado enviado mantiene su propia autorización. No hay una petición adicional de perfil desde el móvil.

La cabecera y el campo de comentario usan el nombre recibido de la API. Se comprobó el acceso a la misma sesión sin nombre en el enlace y con un nombre anterior. La lectura sin parámetro conserva el contrato anterior. Si el servidor aún no devuelve el nombre, se conserva la referencia de la pantalla de origen cuando la hay.

## Comparación al revisar una marca

La sesión enviada muestra **Anterior** junto al ejercicio cuando existe una referencia. Al desplegarla se ven las marcas de hasta tres sesiones, con kilos, repeticiones y esfuerzo si se registró. El RIR final del ejercicio se diferencia del RIR de la mejor serie. Una sesión sin resultado comparable corta la tendencia. Las series de calentamiento quedan fuera.

`GET /entrenamiento/sesiones/:id/comparacion` trabaja con la sesión enviada y hasta 59 anteriores del mismo cliente que comparten movimientos. El orden se basa en el día de agenda, la hora de envío y el identificador de sesión. Al revisar una fecha pasada no se incorporan sesiones futuras. Solo el entrenador puede consultar esta ruta. Si una versión anterior de la API responde 404, la pantalla calcula la comparación con los resultados anteriores ya disponibles en esa versión.

Con datos locales ficticios, la lectura del historial completo para esta vista traía 12 resultados y ocupaba 38 333 bytes de JSON sin comprimir. La comparación de los tres movimientos de la sesión ocupó 1076 bytes, un 97,2 % menos en este caso. Se verificó la misma presentación forzando la respuesta 404 en el entorno de pruebas.

## Lectura del resumen semanal

La API hace cuatro consultas por lote para una cartera no vacía, independientemente del número de clientes. Se obtiene la información de sesión enviada mediante una consulta parametrizada de PostgreSQL. Se valida con los esquemas compartidos la parte que necesita el cálculo. PostgreSQL devuelve como máximo una serie válida por posición de la pauta para los ejercicios compuestos del bloque principal. Se preservan las sesiones sin marca que interrumpen una tendencia.

El proceso mantiene temporalmente como máximo 4096 cálculos por sesión, sin almacenar los resultados completos ni los borradores. El límite afecta a la reutilización, no al historial que participa en los récords. Cada petición vuelve a comprobar cartera, propietario, estado de envío y fecha de agenda. La consulta recupera el documento de nuevo si cambia la versión de fila. Se usa [xmin de PostgreSQL](https://www.postgresql.org/docs/17/ddl-system-columns.html) solo para la vida de esta memoria local, de hasta cinco minutos. No se guarda como identificador permanente ni se comparte entre procesos. Una instancia nueva empieza en frío.

Las pruebas incluyen modificación de una sesión histórica, vaciado por inactividad, límites de memoria, baja de un cliente, cambio de fecha, solicitudes parciales y errores de permisos. Se verifican por separado la latencia en frío y las consultas posteriores frente al mismo conjunto de datos sintéticos.

## Medición local del resumen

Comparación con el commit `7346355f` en la misma máquina, Node 24.19 y PostgreSQL 17.12. Se midió la ejecución del servicio, no la red ni el dibujo de la pantalla. Se crearon 15 clientes ficticios, tres sesiones semanales por persona, cinco ejercicios y tres series por ejercicio. Las dos versiones leyeron los mismos datos, alternando el orden en cada ronda. Se comparó el JSON completo en todas las parejas. No hubo discrepancias.

| Sesiones           | Base sin reutilización | Versión nueva en frío | Base en rondas repetidas | Versión nueva en rondas repetidas |
| ------------------ | ---------------------: | --------------------: | -----------------------: | --------------------------------: |
| 360 en 8 semanas   |                90,5 ms |               53,9 ms |                  62,5 ms |                            8,8 ms |
| 2340 en 52 semanas |               909,4 ms |              501,5 ms |                 731,2 ms |                           55,1 ms |

Cada celda es la mediana de siete rondas medidas después de dos de calentamiento. En frío se vació la memoria del servicio antes de cada lectura. No se vació la caché del sistema operativo ni la de PostgreSQL. El beneficio se concentra en los refrescos repetidos con historial estable. La primera consulta depende del volumen de historial y de la carga del equipo. No es una predicción de latencia en producción.

## Cuánto se lee al abrir la semana

La consulta conserva los resultados de la parte principal agrupados por posición de la pauta. Si un ejercicio aparece dos veces, se reúnen las dos candidatas. La carga decide primero. Si coincide, se comparan las repeticiones. A igualdad de ambas, se conserva la primera en orden de prescripción y su RIR, incluso si es cero. El orden de envío de las filas no altera la marca.

Se comparó esta lectura con la revisión intermedia `73dab99`, que ya reutilizaba resultados pero pedía a la base de datos todas las series de fuerza realizadas en la sesión. En cada pareja se vació la memoria del servicio antes de medir. Los bytes son la suma de las proyecciones JSON que entrega PostgreSQL, sin las demás columnas ni la cabecera del protocolo. La respuesta destinada al teléfono fue idéntica en las dos versiones.

| Situación de prueba                                    | Proyección intermedia | Proyección final | Servicio intermedio | Servicio final |
| ------------------------------------------------------ | --------------------: | ---------------: | ------------------: | -------------: |
| 360 sesiones con bloques y unidades mixtas             |             645.120 B |        111.960 B |             60,1 ms |        49,3 ms |
| 360 sesiones de 5 ejercicios y 3 series                |           1.449.000 B |        296.640 B |            104,1 ms |        73,5 ms |
| 15 sesiones de 40 ejercicios y 30 series por ejercicio |           4.984.725 B |        152.880 B |            367,1 ms |       147,9 ms |

El último caso es una prueba de capacidad con 1.200 series por sesión ficticia. Sirve para detectar lecturas excesivas, no representa una rutina de entrenamiento. Se compararon nueve parejas por caso, con las dos primeras de calentamiento. Las pruebas de integración añaden empates con RIR distintos, ejercicios repetidos, sesiones sin marca y resultados en orden inverso.
