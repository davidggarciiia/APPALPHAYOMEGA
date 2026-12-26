# Registro de pesos y esfuerzo

## Necesidad recogida el 26 de diciembre de 2026

Al apuntar los kilos costaba distinguir los ejercicios. La identidad del movimiento tiene que seguir clara después de un descanso, incluso cuando hay nombres parecidos o el mismo movimiento aparece dos veces. El entrenador debe poder revisar lo que realmente se hizo y con qué esfuerzo.

## Recorrido de la persona

1. **Entrar en una sesión** abre el registro guiado. La portada reúne nombre, posición y acceso a la técnica. En una pantalla panorámica alta, la foto se ajusta al lado derecho para que el movimiento siga visible. Con al menos 640 píxeles de ancho y menos de 525 de alto, la vista se divide en dos columnas. A la izquierda quedan el ejercicio y la serie. A la derecha, los valores y el registro. Si el tamaño de letra del sistema supera el 120 %, se conserva la distribución de una columna. Tocar el nombre abre el listado por bloques. En sesiones largas se puede buscar con o sin tildes y limitar la lista a lo pendiente.
2. **Elegir la serie** deja juntos peso, repeticiones y esfuerzo. En un ejercicio por tiempo o distancia cambia la unidad. Si la pauta es sin carga, se ocultan los kilos. Los botones laterales ajustan el valor y tocar el número abre la escritura directa. Se puede usar coma o punto.
3. **Consultar el objetivo** abre la pauta y el historial de la serie. Repetir copia carga y cantidad compatibles y deja que la persona valore el esfuerzo de esta serie. Los valores propuestos y los pesos de partida exigen una acción explícita para marcar una serie hecha.
4. **Registrar** pasa a la siguiente serie pendiente del mismo movimiento. Al acabarlo se muestra el nombre del siguiente antes de cambiar. Se puede deshacer, corregir, omitir, cambiar de orden o volver a la tabla. Mientras una cifra manual sea inválida se puede corregir o descartar sin conservar un prefijo accidental.
5. **Terminar y enviar** conserva la revisión y el envío explícitos. El entrenador ve la ejecución, el objetivo y el RIR cuando se anotó. Un borrador y un ensayo del entrenador quedan fuera de los resultados enviados.

## RIR por serie

El RIR expresa cuántas repeticiones más creía poder hacer la persona. Tras hacer ocho y estimar que quedaban dos se marca **2**. La escala va de 0 a 5+. El extremo 5+ se almacena como 5. Un cero es una respuesta válida. Tocar otra vez la opción elegida o quitar la selección devuelve el esfuerzo a sin registrar. La falta de un dato nunca se presenta como cero.

La opción explícita del entrenador tiene prioridad. Puede pedirlo en cada serie, solo al acabar el ejercicio o desactivarlo. Al terminar el ejercicio, el dato queda en la última serie realizada, excluyendo omisiones. Los ejercicios anteriores sin preferencia muestran RIR en trabajo por repeticiones o con un objetivo de RIR. Las nuevas filas principales del constructor lo piden por serie. El registro es opcional, aun con un objetivo. Se mantiene la forma de los resultados y borradores anteriores.

El RIR final se guarda cuando queda resuelto el ejercicio. Si se recupera una serie omitida, se vuelve a calcular dónde corresponde el esfuerzo final. No se envían dos RIR ni se arrastra el del cierre anterior a otra serie. En una sesión de nueve series se combinaron las tres modalidades y se comprobó el resultado desde el entrenador. Solo tenían RIR la tercera serie del primer ejercicio y las tres del último. El valor cero se conservó como dato válido.

## Evitar cruces de datos

- La ficha de catálogo identifica el movimiento. La aparición en la pauta identifica el bloque concreto y cada serie tiene su propia clave. La búsqueda y las imágenes nunca se usan para enlazar resultados.
- Si se repite un movimiento se ve su posición y la primera serie pautada. En la prueba local había dos apariciones de press de banca, una de 42,5 kg × 8 y otra de 27,5 kg × 12. Se podían editar de manera independiente.
- Las referencias históricas requieren una coincidencia inequívoca en la misma sección. Un calentamiento no sustituye al bloque de trabajo. Las sugerencias de progresión se omiten cuando se repite el ejercicio en la pauta o el resultado de referencia.
- El resumen del entrenador permite abrir la marca elegida. Conserva todas las filas y ofrece volver a la secuencia original sin perder un comentario por enviar.

## Apoyo al registro

`GET /entrenamiento/sesiones/:id/apoyo` comprueba la cuenta propietaria y devuelve datos por aparición, incluida la zona muscular cuando está disponible. Antes de aplicar la respuesta se comprueban la sesión, la revisión de la pauta y la fecha. Una petición anterior se cancela al cambiar de sesión. El fallo de esta ayuda no bloquea la edición local. Ante un 404 se conserva la vía de consulta antigua, que descarta las coincidencias dudosas.

La prueba con cinco movimientos utilizó la misma cuenta y sesión ficticias. Se forzó un 404 de la ruta nueva para ejecutar la compatibilidad con el servidor anterior. Se contaron solo las respuestas válidas para las referencias, sin contar ese 404, el inicio de sesión ni la descarga de la propia sesión.

| Referencias por sesión | Solicitudes | Bytes de JSON sin comprimir |
| ---------------------- | ----------: | --------------------------: |
| Consulta anterior      |           7 |                      58 953 |
| Consulta conjunta      |           1 |                       3 209 |

La diferencia de tamaño fue del 94,6 % en ese escenario. Depende de la pauta y del historial disponible.

## Comprobaciones de regresión

- Probar una serie con carga decimal, RIR 0, RIR 5+, sin RIR, con RIR final y con el registro del esfuerzo desactivado.
- Corregir una serie hecha, repetir peso y cantidad, descartar texto incompleto, omitir una serie y reanudar después de salir.
- Intercalar una variante con barra, una con mancuernas y dos apariciones distintas del mismo ejercicio. Confirmar que no se mezclan las unidades, la carga o los objetivos.
- Verificar la revisión desde una marca de la tercera fila, la vuelta al orden original y el acceso del cliente solo a sus sesiones.
- Revisar también teclado, 320 px, tema marfil, ampliación de texto y movimiento reducido. La prueba web complementa las pruebas nativas con dependencias simuladas. El teclado del sistema, la cámara y los lectores de pantalla siguen necesitando una pasada en dispositivo.

## Rutina en papel

El entrenador puede exportar la pauta sin publicarla. En las sesiones que caben en una página, si hay espacio suficiente para todas las series, el PDF deja una tabla para anotar fecha, kilos, resultado y RIR. El resultado se expresa en repeticiones, segundos o metros según la serie. La tabla respeta el orden de los bloques y conserva por separado dos apariciones del mismo ejercicio.

Con RIR por serie hay una casilla por fila. Con RIR al finalizar solo hay una al final del ejercicio. Si se desactiva, las filas quedan sin casillas de esfuerzo. El documento conserva el objetivo de la pauta aunque no se pida una respuesta. Los planes largos mantienen su paginación sin hojas adicionales para tablas incompletas. La ayuda muestra la escala de 0 a 5+ y un ejemplo. Las anotaciones a mano no se sincronizan con la aplicación.
