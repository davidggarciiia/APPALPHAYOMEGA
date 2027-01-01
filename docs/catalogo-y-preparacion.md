# Catálogo y preparación de sesiones

## Qué se ve al buscar

La biblioteca tiene 1.383 ejercicios y **346 están a la vista**. El resto está retirado, no borrado: sigue en los planes que ya lo usan y el entrenador lo repone desde Ejercicios → Retirados.

- La selección está en `apps/api/src/catalogo-ejercicios/catalogo-esencial.ts`: los movimientos de un gimnasio normal, uno por material cuando cambia de verdad el ejercicio. Quedan fuera las variantes numeradas, los duplicados «hombre/mujer», las posturas de circo y casi todo lo que se hace sobre fitball o bosu.
- `node apps/api/dist/catalogo-ejercicios/reducir-catalogo.js` cuenta lo que retiraría; con `--confirmar` lo retira y con `--detalle` lo enumera. No toca lo que esté en un plan, una rutina guardada o una sesión, ni lo que haya creado el entrenador.
- Volver a cargar la biblioteca no repone lo retirado. Repetir `reducir`, en cambio, vuelve a retirar lo que el entrenador haya repuesto y aún no use: añádelo antes a la selección.

## Elegir entre muchos ejercicios

El entrenador necesita distinguir una variante de otra, incorporar varias sin perder el contexto y comprobar qué verá cada persona antes de publicar un plan. En una sesión larga también importa localizar la serie exacta, incluso si un mismo ejercicio se repite en dos bloques.

- El catálogo y el selector usan una lista virtualizada. La búsqueda y los filtros se ejecutan por páginas. Al cambiar una consulta se anula la anterior y se bloquean las filas antiguas hasta que llegue el resultado correcto.
- El nombre completo y el grupo siguen disponibles. Una coincidencia por nombre completo admite foto del movimiento. El resto de las filas muestra una referencia del equipo, un icono o la zona muscular. El equipo se reconoce por el nombre y nunca interviene en la búsqueda de marcas o la relación entre ejercicios.
- Abrir la técnica solicita la ficha del movimiento elegido. La lista conserva su desplazamiento y ajusta la fila si queda fuera de pantalla al crecer. Una acción manual de desplazamiento tiene prioridad.
- Dentro del registro, el buscador de la sesión es local y admite términos sin tildes. Las series y sus marcas se vinculan a la aparición concreta en la pauta. Dos prescripciones del mismo ejercicio pueden tener objetivos y estados diferentes.

## Imágenes de los ejercicios

