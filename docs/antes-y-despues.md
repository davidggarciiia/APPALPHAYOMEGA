# La copia de Codex frente a la versión actual

- **Antes:** la copia de Codex del 27 de diciembre de 2026 (`e0d93d8`).
- **Ahora:** `main` a 1 de enero de 2027 (`ff36a96`). Incluye todo lo de Codex y lo hecho después.

## Velocidad

La misma web, los mismos datos y el mismo ordenador para las dos versiones. Chrome imita un móvil
con cobertura floja (1,6 Mb/s, 150 ms de respuesta) y un procesador cuatro veces más lento. Son
medianas de siete vueltas alternadas. Sirven para comparar las dos versiones: no predicen lo que
tarda un teléfono concreto.

| Primera visita                   |   Antes |   Ahora |
| -------------------------------- | ------: | ------: |
| Algo en pantalla                 |   5,7 s |   0,5 s |
| Formulario de entrada            |   8,1 s |   5,2 s |
| Inicio del cliente, con datos    |   9,0 s |   6,5 s |
| Inicio del entrenador, con datos |   9,1 s |   6,6 s |
| Descarga del Inicio del cliente  | 1,42 MB | 0,88 MB |

Lo que se ve al medio segundo es la pantalla de espera con el logo, no el contenido.

El resumen semanal del entrenador no se carga en la versión antigua con la API actual, que
responde con más datos. Por eso la fila del entrenador mide hasta «Pendientes de activar», que sale
en las dos.

**En la segunda visita no hay mejora:** las dos tardan alrededor de un segundo y medio, porque el
navegador ya tiene los archivos.

| Otras medidas                                           |   Antes |   Ahora |
| ------------------------------------------------------- | ------: | ------: |
| Salto al cargar el Inicio del entrenador, 1.ª visita \* |   0,214 |   0,120 |
| Lo mismo en la 2.ª visita \*                            |   0,204 |   0,025 |
| Salto al cargar el Inicio del cliente, 1.ª visita \*    |   0,027 |   0,052 |
| Lo mismo en la 2.ª visita \*                            |   0,034 |   0,060 |
| Consultas por hora con la semana abierta                |     240 |      66 |
| Consultas por hora con una sesión abierta               |     720 |      83 |
| Consultas por hora con la ficha de un cliente abierta   |     360 |      71 |
| Programa compilado para Android (ADR 0007)              | 9,74 MB | 8,94 MB |

\* CLS: cuánto se mueve lo que ya se ve. Hasta 0,1 [se considera bueno](https://web.dev/articles/cls).
El del cliente ha empeorado un poco y sigue dentro. El del entrenador mejora, pero en la primera
visita aún se pasa.

Las consultas por hora están calculadas a partir de los intervalos, no medidas en uso real. Las
pantallas preguntan a ritmo rápido los dos primeros minutos y después cada vez menos, hasta una vez
por minuto. Al volver a la app, o mientras quede algo por enviar, recuperan el ritmo rápido.

### De dónde sale la mejora

- Las fuentes de la web pesan 111 kB en vez de unos 290.
- El logo de la espera pesa 15 kB en vez de 158.
- El código de la pantalla y las fuentes se piden a la vez que el arranque, no después.
- Una sola copia de zod, sin sus idiomas ([ADR 0007](adr/0007-compilador-de-react-y-arranque.md)).

## Uso

| Situación                    | Antes                                 | Ahora                                                       |
| ---------------------------- | ------------------------------------- | ----------------------------------------------------------- |
| Instalar la app              | No se podía                           | APK, web instalable y botón desde el perfil y la activación |
| Corregir un plan publicado   | Publicar otro duplicaba sesiones      | Se abre, se corrige y se avisa al cliente                   |
| Sesión de hoy sin cobertura  | Había que haberla abierto antes       | Se guarda sola al entrar en Inicio                          |
| Subir peso                   | Una pista breve, sin pedir el RIR     | RIR en cada serie y una propuesta de peso o repeticiones    |
| Buscar un ejercicio          | 1.383, muchos casi iguales            | 346 elegidos; el resto sigue en «Retirados»                 |
| Ver un ejercicio             | Imágenes que no siempre lo reflejaban | Su propia figura 3D                                         |
| Pedir un entreno personal    | No se podía desde la app              | Desde la app; el entrenador lo confirma                     |
| Interesados de Instagram     | Otra herramienta                      | Formulario propio y lista dentro de la app                  |
| Gestionar con una IA         | No existía                            | «Conecta tu IA»                                             |
| Actualizar la agenda         | Se vaciaba y volvía a aparecer        | Sigue a la vista mientras llega la nueva                    |
| Abrir Nutrición por un aviso | El título decía «Cliente»             | El nombre de la persona                                     |

## Aspecto y accesibilidad

La misma revisión automática en las pantallas de los tres perfiles: textos ilegibles por contraste,
botones pequeños o sin nombre, contenido que se sale y errores. Después se miraron las capturas.

| 35 pantallas, en dos tamaños y temas | Antes | Ahora |
| ------------------------------------ | ----: | ----: |
| Textos con poco contraste            |     5 |     0 |
| Botones más pequeños de lo debido    |    95 |     7 |
| Botones sin nombre para quien no ve  |     0 |     0 |
| Contenido que se sale de la pantalla |     0 |     0 |
| Errores en la consola                |     0 |     0 |

- Cada pantalla se revisó en oscuro a 390 px y en claro a 320 px, y los defectos suman las dos.
- La copia de Codex ya estaba bien en casi todo: sus defectos se concentran en la ficha de ejercicio
  y en la de molestias. La mejora de aspecto está sobre todo en los cambios de uso de arriba.
- Los 7 botones que quedan son los días de la semana del cliente en móviles de 320 px. Miden 37 de
  ancho y 72 de alto: siete columnas no dan para más.
- Hay unos 90 rótulos de 11 px en cada pasada, igual que antes. Son etiquetas cortas.

Corregido en la última revisión:

- En tema claro, el grupo muscular elegido al editar un ejercicio salía en blanco sobre dorado.
- «Valoraciones» se partía en dos líneas en móviles estrechos.
- Las molestias atendidas perdían contraste al atenuarse.
- «Hacer la revisión pautada» no cabía en una línea.
- «Marcar como revisada» tocaba el borde de su tarjeta.
- La marca de «sin leer» descuadraba la lista de novedades.

## Pruebas

| Qué                                  | Resultado      |
| ------------------------------------ | -------------- |
| App                                  | 3.181 de 3.181 |
| API contra una base de datos de usar | 743 de 743     |

Pasadas sobre `7880378`, que añade la importación de expedientes desde Drive.

## Lo que falta por comprobar o hacer

- **Nada se ha medido en un teléfono de verdad.** Los tiempos son de un navegador que lo imita.
- El entrenador no ha revisado los 346 ejercicios ni las reglas de subida de peso.
- Siguen pendientes, entre otras: informe de errores, uso sin conexión para el entrenador,
  superseries, plantillas de dieta y unificar los dos editores de sesión.
