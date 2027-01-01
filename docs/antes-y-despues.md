# La copia de Codex frente a la versión actual

- **Antes:** la copia de Codex del 27 de diciembre de 2026 (`e0d93d8`).
- **Ahora:** `main` a 1 de enero de 2027 (`a1b5da2`). Incluye todo lo de Codex y lo hecho después.

## Velocidad

La misma web, los mismos datos y el mismo ordenador para las dos versiones. Chrome imita un móvil
con cobertura floja (1,6 Mb/s, 150 ms de respuesta) y un procesador cuatro veces más lento. Son
medianas de cinco vueltas alternadas. Sirven para comparar las dos versiones: no predicen lo que
tarda un teléfono concreto, y los segundos suben o bajan según lo ocupado que esté el ordenador.

| Primera visita                   |   Antes |   Ahora |
| -------------------------------- | ------: | ------: |
| Algo en pantalla                 |   7,3 s |   0,5 s |
| Formulario de entrada            |  10,2 s |   7,2 s |
| Inicio del cliente, con datos    |  11,1 s |   8,5 s |
| Inicio del entrenador, con datos |  10,4 s |   8,4 s |
| Descarga del Inicio del cliente  | 1,42 MB | 0,89 MB |

| Al volver                        | Antes, otro día | Ahora, otro día | Antes, a los minutos | Ahora, a los minutos |
| -------------------------------- | --------------: | --------------: | -------------------: | -------------------: |
| Formulario de entrada            |           2,7 s |           2,0 s |                2,2 s |                1,7 s |
| Inicio del cliente, con datos    |           3,0 s |           2,2 s |                2,8 s |                2,2 s |
| Inicio del entrenador, con datos |           3,0 s |           2,3 s |                2,7 s |                2,3 s |
| Sin cobertura                    |        No abría |            Abre |             No abría |                 Abre |

Lo que se ve al medio segundo es la pantalla de espera con el logo, no el contenido.

El resumen semanal del entrenador no se carga en la versión antigua con la API actual, que
responde con más datos. Por eso la fila del entrenador mide hasta «Pendientes de activar», que sale
en las dos.

| Otras medidas                                           |   Antes |   Ahora |
| ------------------------------------------------------- | ------: | ------: |
| Salto al cargar el Inicio del entrenador, 1.ª visita \* |   0,214 |       0 |
| Lo mismo en la 2.ª visita \*                            |   0,010 |       0 |
| Salto al cargar el Inicio del cliente, 1.ª visita \*    |   0,027 |   0,043 |
| Lo mismo en la 2.ª visita \*                            |   0,034 |       0 |
| Consultas por hora con la semana abierta                |     240 |      66 |
| Consultas por hora con una sesión abierta               |     720 |      83 |
| Consultas por hora con la ficha de un cliente abierta   |     360 |      71 |
| Programa compilado para Android (ADR 0007)              | 9,74 MB | 8,94 MB |

\* CLS: cuánto se mueve lo que ya se ve. Hasta 0,1 [se considera bueno](https://web.dev/articles/cls).
El del cliente ha empeorado un poco en la primera visita y sigue dentro: el Inicio tiene ahora más
tarjetas, y la primera vez no se sabe cuánto van a ocupar. Las dos cifras antiguas del entrenador son
orientativas, porque en esa versión su resumen no llega a cargarse.

Las consultas por hora están calculadas a partir de los intervalos, no medidas en uso real. Las
pantallas preguntan a ritmo rápido los dos primeros minutos y después cada vez menos, hasta una vez
por minuto. Al volver a la app, o mientras quede algo por enviar, recuperan el ritmo rápido.

### De dónde sale la mejora

- Las fuentes de la web pesan 111 kB en vez de unos 290.
- El logo de la espera pesa 15 kB en vez de 158.
- El código de la pantalla y las fuentes se piden a la vez que el arranque, no después.
- Una sola copia de zod, sin sus idiomas ([ADR 0007](adr/0007-compilador-de-react-y-arranque.md)).
- La portada, el código y las fuentes se quedan en el navegador. El alojamiento solo deja guardarlos
  una hora ([documentación](https://docs.expo.dev/eas/hosting/introduction/)). Cómo funciona y cómo
  se retira, en [DESPLIEGUE.md](DESPLIEGUE.md).
- Las tarjetas que llegan más tarde encuentran su sitio reservado.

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
| Botones más pequeños de lo debido    |    95 |     0 |
| Botones sin nombre para quien no ve  |     0 |     0 |
| Contenido que se sale de la pantalla |     0 |     0 |
| Errores en la consola                |     0 |     0 |

- Cada pantalla se revisó en oscuro a 390 px y en claro a 320 px, y los defectos suman las dos.
- La copia de Codex ya estaba bien en casi todo: sus defectos se concentran en la ficha de ejercicio
  y en la de molestias. La mejora de aspecto está sobre todo en los cambios de uso de arriba.
- Los días de la semana del cliente, que medían 37 px de ancho a 320 px, pasan de 45. Esa tira llega
  ahora de borde a borde. También se revisó a 360 px, un ancho habitual en Android, sin defectos.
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
| App                                  | 3.271 de 3.271 |
| API contra una base de datos de usar | 743 de 743     |
| La web sin cobertura y al actualizar | 17 de 17       |

Las de la app, con la corrección de la propuesta de peso que salió de ese entreno. Las de la API, sobre `7880378`: lo que se le añadió después, en otra
sesión, no se ha vuelto a pasar aquí.

## Lo que falta por comprobar o hacer

- **Los tiempos no se han medido en un teléfono de verdad**: son de un navegador que lo imita. Sí se ha
  usado en uno: el 1 de enero, un entreno completo en el gimnasio, con 18 series de fuerza guardadas
  con su peso, repeticiones y RIR. Fue antes de publicar el arranque sin cobertura.
- El entrenador no ha revisado los 346 ejercicios ni las reglas de subida de peso.
- Siguen pendientes, entre otras: informe de errores, uso sin conexión para el entrenador,
  superseries, plantillas de dieta y unificar los dos editores de sesión.
