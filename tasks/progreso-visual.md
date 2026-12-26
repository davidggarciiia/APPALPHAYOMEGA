# Qué mejoraría de la app

## Para quién y para qué

Un entrenador que está empezando necesita preparar su primera valoración y repetirla sin reconstruir la ficha de memoria. El cliente quiere saber qué ha cambiado, cuándo se midió y qué le queda por hacer. La prueba decisiva es abrir el progreso de una cuenta sin datos, registrar dos revisiones con el plicómetro y comparar lo publicado con fotos de la misma vista.

Esta ampliación de [seguimiento corporal](../SPEC-seguimiento-corporal.md) hereda sus reglas, comandos y límites, además de los de [SPEC](../SPEC.md) y el [mapa de capacidades](../CAPABILITY-MAP.md). Sigue el [flujo de Agent Skills](https://github.com/addyosmani/agent-skills) con esta auditoría como primer paso. El encargo delega las decisiones de diseño y excluye la entrevista.

## Diagnóstico inicial

| Recorrido      | Evidencia y decisión                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Primera semana | El registro diario y las tareas ya existen. El resumen de Progreso depende de varias consultas y un perfil con pocos registros puede ver mucho espacio vacío. Hacer visible lo que sí hay, su fecha y la acción disponible.                                                    |
| Fotografías    | La miniatura y el comparador eligen por separado la vista inicial. Pueden discrepar si hay fotos retiradas o varias poses. Usar la misma pareja al abrir la galería. Permitir ver diferencias en el mismo espacio de pantalla y mantener la retirada explícita.                |
| Mediciones     | Los ejes de Grafica redondean a un decimal incluso cuando hay centésimas. El detalle de una fila de composición abre todas las series. Ofrecer un seguimiento legible de la métrica elegida y explorar los periodos sin perder la historia.                                    |
| Plicómetro     | Cada punto de la plantilla admite cinco lecturas y un resultado adoptado. Revisar varios puntos exige recorrer todo el formulario. Facilitar la toma, la comprobación de pendientes y la comparación entre revisiones compatibles sin decidir el resultado por el profesional. |
| Entrenador     | La ficha y las tareas ya conocen la identidad y los permisos. Evitar destinos ambiguos y búsquedas repetidas al atender a una persona.                                                                                                                                         |
| Datos          | El cursor ordena por fecha, creación e identificador. Los índices no cubren todo ese orden y hay consultas de evolución sin desempate. Medir con PostgreSQL 17 y ajustar los accesos que lo justifiquen.                                                                       |

## Criterios de aceptación

1. Un cliente reconoce un dato aislado, dos puntos comparables o un histórico largo. Las fechas, unidades y diferencias son comprobables sin depender del color, del movimiento o de gestos finos. La pantalla respeta los indicadores y la procedencia.
2. La galería permite contrastar dos tomas de la misma pose, elegir otras fechas, ocultar las fotos y reconocer huecos, fallos y retiradas. Se conservan las reglas de acceso temporal. No se crean copias persistentes de las fotos desde la interfaz.
3. En una visita con pliegues, el entrenador ve qué ha medido y qué queda pendiente, trabaja con valores decimales y puede confirmar personalmente el dato de cada zona. Una revisión no copia resultados. La comparación respeta versión, unidad y fecha. No se inventan diagnósticos ni se modifican las fórmulas de composición corporal.
4. Una migración aditiva o una mejora de las consultas queda verificada sobre una base de pruebas exclusiva. No se modifican datos reales, roles ni los contratos de divulgación. Una corrección reemplaza su punto. Dos tomas simultáneas conservan un orden total.
5. Se comprueban los recorridos de cliente y entrenador, el acceso denegado a terceros, la accesibilidad de los controles y las exportaciones móviles. Las capturas usan datos ficticios. Se diferencian las pruebas web de los ensayos físicos pendientes.

## Decisiones de diseño y límites

Se prioriza una lectura dirigida por las fotografías y los cambios de cada medición. Un panel de gestión de centros, una clasificación entre clientes y las estimaciones a partir de imágenes no ayudan a esta consulta individual. Se conservan el acceso, la marca y la animación del rayo. No se crean vídeos explicativos, cuentas externas ni publicaciones. Las pruebas automáticas no reemplazan la validación del entrenador en consulta.

Referencias de trabajo para [controles alternativos al arrastre](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [descripciones de gráficos](https://www.w3.org/WAI/tutorials/images/complex/), [accesibilidad de React Native](https://reactnative.dev/docs/accessibility), [orden de los índices](https://www.postgresql.org/docs/17/indexes-ordering.html) y [planes de consulta](https://www.postgresql.org/docs/17/using-explain.html).

## Ampliación del encargo

- Ejercicios. Comprobar si se encuentran cuando el entrenador usa otros nombres o cambia el orden de las palabras, tanto al consultar como al prescribir. Hacer la selección útil para construir una sesión y poder revisar su ejecución.
- Dietas. Complementar las estructuras de 3 a 5 comidas y los platos e intercambios con distintas maneras de organizar la semana. Revisar la distribución antes de aplicarla y preservar los cambios del profesional. Ninguna plantilla sugiere cantidades, calorías o restricciones personales.
- Cartera. Revisar altas, seguimiento, acceso a cada ficha y pendientes de la semana para una sola persona que atiende a varios clientes. Facilitar priorizar y volver al trabajo sin perder contexto.

## Primera medición del histórico

Prueba local en PostgreSQL 17.12 con tablas temporales que incluyen los índices del esquema, 50 clientes ficticios, 1.000 filas por cliente, cuatro por fecha y dos por instante. Tras ANALYZE, mediana de 11 ejecuciones con EXPLAIN ANALYZE y BUFFERS después de 3 de calentamiento. Página de 51 pruebas por cliente ordenadas por fecha, creación e identificador en orden descendente. El índice de historial permite recorrer 8 bloques locales frente a 32 y evita ordenar las coincidencias. Tiempo del motor antes de aplicar la migración 0,222 ms y después 0,048 ms. En orden ascendente 0,318 ms y 0,040 ms. Son tiempos de una muestra local, no latencias de red ni de la app. Las medidas corporales ya se leían en 0,048 ms con el índice de cliente y fecha, por lo que conservan sus índices originales.

La migración 20261214010000_historial_pruebas es aditiva. Programar la creación del índice en una ventana de baja actividad por el bloqueo de escrituras. La versión anterior de la API sigue funcionando. Una reversión del código puede dejar el índice instalado. Si hiciera falta retirarlo, una migración posterior puede eliminar exclusivamente pruebas_fisicas_historial_idx.

## Auditoría de navegación y operaciones

La API, las migraciones y el contrato de [reservas](../SPEC-reservas.md) ya incluyen disponibilidad, bonos y citas. No se encontró un consumidor móvil. Conectar ambos lados respetando la decisión aprobada de que las citas las asigna el entrenador. La persona entrenada consulta las suyas y sus saldos. No se añaden cobros, penalizaciones, servicios futuros ni permisos. Las rutinas y las citas son conceptos distintos. Probar que una cita no cambia los resultados de una sesión y que la cancelación queda en el mes de la cita, con la decisión de devolución que tome el entrenador.

En el recorrido completo revisar acceso, recuperación, perfil, Hoy, agenda, Entreno, Plan, Nutrición, Progreso, avisos y la gestión profesional. Las referencias visuales y de interacción son los activos de Alpha & Omega, las pantallas deportivas elegidas anteriormente, [HeroUI Native](https://github.com/heroui-inc/heroui-native) y la [comparación de imágenes](https://github.com/sneas/img-comparison-slider). Mantener las cifras delante de los controles secundarios, acciones táctiles amplias, alternativa al arrastre, estados explícitos y una sola tarea principal por pantalla.

## Verificación intermedia de Progreso

Las pruebas específicas cubren centésimas, cambio de año, fechas coincidentes, intervalos inclusivos, selección por toque y botones, valor cero y movimiento reducido. La consulta de evolución se reutiliza al abrir composición. Se prueban la retirada de una foto con la galería abierta, duplicados, comparación de la misma vista, error de lectura, reintento, ocultación manual y tras pasar a segundo plano. Ante una denegación de acceso, Progreso quita datos y diálogos aun si el refresco era en segundo plano. Sin red, mantiene la última vista para esa cuenta.

Chrome aislado con la exportación web, respuestas simuladas y fotos generadas. Comprobados arrastre, teclado y botones en 394 px, detalle de serie claro en 320 px. Las pantallas verificadas de inicio de progreso, galería, superposición, ocultación y detalle no devolvieron infracciones en axe-core después de corregir las etiquetas del diálogo y el deslizador. Falta la validación con lector de pantalla en dispositivo. El recurso de encuadre es una guía estática local de 31.504 bytes. Las imágenes de prueba de seguimiento no se distribuyen en las cuentas reales.

## Verificación con navegador, API y PostgreSQL

Se aplicaron las migraciones a otra base local de pruebas para recorrer la aplicación exportada con Chrome, NestJS y el almacén local. La entrega de correo está sustituida por un doble sin capacidad de enviar. Las personas, citas y medidas son ficticias. En este recorrido no se simulan las respuestas de la API. Se usa una conexión al servidor de pruebas local desde la exportación web.

- Ficha profesional. Abrir la plantilla, pegar cinco nombres de pliegues, asignar lateralidad, revisar, guardar la plantilla e iniciar una visita. Se guardó la medición del primer día y se publicó. En la segunda visita se compararon solo valores compatibles. El campo nuevo quedó vacío hasta la escritura. Como cliente se consultó la lista antes y después de publicar la revisión. Solo se recibieron una y dos publicaciones respectivamente, sin las notas internas ni el borrador.
- Se redujeron las lecturas repetidas al abrir cada destino. En Valoraciones se conserva una lectura del perfil previo al editor, de las nueve que realizaba la ficha completa. En la prueba se volvió a la ficha para comprobar la actualización del listado. Sesiones, Progreso y Molestias usan únicamente su subconjunto del resumen.
- En la ficha se registró un bono de 8 créditos tras marcar cobro externo, se activó seguimiento y se abrieron tres huecos semanales. La primera reserva redujo el saldo a 7. Cancelarla con devolución lo dejó en 8, verificado de nuevo con la cuenta del cliente. El mismo hueco se reasignó a seguimiento, consumiendo 60 de los 120 minutos del mes. Los movimientos se comprobaron desde ambos perfiles.
- El cliente abrió su cita desde Hoy, el mes y la semana de Plan. Con una cita y un entrenamiento el mismo día se ofrecen ambos. El rayo abre las citas cuando no hay sesión prioritaria. Solo el entrenador tiene controles de modificación. La ruta de cliente ignora cualquier identidad proporcionada en la URL y el nombre de la persona en una reserva se obtiene de la cartera consultada.
- La agenda incluye una fila por cita, también tras cancelación. Solo aparecen huecos libres además de las citas. Aplicar una carga, ajuste, apertura o asignación reutiliza la operación ante un fallo sin respuesta si se reintenta desde la misma hoja. Tras salir se debe consultar el saldo o la agenda. No existe cola de cobros ni de citas en el dispositivo.

## Comprobaciones de los tres perfiles

- El entrenador puede abrir Visitas y fotos aunque solo haya valoraciones de pliegues. El cliente distingue las fechas comunes y las fechas individuales. La comparación con la toma anterior conserva el historial entero. La pantalla inicial muestra la fotografía de salida y ofrece los registros habilitados.
- Se comprobó la exportación web con los datos ficticios del servidor local. En Chrome, axe no informó de incidencias en Composición, Visitas y fotos, Seguimiento a 394 px ni en el primer acceso a Progreso en marfil a 320 px. Se corrigió la etiqueta de los controles de frecuencia tras la primera revisión. Las capturas complementarias de nutrición, entrenamiento y galería usan datos de demostración.
- Pasaron 553 pruebas unitarias de API, 599 HTTP y 73 del contrato compartido. La cobertura de 41 servicios y guardas alcanza 96,60 % de líneas, 94,67 % de sentencias, 98,65 % de funciones y 87,38 % de ramas. Se comprobó el tipado y la generación de los paquetes para web, Android e iOS. Los paquetes nativos son una prueba de compilación con un destino de API de demostración.
- La revisión de móviles detectó errores de coincidencia de claves, salida de recuperación, orden y nombres duplicados en la cartera de nutrición y accesibilidad. Tras las correcciones pasaron las 142 pruebas de las nueve suites seleccionadas. No se comprobó una cámara física, el rendimiento de un móvil real, los lectores de pantalla nativos ni el envío de correo de producción.
- Tras corregir los dos casos de contraseña, la ejecución completa pasó con 2.273 pruebas. Se añadieron seis casos para impedir la exposición de datos tras el cambio de cliente o la retirada de permisos y proteger los cambios sin guardar. En la última ejecución pasaron las 2.279 pruebas de las 189 suites móviles. También pasaron el control de tipos, ESLint y Prettier.
- En la exportación final se comprobó la edición sin guardar del seguimiento. Continuar la edición mantuvo la modificación y descartarla recuperó el valor del servidor. Al abrir el gráfico de un pliegue se pudo tocar la primera fecha y regresar con el botón de avance. Las tres vistas comprobadas en este recorrido no presentaron incidencias en axe. Las exportaciones de Android e iOS se repitieron después del ajuste de accesibilidad.
- No se detectaron dispositivos físicos ni emuladores conectados. La base local de verificación quedó detenida. La migración no está aplicada a producción.
