# Vídeos explicativos con el entrenador HD

Anima al personaje de `David_AO_HD.blend` en los 1.383 ejercicios del catálogo y produce un vídeo explicativo por ejercicio. Todo se genera en este equipo: el modelo y los vídeos no salen de él.

Cada vídeo mide 720×960, va a 30 fotogramas por segundo, usa H.264 y no lleva audio, que es lo que exige `tools/tutoriales/verificar.py`. Su estructura es:

1. Arranque: golpe de cámara, título y una repetición a cámara lenta que corta al primer plano del músculo principal.
2. Los pasos de la ficha, sincronizados con el gesto. Cada idea tiene su plano: la colocación enfoca lo que dice el texto (pies, manos, tronco…), el gesto dibuja su recorrido y la pausa vuelve al músculo.
3. Cierre con cortes rápidos desde varios ángulos y el error a evitar o la indicación de repetir.

El músculo que trabaja se enciende sobre el cuerpo según el recorrido. Las zonas están en `src/musculos.js`.

Rótulos y textos usan nombres anatómicos: pectoral mayor, dorsal ancho, erectores espinales, deltoides posterior, isquiosurales… `src/tecnico.js` deduce el músculo concreto del grupo de la ficha y de su nombre original en inglés, y cambia en los pasos «los músculos de la espalda» por «los dorsales». Donde la palabra indica un lugar («lleva la barra al pecho») no la toca.

La app los muestra solos como «Demostración en vídeo» cuando existe la pareja `build/tutoriales-ao/movimiento/<clave>.mp4` y `.jpg`. Las guías de `guia/` siguen disponibles.

## Producir

Necesita Node 22, Google Chrome y Blender 5.2. Ejecuta los comandos desde esta carpeta.

```powershell
npm ci
```

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup '..\..\..\..\APP-ALPHA_OMEGA\Entrenador\David_AO_HD.blend' --python exportar.py -- ../../build/animaciones-3d/david.glb
```

```powershell
node catalogo.mjs
```

```powershell
node producir.mjs todo
```

`catalogo.mjs` lee el catálogo compilado de la API (`npm run build -w apps/api`). Si han cambiado los nombres o el orden se detiene, porque las tablas de `src/` van por posición.

`producir.mjs` omite las parejas que ya existen, así que se puede cortar y retomar. Acepta un rango (`node producir.mjs 0-690`), `--rehacer` para repetir y `--a carpeta` para escribir en otro sitio. Dos procesos con rangos distintos tardan menos que uno solo. No sobrescribe los tres clips de `tools/entrenador-hd`: sus versiones van a `build/animaciones-3d/alternativas`.

## Imágenes de los ejercicios

Las listas y la cabecera de la sesión enseñan un fotograma limpio de cada animación: la postura, el
material y el músculo encendido son los de ese ejercicio, sin rótulos.

```powershell
node estampas.mjs dibujar
```

```powershell
node estampas.mjs publicar
```

`dibujar` acepta un rango y se puede retomar; varios procesos con rangos distintos tardan menos.
`publicar` los convierte en `apps/mobile/public/ejercicios` (128 px para las listas, 800×500 para la
sesión) y escribe `apps/mobile/src/catalogo-ejercicios/indice-estampas.ts`.

## Cambiar un ejercicio

- `src/tabla1.js` a `src/tabla4.js`: qué animación usa cada posición del catálogo.
- `src/ajustes.js`: animaciones escritas para un texto concreto y `TEXTOS`, los pasos que se rotulan distintos porque la ficha describe otro ejercicio.
- `src/ajustes.js` también guarda `AL_REVES` (la animación empieza por el otro extremo), `TIPOS` (qué hace cada paso cuando el texto no se deja clasificar) y `LADOS` (qué lado trabaja).
- `src/tecnico.js`: músculo principal, músculos secundarios y vocabulario de los pasos.
- `src/guion.js`: cómo se reparten los pasos escritos sobre la animación.
- `src/video.js`: planos, cámaras, rótulos y codificación.
- `src/escena.js`: piel, pelo, luces, decorado y acabado de imagen.
- `src/musculos.js`: zonas musculares que se encienden y punto donde se clava la etiqueta.
- `src/alavista.js`: qué parte del músculo se ve desde la cámara. Si un brazo o una máquina lo tapan, `video.js` busca otro ángulo.

Comprobaciones, siempre con un rango:

```powershell
node revisa.mjs 0-460
```

```powershell
node audita2.mjs 0-460
```

```powershell
node hoja.mjs hoja.jpg --cat 40-59
```

`revisa.mjs` mide si manos y pies llegan a su apoyo, si algo atraviesa el suelo y si hay saltos. `audita.mjs` y `audita2.mjs` contrastan el texto con la postura, el material y el recorrido. `hoja.mjs` dibuja una hoja de contacto de las animaciones y `hojavideo.mjs` la hace de los vídeos terminados.

`tira.mjs` enseña el montaje de un ejercicio sin producir el vídeo y `ensayo.mjs` monta todo el catálogo sin dibujarlo para encontrar errores. `repartos.mjs` lista los vídeos cuyo reparto de pasos ha cambiado desde que se produjeron.

`sentido.mjs` compara cada paso con la dirección del gesto (subir, bajar, empujar, tirar) y `lados.mjs` comprueba izquierda y derecha. Las discrepancias que quedan están revisadas: son falsos positivos o textos que se contradicen.

## Límites

- Las animaciones están escritas a partir del nombre y de las instrucciones de cada ficha. No son captura de movimiento ni certifican la técnica: el entrenador debe revisarlas antes de darlas por buenas.
- Las marcadas con `aprox(…, motivo)` solo se acercan al ejercicio real.
- Los textos del catálogo se muestran tal cual, salvo los de `TEXTOS` y los nombres de músculos. No se modifica el catálogo.
