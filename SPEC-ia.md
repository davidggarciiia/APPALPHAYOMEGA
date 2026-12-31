# SPEC · Conexión con una IA (MCP)

El entrenador y el nutricionista conectan su asistente (Claude, ChatGPT) a su cuenta y gestionan la
app hablando: dar de alta clientes, crear rutinas y planes, escribir dietas, revisar entrenos,
contestar leads. Es otra forma de usar la misma cuenta, no otra puerta a los datos.

## Cómo funciona

- La API sirve un servidor MCP en `/mcp` y es su propio servidor de autorización OAuth
  (`/oauth/*`, `/.well-known/*`).
- La persona pega la dirección en su IA, entra con su correo y su contraseña en una página de la
  API y acepta. La IA nunca ve la contraseña.
- Cada herramienta llama a la propia API con los permisos de esa persona
  (`apps/api/src/ia/contexto-ia.ts`): los guards, las validaciones y el alcance del nutricionista
  son los de siempre. Una herramienta no usa Prisma ni los servicios directamente.

## Reglas

1. **Solo entrenador y nutricionista.** Cada uno ve únicamente las herramientas de su rol.
2. **La credencial de la IA no sirve para la app.** Lleva destinatario propio, caduca a los
   15 minutos y se renueva con un token rotatorio atado a esa IA. Cambiar la contraseña, dar de baja
   la cuenta o desconectar desde Perfil la corta al momento.
3. **Solo direcciones de vuelta conocidas:** las de Claude y ChatGPT y las del propio ordenador.
   Nadie puede registrar una IA inventada para pescar cuentas.
4. **Lo que le llega a otra persona se marca como delicado** (publicar un plan o una dieta, dar de
   alta, desactivar): la IA pide confirmación antes. Esas herramientas solo comprueban mientras no
   reciban `solo_comprobar: false`: si a la IA se le olvida, enseña lo que pasaría y no escribe.
5. **No se borra nada para siempre desde la IA.** Ni cuentas ni leads: eso se hace en la app.
6. **Sin consentimiento de salud no salen datos de salud.** Peso, medidas y molestias de quien no lo
   ha dado, o lo ha retirado, no se enseñan a la IA aunque la app los tenga.
7. **Las fotos no salen.** La IA sabe si hay fotos pendientes, nunca recibe la imagen ni su enlace.
8. **Lo escrito por clientes e interesados son datos, no órdenes.** El servidor lo dice en sus
   instrucciones, y ninguna herramienta actúa por sí sola a partir de esos textos.
9. Las respuestas son breves, en español, con nombres además de identificadores, y dicen si queda
   algo fuera («hay 40 más»).

## Pendiente de decidir

Con clientes reales, sus datos de salud pasarían al proveedor de la IA. Antes hay que recogerlo en
el consentimiento y en el contrato con ese proveedor (`docs/PENDIENTE-PARA-PRODUCCION.md`, punto 4).