Cada uno de los 1.383 lleva un fotograma de su propio vídeo 3D, con su postura, su material y su músculo. Las hace [`estampas.mjs`](../tools/animaciones-3d/README.md#imágenes-de-los-ejercicios).

## Mantener las fotos del PDF

Lo que sigue solo se usa en las rutinas en PDF y en los ejercicios que cree el entrenador, que no tienen vídeo. Una foto puede corresponder a varios nombres equivalentes. Las portadas son ilustrativas. La ficha de técnica y la pauta del entrenador siguen siendo las referencias para la ejecución.

La app incluye 73 fotos de movimientos y 12 de material con miniaturas locales de 168 px. La lista solicita la versión pequeña. El registro abre la imagen principal y el PDF carga los JPEG que necesita una sola vez por documento. En la app no se consultan los PNG originales.

Para incorporar otras fotos de movimiento, desde la raíz de la copia de desarrollo, sigue estos pasos.

1. Prepara un JPEG horizontal y un recorte WebP cuadrado con un identificador nuevo. Guárdalos en `apps/mobile/assets/color` y `apps/mobile/assets/color/mini` respectivamente.
2. Asocia solo nombres completos de la misma variante en `apps/mobile/src/entrenamiento/sesion/nombres-foto.json`. Mantén las diferencias de agarre, postura y equipo. Si falta información, deja que actúe la referencia del material o de la zona.
3. Ejecuta `node apps/mobile/scripts/indice-fotos.mjs` y luego `node apps/mobile/scripts/indice-fotos.mjs --check`. El generador comprueba el índice, los recursos y las colisiones de nombres. Añade ejemplos y contraejemplos a `foto-de-ejercicio.spec.ts`.
4. Prueba la portada y el selector en móvil. Comprueba el encuadre del PDF con su nombre más largo. Las doce asociaciones de material se mantienen en `apps/mobile/src/catalogo-ejercicios/fotos-material.ts` y tienen pruebas propias.

El mapa de nombres es local y no requiere migrar las fichas del usuario. Si se cambia un nombre y se pierde la equivalencia, la lista conserva el nombre nuevo y emplea la referencia de material o la zona disponible.

## Añadir los ejercicios frecuentes

En la biblioteca del constructor y de las plantillas, **Frecuentes** reúne hasta 24 movimientos publicados. El servidor solo calcula esta lista cuando se elige el filtro. Se consideran, por separado, los 12 últimos planes creados y las 12 últimas rutinas guardadas o modificadas por ese entrenador. Usar un movimiento varios días dentro del mismo documento cuenta una vez. Los empates se resuelven por uso más reciente, nombre e identificador.

La búsqueda dentro de esta selección se realiza en el dispositivo por nombre o grupo principal, sin distinguir tildes. Si falta un movimiento, **Buscar en todo el catálogo** conserva el texto. **Todos** permite cambiar de ámbito en cualquier momento. La lista conserva los ejercicios añadidos, el orden y el destino de la sesión.

`GET /ejercicios/indice/frecuentes` toma la identidad de la sesión del entrenador. La consulta de PostgreSQL devuelve directamente los campos del índice, sin leer imágenes ni enviar nombres de clientes, fechas, notas, cargas o el contenido de los planes al dispositivo. La selección se recalcula al abrirla. Se usa `private, no-store`. El selector conserva el catálogo normal si la ruta aún no está disponible.

## Crear y comprobar una pauta

1. **Rutinas** permite crear una plantilla de varios días. **Añadir ejercicios** abre una biblioteca donde se pueden incorporar varios movimientos. En la lista de la sesión queda el resumen de cada uno.
2. Al abrir una fila se editan cantidades y unidades, kilos, RIR, descanso y notas. Se pueden copiar series, quitar y deshacer. Al cambiar entre repeticiones, tiempo y distancia se vacía la cantidad incompatible. **Listo** lleva al primer valor que falte.
3. En el constructor de un plan se puede elegir **Usar plantilla**, cancelar una lectura en curso o conservar los cambios propios al solicitar un reemplazo. La zona de acciones de cada ejercicio permite reordenar y quitar. El resto de bloques se presenta al desplegar **Otras partes de la sesión**.
4. **Ver como cliente** muestra los días y semanas. La prueba **Probar registro** reutiliza la entrada de kilos, repeticiones y RIR. Su estado solo existe en memoria. Al cerrarla se descarta, sin enviar un resultado, crear un borrador de cliente ni publicar el plan.
5. Mientras la sesión esté pendiente, la ficha del entrenador muestra la pauta y los objetivos de cada serie. Al llegar un resultado se sustituye por la revisión de la sesión enviada. No se solicita el borrador privado. Abrir una marca concreta de Inicio señala el ejercicio y la serie que la originaron.

## Lecturas y compatibilidad

- `GET /ejercicios/indice/pagina` valida filtros y acceso con las reglas del buscador completo. Devuelve identificador, nombre, grupo principal, grupos secundarios y estado. Omite las instrucciones y los recursos de la ficha completa.
- `GET /ejercicios/fichas/lote` permite al entrenador solicitar hasta 40 identificadores únicos por lote en el mismo orden. Las plantillas reutilizan las fichas ya cargadas. Se conserva la lectura individual para abrir una técnica y como alternativa en versiones anteriores del servidor.
- La ficha de progreso se divide en **Ejercicios**, **Seguimiento** y **Visitas y fotos**. En la prueba local, abrir el historial de un ejercicio pasó de nueve solicitudes a tres. Se cargan el perfil, los resultados y la fuerza. Las demás pestañas esperan hasta que se abran.

## Medición reproducible

Se preparó una base PostgreSQL de prueba con los tres orígenes locales del catálogo, sin copiar información de producción. Se serializaron las respuestas válidas con JSON en UTF-8 sin comprimir. En cada página se comprobaron el total, el orden, la identidad de cada fila y la igualdad de los cinco campos visibles. Las cantidades siguientes miden el cuerpo de los datos. No incluyen cabeceras, compresión HTTP ni tiempos de red.

| Consulta                                 | Fichas completas |    Índice |
| ---------------------------------------- | ---------------: | --------: |
| 1.388 ejercicios, 28 páginas             |      1.760.749 B | 256.495 B |
| Primera página, 50 ejercicios            |         66.099 B |   8.988 B |
| Búsqueda «press banca», 35 resultados    |         44.339 B |   6.550 B |
| Búsqueda «remo mancuerna», 12 resultados |         17.252 B |   1.481 B |

La lectura completa del índice requirió un 85,4 % menos de bytes que leer todas las fichas. Para la prueba de plantilla se compararon 40 lecturas individuales con un lote de 40 y coincidieron sus contenidos.

Con Chromium a 390 px se recorrieron las 28 páginas de 50 elementos como máximo. Se comprobaron 1.388 identificadores únicos y una consulta de ficha al desplegar el último ejercicio. En los puntos de muestreo se observaron hasta 54 filas montadas simultáneamente. Es una medición de ese recorrido, no un tope fijo para cualquier dispositivo.

[Registro y RIR](registro-de-pesos.md) · [Entrenador y fotos de progreso](mejoras-entrenador.md)
