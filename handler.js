import fs from 'fs';
import chalk from 'chalk';
import {loadDatabase, configDinamics, loadStats, saveStats, loadSettings, loadMsgs, loadSticker, savePriv, loadGroup, loadPriv} from './lib/database.js'
import { __filename, opts, resolveUserKey } from './lib/functions.js';
import { userID, groupID, lid, owner, prems, mods, newsletterID, sBroadCastID } from './config.js';
import { botSettings, msgsProxy, settingsProxy, statsProxy, stickerProxy, dataPrivChat, dataGroupChat, dataGroupUser, createChatsProxy, createPrivsProxy, createGroupsProxy} from './DataBaseINIFunc.js';
import { isJidGroup, isLidUser, isPnUser, jidNormalizedUser } from '@whiskeysockets/baileys';
/**
* @type {import('@whiskeysockets/baileys')}
*/
const isNumber = (x) => typeof x === 'number' && !isNaN(x);
const delay = (ms) =>
isNumber(ms) &&
new Promise((resolve) =>
setTimeout(function () {
clearTimeout(this);
resolve();
}, ms)
);
let timeNow = new Date(Date.now()).toString()
let time = timeNow
/**
* Handle messages upsert
* @param {import('@whiskeysockets/baileys').BaileysEventMap<unknown>['messages.upsert']} groupsUpdate
*/
export async function handler(chatUpdate, objs) {
const { proto, WAMessageStubType, isJidBot } = (await import('@whiskeysockets/baileys'));
const {inMstore, storeFile, nameProcess, botDB, index, indexFile, privsDir, groupsDir} = objs
const path = await import('path');
const { format } = await import('util');
const { smsg } = await import('./lib/simple.js');
const thisUserLid = jidNormalizedUser(this.user.lid)
const db = {data: {bot: {[thisUserLid]: {chats: createChatsProxy(botDB, indexFile, index)}}}};
this.msgqueque = this.msgqueque || [];
if (!chatUpdate) {
return;
}
this.pushMessage(chatUpdate.messages).catch(console.error);
let m = chatUpdate.messages[chatUpdate.messages.length - 1];
if (!m) {
return;
}
const data = {}
try {
m = smsg(this, m) || m;
if (!m) {
return;
}
m.exp = 0;
m.money = false;
m.limit = false;
const resolveUser = await this.resolveUser(m.sender)
const groupMetadata = (m.isGroup ? (this.chats[m.chat]?.metadata || await this.groupMetadata(m.chat).catch((_) => null)) || {} : {}) || {};
const participants = (m.isGroup ? groupMetadata.participants : []) || [];
const addressingMode = groupMetadata?.addressingMode
const isLidGroup = addressingMode === 'lid'
const participantFind = (participants.find((u) => isLidGroup ? this.decodeJid(u.id) === m.sender : this.decodeJid(u.phoneNumber) === m.sender)) || {}
const isCommunityAnnounce = groupMetadata?.isCommunityAnnounce
const isAnnounce = groupMetadata?.announce
const userFind = m.isGroup ? participantFind || {} : {}; // User Data()
const botGroup = (m.isGroup ? isLidGroup ? participants.find((u) => this.decodeJid(u.id) == thisUserLid || this.decodeJid(u.phoneNumber) == this.user.jid) : participants.find(p => this.decodeJid(p.id) === this.user.jid) : {}) || {}; // Your Data
const senderJid = resolveUser?.jid
const isRAdmin = m.isGroup ? userFind?.admin === 'superadmin' || false : false
const isAdmin = m.isGroup ? isRAdmin || userFind?.admin === 'admin' || false : false // Is User Admin?
const isBotAdmin = m.isGroup ? botGroup?.admin === 'admin' || botGroup?.admin === 'superadmin' || false : false; // Are you Admin or SuperAdmin?
const isROwner = owner.some(([{pn, id}, name, boolean]) => {return m.sender === pn + userID || m.sender === id + lid || thisUserLid === m.sender})
const isOwner = isROwner || m.fromMe;
const isMods = isOwner || mods.map((v) => v.replace(/[^0-9]/g, '') + userID).includes(m.sender);
const isPrems = isROwner || prems.map((v) => v.replace(/[^0-9]/g, '') + userID).includes(m.sender);


const bot = db.data.bot[thisUserLid]
let chats = {}
let privs = {}
let groups = {}
let chat = {}
let users = {}
let user = {}
let msgs = {}
let sticker = {}
let stats = {}
let settings = {}
try {
// TODO: use loop to insert data instead of this
let bot = db.data.bot[thisUserLid]
if (typeof bot !== 'object')
db.data.bot[thisUserLid] = {};
if (bot) {
chats = createChatsProxy(botDB, indexFile, index)//, indexFile
if (chats) {
privs = chats.privs// || {}const
//privados
if (isLidUser(m.chat)) {
if (m.chat === m.sender) {
const key = resolveUserKey(privs, m.chat, m.senderJid || senderJid)
chat = dataPrivChat(privsDir, key, indexFile, index)
if (!(chat.jid && chat.name)) {
const name = this.chats[m.chat]?.name
Object.assign(chat, {...this.chats[m.sender]})
}
user = chat
if (m.fromMe) {
const key = resolveUserKey(privs, m.chat, this.user.jid)
chat = dataPrivChat(privsDir, key, indexFile, index)
if (!(chat.jid && chat.name)) {

Object.assign(chat, {...this.chats[thisUserLid]})
}
user = chat
}
} else if (m.chat !== m.sender) {
const key = resolveUserKey(privs, thisUserLid, this.user.jid)

chat = dataPrivChat(privsDir, key, indexFile, index)
if (!(chat.jid && chat.name)) {
Object.assign(chat, {...this.chats[thisUserLid]})
}

user = chat
users = privs
}

} else if (isPnUser(m.chat)) {

}

//grupos
groups = chats.groups
if (isJidGroup(m.chat)) {
let senderjid = m.senderJid || senderJid
chat = dataGroupChat(groupsDir, m.chat, indexFile, index)
if (chat.nameChat !== this.chats[m.chat]?.subject) chat.nameChat = this.chats[m.chat]?.subject ? this.chats[m.chat].subject : ''
users = chat.users || groups[m.chat].users
let changedUsers = false
for (let p of participants) {
let id = p.id
if (!id) continue
const keyUser = resolveUserKey(users, id, p.phoneNumber)
if (keyUser in users) continue

user = dataGroupUser(users, keyUser)
let {name, lid, jid, phoneNumber} = this.chats[id] || {name: '', lid: p.id, jid: p.phoneNumber, phoneNumber: p.phoneNumber ? p.phoneNumber.split('@')[0] : ''}
chat.users[keyUser] = {...user, name, lid: p.id || lid, jid: p.phoneNumber ? p.phoneNumber : jid || '', phoneNumber: p.phoneNumber ? p.phoneNumber.split('@')[0] : phoneNumber || ''}
changedUsers = true
}
for (const keyUser of Object.keys(users)) {
const user = users[keyUser]

const stillPresent = participants.some(p => {
return ((p.id && (p.id === keyUser || p.id === user.lid)) || (p.phoneNumber && (p.phoneNumber === keyUser || p.phoneNumber === user.jid)))
})

if (!stillPresent) {
delete users[keyUser]
changedUsers = true
}
}
if (changedUsers) {
chat.users = {...users}
}
const keyUser = resolveUserKey(users, m.sender, m.senderJid || senderJid)
user = dataGroupUser(users, keyUser)
if (!(keyUser in users)) {
if (!user.jid) user.jid = userFind?.phoneNumber ? userFind.phoneNumber : senderjid ? senderjid : undefined
if (!user.name) user.name = this.chats[m.sender]?.name || ''
}
}
} else if (!chats || typeof chats !== 'object') {
createChatsProxy(chats, indexFile, index)//, indexFile
}
} else {
db.data.bot[this.user.jid] = {}
}
msgs = msgsProxy(botDB)
sticker = stickerProxy(botDB)
stats = statsProxy(botDB)
settings = settingsProxy(botDB)
} catch (e) {
console.error(e);
}
const toOwner = owner.filter(async ([number, _, isDeveloper]) => isDeveloper && number.pn && number.id)
let {plugins, opts, prefix } = await import('./lib/functions.js');
const properPrint = {
chat,
senderJid,
isCommunityAnnounce,
isAnnounce,
groupMetadata
}
try {
if (!opts['noprint']) await (await import(`./lib/print.js`)).default(m, this, properPrint);
if (WAMessageStubType[m.messageStubType] === 'CIPHERTEXT' || /Protocol/ig.test(m.mtype)) {
}

} catch (e) {
console.log('ErrorPrint:', e.stack);
}
const MAX_AGE = 60 * 1000

const msgTime = m.messageTimestamp * 1000
const now = Date.now()


if (now - msgTime > MAX_AGE) {
console.log(`${nameProcess} Ignorado mensaje viejo: `, m.key.id)
return
}
if (opts['nyimak']) return;
if (!m.fromMe && opts['self']) return;
if (opts['pconly'] && m.chat.endsWith('g.us')) return;
if (opts['gconly'] && !m.chat.endsWith('g.us')) return;
if (opts['swonly'] && m.chat !== sBroadCastID) return;
if (typeof m.text !== 'string') m.text = '';

if (opts['queque'] && m.text && !(isMods || isPrems)) {
let queque = this.msgqueque,
time = 1000 * 5;
const previousID = queque[queque.length - 1];
queque.push(m.id || m.key.id);
setInterval(async function () {
if (queque.indexOf(previousID) === -1) clearInterval(this);
await delay(time);
}, time);
}

if (m.isBaileys) return;
m.exp += Math.ceil(Math.random() * 10);

let {info: configInfo} = await import('./config.js')
const {start, info: infojson} = await configDinamics()
const info = Object.assign(configInfo, infojson)

const {pluginsPath} = objs
for (let [name, plugin] of plugins.entries()) {
if (!plugin) continue;
if (plugin.disabled) continue;
const __filename = path.join(pluginsPath, path.basename(name));
const proper = {
chatUpdate,
plugins,
__filename,
info,
start,
db,
botlid: thisUserLid,
botDB,
chatsdb: {privs, groups},
privsdb: privs,
groupsdb: groups,
chatdb: chat,
usersdb: users,
userdb: user,
botsettings: settings,
botstats: stats,
botsticker: sticker,
botmsgs: msgs,
isLidGroup,
senderJid,
...objs
}
if (typeof plugin.all === 'function') {
try {
await plugin.all.call(this, m, proper);
} catch (e) {
console.error(e);
for (let [data] of toOwner) {
let onW = (await this.onWhatsApp(data.pn))[0] || {};
if (onW.exists) {
let owNumber = data.id + lid || data.pn + userID
let resp = `*[REPORTE DE COMANDO CON FALLOS]*\n\n*PLUGIN:* ${__filename}\n*USUARIO:* ${m.sender}\n*COMANDO:* ${m.text}\n\n*ERROR:*\n\`\`\`${format(e)}\`\`\`\n\n*[!] REPORTELO AL CREADOR, EL TRATARA DE DARLE SOLUCIÓN, PUEDE USAR EL COMANDO #reporte*`.trim()
await this.sendWritingText(onW.jid ? onW.jid : owNumber, resp, user, m )
}
}
}
}
if (!opts['restrict'])
if (plugin.tags && plugin.tags.includes('admin')) {
continue;
}
const str2Regex = (str) => str.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');
let _prefix = plugin.customPrefix ? plugin.customPrefix : this.prefix ? this.prefix : prefix;
let match = ( _prefix instanceof RegExp ? [[_prefix.exec(m.text), _prefix]] : Array.isArray(_prefix) ? _prefix.map((p) => {
let re = p instanceof RegExp ? p : new RegExp(str2Regex(p));
return [re.exec(m.text), re];
}) : typeof _prefix === 'string' ? [[new RegExp(str2Regex(_prefix)).exec(m.text), new RegExp(str2Regex(_prefix)), ],] : [[[], new RegExp()]]).find((p) => p[1]);
const properBefore = Object.assign(proper, {
match,
conn: this,
text: m.text,
groupMetadata,
participants,
participantFind,
userFind,
botGroup,
isROwner,
isOwner,
isRAdmin,
isAdmin,
isBotAdmin,
isPrems,
})
if (typeof plugin.before === 'function') {
if (
await plugin.before.call(this, m, properBefore)
)
continue;
}
if (typeof plugin !== 'function') continue;
let usedPrefix;
if ((usedPrefix = (match[0] || '')[0])) {
let noPrefix = m.text.replace(usedPrefix, '');
let [command, ...args] = noPrefix.trim().split` `.filter((v) => v);
args = args || [];
let _args = noPrefix.trim().split` `.slice(1);
let text = _args.join` `;
command = (command || '').toLowerCase();
const {func} = objs
let isAccept =
plugin.command instanceof RegExp // RegExp Mode?
? plugin.command.test(command)
: Array.isArray(plugin.command) // Array?
? plugin.command.some((cmd) =>
cmd instanceof RegExp // RegExp in Array?
? cmd.test(command)
: cmd === command
)
: typeof plugin.command === 'string' // String?
? plugin.command === command
: false;

if (!isAccept) {
continue;
}
m.plugin = name;
if (m.chat in chat || m.sender in users) {

if (!['owner-(ban-desban)chat.js', 'gc-link.js', 'gc-hidetag.js', 'info-creator.js'].includes(name) && chat && chat.isBanned && !isROwner) return; // Except this

if (name != 'owner-(ban-desban)chat.js' && name != 'owner-exec.js' && name != 'owner-exec2.js' && name != 'tool-delete.js' && chat?.isBanned && !isROwner) return;
if (user.banned) return
}

let adminMode = m.isGroup ? chat.modoadmin : false;
let hl = _prefix;
let animxscans = `${plugin.botAdmin || plugin.admin || plugin.group || plugin || noPrefix || hl || m.text.slice(0, 1) == hl || plugin.command}`;
if (adminMode && !isOwner && !isROwner && m.isGroup && !isAdmin && animxscans) return;
/***/
if (!isPrems && plugin.limit && user.limit < plugin.limit * 1) {
let resp = `*[! INFO!] SUS DIAMANTES SE HAN AGOTADO, PUEDE COMPRAR MÁS USANDO EL COMANDO ${usedPrefix}buy <cantidad>*`;
await this.sendWritingText(m.chat, resp, user, m )
continue; // Limit habis
}
if (plugin.level > user.level) {
let resp = `*[❗INFO ❗] SE REQUIERE EL NIVEL ${plugin.level} PARA USAR ESTE COMANDO. TU NIVEL ES ${user.level}*`;
this.sendWritingText(m.chat, resp, user, m )
continue; // If the level has not been reached
}
if (plugin.rowner && plugin.owner && !(isROwner || isOwner)) { // Both Owner
func.fail('owner', m, this, user);
continue;
}
if (plugin.rowner && !isROwner) { // Real Owner
func.fail('rowner', m, this, user);
continue;
}
if (plugin.owner && !isOwner) { // Number Owner
func.fail('owner', m, this, user);
continue;
}
if (plugin.mods && !isMods) { // Moderator
func.fail('mods', m, this, user);
continue;
}
if (plugin.premium && !isPrems) { // Premium
func.fail('premium', m, this, user);
continue;
}
if (plugin.group && !m.isGroup) { // Group Only
func.fail('group', m, this, user);
continue;
} else if (plugin.botAdmin && !isBotAdmin) { // You Admin
func.fail('botAdmin', m, this, user);
continue;
} else if (plugin.admin && !isAdmin) { // User Admin
func.fail('admin', m, this, user);
continue;
}
if (plugin.private && m.isGroup) { // Private Chat Only
func.fail('private', m, this, user);
continue;
}
if (plugin.register == true && user.registered == false) { // Butuh daftar?
func.fail('unreg', m, this, user);
continue;
}
properPrint.isCommand = true;
let properHandler = Object.assign(properBefore, {
usedPrefix,
noPrefix,
_args,
args,
command,
text,
});
try {
await plugin.call(this, m, properHandler);
if (!isPrems) {
m.limit = m.limit || plugin.limit || false;
}
} catch (e) {
// Error occured
m.error = e;
console.error(e);
if (e) {
let text = format(e);
const {APIKeys} = await import('./api.js')
for (let key of Object.values(APIKeys)) {
text = text.replace(new RegExp(key, 'g'), '#HIDDEN#');
}
if (e.name)
for (let [data] of toOwner) {
console.log('handler: ', data)//m.messageTimestamp, m.sender, m.mtype, msg
let owW = (await this.onWhatsApp(data.pn))[0] || {};
if (owW.exists) {
let owNumber = data.id + lid || data.pn + userID
let resp = `*[¡REPORTE DE COMANDO CON FALLOS!]*\n\n*PLUGIN:* ${__filename}\n*USUARIO:* ${m.sender}\n*COMANDO:* ${usedPrefix}${command} ${args.join( ' ')}\n\n\`\`\`${text}\`\`\`\n\n*[!] REPORTELO AL CREADOR, EL TRATARA DE DARLE SOLUCION, PUEDE USAR EL COMANDO #reporte*`.trim()
await this.sendWritingText(owW.jid ? owW.jid : owNumber, resp, user, m )
}
}
let resp = text;
return this.sendWritingText(m.chat, resp, user, m )
}
} finally {
if (typeof plugin.after === 'function') {
try {
await plugin.after.call(this, m, properHandler);
} catch (e) {
console.error(e);
}
}
if (m.limit) {
let resp = m.limit + ' DIAMANTE 💎 USADO';
this.sendWritingText(m.chat, resp, user, m )
}
let xp = 'exp' in plugin ? parseInt(plugin.exp) : 17; // XP Earning per command
if (xp > 200) {
let resp = 'Ngecit -_-';
//this.sendWritingText(m.chat, resp, m )
} // Hehehe
else {
m.exp += xp;
}
}
break;
}
}
if (opts['queque'] && m.text) {
const quequeIndex = this.msgqueque.indexOf(m.id || m.key.id);
if (quequeIndex !== -1) {
this.msgqueque.splice(quequeIndex, 1);
}
}

if (opts['autoread']) await this.readMessages([m.key]);
if (settings.autoread2) await this.readMessages([m.key]);
data.properPrint = properPrint
} catch (e) {
console.error('ErrorHandler: ', e.stack);
} finally {
if (!fs.existsSync(storeFile)) inMstore.writeToFile(storeFile)
}
try {
const MAX_STORE_SIZE_MB = 5
const stats = fs.statSync(storeFile)
const sizeMB = stats.size / (1024 * 1024)

if (sizeMB > MAX_STORE_SIZE_MB) {
console.warn(`⚠️ storeFile de ${storeFile} excede ${MAX_STORE_SIZE_MB} MB. Podando mensajes viejos en vez de borrar todo...`)
if (typeof inMstore.pruneStore === 'function') inMstore.pruneStore()
if (typeof inMstore.scheduleWrite === 'function') inMstore.scheduleWrite(storeFile, 0)
else inMstore.writeToFile(storeFile)
} else {
if (typeof inMstore.scheduleWrite === 'function') inMstore.scheduleWrite(storeFile)
else inMstore.writeToFile(storeFile)
}
} catch (error) {
console.log ('dataHAndler: ', error, storeFile)
if (typeof inMstore.scheduleWrite === 'function') inMstore.scheduleWrite(storeFile)
else inMstore.writeToFile(storeFile)
}
}


