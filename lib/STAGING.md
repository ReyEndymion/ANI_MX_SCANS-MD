# lib/ en staging — no borrar a ciegas

Estos archivos no los importa nadie hoy, pero no son basura: Rey esta
recopilando codigo de otros mods de Baileys que traen funciones que Baileys
no tiene (por ejemplo, publicar estados de WhatsApp), sin modificar el
Baileys oficial. La idea es agregar esas funciones a `simple.js` / al bot,
para que el bot haga lo mismo sin alterar Baileys. Clasificacion con
evidencia (0 importadores = nadie lo importa hoy):

## Listo para integrar en `simple.js`

- `chats&groups.js` — `removeContact`, `addOrEditContact`, `getLidUser`,
  `extractGroupMetadata`, `makeGroupsSocket`. Manejo de contactos, LID y
  metadata de grupos. Ojo: importa una ruta interna de Baileys que puede
  cambiar de version en version.

## En preparacion

- `newsletter.js` — `makeNewsletterSocket`, canales. Publicar estados se
  puede añadir como `conn.sendStatus()` usando el `relayWAMessage` que ya
  maneja `status@broadcast` con `statusJidList`. Ya lo usa
  `plugins/gc-newsLetterCommunitys.js` (`processObject`, `formatDate`).
- `ytdll.js` — clase `YT` con `ytdl-core`. Duplica a `ytscraper`, hay que
  elegir una sola ruta para YouTube.
- `y2dl.js` — `bestFormat`, `getUrlDl` contra 2convert.
- `mongoDB.js` — respaldo de la base de datos en Mongo con mongoose
  (`mongoDB`, `mongoDBV2`).

## En uso, no tocar

- `cloudDBAdapter.js` — lo usan `main.js` y `plugins/jadibot-serbot.js`
  para la base de datos en la nube.
- `gdrive.js` — lo usa `plugins/downloader-gdrive.js`.
- `webp.js` — stickers.
- `welcome.js` — bienvenidas.

## Duplicado

- `wikipediascraper.js` — la funcion ya esta copiada dentro de
  `plugins/buscador-wikipedia.js`.
- `restarFuntionsB.js` — codigo generado de TypeScript; lo cubre el manejo
  de QR de `main.js`.

## Realmente muerto

- `logs.js` — mezcla ESM y CommonJS, 0 importadores. Habria que
  reescribirlo si se quiere usar.
