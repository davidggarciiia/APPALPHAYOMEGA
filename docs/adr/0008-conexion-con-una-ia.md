# ADR 0008: El entrenador y el nutricionista gestionan la app desde su IA

- **Fecha:** 2026-12-31
- **Estado:** aceptado para la demostración; con clientes reales, pendiente de revisión legal

## Contexto

El entrenador quiere trabajar hablando con su asistente: «crea un plan de fuerza de tres días para
Lucía». Claude y ChatGPT se conectan a programas ajenos con MCP, y para una cuenta personal exigen
OAuth. Había que decidir dónde vive ese servidor, quién autoriza y qué puede tocar.

## Decisión

1. **Dentro de la API**, en `/mcp`, con la librería oficial (`@modelcontextprotocol/server`), sin
   estado entre peticiones. Otro servicio habría sido otro despliegue que pagar, vigilar y mantener
   en la misma versión.
2. **La API es su propio servidor de autorización.** Reutiliza las cuentas, el límite de intentos y
   los tokens de refresco rotatorios. Un proveedor externo habría obligado a duplicar las cuentas y
   a sacar los correos de los clientes fuera.
3. **Las herramientas llaman a la propia API por HTTP** con un token interno de cinco minutos. Así
   los guards, el alcance del nutricionista, el consentimiento y las validaciones son los mismos que
   usa la app y no hay una segunda copia de los permisos que se quede atrás.
4. **El acceso de la IA va firmado con otra clave** y lleva destinatario. No abre la app, y el de la
   app no abre `/mcp`.
5. **Solo se vuelve a direcciones de Claude, de ChatGPT o del propio ordenador.** El registro de
   clientes no guarda nada: el identificador lleva dentro, firmadas, sus direcciones.

## Alternativas descartadas

- **Un servidor MCP en el ordenador del entrenador:** obliga a instalar y no sirve desde el móvil.
- **Una clave que se pega en la IA:** Claude y ChatGPT no la admiten en una cuenta personal, no
  caduca y acaba en una captura de pantalla.
- **Herramientas que usan Prisma o los servicios:** más rápidas, pero cada una tendría que repetir
  las comprobaciones de los controladores.

## Consecuencias

- Los tokens de refresco de una IA toleran diez minutos de repeticiones, frente a los treinta
  segundos de la app. Sus servidores piden varios canjes a la vez y repiten el anterior si la API
  estaba dormida; con la regla del móvil, la conexión se cortaba sola. Pasado ese margen, un token
  que reaparece corta la conexión entera, como siempre. El precio: quien copiara un token y lo
  usara en ese margen tendría una cadena paralela hasta 90 días, visible solo como la misma
  conexión. Se corta desconectando la IA o cambiando la contraseña.
- Los códigos de un solo uso viven en memoria. Con más de una instancia de la API habría que
  pasarlos a la base, igual que los límites de intentos.
- En un plan que se duerme (Render gratuito) la primera conexión puede fallar: Claude espera diez
  segundos y el servidor tarda cerca de un minuto en despertar. Basta con abrir antes la app.
- Lo que se le pide a la IA sale hacia su proveedor. Con clientes reales son datos de salud: hace
  falta recogerlo en el consentimiento y en el contrato con él.
