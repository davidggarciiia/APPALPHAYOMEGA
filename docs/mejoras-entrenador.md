# Entrenador y fotos de progreso

## Objetivo de uso

Al abrir Inicio, el entrenador necesita localizar un cliente, detectar una molestia o un descenso y consultar la serie que lo explica. En una revisión quiere saber qué vistas ha recibido, cuáles faltan y comparar dos tomas de la misma vista. En el móvil de un cliente, elegir una foto debe dejar margen para comprobarla y repetirla antes de enviarla.

## Decisiones de diseño

- El panel semanal conserva su intervalo, el resumen de sesiones, los filtros y la búsqueda. El acceso a las fotos va junto a la agenda. Consultar el entrenamiento no descarga fotos ni enlaces.
- La bandeja se abre bajo demanda. Primero se ven los envíos por revisar, después las vistas con plazo vencido y el resto de la cartera. Cada persona aparece una vez. Los filtros y la búsqueda operan sobre la lista ya cargada.
- La ficha de fotos distingue solicitudes y comparación. Abrir la ficha no revela imágenes. Revisar requiere una acción explícita. Si faltan vistas se explica qué quedará fuera antes de cerrar.
- Se mantienen los temas negro y marfil, oro de lectura y de relleno diferenciados, tipografías de la app, controles de 44 puntos y alternativas al arrastre. Los estados de vacío, error y acceso denegado se muestran sin inventar actividad. Se comprueba a partir de 320 px.
- La fotografía editorial es ficticia y se distribuye separada de las imágenes privadas. Se conservan el emblema y la identidad existentes. No se toca el lanzamiento ni el trabajo 3D.

## Referencias

La separación de galería y registro en [wger](https://github.com/wger-project/wger) y la cartera con estado por persona de [openGymTrainer](https://github.com/acjoell/openGymTrainer) orientaron la navegación. La opción de ocultar previsualizaciones de [Ente](https://github.com/ente/ente/blob/main/docs/docs/photos/faq/security-and-privacy.md) ayudó a revisar la salida al segundo plano. El [comparador accesible de imágenes](https://github.com/sneas/img-comparison-slider) sirve de referencia para conservar controles además del gesto. Se reutilizan las piezas de Alpha & Omega, sin incorporar código ni datos de esos proyectos.

## Flujo de revisión

1. En **Inicio**, el número de sesiones y los motivos de atención siguen visibles. **Marcas** despliega a una persona en la lista compacta. El botón global sigue permitiendo verlas todas. Una serie abre el entrenamiento que la originó. **Ver todos** lleva directamente al progreso.
2. En **Fotos**, los contadores se refieren a personas. Un envío parcial puede aparecer tanto en **Por revisar** como en **En espera**. La lista muestra cada persona solo una vez, con las vistas disponibles, las que faltan y el plazo más próximo que aún aplica. El buscador admite palabras en cualquier orden y sin tildes.
3. En **Fotos de progreso**, abrir la ficha consulta el perfil y las solicitudes. Solo se piden enlaces temporales al pulsar **Ver foto** o **Comparar fotos**. **Anterior** y **Siguiente** recorren la solicitud por vista, saltándose las retiradas. Se conserva el acceso a la visita para incorporar fotos si hay una valoración abierta.
4. Si faltan vistas al revisar, aparece una segunda confirmación. El historial está plegado y conserva las 50 últimas revisiones por fecha de creación de la solicitud. Una solicitud abierta sigue visible aunque sea anterior a ese límite.
5. Se puede repetir la selección de vistas o pedir las cuatro. Los atajos de plazo usan fechas de calendario. Una foto de galería admite indicar cuándo se tomó. La vista previa se puede descartar antes del envío. Al volver del segundo plano hay que revelar las fotos otra vez.
6. La comparación solo mezcla fechas dentro de la misma vista. Se puede comparar el inicio y la última toma, las dos últimas fechas distintas o elegirlas manualmente. El deslizador conserva las alternativas por pulsación, las flechas y las teclas Inicio y Fin.

## Contrato y compatibilidad

- El único recurso nuevo es `GET /seguimiento/bandeja-fotos`. Requiere el rol de entrenador. La respuesta incluye el identificador, nombre, apellidos, número de vistas recibidas en solicitudes abiertas, número de vistas pendientes, plazo aplicable y fecha de la última foto disponible de cada cliente activo. No contiene rutas de almacenamiento, enlaces temporales, texto de solicitudes o contactos. La respuesta indica `private, no-store`.
- El contrato se valida en el servidor y en la aplicación con `BandejaFotosSchema`. Si la API todavía no dispone del recurso, la app enlaza con la cartera y mantiene las vías anteriores de consulta.
- Las pantallas anteriores conservan sus rutas. El cliente conserva el control del envío y la autorización por imagen. Reintentar una operación conserva su identificador.
- Se mantienen las dependencias, las migraciones, la configuración de publicación y los modelos 3D del punto de partida. Es una rama de desarrollo offline, sin remoto y sin credenciales de despliegue. La fotografía incluida en la aplicación pesa menos de 12 KB.

## Lectura del resumen semanal

La API hace cuatro consultas por lote para una cartera no vacía, independientemente del número de clientes. Se obtiene la información de sesión enviada mediante una consulta parametrizada de PostgreSQL. Se valida con los esquemas compartidos la parte que necesita el cálculo. Solo cuenta la mejor serie válida de cada ejercicio compuesto del bloque principal. Se preservan las sesiones sin marca que interrumpen una tendencia.

El proceso mantiene temporalmente como máximo 4096 cálculos por sesión, sin almacenar los resultados completos ni los borradores. El límite afecta a la reutilización, no al historial que participa en los récords. Cada petición vuelve a comprobar cartera, propietario, estado de envío y fecha de agenda. La consulta recupera el documento de nuevo si cambia la versión de fila. Se usa [xmin de PostgreSQL](https://www.postgresql.org/docs/17/ddl-system-columns.html) solo para la vida de esta memoria local, de hasta cinco minutos. No se guarda como identificador permanente ni se comparte entre procesos. Una instancia nueva empieza en frío.

Las pruebas incluyen modificación de una sesión histórica, vaciado por inactividad, límites de memoria, baja de un cliente, cambio de fecha, solicitudes parciales y errores de permisos. Se verifican por separado la latencia en frío y las consultas posteriores frente al mismo conjunto de datos sintéticos.

## Medición local del resumen

Comparación con el commit `7346355f` en la misma máquina, Node 24.19 y PostgreSQL 17.12. Se midió la ejecución del servicio, no la red ni el dibujo de la pantalla. Se crearon 15 clientes ficticios, tres sesiones semanales por persona, cinco ejercicios y tres series por ejercicio. Las dos versiones leyeron los mismos datos, alternando el orden en cada ronda. Se comparó el JSON completo en todas las parejas. No hubo discrepancias.

| Sesiones | Base sin reutilización | Versión nueva en frío | Base en rondas repetidas | Versión nueva en rondas repetidas |
| --- | ---: | ---: | ---: | ---: |
| 360 en 8 semanas | 206,2 ms | 174,9 ms | 121,0 ms | 14,9 ms |
| 2340 en 52 semanas | 835,2 ms | 778,2 ms | 943,5 ms | 57,2 ms |

Cada celda es la mediana de siete rondas medidas después de dos de calentamiento. En frío se vació la memoria del servicio antes de cada lectura. No se vació la caché del sistema operativo ni la de PostgreSQL. El beneficio se concentra en los refrescos repetidos con historial estable. La primera consulta depende del volumen de historial y de la carga del equipo. No es una predicción de latencia en producción.