export async function groupsUpdate(groupsUpdate, objs) {
const {db, dbGroups, groupsDir, botDB, index, indexFile} = objs
for (const groupUpdate of await groupsUpdate) {
const {id, subject, author} = groupUpdate;
if (!id) continue;
if (!isJidGroup(id)) continue
dataGroupChat(groupsDir, id, indexFile, index)
}
}

export async function participantsUpdate(participantUpdate, objs) {
let {id: groupID, author, authorPn, authorUsername, participants, action} = participantUpdate
const {db, botDB, dbGroups, groupsDir, nameProcess, index, indexFile} = objs
if (!isJidGroup(groupID)) return
let chats = createChatsProxy(botDB, indexFile, index)
const groups = chats.groups
const chat = createGroupsProxy(groupsDir, groupID, indexFile, index)

console.log('participantsUpdate: ', participantUpdate)//dataif 
let users = chat.users
if (users) {
for (let participant of participants) {
const {id, phoneNumber, admin} = participant
const keyUser = resolveUserKey(users, id, phoneNumber)
let user = users[keyUser]
if (typeof user !== 'object') users[keyUser] = {...dataGroupUser(users, keyUser)}
if (action === ('add')) {
if (!user) {
chat.users[keyUser] = user
if (!users[keyUser]?.jid) users[keyUser].jid = phoneNumber
}
} else if (action === 'remove') {
delete chat.users[id]

console.log(`Usuario ${phoneNumber} eliminado de la base de datos.`);
} else if (action === ('promote')) {
if (!user) {
chat.users[id] = user
if (!users[id]?.jid) users[id].jid = phoneNumber
}
} else if (action === ('demote')) {
if (!user) {
}
}
}
} else {

}
}

