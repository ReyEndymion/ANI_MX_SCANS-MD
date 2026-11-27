// lib/spamwaQueue.js
// Cola persistente para spamwa (ofertas a clientes ya registrados, bot de servicio privado).
// Logica pura, sin hablar con WhatsApp: se puede probar sin conectar el bot.
// Reglas de Rey: una sola ejecucion a la vez, maximo 5 chats por tanda,
// espera cada vez mas larga entre mensajes, 10 minutos entre tandas,
// y la cola sobrevive a una reconexion porque vive en la DB del bot.
export const BATCH_SIZE = 5
export const BATCH_WAIT_MS = 10 * 60 * 1000
export const BATCH_WAIT_MINUTES = 10
export const MAX_QUEUE_CHATS = 50
export const MAX_TEXT_LENGTH = 1000
// Espera antes de cada mensaje de la tanda: cada vez mas larga, con azar.
export const BATCH_DELAYS_MS = [
  [20000, 28000],
  [35000, 43000],
  [50000, 58000],
  [65000, 73000],
  [80000, 88000],
]
export const delayFor = (indexInBatch) => {
  const [min, max] = BATCH_DELAYS_MS[Math.min(indexInBatch, BATCH_DELAYS_MS.length - 1)]
  return min + Math.random() * (max - min)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// La cola vive en db.data.bot[botJid].spamwa, al lado de chats, msgs, stats y
// settings: estructura basada en chats y por bot, NO la de Mystic Bot
// (categorias usuarios/chats/configuraciones). Cada bot tiene su propia cola.
export function getBotSpamwa(db, botJid) {
  if (!db) return null
  db.data ||= {}
  db.data.bot ||= {}
  db.data.bot[botJid] ||= {}
  return db.data.bot[botJid]
}
export function getQueue(db, botJid) {
  const bot = getBotSpamwa(db, botJid)
  return bot?.spamwa || null
}
export function isActive(queue) {
  return queue && (queue.status === 'running' || queue.status === 'waiting')
}
export function createQueue(db, botJid, { text, targets, mode = 'oferta' }) {
  const bot = getBotSpamwa(db, botJid)
  const existing = bot.spamwa
  if (isActive(existing)) return { error: 'busy', queue: existing }
  if (!text || text.length > MAX_TEXT_LENGTH) return { error: 'text' }
  if (!targets?.length || targets.length > MAX_QUEUE_CHATS) return { error: 'targets' }
  const now = Date.now()
  const queue = {
    id: `spamwa-${now}`,
    text,
    mode,
    status: 'running',
    targets: targets.map((jid) => ({ jid, status: 'pending', attempts: 0, sentAt: null, error: null })),
    sentCount: 0,
    totalCount: targets.length,
    nextBatchAt: null,
    createdAt: now,
    updatedAt: now,
    log: [],
  }
  bot.spamwa = queue
  return { queue }
}
export function markSent(queue, target, now = Date.now()) {
  target.status = 'sent'
  target.sentAt = now
  target.error = null
  queue.sentCount += 1
  queue.updatedAt = now
  queue.log.push({ jid: target.jid, sentAt: now, text: queue.text })
}
export function markFailed(queue, target, error, now = Date.now()) {
  target.status = 'failed'
  target.attempts += 1
  target.error = String(error?.message || error || 'error')
  queue.updatedAt = now
}
export function pendingTargets(queue) {
  return queue.targets.filter((t) => t.status === 'pending')
}
// Procesa la cola: una tanda de 5, espera 10 min, siguiente tanda.
// Cada chat se marca como enviado JUSTO despues de enviarlo y se guarda
// (saveFn, normalmente db.write()), asi que si el bot se reconecta a mitad
// la cola sigue pendiente y continua sin repetir y sin reiniciar el contador.
export async function processQueue(queue, { send, save, sleepFn = sleep, nowFn = Date.now } = {}) {
  if (!queue || queue.status === 'cancelled' || queue.status === 'done') return queue
  queue.status = 'running'
  await save?.()
  while (pendingTargets(queue).length > 0) {
    const batch = pendingTargets(queue).slice(0, BATCH_SIZE)
    for (let i = 0; i < batch.length; i++) {
      const target = batch[i]
      if (queue.status === 'cancelled') return queue
      await sleepFn(delayFor(i))
      if (queue.status === 'cancelled') return queue
      target.attempts += 1
      try {
        await send(target.jid, queue.text)
        markSent(queue, target, nowFn())
      } catch (e) {
        markFailed(queue, target, e, nowFn())
      }
      await save?.()
    }
    if (pendingTargets(queue).length === 0) break
    queue.status = 'waiting'
    queue.nextBatchAt = nowFn() + BATCH_WAIT_MS
    queue.updatedAt = nowFn()
    await save?.()
    await sleepFn(BATCH_WAIT_MS)
    if (queue.status === 'cancelled') return queue
    queue.status = 'running'
    queue.nextBatchAt = null
    await save?.()
  }
  queue.status = queue.targets.some((t) => t.status === 'failed') && queue.sentCount === 0 ? 'done' : 'done'
  queue.updatedAt = nowFn()
  await save?.()
  return queue
}
export function cancelQueue(queue) {
  if (!queue) return null
  queue.status = 'cancelled'
  queue.updatedAt = Date.now()
  return queue
}
export function statusText(queue) {
  if (!queue) return 'No hay ninguna cola de spamwa.'
  const pending = pendingTargets(queue).length
  const failed = queue.targets.filter((t) => t.status === 'failed').length
  let s = `*SPAMWA*\nEstado: ${queue.status}\nEnviados: ${queue.sentCount}/${queue.totalCount}\nPendientes: ${pending}\nFallidos: ${failed}`
  if (queue.status === 'waiting' && queue.nextBatchAt) {
    const mins = Math.max(0, Math.ceil((queue.nextBatchAt - Date.now()) / 60000))
    s += `\nSiguiente tanda en ~${mins} min`
  }
  return s
}
export default { BATCH_SIZE, BATCH_WAIT_MS, BATCH_WAIT_MINUTES, MAX_QUEUE_CHATS, MAX_TEXT_LENGTH, delayFor, getQueue, createQueue, processQueue, cancelQueue, statusText, isActive }
