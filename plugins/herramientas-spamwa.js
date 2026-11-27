// plugins/herramientas-spamwa.js
// SPAMWA LIMITADO, no eliminado. Uso: bot de servicio privado, para anunciar
// ofertas a clientes ya registrados, en sus chats.
// Reglas: solo el owner, una sola ejecucion a la vez, maximo 5 chats por tanda,
// espera cada vez mas larga entre mensajes (20-28s, 35-43s, 50-58s, 65-73s,
// 80-88s), 10 minutos antes de la siguiente tanda, y la cola queda guardada
// en db.data.bot[botJid].spamwa, asi que sobrevive a una reconexion.
// Uso:
//   #spamwa 5219999999999,5218888888888|¡Oferta de hoy!   (1 mensaje por chat)
//   #spamwa 5219999999999|Hola|3                        (3 veces al mismo numero)
//   #spamwa estado   |   #spamwa cancelar   |   #spamwa (reanuda si ya toca)
import { createQueue, getQueue, processQueue, cancelQueue, statusText, isActive, BATCH_SIZE, BATCH_WAIT_MINUTES, MAX_QUEUE_CHATS, MAX_TEXT_LENGTH } from '../lib/spamwaQueue.js'

let handler = async (m, {conn, text, db, userdb, senderJid}) => {
const botJid = conn.user.jid
const save = async () => { try { await db.write() } catch (e) { console.error('Error guardando cola spamwa:', e) } }
const sub = (text || '').trim().toLowerCase()
if (sub === 'estado' || sub === 'status') {
return conn.sendWritingText(m.chat, statusText(getQueue(db, botJid)), userdb, m)
}
if (sub === 'cancelar' || sub === 'cancel') {
const q = getQueue(db, botJid)
if (!q || !isActive(q)) return conn.sendWritingText(m.chat, '*[❗] No hay ninguna cola de spamwa en curso.*', userdb, m)
cancelQueue(q)
await save()
return conn.sendWritingText(m.chat, `*[❗] Cola cancelada. Enviados: ${q.sentCount}/${q.totalCount}. Lo pendiente ya no se envia, lo enviado queda registrado.*`, userdb, m)
}
if (!text || !text.trim()) {
const q = getQueue(db, botJid)
if (!q) return conn.sendWritingText(m.chat, `*[ ⚠️ ] USO CORRECTO:*\n*—◉ #spamwa numero1,numero2|texto*\n*—◉ #spamwa numero|texto|cantidad*\n*EJEMPLO:*\n*—◉ #spamwa 5219999999999,5218888888888|¡Oferta de hoy!*\n\nMaximo ${BATCH_SIZE} chats por tanda y ${BATCH_WAIT_MINUTES} minutos entre tandas.`, userdb, m)
if (isActive(q) && q.status === 'waiting' && q.nextBatchAt && Date.now() < q.nextBatchAt) {
const mins = Math.ceil((q.nextBatchAt - Date.now()) / 60000)
return conn.sendWritingText(m.chat, `*[❗] La cola sigue en espera. Faltan ~${mins} min para la siguiente tanda.*\n\n${statusText(q)}`, userdb, m)
}
if (isActive(q)) {
processQueue(q, { send: (jid, txt) => conn.sendWritingText(jid, txt, userdb, m), save }).catch(console.error)
return conn.sendWritingText(m.chat, `*[❗] Reanudando la cola.*\n\n${statusText(q)}`, userdb, m)
}
return conn.sendWritingText(m.chat, statusText(q), userdb, m)
}
const existing = getQueue(db, botJid)
if (isActive(existing)) return conn.sendWritingText(m.chat, `*[❗] Ya hay una cola de spamwa en curso. No se puede iniciar otra.*\n\n${statusText(existing)}\n\nUsa *#spamwa cancelar* para cancelarla.`, userdb, m)
let [nomor, pesan, jumlah] = text.split('|')
if (!nomor) return conn.sendWritingText(m.chat, `*[ ⚠️ ] POR FAVOR INGRESE EL NUMERO AL CUAL SE LE ENVIARA EL MENSAJE!*\n*USO CORRECTO:*\n*—◉ #spamwa numero|texto|cantidad*\n*EJEMPLO:*\n*—◉ #spamwa 5219999999999|¡Oferta de hoy!|1*`, userdb, m)
if (!pesan) return conn.sendWritingText(m.chat, `*[ ⚠️ ] POR FAVOR INGRESE EL MENSAJE!*\n*USO CORRECTO:*\n*—◉ #spamwa numero|texto|cantidad*\n*EJEMPLO:*\n*—◉ #spamwa 5219999999999|¡Oferta de hoy!|1*`, userdb, m)
pesan = pesan.trim()
if (pesan.length > MAX_TEXT_LENGTH) return conn.sendWritingText(m.chat, `*[ ⚠️ ] EL MENSAJE ES DEMASIADO LARGO! Maximo ${MAX_TEXT_LENGTH} caracteres.*`, userdb, m)
if (jumlah && isNaN(jumlah)) return conn.sendWritingText(m.chat, `*[ ⚠️ ] LA CANTIDAD DEBE SER UN NUMERO!*`, userdb, m)
const numbers = [...new Set(nomor.split(',').map(v => v.replace(/[-+<>@]/g, '').replace(/ +/g, '').replace(/^[0]/g, '62').trim()).filter(v => v.length > 4 && v.length < 20))]
if (!numbers.length) return conn.sendWritingText(m.chat, `*[ ⚠️ ] NO SE ENCONTRO NINGUN NUMERO VALIDO!*`, userdb, m)
const count = jumlah ? Math.min(parseInt(jumlah, 10), MAX_QUEUE_CHATS) : 1
// Un solo numero con cantidad: se repite ese chat; varios numeros: 1 vez cada uno.
const targets = numbers.length === 1 && count > 1
  ? Array.from({ length: count }, () => numbers[0] + '@s.whatsapp.net')
  : numbers.slice(0, MAX_QUEUE_CHATS).map(v => v + '@s.whatsapp.net')
if (targets.length > MAX_QUEUE_CHATS) return conn.sendWritingText(m.chat, `*[ ⚠️ ] DEMASIADOS CHATS! Maximo ${MAX_QUEUE_CHATS} por cola.*`, userdb, m)
// Solo clientes que existen en WhatsApp; los demas se avisan y no se les envia.
const valid = []
const invalid = []
for (const jid of targets) {
  try { const res = await conn.onWhatsApp(jid); if (res?.[0]?.exists) valid.push(jid); else invalid.push(jid) } catch (e) { invalid.push(jid) }
}
if (!valid.length) return conn.sendWritingText(m.chat, `*[ ⚠️ ] NINGUN NUMERO EXISTE EN WHATSAPP.*`, userdb, m)
const { queue, error } = createQueue(db, botJid, { text: pesan, targets: valid, mode: numbers.length === 1 && count > 1 ? 'repetido' : 'oferta' })
if (error || !queue) return conn.sendWritingText(m.chat, `*[ ⚠️ ] NO SE PUDO CREAR LA COLA DE SPAMWA.*`, userdb, m)
await save()
processQueue(queue, { send: (jid, txt) => conn.sendWritingText(jid, txt, userdb, m), save }).catch(console.error)
let resp = `*[❗] COLA DE SPAMWA INICIADA*\n*Chats en cola: ${valid.length}*\n*Por tanda: maximo ${BATCH_SIZE} chats*\n*Espera entre mensajes: cada vez mas larga (20s a 88s)*\n*Espera entre tandas: ${BATCH_WAIT_MINUTES} minutos*\n\nLa cola queda guardada en la base de datos: si el bot se reconecta, continua sin repetir.`
if (invalid.length) resp += `\n\n*[❗] Numeros que no existen y no se les enviara: ${invalid.length}*`
return conn.sendWritingText(m.chat, resp, userdb, m)
}
handler.help = ['spamwa <numero>|<mensaje>|<cantidad>']
handler.tags = ['General']
handler.command = /^spam(wa)?$/i
handler.owner = true
handler.group = false
handler.premium = false
handler.private = true
handler.limit = true
handler.menu = [];
handler.type = "";
handler.disabled = false;

export default handler
