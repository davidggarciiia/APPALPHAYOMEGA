# Alpha & Omega · Interfaz móvil

El alcance aprobado cubre la presentación de los módulos de SPEC.md. El cliente debe identificar su siguiente acción, el entrenador los clientes que requieren atención y el nutricionista su cartera asignada. Se conservan permisos, rutas, datos privados, almacenamiento de series y animación de marca.

## Criterios y orden de implementación

1. Acceso y preferencias. Negro, marfil y oro del emblema. Tema oscuro inicial, elección persistente y cambio sin remontar pantallas. Contraste mínimo de 4,5 para texto normal. Probar ambos modos en acceso y perfil.
2. Navegación. Conservar destinos y área segura. Acción central con etiqueta que describa el destino. Evitar una segunda consulta de agenda. Verificar inicio, descanso y reanudación.
3. Sesión. Alternar entre la lista y un solo ejercicio manteniendo las series y el temporizador. Probar cambio de bloque y retorno.
4. Profesionales. Resumen accionable sobre datos existentes y acceso a clientes asignados. Comprobar escritorio y móvil.
5. Revisar controles, temas y movimiento reducido. Comparar elementos renderizados, probar la navegación y auditar contraste.

## Implementación y controles

React Native y Expo en apps/mobile. Estilos por paleta compartidos en src/tema.ts, componentes en src/componentes, rutas en app y pruebas Jest junto a cada módulo. Usar nombres españoles y tokens como `color: tema.texto`. No añadir dependencias ni modificar el servidor, la base de datos o el proceso de publicación.

Desde la raíz, ejecutar `npm run typecheck -w @alpha-omega/mobile`, `npm test -w @alpha-omega/mobile -- --maxWorkers=3` y `npm run dev -w @alpha-omega/mobile -- --web`. Verificar los estados sin red, error, carga y vacío con las pruebas existentes. Los datos de previsualización se simulan fuera de la aplicación.

## Decisiones de diseño y verificación

- La jerarquía se inspira en [Nike Training Club](https://www.nike.com/es/ntc-app). Las fotos son originales y se guardan en WebP. El marfil procede del logotipo y la escala de oro del fotograma de la animación.
- Los controles de React Native adaptan los patrones de [Button](https://github.com/heroui-inc/heroui-native/blob/main/src/components/button/button.styles.ts) e [Input](https://github.com/heroui-inc/heroui-native/blob/main/src/components/input/input.styles.ts) de HeroUI Native. Se mantienen los manejadores de pulsación, vibración y confirmación de la app.
- Anton se conserva en el acceso. Los titulares deportivos usan [Archivo](https://github.com/google/fonts/tree/main/ofl/archivo) en peso 900 y ancho 75. El texto y los controles usan [Inter](https://github.com/google/fonts/tree/main/ofl/inter) en pesos 400, 600 y 700 con tamaño óptico 18. Se han generado archivos estáticos con FontTools para evitar descargar fuentes durante el uso.
- La vista diaria agrupa las medidas cuando hay espacio y cambia a filas en tamaños estrechos o con texto ampliado. En la sesión con un único bloque, la acción inferior de la lista abre el primer ejercicio pendiente. La cabecera permite terminar la sesión y la flecha de la vista enfocada vuelve al bloque.
- El resumen de nutrición utiliza los tres primeros clientes de la lista de asignaciones autorizadas. Se actualiza al volver a la pantalla y no guarda una copia local.

Se ha comprobado el acceso de 320 a 1440 px, la selección de tema tras recargar, las vistas de los tres perfiles y la conservación de una serie al volver al bloque. Los recorridos de Chrome usan datos simulados fuera de la aplicación. La consulta del plan en una semana vacía se redujo de dos peticiones a una. Quedan fuera de esta prueba los tiempos en dispositivo, el teclado nativo y la respuesta háptica física.

## Prototipo y aplicación

El borrador personal de Figma contiene siete pantallas, nueve componentes y doce variables de color. La interacción principal conecta el acceso, Hoy, la lista de ejercicios y la serie. La ficha de peso se abre desde Hoy. La ampliación del catálogo, el directorio y las herramientas de dieta se puede revisar directamente en la app.

- El titular de la portada, los nombres de ejercicio y las cifras principales usan Anton. Las etiquetas y los datos conservan Inter. El gesto del rayo se reserva para la marca, el indicador del bloque y la navegación. La foto se asienta durante 720 ms y las barras animan su escala. Se respeta la preferencia de movimiento reducido.
- La primera medición muestra su origen y su fecha. La comparación necesita un segundo registro. El tirador permite cancelar el registro con un desplazamiento vertical de 72 puntos. Durante el guardado se bloquea la salida.
- Los filtros del resumen del entrenador separan los clientes sin plan de quienes tienen sesiones previstas sin enviar. El catálogo conserva el filtro al volver de una edición y permite leer la técnica disponible en la fila.
- La búsqueda local del nutricionista admite varios términos en cualquier orden. La ficha lleva al borrador si existe, a la dieta vigente o a una nueva. En una dieta nueva se puede elegir la misma pauta toda la semana o dividirla en dos tipos de día. El reparto inicial de lunes, miércoles y viernes de entreno es editable.
- La opción Organizar comidas se ofrece en días sin comidas. Genera tres, cuatro o cinco huecos en formato de platos, intercambio o mixto. En el mixto se reservan comida y cena para intercambios. Los alimentos, cantidades y objetivos los define el profesional. Se mantienen los controles de validación y la publicación explícita.
- Se adaptaron al código React Native los patrones de [HeroUI Native](https://github.com/heroui-inc/heroui-native/tree/main/src/components) para campos, selección, pestañas, listas, hojas, avisos y carga. La barra se inspira en [ProgressBar de React Native Paper](https://github.com/callstack/react-native-paper/blob/main/src/components/ProgressBar.tsx). Las animaciones usan Reanimated. No se instalaron dependencias nuevas.

La revisión web usa datos ficticios. Incluye la conservación de la serie al volver, gestos corto y largo del registro, filtro de clientes sin plan, consulta de técnica, separación de la semana y edición de una comida en ambos formatos. El teclado y la respuesta háptica requieren comprobación en dispositivo físico.
