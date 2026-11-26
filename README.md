# Astrality Bot v3

Bot de Discord de **Astrality Network** con el formato nuevo de mensajes de Discord (Components V2): tarjetas con color, secciones con miniatura, separadores y botones integrados, todo en lila y rosa.

## Qué hace

| Área | Comandos | Qué incluye |
|---|---|---|
| Tickets | `/paneltickets`, `/ticket`, `/tickets`, `/ticketusuario`, `/ticketratings` | Panel con un botón por tipo, formulario propio por tipo, categorías separadas, reclamar, cerrar con motivo, transcripción HTML, reabrir/eliminar, calificación por DM y cierre automático por inactividad |
| Minecraft | `/mcpanel`, `/mcstatus`, `/ip`, `/guiavincular`, `/tops`, `/perfil` | Mensaje de estado en vivo que se edita solo (jugadores, récord del día, MOTD, IP), contador de jugadores en el estado del bot, tops del survival (dinero, kills, horas, clanes) que se actualizan solos y perfil de cada jugador |
| Comunidad | `/bienvenida`, `/sugerir`, `/sugerencia`, `/sorteo`, `/roles`, `/invites`, `/inviteslist` | Bienvenida con tarjeta de imagen y rol automático, sugerencias con votos e hilo, sorteos persistentes, paneles de roles por botones, invitaciones |
| Moderación | `/ban`, `/unban`, `/kick`, `/timeout`, `/untimeout`, `/warn`, `/warnings`, `/clearwarns`, `/history`, `/modlogs`, `/clear`, `/lock`, `/unlock`, `/slowmode` | Avisos por DM, registro en logs y AutoMod (palabras, enlaces, spam) |
| Utilidad | `/help`, `/ask`, `/embed`, `/userinfo`, `/serverinfo`, `/avatar`, `/status` | Ayuda interactiva por categorías, IA (Gemini) y anuncios |
| Admin | `/config`, `/automod`, `/apagar` | Canales, staff de tickets, servidor de Minecraft |

## Puesta en marcha

1. `npm install`
2. Copia `.env.example` a `.env` (o define las variables en el panel del hosting) y llena `TOKEN` y `CLIENT_ID`.
3. `npm start`. Los comandos se registran solos al iniciar cuando cambian.

Después, desde Discord:

- `/config accion:Canal de logs`, `Canal de transcripciones`, `Canal de sugerencias` y `Agregar rol de staff de tickets`.
- `/paneltickets` en el canal de soporte.
- `/mcpanel publicar` en el canal de estado.
- `/bienvenida canal` y `/bienvenida probar`.
- `/tops clave` y `/tops publicar` para los tops del survival (en el servidor de Minecraft va el script `discord_stats.sk` y el archivo `plugins/Skript/statsbot.key` con la clave).

Los tipos de ticket, sus preguntas y sus categorías se editan en `config.js` (`tickets.types`).

## Estructura

```
index.js              arranque
config.js             configuración y tipos de ticket
commands/<categoría>/ comandos slash
src/core/             cargador, registro de comandos, router de botones, tareas
src/events/           eventos de Discord
src/features/         tickets, minecraft, bienvenida, sugerencias, sorteos, roles, automod
src/ui/               paleta y constructores de tarjetas
utils/                base de datos (SQLite), logs, invitaciones, permisos
```

La base de datos (`data/astrality.sqlite`) se actualiza sola: las tablas nuevas se crean y a las existentes solo se les agregan columnas, sin borrar datos. Los botones de los paneles y tickets del bot anterior siguen funcionando.