export async function callUpdate(callUpdate, proper) {
let conn = this
proper.conn = conn
const {db, func} = proper
const {owner} = await import('./config.js')
await func.call(callUpdate, {db, conn: this, owner, ...proper})
}

export async function deleteUpdate(message, objs) {
const {remoteJid, fromMe, id, participant } = message;
const {db, func, botDB} = objs
const settings = loadSettings(botDB)
let onDeleteUpdate = settings.deleteUpdate
if (onDeleteUpdate) return
try {
if (fromMe) return;

if (!id) return
let msg = this.serializeM(this.loadMessage(id));
if (!msg) return;
let resp = `
━━━━⬣*ANTI DELETE*⬣━━━━
*■ Nombre:* @${participant.split`@`[0]}
*■ Enviando el mensaje..*
*■ Para desactivar esta función escriba el comando:*
*—◉ #disable antidelete*
*—◉ #enable delete*
━━━━⬣*ANTI DELETE*⬣━━━━
`.trim();
await this.writing(this.user.jid, resp)
await this.sendMessage(this.user.jid, { text: resp.trim(), mentions: this.parseMention(resp, msg) }, {quoted: msg, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100} )
let url
let quoted = msg.quoted ? msg.quoted : msg
if (msg.mtype === 'imageMessage') {
var mediax = await quoted.download?.()
url = msg.message.imageMessage.url
return this.sendMessage(this.user.jid, { image: mediax, caption: resp.trim(), mentions: this.parseMention(resp, msg) }, {quoted: msg, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100});
}
if (msg.mtype === 'videoMessage') {
var mediax = await quoted.download?.()
url = msg.message.videoMessage.url
return this.sendMessage(this.user.jid, { video: mediax, mentions: msg.message.videoMessage.caption, mimetype: 'video/mp4', caption: msg.message.videoMessage.caption }, {userJid: this.user.jid, quoted: msg, ephemeralExpiration: 2*60*1000 } )
}
if (msg.mtype === 'stickerMessage') {
var mediax = await quoted.download?.()
url = msg.message.stickerMessage.url
return this.sendMessage(this.user.jid, {sticker: mediax,mimetype: 'image/webp', asSticker: true}, { quoted: msg, ephemeralExpiration: 2*60*1000 });
}
if (msg.mtype === 'audioMessage') {
var mediax = await quoted.download?.()
url = msg.message.audioMessage.url
return this.sendMessage(this.user.jid, { audio: mediax, seconds: msg.message.audioMessage.seconds, ptt: msg.message.audioMessage.ptt, mimetype: msg.message.audioMessage.mimetype, fileName: msg.message.audioMessage.fileName }, { quoted: msg, ephemeralExpiration: 2*60*1000 })
}
if (msg.mtype === 'documentMessage') {
var mediax = await quoted.download?.()
return this.sendMessage(this.user.jid, {document: mediax, mimetype: msg.message.documentMessage.mimetype, fileName:msg.message.documentMessage.filename, fileLength:msg.message.documentMessage.fileLength}, { quoted: msg, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100});
}
if (msg.mtype === 'documentWithCaptionMessage') {
var mediax = await quoted.download?.()
return this.sendMessage(this.user.jid, {document: mediax, caption: msg.message.documentWithCaptionMessage.message.documentMessage.caption, mimetype: msg.message.documentWithCaptionMessage.message.documentMessage.mimetype, fileName: msg.message.documentWithCaptionMessage.message.documentMessage.filename, fileLength:msg.message.documentWithCaptionMessage.message.documentMessage.fileLength}, { quoted: msg, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100});
}
if (msg.mtype === 'extendedTextMessage') {
return this.sendMessage(this.user.jid, { text: msg.message.extendedTextMessage.text.trim(), mentions: this.parseMention(msg.message.extendedTextMessage.text, msg) }, {quoted: msg, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100})
}
if (msg.mtype === 'conversation') {
return this.sendMessage(this.user.jid, { text: msg.message.conversation.trim(), mentions: this.parseMention( msg.message.conversation, msg) }, {quoted: msg, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100})
}

let q = await this.copyNForward(this.user.jid, msg).catch((e) => console.log(e, m));
setTimeout(async () => {
await this.sendMessage(this.user.jid, { delete: { remoteJid: this.user.jid, fromMe: true, id: q.key.id } });
}, 24*60*1000);

} catch (e) {
console.error('ErrorDU: ' ,e);
}
}
let file = __filename(import.meta.url, true);
fs.watchFile(file, async () => {
fs.unwatchFile(file);
if (global.reloadHandler) await global.reloadHandler(true);
console.log(chalk.redBright(`Se actualizo "handler.js"`));
});
