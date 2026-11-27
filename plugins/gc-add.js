// plugins/gc-add.js — añadir lento, uno por uno.
// Antes: todos los usuarios en un solo paquete, sin espera.
// Ahora: 20-60 s con azar entre cada usuario, metadata fresca antes de cada
// add, comprobacion de onWhatsApp y de membresia actual, invitacion privada
// solo si falla el add directo con 403, y errores por usuario sin cortar la tanda.
let { generateWAMessageFromContent, prepareWAMessageMedia, proto } = (await import('@whiskeysockets/baileys')).default
import fetch from 'node-fetch'
const { getBinaryNodeChild, getBinaryNodeChildren } = (await import('@whiskeysockets/baileys')).default
const MIN_DELAY_MS = 20_000
const MAX_DELAY_MS = 60_000
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const delayEntreAdds = () => delay(MIN_DELAY_MS + Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS))

let handler = async (m, {conn, text, participants, usedPrefix, command, args, isAdmin, isBotAdmin, isOwner, isROwner, botdb, userdb, senderJid, objs, isLidGroup}) => {
const { userID, lid, groupID } = await import('../config.js');
const {inMstore, dbGroups} = objs
const {findJidInAllGroups} = await import('../lib/functions.js')
if (!botdb.settings.restrict) {
return conn.sendWritingText(m.chat, `*[ ⚠️ ] EL OWNER TIENE RESTRINGIDO (_enable restrict_ / _disable restrict_) EL USO DE ESTE COMANDO*`, userdb, m)
}
if (!(isBotAdmin && (isAdmin || isOwner || isROwner))) {
return conn.sendWritingText(m.chat, `*[❗] NO SOY ADMIN EN ESTE GRUPO*`, userdb, m)
}
if (!args[0]) {
return conn.sendWritingText(m.chat, `*[❗] INGRESE EL USUARIO QUE DESEE AGREGAR*\n\nAhora en caso de que el usuario tenga activadas las configuraciones de proteccion de grupos, use *${usedPrefix+command} el numero y un mensaje personalizado* para que se envie la invitacion a su privado\n\nEjemplo: ${usedPrefix+command} 54321678900 tienes que entrar a este grupo`, userdb, m)
}
const textPersonal = text.split(args[0])[1] || ''
// Numeros pedidos, limpios y sin duplicados
const rawNumbers = [...new Set(text.split(',').map(v => v.trim()).filter(Boolean))]
const agregados = [], invitados = [], fallidos = []
for (let idx = 0; idx < rawNumbers.length; idx++) {
  const raw = rawNumbers[idx]
  if (idx > 0) await delayEntreAdds()
  let numero
  try { numero = await conn.formatNumberWA(raw) } catch (e) { fallidos.push({ numero: raw, motivo: 'numero invalido' }); continue }
  numero = String(numero).replace(/[^0-9]/g, '')
  if (numero.length <= 4 || numero.length >= 20) { fallidos.push({ numero: raw, motivo: 'numero invalido' }); continue }
  const jid = numero + userID
  // Metadata fresca antes de cada add: la lista del mensaje puede estar vieja
  let metadata = null
  try { metadata = await conn.groupMetadata(m.chat) } catch (e) { metadata = null }
  const yaEsta = metadata?.participants?.some(p => (p.id || p.phoneNumber || '').replace(/[^0-9]/g, '') === numero || p.id === jid || p.phoneNumber === numero)
  if (yaEsta) { agregados.push({ numero, motivo: 'ya estaba en el grupo' }); continue }
  let existe = false
  try { existe = (await conn.onWhatsApp(jid))?.[0]?.exists === true } catch (e) { existe = false }
  if (!existe) { fallidos.push({ numero, motivo: 'no esta en WhatsApp' }); continue }
  try {
    const response = await conn.query({ tag: 'iq', attrs: { type: 'set', xmlns: 'w:g2', to: m.chat }, content: [{ tag: 'add', attrs: {}, content: [{ tag: 'participant', attrs: { jid } }]}]})
    const add = getBinaryNodeChild(response, 'add')
    const participant = getBinaryNodeChildren(add, 'participant')
    const item = participant.find(p => p.attrs?.jid === jid) || participant[0]
    if (item?.attrs?.error == 403) {
      // Solo aqui, si falla el add directo: invitacion privada con el codigo
      const content = getBinaryNodeChild(item, 'add_request')
      const invite_code = content?.attrs?.code
      const invite_code_exp = content?.attrs?.expiration
      if (!invite_code) { fallidos.push({ numero, motivo: '403 sin codigo de invitacion' }); continue }
      const groupName = await conn.getName(m.chat)
      const pp = await conn.profilePictureUrl(m.chat).catch(_ => null)
      const jpegThumbnail = pp ? await (await fetch(pp)).buffer() : Buffer.alloc(0)
      const inviteMessage = textPersonal.trim() ? textPersonal.trim() : `🌎 Que tal, soy el Bot ANI MX SCANS y vengo del grupo (${groupName}), me han pedido que te envié está invitación porque no te pude añadir, esperemos que aceptes... Bienvenido al grupo 🌏🤝🏼`
      const messaa = await prepareWAMessageMedia({ image: jpegThumbnail }, { upload: conn.waUploadToServer })
      const groupInvite = generateWAMessageFromContent(m.chat, proto.Message.create({ groupInviteMessage: { groupJid: m.chat, inviteCode: invite_code, inviteExpiration: invite_code_exp, groupName, caption: inviteMessage, jpegThumbnail: messaa }}), { userJid: jid })
      await conn.writing(jid, inviteMessage)
      await conn.relayMessage(jid, groupInvite.message, { messageId: groupInvite.key.id })
      invitados.push({ numero, motivo: 'invitacion privada enviada' })
    } else if (item?.attrs?.error) {
      fallidos.push({ numero, motivo: `error ${item.attrs.error}` })
    } else {
      agregados.push({ numero })
    }
  } catch (e) {
    fallidos.push({ numero, motivo: e?.message || 'error al añadir' })
  }
}
let resp = `*ADD TERMINADO*\nAgregados: ${agregados.length}\nInvitados por privado: ${invitados.length}\nFallidos: ${fallidos.length}`
if (invitados.length) resp += `\n\nInvitados:\n` + invitados.map(u => `—◉ @${u.numero}`).join('\n')
if (fallidos.length) resp += `\n\nFallidos:\n` + fallidos.map(u => `—◉ ${u.numero}: ${u.motivo}`).join('\n')
return conn.sendWritingText(m.chat, resp, userdb, m)
}
handler.help = ['add', '+'].map(v => v + ' número')
handler.tags = ['group']
handler.command = /^(add|agregar|añadir|\+)$/i
handler.admin = handler.group = handler.botAdmin = true
handler.menu = [
{title: "💎 AGREGAR", description: "añadir a alguien al grupo usando #add", id: `add`},
];
handler.type = "gadmin";
handler.disabled = false;

export default handler
