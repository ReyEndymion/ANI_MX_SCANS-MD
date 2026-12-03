import path from 'path';
import chalk from 'chalk';
import { Boom } from '@hapi/boom';
import fetch from 'node-fetch';
import PhoneNumber from 'awesome-phonenumber';
import fs from 'fs';
import util from 'util';
import { format } from 'util';
import { fileURLToPath } from 'url';
import libstore from './store.js';
import { Jimp } from 'jimp';
import { fileTypeFromBuffer } from 'file-type';
import { info, temp, userID, groupID, lid, sBroadCastID, newsletterID } from '../config.js'
import { __filename, opts, clearTmp, parseDuration, purgeOldFiles, purgeSession } from './functions.js';
/**
* @type {import('@whiskeysockets/baileys')}
*/
import
 {
areJidsSameUser,
downloadContentFromMessage,
delay,
encodeWAMessage,
encodeNewsletterMessage,
encodeSignedDeviceIdentity,
extractMessageContent,
generateForwardMessageContent,
generateMessageIDV2,
generateMessageID,
generateWAMessage,
generateWAMessageContent,
generateWAMessageFromContent,
generateParticipantHashV2,
//isJidUser,
isHostedLidUser,
isHostedPnUser,
isJidBroadcast,
isJidBot,
isJidGroup,
isJidMetaAI,
isJidNewsletter,
isLidUser,
isPnUser,
jidDecode,
jidEncode,
jidNormalizedUser,
makeWASocket as _makeWaSocket,
normalizeMessageContent,
prepareWAMessageMedia,
proto,
PSA_WID,
S_WHATSAPP_NET,
STORIES_JID,
unixTimestampSeconds,
WA_DEFAULT_EPHEMERAL,
WAMessageStubType
}
from '@whiskeysockets/baileys'
import { generateTableContent, generateCodeBlockContent, generateLatexContent, generateLatexImageContent, generateLatexInlineImageContent, generateUnifiedResponseContent, generateRichMessageContent, captureUnifiedResponse } from './Socket/message-composer.js';
import crypto, { randomBytes } from 'node:crypto';
// Deep imports de Baileys (no se exportan desde la raíz; ver DISENO.md):
// - reporting-utils.js: reporting token (shouldIncludeReportingToken, getMessageReportingToken)
// - tc-token-utils.js: privacy tokens 1:1 (tctoken). Sin campo "exports" en Baileys,
//   estos subpaths funcionan hoy por régimen legacy; si Baileys añade "exports",
//   habría que migrar ambos archivos al bot (licencia MIT, WhiskeySockets).
import * as report from '@whiskeysockets/baileys/lib/Utils/reporting-utils.js';
import { buildMergedTcTokenIndexWrite, isTcTokenExpired, resolveIssuanceJid, resolveTcTokenJid, shouldSendNewTcToken, storeTcTokensFromIqResult } from '@whiskeysockets/baileys/lib/Utils/tc-token-utils.js';


//import * as link_preview_1 from '@whiskeysockets/baileys/Utils/index.js'
//remplace fromObjetc => create

// getBinaryFilteredBizBot — ¿el stanza / additionalNodes ya trae nodo bot biz?
// Origen: lib/Socket/interactive-handler.js:1242-1250 (migrado a simple.js; interactive-handler.js borrado 2026-12-03)
export const getBinaryFilteredBizBot = (nodeContent) => {
if (!Array.isArray(nodeContent)) return false;
return nodeContent.some(b =>
['bot'].includes(b?.tag) && b?.attrs?.biz_bot === '1'
);
};
export function makeWASocket(connectionOptions, options = {}) {
/**
* @type {import('@whiskeysockets/baileys').WASocket | import('@whiskeysockets/baileys').WALegacySocket}
*/
const store = options.inMstore
const inFlightTcTokenIssuance = new Set(); // tctoken en emisión (fire-and-forget) por JID
let conn = (_makeWaSocket)(connectionOptions);
const connUserLid = conn.user ? jidNormalizedUser(conn.user.lid) : ''
let sock = Object.defineProperties(conn, {
chats: {
value: store.chats || {},//{...()}
writable: true,
},
messages: {
value: store.messages || {},//{...()}
writable: true,
},
decodeJid: {
value(jid) {
if (!jid || typeof jid !== 'string') return (!nullish(jid) && jid) || null;
return jid.decodeJid();
},
},
resolveUser: {
/** 
*  
* @param {String} id  
* @returns {{jid: String|null, lid: String|null, id: String, pn: String|null, type: 'jid'|'lid'|'unknown'}} 
*/
async value(id) {
const mapping = conn.signalRepository.lidMapping
const cache = mapping.mappingCache
if (!id) return id
const [value, domain] = id.split('@')
if (domain === 's.whatsapp.net') {
let pLid = cache.get(`pn:${value}`)
if (!pLid) {
try {
const idLid = await mapping.getLIDForPN(id)
if(idLid) pLid = idLid.split('@')[0]
} catch (error) {
}
}
return { jid: id, lid: pLid ? pLid+lid : null, id: pLid, pn: value, type: 'jid'}
}

if (domain === 'lid') {
let pn = cache.get(`lid:${value}`)
if (!pn) {
try {
const pnJid = await mapping.getPNForLID(id)
if (pnJid) pn = pnJid.split('@')[0]
} catch (error) {  
}
}
return { jid: pn ? pn+userID : null, lid: id, id: value, pn: pn || null, type: 'lid' }
}

return { jid: id, lid: null, id: value, pn: null, type: 'unknown' }
},
},
langResponse: {
async value(text, userdb) {
if (userdb.lang === 'es') return text
if (userdb.lang) {
const mentions = [...text.matchAll(/@([0-9]{5,16}|0)/g)].map((v) => `@${v[1]}`)
try {
const {translate} = await import('@vitalets/google-translate-api')
let result = await translate(text, { to: userdb.lang, autoCorrect: true })
let mentionIndex = 0
text = result.text.replace(/@[\s\-]*([0-9\s\-]{5,20})/g, () => mentions[mentionIndex++] || '')
return text
} catch (e) {
console.log('langResponseError: ', e)
}
} else {
return text
}
}
},
formatNumberWA: {
value(string) {
let rawNumber = string.replace(/[^\d]/g, '')
let numero;
if (rawNumber.startsWith(52) && !rawNumber.startsWith('521')) {
numero = rawNumber.replace(/^52/, '521');
} else {
numero = rawNumber;
}
let newFormat = numero.replace(/\s+/g, '').match(/\d+/i).toString();
return newFormat
},
},
logger: {
get() {
return {
info(...args) {
console.log(
chalk.bold.bgRgb(51, 204, 51)('INFO '),
`[${chalk.rgb(255, 255, 255)(new Date().toLocaleTimeString('es-MX', {hour12: false, timeZoneName: 'long', timeZone: 'America/Mexico_City'}))}]:`,
chalk.cyan(format(...args)),
);
},
error(...args) {
console.log(
chalk.bold.bgRgb(247, 38, 33)('ERROR '),
`[${chalk.rgb(255, 255, 255)(new Date().toLocaleTimeString('es-MX', {hour12: false, timeZoneName: 'long', timeZone: 'America/Mexico_City'}))}]:`,
chalk.rgb(255, 38, 0)(format(...args)),
);
},
warn(...args) {
console.log(
chalk.bold.bgRgb(255, 153, 0)('WARNING '),
`[${chalk.rgb(255, 255, 255)(new Date().toLocaleTimeString('es-MX', {hour12: false, timeZoneName: 'long', timeZone: 'America/Mexico_City'}))}]:`,
chalk.redBright(format(...args)),
);
},
trace(...args) {
console.log(
chalk.grey('TRACE '),
`[${chalk.rgb(255, 255, 255)(new Date().toLocaleTimeString('es-MX', {hour12: false, timeZoneName: 'long', timeZone: 'America/Mexico_City'}))}]:`,
chalk.white(format(...args)),
);
},
debug(...args) {
console.log(
chalk.bold.bgRgb(66, 167, 245)('DEBUG '),
`[${chalk.rgb(255, 255, 255)(new Date().toLocaleTimeString('es-MX', {hour12: false, timeZoneName: 'long', timeZone: 'America/Mexico_City'}))}]:`,
chalk.white(format(...args)),
);
},
};
},
enumerable: true,
},
generateProfilePicture: {
/** Profile Image
*
* @param {Buffer} Buffer (Only Image)
* @param {Numeric} Width
* @param {Numeric} Height
*/
async value(buffer) {
const {Jimp} = await import('jimp')
const jimp_1 = await Jimp.read(buffer);
const resz = jimp_1.getWidth() > jimp_1.getHeight() ? jimp_1.resize(550, Jimp.AUTO) : jimp_1.resize(Jimp.AUTO, 650)
const jimp_2 = await Jimp.read(await resz.getBufferAsync(Jimp.MIME_JPEG));
return {
img: await resz.getBufferAsync(Jimp.MIME_JPEG)
}}
},
resize: {
/** Resize Image
* @param {Buffer} Buffer (Only Image)
* @param {Numeric} Width
* @param {Numeric} Height
*/
async value(image, width, height) {
let readImg = await Jimp.read(image)
let resizeImg = await readImg.resize(width, height).getBufferAsync(Jimp.MIME_JPEG)
return resizeImg
}
},
getFile: {
/**
* getBuffer hehe
* @param {fs.PathLike} PATH
* @param {Boolean} saveToFile
*/
async value(PATH, saveToFile = false) {
let res, filename;
const data = Buffer.isBuffer(PATH) ? PATH : PATH instanceof ArrayBuffer ? PATH.toBuffer() : /^data:.*?\/.*?;base64,/i.test(PATH) ? Buffer.from(PATH.split`,`[1], 'base64') : /^https?:\/\//.test(PATH) ? await (res = await fetch(PATH)).buffer() : fs.existsSync(PATH) ? (filename = PATH, fs.readFileSync(PATH)) : typeof PATH === 'string' ? PATH : Buffer.alloc(0);
if (!Buffer.isBuffer(data)) throw new TypeError('Result is not a buffer');
const type = await fileTypeFromBuffer(data) || {
mime: 'application/octet-stream',
ext: '.bin',
};
if (data && saveToFile && !filename) (filename = temp + new Date * 1 + '.' + type.ext, await fs.promises.writeFile(filename, data));
return {
res,
filename,
...type,
data,
deleteFile() {
return filename && fs.promises.unlink(filename);
},
};
},
enumerable: true,
},
waitEvent: {
/**
* waitEvent
* @param {String} eventName
* @param {Boolean} is
* @param {Number} maxTries
*/
value(eventName, is = () => true, maxTries = 25) { //Idk why this exist?
return new Promise((resolve, reject) => {
let tries = 0;
const on = (...args) => {
if (++tries > maxTries) reject('Max tries reached');
else if (is()) {
conn.ev.off(eventName, on);
resolve(...args);
}
};
conn.ev.on(eventName, on);
});
},
},
detectType: {
value(content) {        
if (content.requestPaymentMessage)            
return 'PAYMENT';        
if (content.productMessage)            
return 'PRODUCT';        
if (content.interactiveButtons)            
return 'INTERACTIVE_BUTTONS';        
if (content.interactiveMessage)            
return 'INTERACTIVE';        
if (content.albumMessage || content.album)            
return 'ALBUM';        
if (content.eventMessage)            
return 'EVENT';        
if (content.pollResultMessage)            
return 'POLL_RESULT';        
if (content.groupStatusMessage)            
return 'GROUP_STORY';        
return null;    
}

},
getTypeMessage: {
value(msg) {
if (msg.viewOnceMessage) {
return conn.getTypeMessage(msg.viewOnceMessage.message);
}
else if (msg.viewOnceMessageV2) {
return conn.getTypeMessage(msg.viewOnceMessageV2.message);
}
else if (msg.viewOnceMessageV2Extension) {
return conn.getTypeMessage(msg.viewOnceMessageV2Extension.message);
}
else if (msg.ephemeralMessage) {
return conn.getTypeMessage(msg.ephemeralMessage.message);
}
else if (msg.documentWithCaptionMessage) {
return conn.getTypeMessage(msg.documentWithCaptionMessage.message);
}
else if (msg.groupStatusMessageV2) {
return 'group_status';
}
else if (msg.reactionMessage) {
return 'reaction';
}
else if (msg.pollCreationMessage || msg.pollCreationMessageV2 || msg.pollCreationMessageV3 || msg.pollUpdateMessage) {
return 'poll';
}
else if (conn.getMediaType(msg)) {
return 'media';
}
else {
return 'text';
}
}
},
getMessageType: {
value(message) {
if (message.pollCreationMessage || message.pollCreationMessageV2 || message.pollCreationMessageV3 || message.pollUpdateMessage) {
return 'poll';
}
if (message.groupStatusMessageV2) {
return 'group_status';
}
if ( message.buttonsMessage || message.templateMessage || message.interactiveMessage ) {
return 'interactive';
}
return 'text';
}
},
getMediaType: {
value(message) {
if (message.imageMessage) {
return 'image';
}
else if (message.videoMessage) {
return message.videoMessage.gifPlayback ? 'gif' : 'video';
}
else if (message.audioMessage) {
return message.audioMessage.ptt ? 'ptt' : 'audio';
}
else if (message.contactMessage) {
return 'vcard';
}
else if (message.documentMessage) {
return 'document';
}
else if (message.contactsArrayMessage) {
return 'contact_array';
}
else if (message.liveLocationMessage) {
return 'livelocation';
}
else if (message.stickerMessage) {
return 'sticker';
}
else if (message.stickerPackMessage) {
return 'sticker_pack';
}
else if (message.listMessage) {
return 'list';
}
else if (message.listResponseMessage) {
return 'list_response';
}
else if (message.buttonsResponseMessage) {
return 'buttons_response';
}
else if (message.orderMessage) {
return 'order';
}
else if (message.productMessage) {
return 'product';
}
else if (message.interactiveResponseMessage) {
return 'native_flow_response';
}
else if (message.groupInviteMessage) {
return 'url';
}
}
},
handlePayment: {    
async value(content, quoted) {        
const data = content.requestPaymentMessage;        
let notes = {};        
if (data.sticker?.stickerMessage) {            
notes = {                
stickerMessage: {                    
...data.sticker.stickerMessage,                    
contextInfo: {                        
stanzaId: quoted?.key?.id,                        
participant: quoted?.key?.participant || content.sender,                        
quotedMessage: quoted?.message                    
}                
}            
};        
}        
else if (data.note) {            
notes = {                
extendedTextMessage: {                    
text: data.note,                    
contextInfo: {                        
stanzaId: quoted?.key?.id,                        
participant: quoted?.key?.participant || content.sender,                        
quotedMessage: quoted?.message                    
}                
}            
};        
}        
return {            
requestPaymentMessage: proto.Message.RequestPaymentMessage.fromObject({                
expiryTimestamp: data.expiry || 0,                
amount1000: data.amount || 0,                
currencyCodeIso4217: data.currency || 'IDR',                
requestFrom: data.from || '0@s.whatsapp.net',                
noteMessage: notes,                
background: data.background ?? {                    
id: 'DEFAULT',                    
placeholderArgb: 0xFFF0F0F0                
}            
})        
};    
}    
},
handleProduct: {    
async value(content, _jid, _quoted) {        
const { title, description, thumbnail, productId, retailerId, url, body = '', footer = '', buttons = [], priceAmount1000 = null, currencyCode = 'IDR' } = content.productMessage;        
let productImage;        
if (Buffer.isBuffer(thumbnail)) {            
const { imageMessage } = await generateWAMessageContent({ image: thumbnail }, { upload: conn.waUploadToServer });            
productImage = imageMessage;        
}        
else if (typeof thumbnail === 'object' && thumbnail.url) {            
const { imageMessage } = await generateWAMessageContent({ image: { url: thumbnail.url } }, { upload: conn.waUploadToServer });            
productImage = imageMessage;        
}        
return {            
viewOnceMessage: {                
message: {                    
interactiveMessage: {                        
body: { text: body },                        
footer: { text: footer },                        
header: {                            
title,                            
hasMediaAttachment: true,                            
productMessage: {                                
product: {                                    
productImage,                                    
productId,                                    
title,                                    
description,                                    
currencyCode,                                    
priceAmount1000,                                    
retailerId,                                    
url,                                    
productImageCount: 1                                
},                                
businessOwnerJid: '0@s.whatsapp.net'                            
}                        
},                        
nativeFlowMessage: { buttons }                    
}                
}            
}        
};    
}
},
handleInteractive: {    
async value(content, _jid, _quoted) {        
const { title, footer, thumbnail, image, video, document, mimetype, fileName, jpegThumbnail, contextInfo, externalAdReply, buttons = [], nativeFlowMessage, header } = content.interactiveMessage;        
let media = null;        
let _mediaType = null;        
if (thumbnail) {            
media = await prepareWAMessageMedia({ image: { url: thumbnail } }, { upload: conn.waUploadToServer });            
_mediaType = 'image';        
}        
else if (image) {            
const src = typeof image === 'object' && image.url                
? { image: { url: image.url } }                
: { image };            
media = await prepareWAMessageMedia(src, { upload: conn.waUploadToServer });            
_mediaType = 'image';        
}        
else if (video) {            
const src = typeof video === 'object' && video.url                
? { video: { url: video.url } }                
: { video };            
media = await prepareWAMessageMedia(src, { upload: conn.waUploadToServer });            
_mediaType = 'video';        
}        
else if (document) {            
const docPayload = { document };            
if (jpegThumbnail) {                
docPayload.jpegThumbnail = typeof jpegThumbnail === 'object' && jpegThumbnail.url                    
? { url: jpegThumbnail.url }                    
: jpegThumbnail;            
}            
media = await prepareWAMessageMedia(docPayload, { upload: conn.waUploadToServer });            
if (fileName)                
media.documentMessage.fileName = fileName;            
if (mimetype)                
media.documentMessage.mimetype = mimetype;            
_mediaType = 'document';        
}        
const interactiveMessage = {            
body: { text: title || '' },            
footer: { text: footer || '' }        
};        
if (buttons && buttons.length > 0) {            
interactiveMessage.nativeFlowMessage = { buttons };            
if (nativeFlowMessage) {                
interactiveMessage.nativeFlowMessage = {                    
...interactiveMessage.nativeFlowMessage,                    
...nativeFlowMessage                
};            
}        
}        
else if (nativeFlowMessage) {            
interactiveMessage.nativeFlowMessage = nativeFlowMessage;        
}        
if (media) {            
interactiveMessage.header = {                
title: header || '',                
hasMediaAttachment: true,                
...media            
};        
}        
else {            
interactiveMessage.header = {                
title: header || '',                
hasMediaAttachment: false            
};        
}        
const finalContextInfo = {};        
if (contextInfo) {            
Object.assign(finalContextInfo, {                
mentionedJid: contextInfo.mentionedJid || [],                
forwardingScore: contextInfo.forwardingScore || 0,                
isForwarded: contextInfo.isForwarded || false,                
...contextInfo            
});        
}        
if (externalAdReply) {            
finalContextInfo.externalAdReply = {                
title: externalAdReply.title || '',                
body: externalAdReply.body || '',                
mediaType: externalAdReply.mediaType || 1,                
thumbnailUrl: externalAdReply.thumbnailUrl || '',                
mediaUrl: externalAdReply.mediaUrl || '',                
sourceUrl: externalAdReply.sourceUrl || '',                
showAdAttribution: externalAdReply.showAdAttribution || false,                
renderLargerThumbnail: externalAdReply.renderLargerThumbnail || false,                
...externalAdReply            
};        
}        
if (Object.keys(finalContextInfo).length > 0) {            
interactiveMessage.contextInfo = finalContextInfo;        
}        
return { interactiveMessage };    
}
},
handleInteractiveButtons: {    
async value(content, _jid, _quoted) {        
const { text, caption, title, subtitle, footer, interactiveButtons, hasMediaAttachment, image, video, document, mimetype, jpegThumbnail, location, product, businessOwnerJid } = content;        
const bodyText = text || caption || '';        
const buttons = interactiveButtons.map((btn) => ({            
name: btn.name,            
buttonParamsJson: typeof btn.buttonParamsJson === 'string'                
? btn.buttonParamsJson                
: JSON.stringify(btn.buttonParamsJson)        
}));        
let headerContent = {};        
let mediaAttached = typeof hasMediaAttachment === 'boolean' ? hasMediaAttachment : false;        
if (image) {            
const src = typeof image === 'object' && image.url ? { image: { url: image.url } } : { image };            
const uploaded = await prepareWAMessageMedia(src, { upload: conn.waUploadToServer });            
headerContent = { ...uploaded };            
mediaAttached = typeof hasMediaAttachment === 'boolean' ? hasMediaAttachment : true;        
}        
else if (video) {            
const src = typeof video === 'object' && video.url ? { video: { url: video.url } } : { video };            
const uploaded = await prepareWAMessageMedia(src, { upload: conn.waUploadToServer });            
headerContent = { ...uploaded };            
mediaAttached = typeof hasMediaAttachment === 'boolean' ? hasMediaAttachment : true;        
}        
else if (document) {            
const docPayload = typeof document === 'object' && document.url                
? { document: { url: document.url } }                
: { document };            
if (mimetype)                
docPayload.mimetype = mimetype;            
const uploaded = await prepareWAMessageMedia(docPayload, { upload: conn.waUploadToServer });            
if (jpegThumbnail) {                
uploaded.documentMessage.jpegThumbnail = typeof jpegThumbnail === 'string'                    
? Buffer.from(jpegThumbnail, 'base64')                    
: jpegThumbnail;            
}            
headerContent = { ...uploaded };            
mediaAttached = typeof hasMediaAttachment === 'boolean' ? hasMediaAttachment : true;        
}        
else if (location) {            
headerContent = {                
locationMessage: {                    
degreesLatitude: location.degressLatitude || location.degreesLatitude || 0,                    
degreesLongitude: location.degressLongitude || location.degreesLongitude || 0,                    
name: location.name || ''                
}            
};            
mediaAttached = typeof hasMediaAttachment === 'boolean' ? hasMediaAttachment : true;        
}        
else if (product) {            
let productImage;            
if (product.productImage) {                
const imgSrc = typeof product.productImage === 'object' && product.productImage.url                    
? { image: { url: product.productImage.url } }                    
: { image: product.productImage };                
const uploaded = await prepareWAMessageMedia(imgSrc, { upload: conn.waUploadToServer });                
productImage = uploaded.imageMessage;            
}            
headerContent = {                
productMessage: {                    
product: {                        
productImage,                        
productId: product.productId,                        
title: product.title,                        
description: product.description,                        
currencyCode: product.currencyCode || 'IDR',                        
priceAmount1000: product.priceAmount1000,                        
retailerId: product.retailerId,                        
url: product.url,                        
productImageCount: product.productImageCount || 1                    
},                    
businessOwnerJid: businessOwnerJid || '0@s.whatsapp.net'                
}            
};            
mediaAttached = typeof hasMediaAttachment === 'boolean' ? hasMediaAttachment : true;        
}        
const interactiveMessage = {            
body: { text: bodyText },            
footer: { text: footer || '' },            
header: {                
title: title || '',                
subtitle: subtitle || '',                
hasMediaAttachment: mediaAttached,                
...headerContent            
},            
nativeFlowMessage: { buttons }        
};        
return {            
viewOnceMessage: {                
message: {                    
messageContextInfo: {                        
deviceListMetadata: {},                        
deviceListMetadataVersion: 2,                        
messageSecret: crypto.randomBytes(32)                    
},                    
interactiveMessage                
}            
}        
};    
}
},
handleCarousel: {      
async value(content, _jid, _quoted) {    
const { interactiveMessage } = content;    
const { body, footer, header, carouselMessage, contextInfo } =      
interactiveMessage;    
const processedCards = [];    
for (const card of carouselMessage.cards) {      
const cardMsg = {        
body: card.body || { text: "" },        
footer: card.footer || { text: "" },        
header: {          
title: card.header?.title || "",          
hasMediaAttachment: false,        
},      
};      
if (card.nativeFlowMessage) {        
cardMsg.nativeFlowMessage = card.nativeFlowMessage;      
}      
if (        
card.header?.imageMessage ||        
card.header?.videoMessage ||        
card.header?.documentMessage      
) {        
let headerContent = {};        
let mediaAttached = true;        
if (card.header.imageMessage) {          
const url = card.header.imageMessage.url || card.header.imageMessage;          
const src =            
typeof url === "string" ? { image: { url } } : { image: url };          
const uploaded = await prepareWAMessageMedia(src, {            
upload: conn.waUploadToServer,          
});          
headerContent = { ...uploaded };        
} else if (card.header.videoMessage) {          
const url = card.header.videoMessage.url || card.header.videoMessage;          
const src =            
typeof url === "string" ? { video: { url } } : { video: url };          
const uploaded = await prepareWAMessageMedia(src, {            
upload: conn.waUploadToServer,          
});          
headerContent = { ...uploaded };        
} else if (card.header.documentMessage) {          
const url =            
card.header.documentMessage.url || card.header.documentMessage;          
const src =            
typeof url === "string" ? { document: { url } } : { document: url };          
const uploaded = await prepareWAMessageMedia(src, {            
upload: conn.waUploadToServer,          
});          
headerContent = { ...uploaded };        
}        
cardMsg.header = {          
title: card.header?.title || "",          
hasMediaAttachment: mediaAttached,          
...headerContent,        
};      
}      
processedCards.push(cardMsg);    
}    
const interactiveMsg = {      
body: body || { text: "" },      
footer: footer || { text: "" },      
header: header || { title: "", hasMediaAttachment: false },      
carouselMessage: {        
cards: processedCards,        
messageVersion: carouselMessage.messageVersion || 1,        
carouselCardType: carouselMessage.carouselCardType ?? 1,      
},    
};    
if (contextInfo) {      
interactiveMsg.contextInfo = contextInfo;    
}    
return {      
viewOnceMessage: {        
message: {          
messageContextInfo: {            
deviceListMetadata: {},            
deviceListMetadataVersion: 2,            
messageSecret: crypto.randomBytes(32),          
},          
interactiveMessage: interactiveMsg,        
},      
},    
};  
}
},
handleAlbum: {    
async value(content, jid, quoted) {        
const array = content.albumMessage || content.album;        
const ctxInfo = content.contextInfo || {};        
const album = await generateWAMessageFromContent(jid, {            
messageContextInfo: {                
messageSecret: crypto.randomBytes(32)            
},            
albumMessage: {                
expectedImageCount: array.filter((a) => 'image' in a).length,                
expectedVideoCount: array.filter((a) => 'video' in a).length            
}        
}, { userJid: jidNormalizedUser(conn.authState?.creds?.me?.id || '') });        
await conn.relayWAMessage(jid, album.message, {            
messageId: album.key.id        
});        
for (let item of array) {            
if (ctxInfo && Object.keys(ctxInfo).length > 0 && !item.contextInfo) {                
item = { ...item, contextInfo: ctxInfo };            
}            
const img = await generateWAMessage(jid, item, {                
upload: conn.waUploadToServer,                
userJid: jidNormalizedUser(conn.authState?.creds?.me?.id || '')            
});            
img.message.messageContextInfo = {                
messageSecret: crypto.randomBytes(32),                
messageAssociation: {                    
associationType: 1,                    
parentMessageKey: album.key                
}            
};            
await conn.relayWAMessage(jid, img.message, {                
messageId: img.key.id            
});        
}        
return album;    
}
},
handleEvent: {    
async value(content, jid, quoted) {        
const eventData = content.eventMessage;        
const msg = await generateWAMessageFromContent(jid, {            
viewOnceMessage: {                
message: {                    
messageContextInfo: {                        
deviceListMetadata: {},                        
deviceListMetadataVersion: 2,                        
messageSecret: crypto.randomBytes(32)                    
},                    
eventMessage: {                        
isCanceled: eventData.isCanceled || false,                        
name: eventData.name,                        
description: eventData.description,                        
location: eventData.location || {                            
degreesLatitude: 0,                            
degreesLongitude: 0,                            
name: 'Location'                        
},                        
joinLink: eventData.joinLink || '',                        
startTime: typeof eventData.startTime === 'string'                            
? parseInt(eventData.startTime) : eventData.startTime || Date.now(),                        
endTime: typeof eventData.endTime === 'string'                            
? parseInt(eventData.endTime) : eventData.endTime || Date.now() + 3600000,                        
extraGuestsAllowed: eventData.extraGuestsAllowed !== false                    
}                
}            
}        
}, { quoted, userJid: jidNormalizedUser(conn.authState?.creds?.me?.id || '') });        
await conn.relayWAMessage(jid, msg.message, {            
messageId: msg.key.id        
});        
return msg;    
}
},
handlePollResult: {    
async value(content, jid, quoted) {        
const pollData = content.pollResultMessage;        
const msg = await generateWAMessageFromContent(jid, {            
pollResultSnapshotMessage: {                
name: pollData.name,                
pollVotes: pollData.pollVotes.map((vote) => ({                    
optionName: vote.optionName,                    
optionVoteCount: typeof vote.optionVoteCount === 'number'                        
? vote.optionVoteCount.toString()                        
: vote.optionVoteCount                
}))            
}        
}, { quoted, userJid: jidNormalizedUser(conn.authState?.creds?.me?.id || '') });        
await conn.relayWAMessage(jid, msg.message, {            
messageId: msg.key.id        
});        
return msg;    
}
},
handleGroupStory: {    
async value(content, jid, _quoted) {        
const storyData = content.groupStatusMessage;        
let waMsgContent;        
if (storyData.message) {            
waMsgContent = storyData;        
}        
else {            
waMsgContent = await generateWAMessageContent(storyData, {                
upload: conn.waUploadToServer            
});        
}        
const msg = {            
message: {                
groupStatusMessageV2: {                    
message: waMsgContent.message || waMsgContent                
}            
}        
};        
return await conn.relayWAMessage(jid, msg.message, {            
messageId: generateMessageID()        
});    
}
},
// ============================================================================
// RELAY UNIFICADO — reemplaza relayWAMessage (V1), relayWAMessageV2 (V2) y la
// copia de lib/Socket/interactive-handler.js (BORRADO 2026-12-03 por orden de
// Rey: sus funciones necesarias — getBinaryFilteredBizBot y los wrappers
// sendTable/sendCodeBlock/sendLatex — se migraron a este simple.js y el
// message-composer.js se portó de BotService a lib/Socket/).
//
// Base: relayMessage oficial de @whiskeysockets/baileys@7.0.0-rc14
// (lib/Socket/messages-send.js:428-997), adaptado al scope del bot (conn.*),
// + piezas del Mod: conversión list/buttons/template → interactivo (V2),
// inyección de messageSecret para groupStatusMessageV2 (V2), flag AI y nodo
// bot {biz_bot:1} (V2/IH), nodo de botones de V1, y el contrato de retorno
// de V1 (sentMessage + sendPresenceUpdate('paused')).
//
// Corregido respecto a V1/V2:
// - SIN .catch(purgeSession(...)): V1 lo ejecutaba en CADA envío a grupo o
//   estatus (purgeSession borra todas las pre-key-* y sender-key/session de
//   más de 1 h). Los errores de cifrado ahora se propagan, como en Baileys.
// - SIN identificadores sueltos rotos de V2: getMediaType, signalRepository,
//   messageRetryManager ahora son conn.*; reporting token por deep import.
// - msgId se asigna ANTES de construir sentMessage (V1 lo dejaba undefined
//   cuando el llamador no pasaba messageId).
// ============================================================================
relayWAMessage: {
async value(jid, message, { messageId: msgId, participant, additionalAttributes, additionalNodes, useUserDevicesCache, useCachedGroupMetadata, statusJidList, AI = false, userdb }) {
const { logger, linkPreviewImageThumbnailWidth, generateHighQualityLinkPreview, options: axiosOptions, patchMessageBeforeSending: patchBeforeSending, cachedGroupMetadata } = connectionOptions;
const patchMessageBeforeSending = patchBeforeSending || (async (m) => m);
const meId = conn.authState.creds.me.id;
const meLid = conn.authState.creds.me?.lid;
const isRetryResend = Boolean(participant?.jid);
let shouldIncludeDeviceIdentity = isRetryResend;
const statusJid = STORIES_JID;
const { user, server } = jidDecode(jid);
const isGroup = server === 'g.us';
const isStatus = jid === statusJid;
const isLid = server === 'lid';
const isNewsletter = server === 'newsletter';
const isGroupOrStatus = isGroup || isStatus;
msgId = msgId || generateMessageIDV2(conn.user?.id);
useUserDevicesCache = useUserDevicesCache !== false;
useCachedGroupMetadata = useCachedGroupMetadata !== false && !isStatus;
const participants = [];
const destinationJid = (!isStatus) ? jidEncode(user, isLid ? 'lid' : isGroup ? 'g.us' : isNewsletter ? 'newsletter' : 's.whatsapp.net') : statusJid;
const binaryNodeContent = [];
const devices = [];
const extraAttrs = {};
let reportingMessage;
const meMsg = {
deviceSentMessage: {
destinationJid,
message
},
messageContextInfo: message.messageContextInfo
};
if (participant) {
if (!isGroup && !isStatus) {
additionalAttributes = { ...additionalAttributes, 'device_fanout': 'false' };
}
const { user: participantUser, device: participantDevice } = jidDecode(participant.jid);
devices.push({
user: participantUser,
device: participantDevice,
jid: participant.jid
});
}
await conn.authState.keys.transaction(async () => {
const mediaType = conn.getMediaType(message);
if (mediaType) {
extraAttrs['mediatype'] = mediaType;
}
if (isNewsletter) {
if (message.protocolMessage?.editedMessage) {
msgId = message.protocolMessage.key?.id;
message = message.protocolMessage.editedMessage;
}
if (message.protocolMessage?.type === proto.Message.ProtocolMessage.Type.REVOKE) {
msgId = message.protocolMessage.key?.id;
message = {};
}
// --- Mod (V2/IH): convertir list/buttons a interactivo en newsletter ---
if (message.listMessage) {
const list = message.listMessage;
message = {
interactiveMessage: {
nativeFlowMessage: {
buttons: [{
name: 'single_select',
buttonParamsJson: JSON.stringify({
title: list.buttonText || 'Select',
sections: (list.sections || []).map(sec => ({
title: sec.title || '',
highlight_label: '',
rows: (sec.rows || []).map(row => ({
header: '',
title: row.title || '',
description: row.description || '',
id: row.rowId || row.id || ''
}))
}))
})
}],
messageParamsJson: '',
messageVersion: 1
},
body: { text: list.description || '' },
...(list.footerText ? { footer: { text: list.footerText } } : {}),
...(list.title ? { header: { title: list.title, hasMediaAttachment: false, subtitle: '' } } : {})
}
};
}
else if (message.buttonsMessage) {
const bMsg = message.buttonsMessage;
message = {
interactiveMessage: {
nativeFlowMessage: {
buttons: (bMsg.buttons || []).map(btn => ({
name: 'quick_reply',
buttonParamsJson: JSON.stringify({
display_text: btn.buttonText?.displayText || btn.buttonText || '',
id: btn.buttonId || btn.buttonText?.displayText || ''
})
})),
messageParamsJson: '',
messageVersion: 1
},
body: { text: bMsg.contentText || bMsg.text || '' },
...(bMsg.footerText ? { footer: { text: bMsg.footerText } } : {}),
}
};
}
// --- Fin conversión newsletter (Mod) ---
const patched = await patchMessageBeforeSending(message, []);
if (Array.isArray(patched)) {
throw new Boom('Per-jid patching is not supported in channel');
}
const bytes = encodeNewsletterMessage(patched);
if (patched.interactiveMessage && !extraAttrs['mediatype']) {
extraAttrs['mediatype'] = 'interactive';
}
binaryNodeContent.push({
tag: 'plaintext',
attrs: extraAttrs,
content: bytes
});
logger.debug({ msgId, extraAttrs }, `sending newsletter message to ${jid}`);
logger.debug({ additionalAttributes }, 'newsletter stanza attrs');
const stanza = {
tag: 'message',
attrs: {
to: jid,
id: msgId,
type: conn.getMessageType(message),
...(additionalAttributes || {})
},
content: binaryNodeContent
};
await conn.sendNode(stanza);
return;
}
if (normalizeMessageContent(message)?.pinInChatMessage || normalizeMessageContent(message)?.reactionMessage) {
extraAttrs['decrypt-fail'] = 'hide';
}
if (isGroupOrStatus && !isRetryResend) {
const [groupData, senderKeyMap] = await Promise.all([
(async () => {
let groupData = useCachedGroupMetadata && cachedGroupMetadata ? await cachedGroupMetadata(jid) : undefined;
if (groupData && Array.isArray(groupData?.participants)) {
logger.trace({ jid, participants: groupData.participants.length }, 'using cached group metadata');
}
else if (!isStatus) {
groupData = await conn.groupMetadata(jid);
}
return groupData;
})(),
(async () => {
if (!participant && !isStatus) {
const result = await conn.authState.keys.get('sender-key-memory', [jid]);
return result[jid] || {};
}
return {};
})()
]);
const participantsList = groupData ? groupData.participants.map(p => p.id) : [];
if (groupData?.ephemeralDuration && groupData.ephemeralDuration > 0) {
additionalAttributes = {
...additionalAttributes,
expiration: groupData.ephemeralDuration.toString()
};
}
if (isStatus && statusJidList) {
participantsList.push(...statusJidList);
}
const additionalDevices = await conn.getUSyncDevices(participantsList, !!useUserDevicesCache, false);
devices.push(...additionalDevices);
if (isGroup) {
additionalAttributes = {
...additionalAttributes,
addressing_mode: groupData?.addressingMode || 'lid'
};
}
// --- Mod (V2): inyectar messageSecret para groupStatusMessageV2 ---
if (message?.groupStatusMessageV2 && !message?.messageContextInfo?.messageSecret) {
const groupStatusSecret = randomBytes(32);
message = {
...message,
messageContextInfo: {
...(message.messageContextInfo || {}),
messageSecret: groupStatusSecret
},
groupStatusMessageV2: {
...message.groupStatusMessageV2,
message: {
...(message.groupStatusMessageV2.message || {}),
messageContextInfo: {
...(message.groupStatusMessageV2.message?.messageContextInfo || {}),
messageSecret: groupStatusSecret
}
}
}
};
}
// --- Mod (V2): convertir list/buttons/template a interactivo en grupo ---
if (message.listMessage) {
const list = message.listMessage;
const interactiveMessage = {
nativeFlowMessage: {
buttons: [{
name: 'single_select',
buttonParamsJson: JSON.stringify({
title: list.buttonText || 'Select',
sections: (list.sections || []).map(section => ({
title: section.title || '',
highlight_label: '',
rows: (section.rows || []).map(row => ({
header: '',
title: row.title || '',
description: row.description || '',
id: row.rowId || row.id || ''
}))
}))
})
}],
messageParamsJson: '',
messageVersion: 1
},
body: { text: list.description || '' },
footer: list.footerText ? { text: list.footerText } : undefined,
header: list.title ? { title: list.title, hasMediaAttachment: false, subtitle: '' } : undefined,
contextInfo: list.contextInfo
};
message = { interactiveMessage };
}
else if (message.buttonsMessage) {
const bMsg = message.buttonsMessage;
const buttons = (bMsg.buttons || []).map(btn => ({
name: 'quick_reply',
buttonParamsJson: JSON.stringify({
display_text: btn.buttonText?.displayText || btn.buttonText || '',
id: btn.buttonId || btn.buttonText?.displayText || ''
})
}));
const interactiveMessage = {
nativeFlowMessage: {
buttons,
messageParamsJson: '',
messageVersion: 1
},
body: { text: bMsg.contentText || bMsg.text || '' },
footer: bMsg.footerText ? { text: bMsg.footerText } : undefined,
header: bMsg.text
? { title: bMsg.text, hasMediaAttachment: false, subtitle: '' }
: (bMsg.imageMessage || bMsg.videoMessage || bMsg.documentMessage
? { hasMediaAttachment: true, ...(bMsg.imageMessage ? { imageMessage: bMsg.imageMessage } : {}), ...(bMsg.videoMessage ? { videoMessage: bMsg.videoMessage } : {}) }
: undefined),
contextInfo: bMsg.contextInfo
};
message = { interactiveMessage };
}
else if (message.templateMessage) {
const tmpl = message.templateMessage.hydratedTemplate || message.templateMessage.fourRowTemplate;
if (tmpl) {
const hydratedButtons = tmpl.hydratedButtons || [];
const buttons = hydratedButtons.map(hBtn => {
if (hBtn.quickReplyButton) {
return {
name: 'quick_reply',
buttonParamsJson: JSON.stringify({
display_text: hBtn.quickReplyButton.displayText || '',
id: hBtn.quickReplyButton.id || hBtn.quickReplyButton.displayText || ''
})
};
} else if (hBtn.urlButton) {
return {
name: 'cta_url',
buttonParamsJson: JSON.stringify({
display_text: hBtn.urlButton.displayText || '',
url: hBtn.urlButton.url || '',
merchant_url: hBtn.urlButton.url || ''
})
};
} else if (hBtn.callButton) {
return {
name: 'cta_call',
buttonParamsJson: JSON.stringify({
display_text: hBtn.callButton.displayText || '',
phone_number: hBtn.callButton.phoneNumber || ''
})
};
}
return null;
}).filter(Boolean);
const interactiveMessage = {
nativeFlowMessage: {
buttons,
messageParamsJson: '',
messageVersion: 1
},
body: { text: tmpl.hydratedContentText || tmpl.contentText || '' },
footer: tmpl.hydratedFooterText ? { text: tmpl.hydratedFooterText } : undefined,
header: tmpl.hydratedTitleText
? { title: tmpl.hydratedTitleText, hasMediaAttachment: false, subtitle: '' }
: (tmpl.imageMessage || tmpl.videoMessage || tmpl.documentMessage
? { hasMediaAttachment: true, ...(tmpl.imageMessage ? { imageMessage: tmpl.imageMessage } : {}), ...(tmpl.videoMessage ? { videoMessage: tmpl.videoMessage } : {}) }
: undefined),
contextInfo: tmpl.contextInfo
};
message = { interactiveMessage };
}
}
// --- Fin conversión en grupo (Mod) ---
const patched = await patchMessageBeforeSending(message);
if (Array.isArray(patched)) {
throw new Boom('Per-jid patching is not supported in groups');
}
const bytes = encodeWAMessage(patched);
reportingMessage = patched;
const groupAddressingMode = additionalAttributes?.['addressing_mode'] || groupData?.addressingMode || 'lid';
const groupSenderIdentity = groupAddressingMode === 'lid' && meLid ? meLid : meId;
const { ciphertext, senderKeyDistributionMessage } = await conn.signalRepository.encryptGroupMessage({
group: destinationJid,
data: bytes,
meId: groupSenderIdentity
});
const senderKeyRecipients = [];
for (const device of devices) {
const deviceJid = device.jid;
const hasKey = !!senderKeyMap[deviceJid];
if ((!hasKey || !!participant) &&
!isHostedLidUser(deviceJid) &&
!isHostedPnUser(deviceJid) &&
device.device !== 99) {
senderKeyRecipients.push(deviceJid);
senderKeyMap[deviceJid] = true;
}
}
if (senderKeyRecipients.length) {
logger.debug({ senderKeyJids: senderKeyRecipients }, 'sending new sender key');
const senderKeyMsg = {
senderKeyDistributionMessage: {
axolotlSenderKeyDistributionMessage: senderKeyDistributionMessage,
groupId: destinationJid
}
};
const senderKeySessionTargets = senderKeyRecipients;
await conn.assertSessions(senderKeySessionTargets);
const result = await conn.createParticipantNodes(senderKeySessionTargets, senderKeyMsg, extraAttrs);
shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || result.shouldIncludeDeviceIdentity;
participants.push(...result.nodes);
}
binaryNodeContent.push({
tag: 'enc',
attrs: { v: '2', type: 'skmsg', ...extraAttrs },
content: ciphertext
});
await conn.authState.keys.set({ 'sender-key-memory': { [jid]: senderKeyMap } });
}
else {
let ownId = meId;
if (isLid && meLid) {
ownId = meLid;
logger.debug({ to: jid, ownId }, 'Using LID identity for @lid conversation');
}
else {
logger.debug({ to: jid, ownId }, 'Using PN identity for @s.whatsapp.net conversation');
}
const { user: ownUser } = jidDecode(ownId);
if (!participant) {
const patchedForReporting = await patchMessageBeforeSending(message, [jid]);
reportingMessage = Array.isArray(patchedForReporting)
? patchedForReporting.find(item => item.recipientJid === jid) || patchedForReporting[0]
: patchedForReporting;
}
if (!isRetryResend) {
const targetUserServer = isLid ? 'lid' : 's.whatsapp.net';
devices.push({
user,
device: 0,
jid: jidEncode(user, targetUserServer, 0)
});
if (user !== ownUser) {
const ownUserServer = isLid ? 'lid' : 's.whatsapp.net';
const ownUserForAddressing = isLid && meLid ? jidDecode(meLid).user : jidDecode(meId).user;
devices.push({
user: ownUserForAddressing,
device: 0,
jid: jidEncode(ownUserForAddressing, ownUserServer, 0)
});
}
if (additionalAttributes?.['category'] !== 'peer') {
devices.length = 0;
const senderIdentity = isLid && meLid
? jidEncode(jidDecode(meLid)?.user, 'lid', undefined)
: jidEncode(jidDecode(meId)?.user, 's.whatsapp.net', undefined);
const sessionDevices = await conn.getUSyncDevices([senderIdentity, jid], true, false);
devices.push(...sessionDevices);
logger.debug({
deviceCount: devices.length,
devices: devices.map(d => `${d.user}:${d.device}@${jidDecode(d.jid)?.server}`)
}, 'Device enumeration complete with unified addressing');
}
}
const allRecipients = [];
const meRecipients = [];
const otherRecipients = [];
const { user: mePnUser } = jidDecode(meId);
const { user: meLidUser } = meLid ? jidDecode(meLid) : { user: null };
for (const { user: deviceUser, jid: deviceJid } of devices) {
const isExactSenderDevice = deviceJid === meId || (meLid && deviceJid === meLid);
if (isExactSenderDevice) {
logger.debug({ jid: deviceJid, meId, meLid }, 'Skipping exact sender device (whatsmeow pattern)');
continue;
}
const isMe = deviceUser === mePnUser || deviceUser === meLidUser;
if (isMe) {
meRecipients.push(deviceJid);
}
else {
otherRecipients.push(deviceJid);
}
allRecipients.push(deviceJid);
}
await conn.assertSessions(allRecipients);
const [{ nodes: meNodes, shouldIncludeDeviceIdentity: s1 }, { nodes: otherNodes, shouldIncludeDeviceIdentity: s2 }] = await Promise.all([
conn.createParticipantNodes(meRecipients, meMsg || message, extraAttrs),
conn.createParticipantNodes(otherRecipients, message, extraAttrs, meMsg)
]);
participants.push(...meNodes);
participants.push(...otherNodes);
if (meRecipients.length > 0 || otherRecipients.length > 0) {
extraAttrs['phash'] = generateParticipantHashV2([...meRecipients, ...otherRecipients]);
}
shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || s1 || s2;
}
if (isRetryResend) {
// --- Oficial rc14: re-cifrado de retry con SKDM del grupo si existe ---
const isParticipantLid = isLidUser(participant.jid);
const isMe = areJidsSameUser(participant.jid, isParticipantLid ? meLid : meId);
let messageToSend = message;
if (isGroupOrStatus) {
let groupSenderIdentity;
try {
if (meLid && (await conn.signalRepository.hasSenderKey({ group: destinationJid, meId: meLid }))) {
groupSenderIdentity = meLid;
}
else if (await conn.signalRepository.hasSenderKey({ group: destinationJid, meId })) {
groupSenderIdentity = meId;
}
} catch (e) {
logger.debug({ err: e?.message }, 'no sender key for retry SKDM');
}
if (groupSenderIdentity) {
try {
const skdm = await conn.signalRepository.getSenderKeyDistributionMessage({
group: destinationJid,
meId: groupSenderIdentity
});
messageToSend = {
...message,
senderKeyDistributionMessage: {
groupId: destinationJid,
axolotlSenderKeyDistributionMessage: skdm
}
};
}
catch (err) {
logger.warn({ err, jid: destinationJid }, 'failed to build SKDM for retry, sending without it');
}
}
}
const encodedMessageToSend = isMe
? encodeWAMessage({
deviceSentMessage: {
destinationJid,
message: messageToSend
}
})
: encodeWAMessage(messageToSend);
const { type, ciphertext: encryptedContent } = await conn.signalRepository.encryptMessage({
data: encodedMessageToSend,
jid: participant.jid
});
binaryNodeContent.push({
tag: 'enc',
attrs: {
v: '2',
type,
count: participant.count.toString()
},
content: encryptedContent
});
}
if (participants.length) {
if (additionalAttributes?.['category'] === 'peer') {
const peerNode = participants[0]?.content?.[0];
if (peerNode) {
binaryNodeContent.push(peerNode);
}
}
else {
binaryNodeContent.push({
tag: 'participants',
attrs: {},
content: participants
});
}
}
const stanza = {
tag: 'message',
attrs: {
id: msgId,
to: destinationJid,
type: isNewsletter ? conn.getTypeMessage(message) : conn.getMessageType(message),
...(additionalAttributes || {})
},
content: binaryNodeContent
};
if (participant) {
if (isJidGroup(destinationJid)) {
stanza.attrs.to = destinationJid;
stanza.attrs.participant = participant.jid;
}
else if (areJidsSameUser(participant.jid, meId)) {
stanza.attrs.to = participant.jid;
stanza.attrs.recipient = destinationJid;
}
else {
stanza.attrs.to = participant.jid;
}
}
else {
stanza.attrs.to = destinationJid;
}
if (shouldIncludeDeviceIdentity) {
stanza.content.push({
tag: 'device-identity',
attrs: {},
content: encodeSignedDeviceIdentity(conn.authState.creds.account, true)
});
logger.debug({ jid }, 'adding device identity');
}
// --- Oficial rc14: reporting token (deep import, ver DISENO.md) ---
if (!isNewsletter &&
!isRetryResend &&
reportingMessage?.messageContextInfo?.messageSecret &&
report.shouldIncludeReportingToken(reportingMessage)) {
try {
const encoded = encodeWAMessage(reportingMessage);
const reportingKey = {
id: msgId,
fromMe: true,
remoteJid: destinationJid,
participant: participant?.jid
};
const reportingNode = await report.getMessageReportingToken(encoded, reportingMessage, reportingKey);
if (reportingNode) {
stanza.content.push(reportingNode);
logger.trace({ jid }, 'added reporting token to message');
}
}
catch (error) {
logger.warn({ jid, trace: error?.stack }, 'failed to attach reporting token');
}
}
// --- Oficial rc14: tctoken (adjuntar + limpiar expirado + emitir) ---
const isPeerMessage = additionalAttributes?.['category'] === 'peer';
const is1on1Send = !isGroup && !isRetryResend && !isStatus && !isNewsletter && !isPeerMessage;
const getLIDForPN = conn.signalRepository.lidMapping.getLIDForPN.bind(conn.signalRepository.lidMapping);
const getPNForLID = conn.signalRepository.lidMapping.getPNForLID.bind(conn.signalRepository.lidMapping);
const tcTokenJid = is1on1Send ? await resolveTcTokenJid(destinationJid, getLIDForPN) : destinationJid;
const contactTcTokenData = is1on1Send ? await conn.authState.keys.get('tctoken', [tcTokenJid]) : {};
const existingTokenEntry = contactTcTokenData[tcTokenJid];
let tcTokenBuffer = existingTokenEntry?.token;
if (tcTokenBuffer?.length && isTcTokenExpired(existingTokenEntry?.timestamp)) {
logger.debug({ jid: destinationJid, timestamp: existingTokenEntry?.timestamp }, 'tctoken expired, clearing');
tcTokenBuffer = undefined;
const cleared = existingTokenEntry?.senderTimestamp !== undefined
? { token: Buffer.alloc(0), senderTimestamp: existingTokenEntry.senderTimestamp }
: null;
try {
await conn.authState.keys.set({ tctoken: { [tcTokenJid]: cleared } });
}
catch (err) {
logger.debug({ jid: destinationJid, err: err?.message }, 'failed to persist tctoken expiry cleanup');
}
}
if (tcTokenBuffer?.length && conn.serverProps?.privacyTokenOn1to1) {
stanza.content.push({
tag: 'tctoken',
attrs: {},
content: tcTokenBuffer
});
}
// --- Mod (V2/IH): nodo bot {biz_bot:1} según flag AI ---
if (!AI && isPnUser(destinationJid)) {
const alreadyHasBizBot =
getBinaryFilteredBizBot(additionalNodes || []) ||
getBinaryFilteredBizBot(stanza.content);
if (!alreadyHasBizBot) {
stanza.content.push({ tag: 'bot', attrs: { biz_bot: '1' } });
}
} else if (AI && !isGroup && !isStatus && !isNewsletter) {
const existingBizBot = getBinaryFilteredBizBot(additionalNodes || []);
if (!existingBizBot) {
stanza.content.push({ tag: 'bot', attrs: { biz_bot: '1' } });
}
}
// --- V1: nodo de botones (buttons/list/template/native_flow/...) ---
const buttonType = conn.getButtonType(message);
if (buttonType) {
const buttonNode = conn.getButtonArgs(message);
if (buttonNode) {
stanza.content.push(buttonNode);
}
logger.debug({ jid }, 'adding business node');
}
if (additionalNodes && additionalNodes.length > 0) {
stanza.content.push(...additionalNodes);
}
logger.debug({ msgId }, `sending message to ${participants.length} devices`);
await conn.sendNode(stanza);
// --- Oficial rc14: emitir tctoken propio tras el envío (fire-and-forget) ---
const isProtocolMsg = !!normalizeMessageContent(message)?.protocolMessage;
const isBotOrPSA = destinationJid === PSA_WID || isJidBot(destinationJid) || isJidMetaAI(destinationJid);
if (is1on1Send &&
!isProtocolMsg &&
!isBotOrPSA &&
typeof conn.issuePrivacyTokens === 'function' &&
shouldSendNewTcToken(existingTokenEntry?.senderTimestamp) &&
!inFlightTcTokenIssuance.has(tcTokenJid)) {
inFlightTcTokenIssuance.add(tcTokenJid);
const issueTimestamp = unixTimestampSeconds();
resolveIssuanceJid(destinationJid, conn.serverProps?.lidTrustedTokenIssueToLid, getLIDForPN, getPNForLID)
.then(issueJid => conn.issuePrivacyTokens([issueJid], issueTimestamp))
.then(async (result) => {
await storeTcTokensFromIqResult({
result,
fallbackJid: tcTokenJid,
keys: conn.authState.keys,
getLIDForPN
});
const currentData = await conn.authState.keys.get('tctoken', [tcTokenJid]);
const currentEntry = currentData[tcTokenJid];
const indexWrite = await buildMergedTcTokenIndexWrite(conn.authState.keys, [tcTokenJid]);
await conn.authState.keys.set({
tctoken: {
[tcTokenJid]: {
token: Buffer.alloc(0),
...currentEntry,
senderTimestamp: issueTimestamp
},
...indexWrite
}
});
})
.catch(err => {
logger.debug({ jid: destinationJid, err: err?.message }, 'fire-and-forget tctoken issuance failed');
})
.finally(() => {
inFlightTcTokenIssuance.delete(tcTokenJid);
});
}
if (conn.messageRetryManager && !participant) {
conn.messageRetryManager.addRecentMessage(destinationJid, msgId, message);
}
});
const sentMessage = {
key: {
remoteJid: jid,
fromMe: true,
id: msgId,
},
message,
};
if (message) {
conn.sendPresenceUpdate('paused', jid);
return sentMessage;
}
}
},
relayWAMessageV2: {
// Alias delgado al relay unificado. Contrato histórico de V2: devuelve el id
// del mensaje (string), no el sentMessage. Sin llamadores internos hoy; se
// conserva por compatibilidad con plugins que la invoquen directamente.
async value(jid, message, opts = {}) {
const sent = await conn.relayWAMessage(jid, message, opts);
return sent?.key?.id;
}
},
getButtonType: {
value(message) {
message = message?.viewOnceMessage?.message || message?.viewOnceMessageV2?.message || message?.viewOnceMessageV2Extension?.message || message?.ephemeralMessage?.message || message
if (message.buttonsMessage) {
return 'buttons';
}
else if (message.buttonsResponseMessage) {
return 'buttons_response';
}
else if (message.interactiveResponseMessage) {
return 'interactive_response';
}
else if (message.listMessage) {
return 'list';
}
else if (message.listResponseMessage) {
return 'list_response';
} else if (message.templateMessage) {
return 'template';
} else if (message.interactiveMessage?.nativeFlowMessage) {return 'native_flow';
} else if (message.interactiveMessage?.shopStorefrontMessage) {
return 'shop';
} else if (message.interactiveMessage?.collectionMessage) {
return 'collection';
} else if (message.interactiveMessage?.carouselMessage) {
return 'carousel';
} else if (message.interactiveMessage) {
return 'interactive';
}
}
},
getButtonArgs: {
value(message) {
message = message?.viewOnceMessage?.message || message?.viewOnceMessageV2?.message || message?.viewOnceMessageV2Extension?.message || message?.ephemeralMessage?.message || message
const nativeFlow = message.interactiveMessage?.nativeFlowMessage;
const firstButtonName = nativeFlow?.buttons?.[0]?.name;
const nativeFlowSpecials = [
'mpm', 'cta_catalog', 'send_location',
'call_permission_request', 'wa_payment_transaction_details',
'automated_greeting_message_view_catalog'
];
const ts = unixTimestampSeconds().toString();
const bizBase = { actual_actors: '2', host_storage: '2', privacy_mode_ts: ts };//
const qualityControl = { tag: 'quality_control', attrs: { source_type: 'third_party' } };
if (nativeFlow && (firstButtonName === 'review_and_pay' || firstButtonName === 'payment_info')) {
return {
tag: 'biz',
attrs: { native_flow_name: firstButtonName === 'review_and_pay' ? 'order_details' : firstButtonName }
};
} else if (nativeFlow && nativeFlowSpecials.includes(firstButtonName)) {
return {
tag: 'biz', attrs: bizBase,
content: [{
tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
content: [{ tag: 'native_flow', attrs: { v: '2', name: firstButtonName } }]
}, qualityControl]
};
} else if (nativeFlow || message.buttonsMessage || message.templateMessage || message.interactiveMessage) {
return {
tag: 'biz', attrs: bizBase,
content: [{
tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
}, qualityControl]
};
} else if (message.listMessage) {
return {
tag: 'biz', attrs: bizBase,
content: [{ tag: 'list', attrs: { v: '2', type: 'product_list' } }, qualityControl]
};
} else {
return { tag: 'biz', attrs: bizBase };
}
}
},
getMessageFeature: {
value(message) {
if (message.botForwardedMessage?.message?.richResponseMessage || message?.richResponseMessage) {
return 'rich_response'
}
}
},
sendFile: {
/**
* Send Media/File with Automatic Type Specifier
* @param {String} jid
* @param {String|Buffer} path
* @param {String} filename
* @param {String} caption
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} quoted
* @param {Boolean} ptt
* @param {Object} options
*/
async value(jid, path, filename = '', caption = '', quoted, ptt = false, options = {}) {
const { toAudio } = await import('./converter.js');;
const type = await conn.getFile(path, true);
let {res, data: file, filename: pathFile} = type;
if (res && res.status !== 200 || file.length <= 65536) {
try {
throw {json: JSON.parse(file.toString())};
} catch (e) {
if (e.json) throw e.json;
}
}
const opt = {};
if (quoted) opt.quoted = quoted;
if (!type) options.asDocument = true;
let mtype = '', mimetype = options.mimetype || type.mime, convert;
const durationByText = {ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100}
const durationOffText = {ephemeralExpiration: 2 * 60 * 1000 }
if (/webp/.test(type.mime) || (/image/.test(type.mime) && options.asSticker)) mtype = 'sticker', Object.assign(opt, durationOffText);
else if (/image/.test(type.mime) || (/webp/.test(type.mime) && options.asImage)) mtype = 'image', Object.assign(opt, durationByText);
else if (/video/.test(type.mime)) mtype = 'video', Object.assign(opt, durationByText);
else if (/audio/.test(type.mime)) {
(
convert = await toAudio(file, type.ext),
file = convert.data,
pathFile = convert.filename,
mtype = 'audio',
mimetype = options.mimetype || 'audio/mpeg; codecs=opus'
);
Object.assign(opt, durationOffText)
} else mtype = 'document';
if (options.asDocument) mtype = 'document', Object.assign(opt, durationByText);

delete options.asSticker;
delete options.asLocation;
delete options.asVideo;
delete options.asDocument;
delete options.asImage;

const message = {
...options,
caption,
ptt,
[mtype]: {url: pathFile},
mimetype,
fileName: filename || pathFile.split('/').pop(),
};
/**
* @type {import('@whiskeysockets/baileys').proto.WebMessageInfo}
*/
let m;
try {
m = await conn.sendMessage(jid, message, {...opt, ...options});
} catch (e) {
console.error(e);
m = null;
} finally {
if (!m) m = await conn.sendMessage(jid, {...message, [mtype]: file}, {...opt, ...options});
file = null; // releasing the memory
return m;
}
},
enumerable: true,
},
reply: {
/**
* Reply to a message
* @param {String} jid
* @param {String|Buffer} text
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} quoted
* @param {Object} options
*/
async value(jid, text = '', quoted, options) {
return Buffer.isBuffer(text) ? conn.sendFile(jid, text, 'file', '', quoted, false, options) : conn.sendMessage(jid, {...options, text}, {quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100, ...options});
},
},
sendButton: {
/**
* send Button
* @param {String} jid
* @param {Object} messageObject = {@param {String} title, @param {String} subtitle, @param {String} text, @param {String} footer}
* @param {Object} options = {@param {url} buffer, @param {Object} object}
* @param {Arrays[][]} buttons
* @param {Object} userdb
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} quoted
*/
async value(jid, messageObject, options = {}, buttons, userdb, quoted) {
const {default: crypto} = await import('crypto')
let {title = null, subtitle = null, text = '', footer = ''} = messageObject || {}
text = await conn.langResponse(text, userdb)
footer = await conn.langResponse(footer, userdb)
const { url = null, object = null } = options || {};
let imageMessage, videoMessage, documentMessage, locationMessage, headerType, header = {}, contextInfo, messageContextInfo, nativeFlowMessage, messageContent, image = false, video = false, document = false, location = false, product = false
await conn.writing(jid, text);
const isBuffer = Buffer.isBuffer(url);
const isString = typeof url === 'string';
if (isBuffer) {
const type = await fileTypeFromBuffer(url) || {};
try {
if (/^image\//i.test(type.mime)) {
imageMessage = await prepareWAMessageMedia(
{ image: url }, 
{ upload: conn.waUploadToServer }
)
image = true
} else if (/^video\//i.test(type.mime)) {
videoMessage = await prepareWAMessageMedia(
{ video: url }, 
{ upload: conn.waUploadToServer }
)
video = true
} else if (/^document\//i.test(type.mime)) {
documentMessage = await prepareWAMessageMedia(
{ document: url, mimetype: type.mime, fileName: "archivo." + type.ext }, 
{ upload: conn.waUploadToServer }
)
document = true
}
} catch (error) {
console.error("Error al obtener el tipo de archivo:", error);
}
} else if (isString) {
if (/^https?:\/\//i.test(url)) {
try {
const response = await fetch(url)
const contentType = response.headers.get('content-type')
if (/^image\//i.test(contentType)) {
imageMessage = await prepareWAMessageMedia({ image: { url: url } }, { upload: conn.waUploadToServer })
image = true
} else if (/^video\//i.test(contentType)) {
videoMessage = await prepareWAMessageMedia({ video: { url: url } }, { upload: conn.waUploadToServer })
video = true
} else if (/^document\//i.test(contentType)) {
documentMessage = await prepareWAMessageMedia({ video: { url: url } }, { upload: conn.waUploadToServer })
document = true
} else {
console.error("Tipo MIME no compatible:", contentType)
}
} catch (error) {
console.error("Error al obtener el tipo MIME:", error)
}
} else {
try {
const type = await conn.getFile(url)
if (/^image\//i.test(type.mime)) {
imageMessage = await prepareWAMessageMedia({ image: { url: url } }, { upload: conn.waUploadToServer })
image = true
} else if (/^video\//i.test(type.mime)) {
videoMessage = await prepareWAMessageMedia({ video: { url: url } }, { upload: conn.waUploadToServer })
video = true
} else if (/^document\//i.test(type.mime)) {
documentMessage = await prepareWAMessageMedia({ video: { url: url } }, { upload: conn.waUploadToServer })
document = true
}
} catch (error) {
console.error("Error al obtener el tipo de archivo:", error);
}
}
}
if (typeof object === 'object' && object !== null) {
if (/location(Message)?/g.test(Object.keys(object)[0].toLowerCase())) {
const message = {[Object.keys(object)[0]]: object[Object.keys(object)]}
locationMessage = generateWAMessageFromContent(jid, message, {userJid: conn.user.jid})
location = true
}
if (/document(Message)?/g.test(Object.keys(object)[0].toLowerCase())) {

const message = {[Object.keys(object)[0]]: object[Object.keys(object)]}
documentMessage = message
document = true
}
if (/order(Message)?/g.test(Object.keys(object)[0].toLowerCase())) {
imageMessage = await prepareWAMessageMedia({ image: { url: url } }, { upload: conn.waUploadToServer })
nativeFlowMessage = proto.Message.InteractiveMessage.NativeFlowMessage.create({buttons: [{buttonParamsJson: JSON.stringify(buttons
), name: "review_and_pay"}], messageVersion: 1})
messageContextInfo = {messageSecret: crypto.randomBytes(32)}
product = true
}
}
if (!url && options === null) {
header = {
hasMediaAttachment: false,
};
headerType = 1
}
if (document) {
header = {
hasMediaAttachment: true,
documentMessage
};
headerType = 2
}
if (video) {
header = {
hasMediaAttachment: true,
...videoMessage
};
headerType = 3
}
if (image) {
header = {
hasMediaAttachment: true,
...imageMessage
};
headerType = 4
}
if (product && options !== null && object) {
header = {
title: title,
subtitle: subtitle,
hasMediaAttachment: true,
jpegThumbnail: imageMessage.imageMessage.jpegThumbnail
};
headerType = 5
}
if (location) {
header = {
hasMediaAttachment: true,
locationMessage
};
headerType = 6
}

const parsedButtons = await Promise.all(buttons.map(async btn => {
let [text, id] = Array.isArray(btn) ? btn : [btn, btn];
if (btn && typeof btn === 'object' && !Array.isArray(btn)) {
text = await conn.langResponse(btn.buttonText?.displayText || '', userdb)
id = btn.buttonId
} else {
text = await conn.langResponse(text, userdb)
}
return {
name: 'quick_reply',
buttonParamsJson: JSON.stringify({
display_text: text,
id
})
};
}));
nativeFlowMessage = proto.Message.InteractiveMessage.NativeFlowMessage.create({
buttons: parsedButtons,
messageParamsJson: ''
})
messageContextInfo = {
deviceListMetadata: {},
mentionedJid: conn.parseMention(text),
deviceListMetadataVersion: 2
}
contextInfo = { 
mentionedJid: conn.parseMention(text),
...options?.contextInfo
}
if (!product) {
}
const interactiveMessagePayLoad = {
body: proto.Message.InteractiveMessage.Body.create({text}),
footer: proto.Message.InteractiveMessage.Footer.create({text: footer}),
header: proto.Message.InteractiveMessage.Header.create(header),
nativeFlowMessage,
contextInfo,
headerType
}
if (!product) {
}
const interactiveMessage = proto.Message.InteractiveMessage.create(interactiveMessagePayLoad);

return conn.sendInteractiveResponse(jid, interactiveMessage, quoted);
},
enumerable: true,
},
sendList: {
async value(jid, messageList, userdb, quoted) {
let {title, text, buffer, buttonText, footer, sections, options} = messageList
title = await conn.langResponse(title, userdb)
text = await conn.langResponse(text, userdb)
buttonText = await conn.langResponse(buttonText, userdb)
footer = await conn.langResponse(footer, userdb)
let media = options?.media || null;

await conn.writing(jid, text);
if (/^https?:\/\//i.test(buffer)) {
try {
const response = await fetch(buffer);
const contentType = response.headers.get('content-type');
if (/^image\//i.test(contentType)) {
media = await prepareWAMessageMedia({ image: { url: buffer } }, { upload: conn.waUploadToServer, ...options });
} else if (/^video\//i.test(contentType)) {
media = await prepareWAMessageMedia({ video: { url: buffer } }, { upload: conn.waUploadToServer, ...options });
}
} catch (error) {
console.error("Failed to get MIME type:", error);
}
} else {
try {
const type = await conn.getFile(buffer);
if (/^image\//i.test(type.mime)) {
media = await prepareWAMessageMedia({ image: type.data }, { upload: conn.waUploadToServer, ...options });
} else if (/^video\//i.test(type.mime)) {
media = await prepareWAMessageMedia({ video: type.data }, { upload: conn.waUploadToServer, ...options });
}
} catch (error) {
console.error("Failed to get file type:", error);
}
}
const listSections = await Promise.all(
sections.map(async (section) => ({
...(section.title && { title: await conn.langResponse(section.title, userdb) }),
rows: await Promise.all(
section.rows.map(async (row) => {
const translatedRow = { id: row.id }

if (row.title) translatedRow.title = await conn.langResponse(row.title, userdb)
if (row.description) translatedRow.description = await conn.langResponse(row.description, userdb)
if (row.header) translatedRow.header = await conn.langResponse(row.header, userdb)

return translatedRow
})
)
}))
)
const interactiveMessage = proto.Message.InteractiveMessage.create({
body: proto.Message.InteractiveMessage.Body.create({text}),
footer: proto.Message.InteractiveMessage.Footer.create({text: footer}),
header: title || title.header.hasMediaAttachment ? proto.Message.InteractiveMessage.Header.create({
title: title,
subtitle: text,
hasMediaAttachment: !!media,
...media
}) : title,
nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
buttons: [
{
name: 'single_select',
buttonParamsJson: JSON.stringify({
title: buttonText,
sections: listSections
})
}
],
messageParamsJson: ''
}),
mentions: typeof text === 'string' ? conn.parseMention(text) : [],
contextInfo: { 
mentionedJid: conn.parseMention(text),
...options?.contextInfo }
});

return conn.sendInteractiveResponse(jid, interactiveMessage, quoted);
}
},
sendInteractiveResponse: {
async value(jid, interactiveMessage, quoted) {
const messageContent = proto.Message.create({
viewOnceMessage: {
message: {
messageContextInfo: {
deviceListMetadata: {},
deviceListMetadataVersion: 2
},
interactiveMessage
}
}
});
let msg = generateWAMessageFromContent(jid, messageContent, { userJid: conn.user.jid, quoted: quoted, upload: conn.waUploadToServer, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100 })
return conn.relayWAMessage(jid, msg.message, { messageId: msg.key.id});
}
},
sendCarousel: {
/**
* Send carouselMessage
*/
async value(jid, text = '', footer = '', text2 = '', messages, quoted, options) {
if (messages.length > 1) {
await conn.writing(jid, text);
const cards = await Promise.all(messages.map(async ([text = '', footer = '', buffer, buttons, copy, urls, list ]) => {
let img, video;
if (/^https?:\/\//i.test(buffer)) {
try {
const response = await fetch(buffer);
const contentType = response.headers.get('content-type');
if (/^image\//i.test(contentType)) {
img = await prepareWAMessageMedia({
image: {
url: buffer
}
}, {
upload: conn.waUploadToServer,
...options
});
} else if (/^video\//i.test(contentType)) {
video = await prepareWAMessageMedia({
video: {
url: buffer
}
}, {
upload: conn.waUploadToServer,
...options
});
} else {
console.error("Incompatible MIME types:", contentType);
}
} catch (error) {
console.error("Failed to get MIME type:", error);
}
} else {
try {
const type = await conn.getFile(buffer);
if (/^image\//i.test(type.mime)) {
img = await prepareWAMessageMedia({
image: (/^https?:\/\//i.test(buffer)) ? {
url: buffer
} : (type && type?.data)
}, {
upload: conn.waUploadToServer,
...options
});
} else if (/^video\//i.test(type.mime)) {
video = await prepareWAMessageMedia({
video: (/^https?:\/\//i.test(buffer)) ? {
url: buffer
} : (type && type?.data)
}, {
upload: conn.waUploadToServer,
...options
});
}
} catch (error) {
console.error("Failed to get file type:", error);
}
}
const dynamicButtons = []
if (buttons !== null) {
buttons.map(btn => (
dynamicButtons.push({
name: 'quick_reply',
buttonParamsJson: JSON.stringify({
display_text: btn[0],
id: btn[1]
}),
})
));
}
if (copy !== null) {
copy = Array.isArray(copy) ? copy : [copy]
copy.map(copy => {
dynamicButtons.push({
name: 'cta_copy',
buttonParamsJson: JSON.stringify({
display_text: 'Copy',
copy_code: copy[0]
})
});
});
}
if (urls !== null) {
urls?.forEach(url => {
dynamicButtons.push({
name: 'cta_url',
buttonParamsJson: JSON.stringify({
display_text: url[0],
url: url[1],
merchant_url: url[1]
})
});
});
}
if (list !== null) {
list?.forEach(lister => {
dynamicButtons.push({
name: 'single_select',
buttonParamsJson: JSON.stringify({
title: lister[0],
sections: lister[1]
})
});
})
}

return {
body: proto.Message.InteractiveMessage.Body.create({
text: text || ''
}),
footer: proto.Message.InteractiveMessage.Footer.create({
text: footer || info.np
}),
header: proto.Message.InteractiveMessage.Header.create({
title: text2,
subtitle: text || '',
hasMediaAttachment: img?.imageMessage || video?.videoMessage ? true : false,
imageMessage: img?.imageMessage || null,
videoMessage: video?.videoMessage || null
}),
nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
buttons: dynamicButtons.filter(Boolean),
messageParamsJson: ''
}),
...Object.assign({
mentions: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
contextInfo: {
mentionedJid: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
}
}, {
...(options || {}),
...(conn.temareply?.contextInfo && {
contextInfo: {
...(options?.contextInfo || {}),
...conn.temareply?.contextInfo,
externalAdReply: {
...(options?.contextInfo?.externalAdReply || {}),
...conn.temareply?.contextInfo?.externalAdReply,
},
},
})
})
};
}));
const interactiveMessage = proto.Message.InteractiveMessage.create({
body: proto.Message.InteractiveMessage.Body.create({
text: text || ''
}),
footer: proto.Message.InteractiveMessage.Footer.create({
text: footer || info.np
}),
header: proto.Message.InteractiveMessage.Header.create({
title: text || '',
subtitle: text || '',
hasMediaAttachment: false
}),
carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.create({
cards,
}),
...Object.assign({
mentions: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
contextInfo: {
mentionedJid: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
}
}, {
...(options || {}),
...(conn.temareply?.contextInfo && {
contextInfo: {
...(options?.contextInfo || {}),
...conn.temareply?.contextInfo,
externalAdReply: {
...(options?.contextInfo?.externalAdReply || {}),
...conn.temareply?.contextInfo?.externalAdReply,
},
},
})
})
});
const messageContent = proto.Message.create({
viewOnceMessage: {
message: {
messageContextInfo: {
deviceListMetadata: {},
deviceListMetadataVersion: 2
},
interactiveMessage
}
}
});
const msgs = generateWAMessageFromContent(jid, messageContent, {
userJid: conn.user.jid,
quoted: quoted,
upload: conn.waUploadToServer,
ephemeralExpiration: WA_DEFAULT_EPHEMERAL
});
return conn.relayWAMessage(jid, msgs.message, {messageId: msgs.key.id});
} else {
return conn.sendNCarousel(jid, ...messages[0], quoted, options);
}
}
}, 
sendNCarousel: {
async value(jid, text = '', footer = '', buffer, buttons, copy, urls, list, quoted, options) {
let img, video;
if (buffer) {
if (/^https?:\/\//i.test(buffer)) {
try {
const response = await fetch(buffer);
const contentType = response.headers.get('content-type');
if (/^image\//i.test(contentType)) {
img = await prepareWAMessageMedia({
image: {
url: buffer
}
}, {
upload: conn.waUploadToServer,
...options
});
} else if (/^video\//i.test(contentType)) {
video = await prepareWAMessageMedia({
video: {
url: buffer
}
}, {
upload: conn.waUploadToServer,
...options
});
} else {
console.error("Incompatible MIME type:", contentType);
}
} catch (error) {
console.error("Failed to get MIME type:", error);
}
} else {
try {
const type = await conn.getFile(buffer);
if (/^image\//i.test(type.mime)) {
img = await prepareWAMessageMedia({
image: (/^https?:\/\//i.test(buffer)) ? {
url: buffer
} : (type && type?.data)
}, {
upload: conn.waUploadToServer,
...options
});
} else if (/^video\//i.test(type.mime)) {
video = await prepareWAMessageMedia({
video: (/^https?:\/\//i.test(buffer)) ? {
url: buffer
} : (type && type?.data)
}, {
upload: conn.waUploadToServer,
...options
});
}
} catch (error) {
console.error("Failed to get file type:", error);
}
}
}
const dynamicButtons = buttons.map(btn => ({
name: 'quick_reply',
buttonParamsJson: JSON.stringify({
display_text: btn[0],
id: btn[1]
}),
}));
dynamicButtons.push(
(copy && (typeof copy === 'string' || typeof copy === 'number')) ? {
name: 'cta_copy',
buttonParamsJson: JSON.stringify({
display_text: 'Copy',
copy_code: copy
})
} : null);
urls?.forEach(url => {
dynamicButtons.push({
name: 'cta_url',
buttonParamsJson: JSON.stringify({
display_text: url[0],
url: url[1],
merchant_url: url[1]
})
});
});
list?.forEach(lister => {
dynamicButtons.push({
name: 'single_select',
buttonParamsJson: JSON.stringify({
title: lister[0],
sections: lister[1]
})
});
})
const interactiveMessage = {
body: {
text: text || ''
},
footer: {
text: footer 
},
header: {
hasMediaAttachment: img?.imageMessage || video?.videoMessage ? true : false,
imageMessage: img?.imageMessage || null,
videoMessage: video?.videoMessage || null
},
nativeFlowMessage: {
buttons: dynamicButtons.filter(Boolean),
messageParamsJson: ''
},
...Object.assign({
mentions: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
contextInfo: {
mentionedJid: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
}
}, {
...(options || {}),
...(conn.temareply?.contextInfo && {
contextInfo: {
...(options?.contextInfo || {}),
...conn.temareply?.contextInfo,
externalAdReply: {
...(options?.contextInfo?.externalAdReply || {}),
...conn.temareply?.contextInfo?.externalAdReply,
},
},
})
})
};
const messageContent = proto.Message.create({
viewOnceMessage: {
message: {
messageContextInfo: {
deviceListMetadata: {},
deviceListMetadataVersion: 2
},
interactiveMessage
}
}
});
const msgs = generateWAMessageFromContent(jid, messageContent, {
userJid: conn.user.jid,
quoted: quoted,
upload: conn.waUploadToServer,
ephemeralExpiration: WA_DEFAULT_EPHEMERAL
});
return conn.relayWAMessage(jid, msgs.message, {
messageId: msgs.key.id
});
}
}, 
sendButtonMessages: {
/**
* Send nativeFlowMessage
*/
async value(jid, messages, quoted, options) {
messages.length > 1 ? await conn.sendCarousel(jid, messages, quoted, options) : await conn.sendNCarousel(
jid, ...messages[0], quoted, options);
}
}, 
sendPoll: {
async value(jid, name = '', optiPoll, options) {
if (!Array.isArray(optiPoll[0]) && typeof optiPoll[0] === 'string') optiPoll = [optiPoll];
if (!options) options = {};
const pollMessage = {
name: name,
options: optiPoll.map((btn) => ({
optionName: !nullish(btn[0]) && btn[0] || '',
})),
selectableOptionsCount: 1,
};
return conn.relayMessage(jid, {pollCreationMessage: pollMessage}, {messageId: msgs.key.id, ...options});
},
},
cMod: {
/**
* cMod
* @param {String} jid
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} message
* @param {String} text
* @param {String} sender
* @param {*} options
* @returns
*/
value(jid, message, text = '', sender = conn.user.jid, options = {}) {
conn.writing(jid, text);
if (options.mentions && !Array.isArray(options.mentions)) options.mentions = [options.mentions];
const copy = JSON.parse(JSON.stringify(message));
delete copy.message.messageContextInfo;
delete copy.message.senderKeyDistributionMessage;
const mtype = Object.keys(copy.message)[0];
const msg = copy.message;
const content = msg[mtype];
if (typeof content === 'string') msg[mtype] = text || content;
else if (content.caption) content.caption = text || content.caption;
else if (content.text) content.text = text || content.text;
if (typeof content !== 'string') {
msg[mtype] = {...content, ...options};
msg[mtype].contextInfo = {
...(content.contextInfo || {}),
mentionedJid: options.mentions || content.contextInfo?.mentionedJid || [],
groupMentions: options.gpmentions || content.contextInfo?.groupMentions || []
};
}
if (copy.participant) sender = copy.participant = sender || copy.participant;
else if (copy.key.participant) sender = copy.key.participant = sender || copy.key.participant;
if (copy.key.remoteJid.includes('@s.whatsapp.net')) sender = sender || copy.key.remoteJid;
else if (copy.key.remoteJid.includes('@broadcast')) sender = sender || copy.key.remoteJid;
copy.key.remoteJid = jid;
copy.key.fromMe = areJidsSameUser(sender, conn.user.id) || false;
return proto.WebMessageInfo.create(copy);
},
enumerable: true,
},
copyNForward: {
/**
* Exact Copy Forward
* @param {String} jid
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} message
* @param {Boolean|Number} forwardingScore
* @param {Object} options
*/
async value(jid, message, forwardingScore = true, options = {}) {
let vtype;
if (options.readViewOnce && message.message.viewOnceMessage?.message) {
vtype = Object.keys(message.message.viewOnceMessage.message)[0];
delete message.message.viewOnceMessage.message[vtype].viewOnce;
message.message = proto.Message.create(
JSON.parse(JSON.stringify(message.message.viewOnceMessage.message)),
);
message.message[vtype].contextInfo = message.message.viewOnceMessage.contextInfo;
}
const mtype = Object.keys(message.message)[0];
let m = generateForwardMessageContent(message, !!forwardingScore);
const ctype = Object.keys(m)[0];
if (forwardingScore && typeof forwardingScore === 'number' && forwardingScore > 1) m[ctype].contextInfo.forwardingScore += forwardingScore;
m[ctype].contextInfo = {
...(message.message[mtype].contextInfo || {}),
...(m[ctype].contextInfo || {}),
};
m = generateWAMessageFromContent(jid, m, {
...options,
userJid: conn.user.jid,
});
await conn.relayMessage(jid, m.message, {messageId: m.key.id, additionalAttributes: {...options}});
return m;
},
enumerable: true,
},
fakeReply: {
/**
* Fake Replies
* @param {String} jid
* @param {String|Object} text
* @param {String} fakeJid
* @param {String} fakeText
* @param {String} fakeGroupJid
* @param {String} options
*/
value(jid, text = '', fakeJid = this.user.jid, fakeText = '', fakeGroupJid, options) {
conn.writing(jid, text);
return conn.reply(jid, text, {key: {fromMe: areJidsSameUser(fakeJid, conn.user.id), participant: fakeJid, ...(fakeGroupJid ? {remoteJid: fakeGroupJid} : {})}, message: {conversation: fakeText}, ...options});
},
},
downloadM: {
/**
* Download media message
* @param {Object} m
* @param {String} type
* @param {fs.PathLike | fs.promises.FileHandle} saveToFile
* @return {Promise<fs.PathLike | fs.promises.FileHandle | Buffer>}
*/
async value(m, type, saveToFile) {
let filename;
if (!m || !(m.url || m.directPath)) return Buffer.alloc(0);
const stream = await downloadContentFromMessage(m, type);
let buffer = Buffer.from([]);
for await (const chunk of stream) {
buffer = Buffer.concat([buffer, chunk]);
}
if (saveToFile) ({filename} = await conn.getFile(buffer, true));
return saveToFile && fs.existsSync(filename) ? filename : buffer;
},
enumerable: true,
},
parseMention: {
/**
* Parses string into mentionedJid(s)
* @param {String} text
* @return {Array<String>}
*/
value(text = '') {

const allTags = [...text.matchAll(/@(\d{5,20}(?:-\d+)?)(@g\.us)?/g)];
const userNumbers = allTags.filter(([, , g]) => !g) .map(([match, number]) => number + lid);
return userNumbers;
},
enumerable: true
},
parseGroupMention: {
/**
* Parses string into mentionedJid(s)
* @param {String} text
* @return {Array<String>}
*/
async value(text = '') {
const jidsGp = [...text.matchAll(/@([0-9]{5,20}(?:-\d+)?@g\.us)/g)].map((v) => v[1])
if (jidsGp.length > 0) {
await options.dbGroups.read()
} 
const groupMentions = await Promise.all(jidsGp.map(async (jidGp) => ({
groupJid: jidGp,
groupSubject: (options.dbGroups.data[jidGp]?.subject == undefined ? store.chats[jidGp]?.subject === undefined ? jidGp.replace(groupID, '') : store.chats[jidGp].subject : options.dbGroups.data[jidGp].subject) || 'Group' || await conn.getName(jidGp)//!
}
))
)
return groupMentions;
},
enumerable: true,
},
getName: {
/**
* Get name from jid
* @param {String} jid
* @param {Boolean} withoutContact
*/
value(jid = '', withoutContact = false) {
jid = conn.decodeJid(jid);
withoutContact = conn.withoutContact || withoutContact;
let v;
if (jid.endsWith('@g.us')) {
return new Promise(async (resolve) => {
v = await store.fetchGroupMetadata(jid, conn.groupMetadata) || conn.chats[jid] || {};
//if (!(v.name || v.subject)) v = await conn.groupMetadata(jid) || {};
resolve(v.name || v.subject || PhoneNumber('+' + jid.replace('@s.whatsapp.net', '')).getNumber('international'));
});
} else {
v = jid === '0@s.whatsapp.net' ? {
jid,
vname: 'WhatsApp',
} : areJidsSameUser(jid, conn.user.id) ?
conn.user :
(store.chats[jid] || conn.chats[jid] || {});
}
return (withoutContact ? '' : v.name) || v.subject || v.vname || v.notify || v.verifiedName || (jid.endsWith(userID) && isPnUser(jid) ? PhoneNumber('+' + jid.split('@')[0]).getNumber('international') : jid.split('@')[0]);
},
enumerable: true,
writable: true,
},
loadMessage: {
/**
*
* @param {String} messageID
* @returns {import('@whiskeysockets/baileys').proto.WebMessageInfo}
*/
value(messageID) {
let load = store.loadMessage(messageID) || Object.entries(conn.chats)
.filter(([_, {messages}]) => typeof messages === 'object')
.find(([_, {messages}]) => Object.entries(messages)
.find(([k, v]) => (k === messageID || v.key?.id === messageID)))
?.[1].messages?.[messageID]
if (load === undefined) load = store.loadMessage(messageID)
return load;
},
enumerable: true,
writable: true,
},
sendTemplateButtonLoc: {
async value(jid, buffer, contentText, footer, buttons1, row1, quoted, options) {
let file = await conn.resize(buffer, 300, 150)
const template = generateWAMessageFromContent(jid, proto.Message.create({
templateMessage: {
hydratedTemplate: {
locationMessage: { jpegThumbnail: file },
hydratedContentText: contentText,
hydratedFooterText: footer,
...options,
hydratedButtons: [{
urlButton: {
displayText: info.gitAuthor,
url: info.repoProyect
}
},
{
quickReplyButton: {
displayText: buttons1,
id: row1
}
}]
}
}
}), { userJid: conn.user.jid, quoted: quoted, contextInfo: { mentionedJid: conn.parseMention(contentText + footer) }, ephemeralExpiration: "86400", ...options });
return conn.relayMessage(
jid,
template.message,
{ messageId: template.key.id }
)
}},
sendGroupV4Invite: {
/**
* sendGroupV4Invite
* @param {String} jid
* @param {*} participant
* @param {String} inviteCode
* @param {Number} inviteExpiration
* @param {String} groupName
* @param {String} caption
* @param {Buffer} jpegThumbnail
* @param {*} options
*/
async value(jid, participant, inviteCode, inviteExpiration, groupName = 'unknown subject', caption = 'Invitation to join my WhatsApp group', jpegThumbnail, options = {}) {
const msg = proto.Message.create({
groupInviteMessage: proto.GroupInviteMessage.create({
inviteCode,
inviteExpiration: parseInt(inviteExpiration) || + new Date(new Date + (3 * 86400000)),
groupJid: jid,
groupName: (groupName ? groupName : await conn.getName(jid)) || null,
jpegThumbnail: Buffer.isBuffer(jpegThumbnail) ? jpegThumbnail : null,
caption,
}),
});
const message = generateWAMessageFromContent(participant, msg, options);
await conn.relayMessage(participant, message.message, {messageId: message.key.id, additionalAttributes: {...options}});
return message;
},
enumerable: true,
},
processMessageStubType: {
/**
* to process MessageStubType
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} m
*/
async value(m) {
if (!m.messageStubType) return;
const chat = conn.decodeJid(m.key.remoteJid || m.message?.senderKeyDistributionMessage?.groupId || '');
if (!chat || isJidBroadcast(chat)) return;
const emitGroupUpdate = (update) => {
conn.ev.emit('groups.update', [{id: chat, ...update}]);
};
const isGroup = isJidGroup(chat);
if (!isGroup) return;
const messsageParams = m.messageStubParameters.map((value) => {
if (!(value.startsWith('{') || value.startsWith('['))) return value
const data = JSON.parse(value)
return data
})
let chats = conn.chats[chat];
if (!chats) chats = conn.chats[chat] = {id: chat};
chats.isChatGroup = true;
const metadata = await conn.groupMetadata(chat).catch((_) => null);
if (!metadata) return;
chats.subject = metadata.subject;
chats.metadata = metadata;
switch (m.messageStubType) {
case WAMessageStubType.REVOKE:
case WAMessageStubType.GROUP_CHANGE_INVITE_LINK:
emitGroupUpdate({revoke: m && m.messageStubParameters && m.messageStubParameters[0]});
break;
case WAMessageStubType.GROUP_CHANGE_ICON:
emitGroupUpdate({icon: m && m.messageStubParameters && m.messageStubParameters[0]});
break;
default: {
console.log(`${conn.chats[chat] ? conn.chats[chat].subject : chat}`, {
messageStubType: m.messageStubType,
messageStubParameters: messsageParams,
type: WAMessageStubType[m.messageStubType],
});
break;
}
}
},
},
insertAllGroup: {
async value() {
const groups = await conn.groupFetchAllParticipating().catch((_) => null) || {};
for (const group in groups) conn.chats[group] = {...(conn.chats[group] || {}), id: group, subject: groups[group].subject, isChats: true, metadata: groups[group]};
return conn.chats;
},
},
pushMessage: {
/**
* pushMessage
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo[]} m
*/
async value(m) {
if (!m) return;
if (!Array.isArray(m)) m = [m];
for (const message of m) {
try {
if (!message) continue;
if (message.messageStubType && message.messageStubType != WAMessageStubType.CIPHERTEXT) conn.processMessageStubType(message).catch(console.error);
const _mtype = Object.keys(message.message || {});
const mtype = (!['senderKeyDistributionMessage', 'messageContextInfo'].includes(_mtype[0]) && _mtype[0]) ||
(_mtype.length >= 3 && _mtype[1] !== 'messageContextInfo' && _mtype[1]) ||
_mtype[_mtype.length - 1];
const chat = conn.decodeJid(message.key.remoteJid || message.message?.senderKeyDistributionMessage?.groupId || '');
const _ctx = message.message?.[mtype]?.contextInfo;
if (_ctx?.stanzaId && !_ctx.quotedMessage) { const _reloaded = store.loadMessage(message.key.remoteJid, _ctx.stanzaId) || store.loadMessage(_ctx.stanzaId); if (_reloaded?.message) _ctx.quotedMessage = _reloaded.message; }
if (message.message?.[mtype]?.contextInfo?.quotedMessage) {
/**
* @type {import('@whiskeysockets/baileys').proto.IContextInfo}
*/
const context = message.message[mtype].contextInfo;
let participant = conn.decodeJid(context.participant);
const remoteJid = conn.decodeJid(context.remoteJid || participant);
/**
* @type {import('@whiskeysockets/baileys').proto.IMessage}
*
*/
const quoted = message.message[mtype].contextInfo.quotedMessage;
if ((remoteJid && remoteJid !== 'status@broadcast') && quoted) {
let qMtype = Object.keys(quoted)[0];
if (qMtype == 'conversation') {
quoted.extendedTextMessage = {text: quoted[qMtype]};
delete quoted.conversation;
qMtype = 'extendedTextMessage';
}
if (!quoted[qMtype].contextInfo) quoted[qMtype].contextInfo = {};
quoted[qMtype].contextInfo.mentionedJid = context.mentionedJid || quoted[qMtype].contextInfo.mentionedJid || [];
const isGroup = remoteJid.endsWith('g.us');
if (isGroup && !participant) participant = remoteJid;
const qM = {
key: {
remoteJid,
fromMe: areJidsSameUser(conn.user.jid, remoteJid),
id: context.stanzaId,
participant,
},
message: JSON.parse(JSON.stringify(quoted)),
...(isGroup ? {participant} : {}),
};

let qChats = conn.chats[participant];
if (!qChats) qChats = conn.chats[participant] = {id: participant, isChats: !isGroup};
if (!qChats.messages) qChats.messages = {};
if (!qChats.messages[context.stanzaId] && !qM.key.fromMe) qChats.messages[context.stanzaId] = qM;
let qChatsMessages;
if ((qChatsMessages = Object.entries(qChats.messages)).length > 40) qChats.messages = Object.fromEntries(qChatsMessages.slice(30, qChatsMessages.length)); // maybe avoid memory leak
}
}
if (!chat || isJidBroadcast(chat)) continue;
const isGroup = isJidGroup(chat);
let chats = conn.chats[chat];
if (!chats) {
if (isGroup) await conn.insertAllGroup().catch(console.error);
chats = conn.chats[chat] = {id: chat, isChats: true, ...(conn.chats[chat] || {})};
}
let metadata; let sender;
if (isGroup) {
if (!chats.subject || !chats.metadata) {
metadata = await conn.groupMetadata(chat).catch((_) => ({})) || {};
if (!chats.subject) chats.subject = metadata.subject || '';
if (!chats.metadata) chats.metadata = metadata;
}
sender = conn.decodeJid(message.key?.fromMe && conn.user.id || message.participant || message.key?.participant || chat || '');
if (sender !== chat) {
let chats = conn.chats[sender];
if (!chats) chats = conn.chats[sender] = {id: sender};
if (!chats.name) chats.name = message.pushName || chats.name || '';
}
} else if (!chats.name) chats.name = message.pushName || chats.name || '';
if (['senderKeyDistributionMessage', 'messageContextInfo'].includes(mtype)) continue;
chats.isChats = true;
if (!chats.messages) chats.messages = {};
const fromMe = message.key.fromMe || areJidsSameUser(sender || chat, conn.user.id);
if (!['protocolMessage'].includes(mtype) && !fromMe && message.messageStubType != WAMessageStubType.CIPHERTEXT && message.message) {
delete message.message.messageContextInfo;
delete message.message.senderKeyDistributionMessage;
chats.messages[message.key.id] = JSON.parse(JSON.stringify(message, null, 2));
let chatsMessages;
if ((chatsMessages = Object.entries(chats.messages)).length > 40) chats.messages = Object.fromEntries(chatsMessages.slice(30, chatsMessages.length));
}
} catch (e) {
console.error(e);
}
}
/*
*/

}
},
writing: {
async value(jid, text) {
if (typeof text !== 'string' || text === undefined) return
await conn.presenceSubscribe(jid);
let txt = '';
let count = 0;
// Antes estaba invertido: los textos largos tecleaban a 0 ms por caracter.
// Ahora: pausa de lectura antes de teclear y el tiempo por caracter crece con la longitud, con jitter.
// Tope total 10 s (2026-12-01, decisión de Rey): un menú largo no espera 40 s ni sale en 1.5 s.
// Pausas breves con 'paused': en comas, puntos y signos, y cada 40-60 caracteres, para romper el ritmo parejo.
const MAX_WRITING_MS = 10000
const startAt = Date.now()
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))
const remaining = () => MAX_WRITING_MS - (Date.now() - startAt)
const readingPause = Math.min(1200, 300 + text.length * 2) + Math.random() * 300
await sleep(Math.min(readingPause, remaining()))
let delayPerChar = 14 + Math.min(text.length, 300) * 0.05 + Math.random() * 6
// Ajustar el tecleo al presupuesto que queda tras la pausa de lectura
const typingBudget = remaining()
if (delayPerChar * text.length > typingBudget) delayPerChar = Math.max(2, typingBudget / text.length)
let nextPauseAt = 40 + Math.floor(Math.random() * 21) // 40-60 caracteres
for (const c of text) {
if (remaining() <= 0) break
await sleep(Math.min(delayPerChar, remaining()))
if (remaining() <= 0) break
txt += c;
count++;
if (count % 10 === 0) {
await conn.sendPresenceUpdate('composing' , jid);
}
// Pausa breve: en puntuación (coma, punto, ?, !, ;, :) o cada 40-60 caracteres
const isPunctuation = '.,?!;:'.includes(c)
if ((isPunctuation || count >= nextPauseAt) && count < text.length && remaining() > 900) {
// Coma y punto y coma: pausa corta; punto, ? y !: pausa de fin de frase; intervalo aleatorio: pausa media
const pauseMs = Math.min(isPunctuation ? ('.,?!'.includes(c) && c !== ',' ? 350 + Math.random() * 250 : 150 + Math.random() * 150) : 200 + Math.random() * 200, remaining() - 500)
if (pauseMs > 100) {
await conn.sendPresenceUpdate('paused', jid)
await sleep(pauseMs)
await conn.sendPresenceUpdate('composing', jid)
}
nextPauseAt = count + 40 + Math.floor(Math.random() * 21)
}
}
return txt;
},
},
recording: {
async value(jid, filePath) {
await conn.presenceSubscribe(jid);
const isBuffer = Buffer.isBuffer(filePath);
const { fileTypeFromBuffer } = await import('file-type')
const {extToMime} = await import('./constants.js')
const {ext, mime} = isBuffer ? await fileTypeFromBuffer(filePath) || {} : {ext: path.extname(filePath).slice(1), mime: extToMime[path.extname(filePath).slice(1)]};
const tempFilePath = path.join(temp, `${Date.now()}.${ext}`);
isBuffer ? !fs.existsSync(tempFilePath) ? fs.writeFileSync(tempFilePath, filePath) : tempFilePath : filePath
const file = fs.existsSync(tempFilePath) ? tempFilePath : filePath
const stats = fs.statSync(file).size / 1024;
const fileSizeInMiliSeconds = Math.round((stats / 112) * 1000);
for (let i = 0; i < fileSizeInMiliSeconds; i++) {
await new Promise(resolve => setTimeout(resolve, 1));

if ((i + 1) % 10 === 0) {
await conn.sendPresenceUpdate('recording', jid);
}
}
return {tempFilePath, ext, mime, file, stats, isBuffer}
},
enumerable: true
},
sendMessageP: {
async value(jid, content, options = {}) {
const userJid = conn.authState.creds.me.id;
const { quoted } = options;
const messageType = conn.detectType(content);
if (
typeof content === "object" &&
"disappearingMessagesInChat" in content &&
typeof content["disappearingMessagesInChat"] !== "undefined" &&
isJidGroup(jid)
) {
const { disappearingMessagesInChat } = content;
const value =
typeof disappearingMessagesInChat === "boolean"
? disappearingMessagesInChat
? WA_DEFAULT_EPHEMERAL
: 0
: disappearingMessagesInChat;
await conn.groupToggleEphemeral(jid, value);
} else if (messageType) {
switch (messageType) {
case "PAYMENT": {
const paymentContent = await conn.handlePayment(content, quoted);
return await conn.relayWAMessage(jid, paymentContent, {
messageId: generateMessageIDV2(userJid),
});
}
case "PRODUCT": {
const productContent = await conn.handleProduct(
content,
jid,
quoted,
);
const productMsg = generateWAMessageFromContent(
jid,
productContent,
{ quoted, userJid },
);
return await conn.relayWAMessage(jid, productMsg.message, {
messageId: productMsg.key.id,
});
}
case "CAROUSEL": {
const carouselContent = await conn.handleCarousel(
content,
jid,
quoted,
);
const carouselMsg = generateWAMessageFromContent(
jid,
carouselContent,
{ quoted, userJid },
);
return await conn.relayWAMessage(jid, carouselMsg.message, {
messageId: carouselMsg.key.id,
});
}
case "INTERACTIVE": {
const interactiveContent = await conn.handleInteractive(
content,
jid,
quoted,
);
const interactiveMsg = generateWAMessageFromContent(
jid,
interactiveContent,
{ quoted, userJid },
);
return await conn.relayWAMessage(jid, interactiveMsg.message, {
messageId: interactiveMsg.key.id,
});
}
case "INTERACTIVE_BUTTONS": {
const ibContent = await conn.handleInteractiveButtons(
content,
jid,
quoted,
);
const ibMsg = generateWAMessageFromContent(jid, ibContent, {
quoted,
userJid,
});
return await conn.relayWAMessage(jid, ibMsg.message, {
messageId: ibMsg.key.id,
});
}
case "ALBUM":
return await conn.handleAlbum(content, jid, quoted);
case "EVENT":
return await conn.handleEvent(content, jid, quoted);
case "POLL_RESULT":
return await conn.handlePollResult(content, jid, quoted);
case "GROUP_STORY":
return await conn.handleGroupStory(content, jid, quoted, options);
}
} else {
let mediaHandle;
const fullMsg = await generateWAMessage(jid, content, {
logger: connectionOptions.logger,
userJid,
getUrlInfo: (text) =>
getUrlInfo(text, {
thumbnailWidth: linkPreviewImageThumbnailWidth,
fetchOpts: { 
timeout: 3000, 
...(httpRequestOptions || {}),
},
logger: connectionOptions.logger,
uploadImage: generateHighQualityLinkPreview 
? conn.waUploadToServer 
: undefined,
}),
getProfilePicUrl: conn.profilePictureUrl,
getCallLink: conn.createCallLink,
upload: async (readStream, opts) => {
const up = await conn.waUploadToServer(readStream, {
...opts,
newsletter: isJidNewsletter(jid),
});
return up;
},
mediaCache: connectionOptions.mediaCache,
options: connectionOptions.options,
messageId: generateMessageIDV2(conn.user?.id),
...options,
});
const isEventMsg = "event" in content && !!content.event;
const isDeleteMsg = "delete" in content && !!content.delete;
const isEditMsg = "edit" in content && !!content.edit;
const isPinMsg = "pin" in content && !!content.pin;
const isPollMessage = "poll" in content && !!content.poll;
const isAiMsg = "ai" in content && !!content.ai;
const additionalAttributes = {};
const additionalNodes = [];
if (isDeleteMsg) {
const fromMe = content.delete?.fromMe;
const isGroup = isJidGroup(content.delete?.remoteJid);
additionalAttributes.edit =
(isGroup && !fromMe) || isJidNewsletter(jid) ? "8" : "7";
} else if (isEditMsg) {
additionalAttributes.edit = isJidNewsletter(jid) ? "3" : "1";
} else if (isPinMsg) {
additionalAttributes.edit = "2";
} else if (isPollMessage) {
additionalNodes.push({
tag: "meta",
attrs: { polltype: "creation" },
});
} else if (isEventMsg) {
additionalNodes.push({
tag: "meta",
attrs: { event_type: "creation" },
});
} else if (isAiMsg) {
additionalNodes.push({
tag: "bot",
attrs: { biz_bot: "1" },
});
}
await conn.relayWAMessage(jid, fullMsg.message, {
messageId: fullMsg.key.id,
useCachedGroupMetadata: options.useCachedGroupMetadata,
additionalAttributes,
statusJidList: options.statusJidList,
recipientOverrides: options.recipientOverrides,
specificRecipient: options.specificRecipient,
specificRecipients: options.specificRecipients,
additionalNodes: isAiMsg ? additionalNodes : options.additionalNodes,
});
if (connectionOptions.emitOwnEvents) {
process.nextTick(async () => {
await messageMutex.mutex(() => upsertMessage(fullMsg, "append"));
});
}
return fullMsg;
}
}
},
sendWritingTest: {
async value(jid, text, quoted) {
await conn.writing(jid, text);
await conn.sendPresenceUpdate('paused', jid);
return conn.sendMessage(jid, { text: text.trim(), mentions: conn.parseMention(text) }, {quoted: quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100} );
},
enumerable: true
},
sendWritingText: {
async value(jid, text, userdb, quoted) {
text = await conn.langResponse(text, userdb)
await conn.writing(jid, text);
await conn.sendPresenceUpdate('paused', jid);
return conn.sendMessage(jid, { text: text.trim(), mentions: conn.parseMention(text) }, {quoted: quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100} );
},
enumerable: true
},
sendEditWritingText: {
async value(jid, text, key, userdb, quoted) {
text = await conn.langResponse(text, userdb)
await conn.writing(jid, text);
await conn.sendPresenceUpdate('paused', jid);
return conn.sendMessage(jid, { text: text, edit: key, mentions: conn.parseMention(text) }, {quoted: quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100} );
},
enumerable: true
},
sendWritingTextCI: {
async value(jid, text, contextInfo = {}, userdb, quoted) {
text = await conn.langResponse(text, userdb)
await conn.writing(jid, text);
await conn.sendPresenceUpdate('paused', jid);
return conn.sendMessage(jid, { text: text.trim(), contextInfo: contextInfo, mentions: conn.parseMention(text) }, {quoted: quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100} );
},
enumerable: true
},
sendImageWriting: {
async value(jid, image, text, userdb, quoted) {
const isBuffer = Buffer.isBuffer(image);
const tempFilePath = path.join(temp, `${Date.now()}.jpg`);
isBuffer ? !fs.existsSync(tempFilePath) ? fs.writeFileSync(tempFilePath, image) : tempFilePath : image
//isBuffer && 
const file = fs.existsSync(tempFilePath) ? tempFilePath : image
text = await conn.langResponse(text, userdb)
await conn.writing(jid, text)
await conn.sendPresenceUpdate('paused', jid);
const msg = await conn.sendMessage(jid, { image: {url: file}, caption: text.trim(), mentions: conn.parseMention(text) }, {quoted: quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100});
fs.existsSync(tempFilePath) ? await clearTmp(parseDuration('3m')) : null
return msg
},
enumerable: true
},
sendAlbumImagesWriting: {
async value(jid, arrayImages, q) {
const text = arrayImages.map(({ caption }) => caption).filter(caption => typeof caption === 'string' && caption.trim()).join('\n'); 
if (text) await conn.writing(jid, text);
return conn.sendMessageP(jid, {albumMessage: arrayImages}, {quoted: q, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100});
}
},
sendDocumentWriting: {
async value(jid, doc, message, userdb, quoted) {
let {caption = '', mimetype = null, fileName = '', fileLength = 0, pageCount = 0 } = message
let contextInfo = {...(message.contextInfo || {})}
const type = mimetype.replace(`application/`, '')
const isBuffer = Buffer.isBuffer(doc);
const tempFilePath = path.join(temp, `temp_file.${type}`);
isBuffer ? !fs.existsSync(tempFilePath) ? fs.writeFileSync(tempFilePath, doc) : tempFilePath : doc
const file = fs.existsSync(tempFilePath) ? tempFilePath : doc
if (message?.caption) {
await conn.writing(jid, caption)
caption = await conn.langResponse(caption, userdb)
}
await conn.sendPresenceUpdate('paused', jid);
const msg = await conn.sendMessage(jid, {document: { url: file }, caption, mimetype, fileName, fileLength, pageCount, contextInfo}, { quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100});
fs.existsSync(tempFilePath) ? await clearTmp(parseDuration('3m')) : clearTmp()
return msg
},
enumerable: true
},
sendWAMessageWriting: {
async value(jid, message, userdb, quoted) {
const isBuffer = Buffer.isBuffer(image);
const tempFilePath = path.join(temp, `${Date.now()}.jpg`);
isBuffer ? !fs.existsSync(tempFilePath) ? fs.writeFileSync(tempFilePath, image) : tempFilePath : image
const file = fs.existsSync(tempFilePath) ? tempFilePath : image
text = await conn.langResponse(text, userdb)
if (message?.text) await conn.writing(jid, text)
await conn.sendPresenceUpdate('paused', jid);
const msg = await conn.sendMessage(jid, message, {quoted: quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100});
fs.existsSync(tempFilePath) ? await clearTmp(parseDuration('3m')) : clearTmp()
return msg
},
enumerable: true
},
sendCodeMsg: {
async value(jid, options = {}, sendOptions = {}) {
const { text, code, language } = options
const { quoted, } = sendOptions
if (!text && !code && !language) {
throw new Error('sendRichMessage: se requiere text o code')
}
const RICH_BOT_JID = `${connUserLid.split('@')[0]}@bot`
const isGroup = isJidGroup(jid)
const submessages = []
const sections = []
if (text) {
submessages.push({
messageType: 2,
messageText: text
})
sections.push({
view_model: {
primitive: {
text,
__typename: 'GenAIMarkdownTextUXPrimitive'
},
__typename: 'GenAISingleLayoutViewModel'
}
})
}
let codeBlocks = []
const viewBlocks = []
if (code) {
const {tokenizeCode} = await import('./functions.js')
for (const line of code.split('\n')) {
const result = tokenizeCode(language, line + '\n')
codeBlocks.push(...result)//{highlightType: 4, codeContent: line}
viewBlocks.push({type: 'DEFAULT', content: line + '\n'})
}
submessages.push({
messageType: 5,
codeMetadata: {
codeLanguage: language,
codeBlocks
}
})
}
const richResponseMessage = {
messageType: 1,
submessages,
contextInfo: {
forwardingScore: 1,
isForwarded: true,
forwardedAiBotMessageInfo: {
botJid: RICH_BOT_JID
},
forwardOrigin: 4,
botMessageSharingInfo: {
botEntryPointOrigin: isGroup ? 30 : 29,
forwardScore: 1
},
...(options.contextInfo || {})
}
}
const content = {
messageContextInfo: {
deviceListMetadata: {},
deviceListMetadataVersion: 2,
messageSecret: randomBytes(32),
botMetadata: {
pluginMetadata: {},
richResponseSourcesMetadata: {
sources: []
}
}
},
botForwardedMessage: {
message: {
richResponseMessage
}
}
}
const writingText = [text, code].filter(value => typeof value === 'string' && value.length > 0).join('\n')
await conn.writing(jid, writingText)
return conn.sendRichMessage(jid, content, quoted)
}
},
sendRichMessage: {
async value(jid, content, quoted) {
const payload = proto.Message.fromObject(content)
const wa = generateWAMessageFromContent(jid, payload, {
userJid: conn.user?.jid, quoted })
return conn.relayWAMessage( jid, wa.message, { messageId: wa.key.id } )

}
},
sendTable: {
async value(jid, title, headers, rows, quoted, options = {}) {
const botJid = `${connUserLid.split('@')[0]}@bot`;
const { message, messageId } = generateTableContent(title, headers, rows, quoted, { ...options, botJid });
await conn.relayWAMessage(jid, message, { messageId });
return { message, messageId };
}
},
// ----------------------------------------------------------------------------
// sendCodeBlock — origen IH:1199-1203 (generateCodeBlockContent)
// HABILITADO: dependencias verificadas.
// NOTA: no confundir con conn.sendCodeMsg (prístino :3284), que usa el
// tokenizeCode de lib/functions.js:1647 y conn.sendRichMessage. Este wrapper
// usa el tokenizeCode del message-composer portado (firma distinta:
// (codeStr, language) frente a (language, line) en functions.js).
sendCodeBlock: {
async value(jid, code, quoted, options = {}) {
const botJid = `${connUserLid.split('@')[0]}@bot`;
const { message, messageId } = generateCodeBlockContent(code, quoted, { ...options, botJid });
await conn.relayWAMessage(jid, message, { messageId });
return { message, messageId };
}
},
// ----------------------------------------------------------------------------
// sendLatex — origen IH:1204-1208 (generateLatexContent)
// HABILITADO: dependencias verificadas.
// ADVERTENCIA: generateLatexContent hace options.expressions.map(...); si el
// llamador no pasa `expressions` (array) rompe con TypeError. Es el mismo
// comportamiento que en BotService; no se cambió. El llamador debe pasar
// options = { text, expressions: [{ latexExpression, url, width, height }], ... }.
sendLatex: {
async value(jid, quoted, options = {}) {
const botJid = `${connUserLid.split('@')[0]}@bot`;
const { message, messageId } = generateLatexContent(quoted, { ...options, botJid });
await conn.relayWAMessage(jid, message, { messageId });
return { message, messageId };
}
},
// ----------------------------------------------------------------------------
// sendLatexImage — origen IH:1209-1213 (generateLatexImageContent)
// *** NO HABILITABLE *** — código listo para pegar, pero NO se puede usar hoy:
//   falta renderLatexToPng: función (latexExpression) => { buffer, width, height }
//   que renderice LaTeX a PNG. NO existe en ANI (tampoco existe como módulo en
//   BotService: allí también es un parámetro que el llamador debe aportar y no
//   hay ningún llamador). NO se inventa aquí. uploadFn sí tiene equivalente en
//   ANI (conn.waUploadToServer), pero sin renderer el wrapper no puede correr.
//   Se incluye el código para no perderlo; habilitar solo cuando Rey aporte
//   o elija un renderer LaTeX→PNG.
sendLatexImage: {
async value(jid, quoted, options, renderLatexToPng, uploadFn) {
const botJid = `${connUserLid.split('@')[0]}@bot`;
const { message, messageId } = await generateLatexImageContent(quoted, { ...options, botJid }, uploadFn, renderLatexToPng);
await conn.relayWAMessage(jid, message, { messageId });
return { message, messageId };
}
},
// ----------------------------------------------------------------------------
// sendLatexInlineImage — origen IH:1214-1218 (generateLatexInlineImageContent)
// *** NO HABILITABLE *** — mismo motivo que sendLatexImage: falta
// renderLatexToPng (no existe en ANI ni en BotService como código, solo como
// parámetro del llamador). Código listo, uso bloqueado hasta tener renderer.
sendLatexInlineImage: {
async value(jid, quoted, options, renderLatexToPng, uploadFn) {
const botJid = `${connUserLid.split('@')[0]}@bot`;
const { message, messageId } = await generateLatexInlineImageContent(quoted, { ...options, botJid }, uploadFn, renderLatexToPng);
await conn.relayWAMessage(jid, message, { messageId });
return { message, messageId };
}
},
// ----------------------------------------------------------------------------
// sendUnifiedResponse — origen IH:1220-1224 (generateUnifiedResponseContent)
// HABILITADO (código): dependencias verificadas. SIN LLAMADORES hoy: necesita
// un objeto `captured` devuelto por captureUnifiedResponse(msg) (importado del
// message-composer portado). Útil para reenviar una richResponse capturada de
// un mensaje del bot. En IH estaba roto (generateUnifiedResponseContent no
// importado); aquí queda corregido por el import del PASO 0.
sendUnifiedResponse: {
async value(jid, quoted, captured) {
const botJid = `${connUserLid.split('@')[0]}@bot`;
const { message, messageId } = generateUnifiedResponseContent(quoted, captured, botJid);
await conn.relayWAMessage(jid, message, { messageId });
return { message, messageId };
}
},
// ----------------------------------------------------------------------------
//
// ============================================================================
sendSticker: {
async value(jid, file, options = {}, quoted) {
const fs = await import('fs');
const path = await import('path');
const { ffmpeg } = await import('./converter.js');
const { fileTypeFromBuffer } = await import('file-type');
const { sticker: funcSticker } = await import('./sticker.js');
const temp = (await import('../config.js')).temp;

let contextInfo = options.contextInfo;
let stickerBuffer;
const isBuffer = Buffer.isBuffer(file);
const isString = typeof file === 'string';
let conv
if (isBuffer) {
const type = await fileTypeFromBuffer(file) || {};
if (type.mime === 'image/webp') {
stickerBuffer = file;
} else {
conv = await ffmpeg(file, [
'-vf', 'scale=512:512:flags=lanczos:force_original_aspect_ratio=decrease,' +
'format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1'
], type.ext, 'webp');
stickerBuffer = conv.data;
}

if (options.packname || options.wm) {
stickerBuffer = await funcSticker(stickerBuffer, false, options.packname, options.wm);
}

} else if (isString) {
if (/^https?:\/\//i.test(file)) {
const fetch = (await import('node-fetch')).default;
const res = await fetch(file);
if (!res.ok) throw new Error(`Error al descargar: ${await res.text()}`);
const buffer = Buffer.from(await res.arrayBuffer());

const type = await fileTypeFromBuffer(buffer) || {};
if (type.mime === 'image/webp' && !(options.packname || options.wm)) {
stickerBuffer = buffer;
} else {
conv = await ffmpeg(buffer, [
'-vf', 'scale=512:512:flags=lanczos:force_original_aspect_ratio=decrease,' +
'format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1'
], type.ext, 'webp');
stickerBuffer = conv.data;

if (options.packname || options.wm) {
stickerBuffer = await funcSticker(stickerBuffer, false, options.packname, options.wm);
}
}
} else if (fs.existsSync(file)) {
const buffer = await fs.promises.readFile(file);
const type = await fileTypeFromBuffer(buffer) || {};

if (type.mime === 'image/webp' && !(options.packname || options.wm)) {
stickerBuffer = buffer;
} else {
conv = await ffmpeg(buffer, [
'-vf', 'scale=512:512:flags=lanczos:force_original_aspect_ratio=decrease,' +
'format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1'
], type.ext, 'webp');
stickerBuffer = conv.data;

if (options.packname || options.wm) {
stickerBuffer = await funcSticker(stickerBuffer, false, options.packname, options.wm);
}
}
} else {
throw new Error('Ruta inválida o archivo no encontrado');
}
} else {
throw new Error('Tipo de archivo no válido (ni buffer ni ruta ni URL)');
}

const msg = await conn.sendMessage(jid, { sticker: stickerBuffer, mimetype: 'image/webp', asSticker: true, contextInfo }, { quoted, ephemeralExpiration: 2 * 60 * 1000 });
fs.existsSync(conv?.filename) ? await clearTmp(parseDuration('3m')) : clearTmp()
return msg
},
enumerable: true
},
sendStAudioMessage: {
async value(jid, content, options = {}) {
const {prepareAudioStickerMessage} = await import('./Socket/audio-sticker.js')
        const userJid = conn.authState.creds.me.id;
        const genOpts = {
            logger: conn.logger,
            userJid,
            upload: conn.waUploadToServer,
            mediaCache: connectionOptions.mediaCache,
            options: connectionOptions.options,
            ...options,
            jid
        };
        const message = await prepareAudioStickerMessage(content, genOpts);
        const fullMsg = generateWAMessageFromContent(jid, message, {
            ...genOpts,
            messageId: generateMessageIDV2(userJid)
        });
        await conn.relayWAMessage(jid, fullMsg.message, {
            messageId: fullMsg.key.id,
            useCachedGroupMetadata: options.useCachedGroupMetadata,
            statusJidList: options.statusJidList,
            additionalAttributes: options.additionalAttributes,
            additionalNodes: options.additionalNodes
        });
        if (connectionOptions.emitOwnEvents) {
            process.nextTick(() => { conn.messageMutex.mutex(() => conn.upsertMessage(fullMsg, 'append')); });
        }
        return fullMsg;
    }
},
sendAudio: {
async value(jid, filePath, quoted) {
const isBuffer = Buffer.isBuffer(filePath);
const tempFilePath = path.join(temp, `${Date.now()}.mp3`);
fs.writeFileSync(tempFilePath, filePath)
const file = isBuffer && fs.existsSync(tempFilePath) ? tempFilePath : filePath
const msg = await conn.sendMessage(jid, {audio: { url: file }, fileName: 'error.mp3', mimetype: 'audio/mp4'}, {quoted: quoted, ephemeralExpiration: 2*60*1000})
fs.existsSync(tempFilePath) ? await clearTmp(parseDuration('3m')) : clearTmp()
return msg
},
enumerable: true
},
sendAudioRecording: {
async value(jid, filePath, quoted) {
const isBuffer = Buffer.isBuffer(filePath);
const tempFilePath = path.join(temp, `${Date.now()}.mp3`);
fs.writeFileSync(tempFilePath, filePath)
const file = isBuffer && fs.existsSync(tempFilePath) ? tempFilePath : filePath
const {mime} = await conn.recording(jid, file)
const msg = await conn.sendMessage(jid, {audio: { url: file }, fileName: 'error.mp3', mimetype: 'audio/mpeg', ptt: true}, {quoted: quoted, ephemeralExpiration: 2*60*1000})
fs.existsSync(tempFilePath) ? await clearTmp(parseDuration('3m')) : clearTmp()
return msg
},
enumerable: true
},
sendVideoWriting: {
async value (jid, video, text, userdb, quoted) {
const isBuffer = Buffer.isBuffer(video);
const tempFilePath = path.join(temp, `${Date.now()}.mp4`);
isBuffer ? !fs.existsSync(tempFilePath) ? fs.writeFileSync(tempFilePath, video) : tempFilePath : video
const file = fs.existsSync(tempFilePath) ? tempFilePath : video
text = await conn.langResponse(text, userdb)
await conn.writing(jid, text)
const msg = await conn.sendMessage(jid, { video: {url: file}, caption: text.trim(), mentions: conn.parseMention(text), mimetype: 'video/mp4', caption: text }, {userJid: conn.user.jid, quoted: quoted, ephemeralExpiration: 2*60*1000 } )
fs.existsSync(tempFilePath) ? await clearTmp(parseDuration('3m')) : clearTmp()
return msg
}
},
sendContact: {
/**
* Send Contact
* @param {String} jid
* @param {String[][]|String[]} data
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} quoted
* @param {Object} options
*/
async value(jid, data, quoted, options) {
if (!Array.isArray(data[0]) && typeof data[0] === 'string') data = [data];
const contacts = [];
for (let [number, name] of data) {
number = number.replace(/[^0-9]/g, '');
const njid = number + '@s.whatsapp.net';
const biz = await conn.getBusinessProfile(njid).catch((_) => null) || {};
const vcard = `
BEGIN:VCARD
VERSION:3.0
N:;${name.replace(/\n/g, '\\n')};;;
FN:${name.replace(/\n/g, '\\n')}
TEL;type=CELL;type=VOICE;waid=${number}:${PhoneNumber('+' + number).getNumber('international')}${biz.description ? `
X-WA-BIZ-NAME:${(conn.chats[njid]?.vname || conn.getName(njid) || name).replace(/\n/, '\\n')}
X-WA-BIZ-DESCRIPTION:${biz.description.replace(/\n/g, '\\n')}
`.trim() : ''}
END:VCARD
`.trim();
contacts.push({vcard, displayName: name});
}
return conn.sendMessage(jid, {...options, contacts: {...options, displayName: (contacts.length >= 2 ? `${contacts.length} kontak` : contacts[0].displayName) || null, contacts}}, {quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100, ...options});
},
enumerable: true,
},
sendContactArray: {
/**
* Send Contact Array
* @param {String} jid 
* @param {String} number 
* @param {String} name 
* @param {Object} quoted 
* @param {Object} options 
*/
async value(jid, data, quoted, options) {
if (!Array.isArray(data[0]) && typeof data[0] === 'string') data = [data]
let contacts = []
let buttons = []
for (let [number, name, isi, isi1, isi2, isi3, isi4, isi5, ...extraLinks] of data) {
number = number.replace(/[^0-9]/g, '')
let njid = number + '@s.whatsapp.net'
let biz = await conn.getBusinessProfile(njid).catch(_ => null) || {};
let vcard = `
BEGIN:VCARD
VERSION:3.0
N:Sy;Bot;;;
FN:${name.replace(/\n/g, '\\n')}
item.ORG:${isi}
item1.TEL;waid=${number}:${PhoneNumber('+' + number).getNumber('international')}
item1.X-ABLabel:${isi1}
${isi2 ? `item2.EMAIL;type=INTERNET:${isi2}\nitem2.X-ABLabel:📧 Email` : ''}
${isi3 ? `item3.ADR:;;${isi3};;;;\nitem3.X-ABADR:ac \nitem3.X-ABLabel:📍 Region` : ''}
${isi4 ? `item4.URL;type=pref:${isi4}\nitem4.X-ABLabel:Website` : ''}
${extraLinks.map((link, index) => link ? `item${index + 5}.URL;type=pref:${link}\nitem${index + 5}.X-ABLabel:Extra Link ${index + 1}` : '').join('\n')}
${isi5 ? `${extraLinks.length > 0 ? `item${extraLinks.length + 5}` : 'item5'}.X-ABLabel:${isi5}` : ''}
END:VCARD`.trim()

let newButtons = extraLinks.map((link, index) => ({
buttonId: `extra-link-${index + 1}`,
buttonText: { displayText: `Extra Link ${index + 1}` },
type: 1,
url: `http://${link}`
}))
buttons.push(...newButtons)

contacts.push({ vcard, displayName: name })
}

let displayName = null
if (contacts.length === 1) {
displayName = contacts[0].displayName
} else if (contacts.length > 1) {
displayName = `${contacts.length} kontak`
}

let contactsWithButtons = []
for (let i = 0; i < contacts.length; i++) {
let contact = contacts[i]
let contactButtons = buttons.filter(button => button.buttonId.startsWith(`extra-link-${i + 1}`))
contactsWithButtons.push({ ...contact, ...{ buttons: contactButtons } })
}

return await conn.sendMessage(jid, {contacts: { displayName, contacts: contactsWithButtons
}}, {quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100, ...options})
}
},
sendContacts: {
/**
 * Send Contact (Unified)
 * @param {String} jid
 * @param {String[][]|String[]} data
 * @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} quoted
 * @param {Object} options
 */
async value(jid, data, quoted) {
let {array, options = null} = data
if (!Array.isArray(array[0]) && typeof array[0] === 'string') array = [array];
const contacts = [];
const buttons = [];

for (let item of array) {
let [number, name, isi, isi1, isi2, isi3, isi4, isi5, ...extraLinks] = item;
number = number.replace(/[^0-9]/g, '');
const njid = number + '@s.whatsapp.net';
const biz = await conn.getBusinessProfile(njid).catch(_ => null) || {};

// Construcción del vCard
let vcard = `BEGIN:VCARD
VERSION:3.0
N:;${name};;;
FN:${name}
TEL;type=CELL;type=VOICE;waid=${number}:${PhoneNumber('+' + number).getNumber('international')}
X-ABLabel:${name}
${isi ? `item.ORG:${isi}` : ''}
${isi1 ? `item1.X-ABLabel:${isi1}` : ''}
${isi2 ? `item2.EMAIL;type=INTERNET:${isi2}\nitem2.X-ABLabel:📧 Email` : ''}
${isi3 ? `item3.ADR:;;${isi3};;;;\nitem3.X-ABADR:ac\nitem3.X-ABLabel:📍 Region` : ''}
${isi4 ? `item4.URL;type=pref:${isi4}\nitem4.X-ABLabel:Website` : ''}
${extraLinks.map((link, index) => link ? `item${index + 5}.URL;type=pref:${link}\nitem${index + 5}.X-ABLabel:Extra Link ${index + 1}` : '').join('\n')}
${isi5 ? `${extraLinks.length > 0 ? `item${extraLinks.length + 5}` : 'item5'}.X-ABLabel:${isi5}` : ''}
${biz.description ? `X-WA-BIZ-NAME:${(conn.chats[njid]?.vname || conn.getName(njid) || name).replace(/\n/, '\\n')}\nX-WA-BIZ-DESCRIPTION:${biz.description.replace(/\n/g, '\\n')}` : ''}
END:VCARD`.trim();

contacts.push({ vcard, displayName: name });

const newButtons = extraLinks.map((link, index) => ({
buttonId: `extra-link-${index + 1}`,
buttonText: { displayText: `Extra Link ${index + 1}` },
type: 1,
url: `http://${link}`
}));
buttons.push(...newButtons);
}

if (contacts.length === 0) {
return await conn.sendMessage(jid, {
text: 'No se encontraron contactos para enviar.',
}, { quoted, ephemeralExpiration: 24*60*100, disappearingMessagesInChat: 24*60*100, ...options });
}

const contactsWithButtons = contacts.map((contact, i) => {
const contactButtons = buttons.filter(btn => btn.buttonId.startsWith(`extra-link-${i + 1}`));
return { ...contact, ...(contactButtons.length ? { buttons: contactButtons } : {}) };
});

const displayName = contacts.length === 1 ? contacts[0].displayName : `${contacts.length} kontak`;
const interactiveMessage = {
type: 'contacts',
contacts: {
displayName,
contacts: contactsWithButtons
}
};

const messageContent = proto.Message.create({
viewOnceMessage: {
message: {
messageContextInfo: {
deviceListMetadata: {},
deviceListMetadataVersion: 2
},
interactiveMessage
}
}
});

return conn.sendInteractiveResponse(jid, interactiveMessage, quoted);
},
enumerable: true,
},
sendPayment: {
async value(jid, amount, text, quoted, options) {
conn.relayWAMessage(jid, {
requestPaymentMessage: {
currencyCodeIso4217: 'PEN',
amount1000: amount,
requestFrom: null,
noteMessage: {
extendedTextMessage: {
text: text,
contextInfo: {
externalAdReply: {
showAdAttribution: true,
}, mentionedJid: conn.parseMention(text)}}}}}, {});
},
},
sendReact: {
async value(jid, emot, key) {
await conn.sendMessage(jid, { react: { text: emot, key }});
},
enumerable: true
},
sendStatusWA: {    
async value(content, jids = []) {        
const userJid = jidNormalizedUser(conn.authState.creds.me.id);
const allUsers = new Set();        
allUsers.add(userJid);        
for (const id of jids) {            
if (isJidGroup(id)) {                
try {                    
const metadata = await conn.groupMetadata(id);                    
metadata.participants.forEach((p) => allUsers.add(jidNormalizedUser(p.id)));                
}                
catch (error) {                    
connectionOptions.logger.error(`Error getting metadata for group ${id}: ${error}`);                
}            
}            
else if (isPnUser(id)) {                
allUsers.add(jidNormalizedUser(id));            
}        
}        
const uniqueUsers = Array.from(allUsers);        
const getRandomHexColor = () => '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');        
const isMedia = content.image || content.video || content.audio;        
const isAudio = !!content.audio;        
const messageContent = { ...content };        
if (isMedia && !isAudio) {            
if (messageContent.text) {                
messageContent.caption = messageContent.text;                
delete messageContent.text;            
}            
delete messageContent.ptt;            
delete messageContent.font;            
delete messageContent.backgroundColor;            
delete messageContent.textColor;        
}        
if (isAudio) {            
delete messageContent.text;            
delete messageContent.caption;            
delete messageContent.font;            
delete messageContent.textColor;        
}        
const font = !isMedia ? (content.font || Math.floor(Math.random() * 9)) : undefined;        
const textColor = !isMedia ? (content.textColor || getRandomHexColor()) : undefined;        
const backgroundColor = (!isMedia || isAudio) ? (content.backgroundColor || getRandomHexColor()) : undefined;        
const ptt = isAudio ? (typeof content.ptt === 'boolean' ? content.ptt : true) : undefined;        
const { getUrlInfo } = await import('@whiskeysockets/baileys');        
const msg = await generateWAMessage(STORIES_JID, messageContent, {            
logger: connectionOptions.logger,            
userJid,            
getUrlInfo: (text) => getUrlInfo(text, {                
thumbnailWidth: connectionOptions.linkPreviewImageThumbnailWidth,                
fetchOpts: { timeout: 3000, ...connectionOptions.options || {} },                
logger: connectionOptions.logger,                
uploadImage: connectionOptions.generateHighQualityLinkPreview ? conn.waUploadToServer : undefined            
}),            
upload: conn.waUploadToServer,            
mediaCache: connectionOptions.mediaCache,            
options: connectionOptions.options,            
font,            
textColor,            
backgroundColor,            
ptt        
});
connectionOptions.logger.debug({ userJid }, 'sendStatusWA: enviando estado');
await conn.relayWAMessage(STORIES_JID, msg.message, {            
messageId: msg.key.id,            
statusJidList: uniqueUsers,            
additionalNodes: [{                    
tag: 'meta',                    
attrs: {},                    
content: [{                            
tag: 'mentioned_users',                            
attrs: {},                            
content: jids.map(jid => ({                                
tag: 'to',                                
attrs: { jid: jidNormalizedUser(jid) }                            
}))                        
}]                
}]        
});        
for (const id of jids) {            
try {                
const normalizedId = jidNormalizedUser(id);                
const isPrivate = isPnUser(normalizedId);                
const type = isPrivate ? 'statusMentionMessage' : 'groupStatusMentionMessage';                
const protocolMessage = {                    
[type]: {                        
message: {                            
protocolMessage: {                                
key: msg.key,                                
type: 25                            
}                        
}                    
},                    
messageContextInfo: {                        
messageSecret: crypto.randomBytes(32)                    
}                
};                
const statusMsg = await generateWAMessageFromContent(normalizedId, protocolMessage, { userJid: jidNormalizedUser(conn.authState?.creds?.me?.id || '') });                
await conn.relayWAMessage(normalizedId, statusMsg.message, {                    
additionalNodes: [{                            
tag: 'meta',                            
attrs: isPrivate                                
? { is_status_mention: 'true' }                                
: { is_group_status_mention: 'true' }                        
}]                
});                
await delay(2000);            
}            
catch (error) {                
connectionOptions.logger.error(`Error sending to ${id}: ${error}`);            
}        
}        
return msg;    
}

},
sendGroupStatus: {
async value(jid, content = {}) {
try {
let {statusAudienceMetadata} = content
let prepare = {};
/*
const statusAudienceMetadata = {
audienceType: 1,
listName: 'Bōwie Stōhl',
listEmoji: '🧁',
};
*/
if (content.media) {
if (/image/.test(content.mime)) {
let msg = content.media?.imageMessage || content.media;
if (content.caption) {
msg.caption = content.caption;
} else if (msg.caption) {
msg.caption = msg.caption.replace(regex, '');
}
msg.contextInfo ??= {};
if (msg.contextInfo.mentionedJid) {
msg.contextInfo.mentionedJid = msg.contextInfo.mentionedJid.filter(Boolean);
}
msg.contextInfo.statusAudienceMetadata = (statusAudienceMetadata || {audienceType: 1, listName: '', listEmoji: ''});
msg.contextInfo.isGroupStatus = true;
msg.contextInfo.statusSourceType = 0;
msg.contextInfo.pairedMediaType = 'HD_IMAGE_CHILD';
prepare = {
imageMessage: msg,
};
} else if (/video/.test(content.mime)) {
let msg = content.media?.videoMessage || content.media;
if (content.caption) {
msg.caption = content.caption;
} else if (msg.caption) {
msg.caption = msg.caption.replace(regex, '');
}
msg.contextInfo ??= {};
if (msg.contextInfo.mentionedJid) {
msg.contextInfo.mentionedJid = msg.contextInfo.mentionedJid.filter(Boolean);
}
msg.contextInfo.statusAudienceMetadata = statusAudienceMetadata;
msg.contextInfo.isGroupStatus = true;
msg.contextInfo.statusSourceType = 1;
msg.contextInfo.pairedMediaType = 'HD_VIDEO_CHILD';
prepare = {
videoMessage: msg,
};
} else if (/audio/.test(content.mime)) {
const opus = await utils.toVoiceNote(content.media);
const parse = await prepareWAMessageMedia(
{
audio: opus,
ptt: true,
mimetype: 'audio/ogg; codecs=opus',
contextInfo: {
pairedMediaType: 'HD_IMAGE_CHILD',
statusAudienceMetadata: statusAudienceMetadata,
isGroupStatus: true,
statusSourceType: 3,
},
},
{
upload: conn.waUploadToServer,
backgroundColor:
content.background ||
`#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`,
}
);
prepare = {
audioMessage: parse.audioMessage,
};
}
} else if (content.text) {
prepare = await generateWAMessageContent(
{
text: content.text,
contextInfo: {
pairedMediaType: 'HD_IMAGE_CHILD',
statusAudienceMetadata: statusAudienceMetadata,
isGroupStatus: true,
statusSourceType: 4,
},
},
{
upload: conn.waUploadToServer,
font: content.font || 1,
backgroundColor: content.background || `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`,
}
);
}
const messageSecret = randomBytes(32);
const msg = generateWAMessageFromContent(jid, { messageContextInfo: { messageSecret, }, groupStatusMessageV2: { message: { ...prepare, messageContextInfo: { messageSecret, }, }, }, }, {} );
await conn.relayMessage(jid, msg.message, {messageId: msg.key.id});//, additionalAttributes: attributes.GroupStatus(), additionalNodes: [nodes.GroupStatus()],
return msg;
} catch (e) {
console.error('groupStatus:', e);
throw e;
}
}
},
deleteMessage: {
async value(jid, key) {
return conn.sendMessage(jid, { delete: key})
},
enumerable: true
},
serializeM: {
/**
* Serialize Message, so it easier to manipulate
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} m
*/
value(m) {
return smsg(conn, m);
},
},
...(typeof conn.chatRead !== 'function' ? {
chatRead: {
/**
* Read message
* @param {String} jid
* @param {String|undefined|null} participant
* @param {String} messageID
*/
value(jid, participant = conn.user.jid, messageID) {
return conn.sendReceipt(jid, participant, [messageID]);
},
enumerable: true,
},
} : {}),
...(typeof conn.setStatus !== 'function' ? {
setStatus: {
/**
* setStatus bot
* @param {String} status
*/
value(status) {
return conn.query({
tag: 'iq',
attrs: {
to: S_WHATSAPP_NET,
type: 'set',
xmlns: 'status',
},
content: [
{
tag: 'status',
attrs: {},
content: Buffer.from(status, 'utf-8'),
},
],
});
},
enumerable: true,
},
} : {}),
});
if (sock.user?.id) sock.user.jid = sock.decodeJid(sock.user.id);

return sock;
}

/**
* Serialize Message
* @param {ReturnType<typeof makeWASocket>} conn
* @param {import('@whiskeysockets/baileys').proto.WebMessageInfo} m
* @param {Boolean} hasParent
*/
export function smsg(conn, m, hasParent) {
if (!m) return m;
/**
* @type {import('@whiskeysockets/baileys').proto.WebMessageInfo}
*/
const M = proto.WebMessageInfo;
m = M.create(m);
m.conn = conn;
let protocolMessageKey;
if (m.message) {
if (m.mtype == 'protocolMessage' && m.msg.key) {
protocolMessageKey = m.msg.key;
if (protocolMessageKey == 'status@broadcast') protocolMessageKey.remoteJid = m.chat;
if (!protocolMessageKey.participant || protocolMessageKey.participant == 'status_me') protocolMessageKey.participant = m.sender;
protocolMessageKey.fromMe = conn.decodeJid(protocolMessageKey.participant) === conn.decodeJid(conn.user.id);
if (!protocolMessageKey.fromMe && protocolMessageKey.remoteJid === conn.decodeJid(conn.user.id)) protocolMessageKey.remoteJid = m.sender;
}
if (m.quoted) if (!m.quoted.mediaMessage) delete m.quoted.download;
}
if (!m.mediaMessage) delete m.download;

try {
if (protocolMessageKey && m.mtype == 'protocolMessage') conn.ev.emit('message.delete', protocolMessageKey);
} catch (e) {
console.error(e);
}
return m;
}

// https://github.com/Nurutomo/wabot-aq/issues/490
export function serialize() {
const MediaType = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'];
const m = Object.defineProperties(proto.WebMessageInfo?.prototype, {
conn: {
value: undefined,
enumerable: false,
writable: true,
},
id: {
get() {
return this.key?.id;
},
},
isBaileys: {
get() {
return this.id?.length === 16 || this.id?.startsWith('3EB0') && this.id?.length === 12 || false;
},
enumerable: true,
},
fromMe: {
get() {
return this.key?.fromMe || areJidsSameUser(this.conn?.user.id, this.sender) || false;
},
enumerable: true,
},
isGroup: {
get() {
return isJidGroup(this.key.remoteJid) && this.key.remoteJid.endsWith(groupID);
},
enumerable: true,
},
chat: {
get() {
const chat = this.key.remoteJid
const senderKeyDistributionMessage = this.message?.senderKeyDistributionMessage?.groupId;
return ( chat || (senderKeyDistributionMessage && senderKeyDistributionMessage !== sBroadCastID) || '').decodeJid();
},
enumerable: true,
},
typechat: {
get() {
let typeChat = ''
if (isPnUser(this.key.remoteJid) || isLidUser(this.key.remoteJid)) {
typeChat = 'privado'
} else if (isJidGroup(this.key.remoteJid)) {
typeChat = 'grupo'
} else if (isJidBroadcast(this.key.remoteJid)) {
typeChat = sBroadCastID
} else if (isJidNewsletter(this.key.remoteJid)) {
typeChat = 'canal'
} else {
typeChat = this.key.remoteJid
}
return typeChat
},
enumerable: true,
},
sender: {
get() {
if (!this.key.remoteJid) return
const sender = (isJidGroup(this.key.remoteJid)) ? this.key.fromMe ? jidNormalizedUser(this.conn.user.lid) || this.conn.user.jid : this.key.participant || this.key.participantAlt || this.key.remoteJid : this.key.fromMe ? jidNormalizedUser(this.conn.user.lid) || this.conn.user.jid : this.key.remoteJid || this.key.remoteJidAlt

return sender

},
enumerable: true,
},
senderJid: {
get() {
if (!this.key.remoteJidAlt || !this.key.participantAlt) isJidGroup(this.key.remoteJid) ? !this.key.participantAlt ? this.conn.resolveUser(this.key.participant) ? this.key.participantAlt = this.conn.resolveUser(this.key.participant).jid : undefined : undefined : !this.key.remoteJidAlt ? this.conn.resolveUser(this.key.remotejid) ? this.key.remoteJidAlt = this.conn.resolveUser(this.key.remotejid).jid : undefined : undefined
const senderJid = (isJidGroup(this.key.remoteJid)) ? this.key.fromMe ? this.conn.user.jid : this.key.participantAlt || this.key.remoteJidAlt : this.key.fromMe ? this.conn.user.jid : this.key.remoteJidAlt
return senderJid
},
enumerable: true,
},
receiver: {
get() {
const key = this.key
let receiver
if (this.chat === this.sender) {
if (key.fromMe) {
receiver = key.remoteJid
} else {
receiver = this.sender
}
} else if (this.chat !== this.sender) {
if (key.fromMe) {
receiver = this.chat
} else {
receiver = this.sender
}
} else if (isJidGroup(key.remoteJid)) {
if (this.quoted?.sender) {
receiver = this.quoted.sender
} else {
receiver = key.remoteJid
}
//?  : this.conn.user?.jid
}
if (!key?.remoteJid) return
return receiver
},
enumerable: true,
},
username: {
get () {
return isJidGroup(this.key.remoteJid) ? this.key.participantUsername : this.key.remoteJidUsername
}
},
mtype: {
get() {
if (!this.message) return '';
const type = Object.keys(this.message);
return (!['senderKeyDistributionMessage', 'messageContextInfo'].includes(type[0]) && type[0]) || // Sometimes message in the front
(type.length >= 3 && type[1] !== 'messageContextInfo' && type[1]) || // Sometimes message in midle if mtype length is greater than or equal to 3
type[type.length - 1]; // common case
},
enumerable: true,
},
msg: {
get() {
if (!this.message) return null;
return this.message[this.mtype];
},
enumerable: true,
},
mediaMessage: {
get() {
if (!this.message) return null;
const Message = ((this.msg?.url || this.msg?.directPath) ? {...this.message} : extractMessageContent(this.message)) || null;
if (!Message) return null;
const mtype = Object.keys(Message)[0];
return MediaType.includes(mtype) ? Message : null;
},
enumerable: true,
},
mediaType: {
get() {
let message;
if (!(message = this.mediaMessage)) return null;
return Object.keys(message)[0];
},
enumerable: true,
},
_text: {
value: null,
writable: true,
},
text: {
get() {
const msg = this.msg;
const text = (typeof msg === 'string' ? msg : msg?.text) || msg?.caption || msg?.contentText || '';
return typeof this._text === 'string' ? this._text : '' || (typeof text === 'string' ? text : (
text?.selectedDisplayText ||
text?.hydratedTemplate?.hydratedContentText ||
text
)) || '';
},
set(str) {
return this._text = str;
},
enumerable: true,
},
mentionedJid: {
get() {
const mentioned = this.msg?.contextInfo?.mentionedJid?.length && this.msg.contextInfo.mentionedJid.map(jid => jid) || []
return mentioned;
},
enumerable: true,
},
groupMentions: {
get() {
return this.msg?.contextInfo?.groupMentions?.length && this.msg.contextInfo.groupMentions || [];
},
},
name: {
get() {
return !nullish(this.pushName) && this.pushName || this.conn?.getName(this.sender);
},
enumerable: true,
},
download: {
value(saveToFile = false) {
const mtype = this.mediaType;
return this.conn?.downloadM(this.mediaMessage[mtype], mtype.replace(/message/i, ''), saveToFile);
},
enumerable: true,
configurable: true,
},
reply: {
value(text, chatId, options) {
return this.conn?.reply(chatId ? chatId : this.key.remoteJid || this.key.remoteJidAlt, text, this, options);
},
},
copy: {
value() {
const M = proto.WebMessageInfo;
return smsg(this.conn, M.create(M.toObject(this)));
},
enumerable: true,
},
forward: {
value(jid, force = false, options = {}) {
return this.conn?.sendMessage(jid, {
forward: this, force, ...options,
}, {...options});
},
enumerable: true,
},
copyNForward: {
value(jid, forceForward = false, options = {}) {
return this.conn?.copyNForward(jid, this, forceForward, options);
},
enumerable: true,
},
cMod: {
value(jid, text = '', sender = this.sender, options = {}) {
return this.conn?.cMod(jid, this, text, sender, options);
},
enumerable: true,
},
getQuotedObj: {
value() {
if (!this.quoted.id) return null;
const q = proto.WebMessageInfo.create(this.conn?.loadMessage(this.quoted.id) || this.quoted.vM);
return smsg(this.conn, q);
},
enumerable: true,
},
getQuotedMessage: {
get() {
return this.getQuotedObj;
},
},
delete: {
value() {
return this.conn?.sendMessage((this.key.remoteJid || this.key.remoteJidAlt), {delete: this.key});
},
enumerable: true,
},
quoted: {
get() {
/**
* @type {ReturnType<typeof makeWASocket>}
*/
const self = this;
const msg = self.msg;
const contextInfo = msg?.contextInfo;
const quoted = contextInfo?.quotedMessage;
if (!msg || !contextInfo || !quoted) return null;
const type = Object.keys(quoted)[0];
const q = quoted[type];
return Object.defineProperties(JSON.parse(JSON.stringify(typeof q === 'string' ? {text: q} : q)), {
mtype: {
get() {
return type;
},
enumerable: true,
},
mediaMessage: {
get() {
const Message = ((q.url || q.directPath) ? {...quoted} : extractMessageContent(quoted)) || null;
if (!Message) return null;
const mtype = Object.keys(Message)[0];
return MediaType.includes(mtype) ? Message : null;
},
enumerable: true,
},
mediaType: {
get() {
let message;
if (!(message = this.mediaMessage)) return null;
return Object.keys(message)[0];
},
enumerable: true,
},
id: {
get() {
return contextInfo.stanzaId;
},
enumerable: true,
},
chat: {
get() {
return contextInfo.remoteJid || self.chat;
},
enumerable: true,
},
typechat: {
get() {
let typeChat = ''
if (isPnUser(self.chat) || isLidUser(self.chat)) {
typeChat = 'privado'
} else if (isJidGroup(self.chat)) {
typeChat = 'grupo'
} else if (isJidBroadcast(self.chat)) {
typeChat = sBroadCastID
} else if (isJidNewsletter(self.chat)) {
typeChat = 'canal'
} else {
typeChat = contextInfo.remoteJid
}
return typeChat
},
enumerable: true,
},
isBaileys: {
get() {
return this.id?.length === 16 || this.id?.startsWith('3EB0') && this.id.length === 12 || false;
},
enumerable: true,
},
sender: {
get() {
const sender = contextInfo.participant || contextInfo.participantAlt || this.chat
return (sender || '').decodeJid();
},
},
senderJid: {
get() {
const sender = contextInfo.participantAlt//, contextInfo.participantUsername || this.chat
return (sender || '').decodeJid();//self.conn.resolveUser().jid || this.chat
},
enumerable: true,
},
fromMe: {
get() {
const sender = this.sender//, this.chatself.conn?.resolveUser()
return areJidsSameUser(sender, jidNormalizedUser(self.conn?.user.lid));
},
enumerable: true,
},
text: {
get() {
const text = typeof q === 'string' ? q : q.text;
return text || this.caption || this.contentText || this.selectedDisplayText || '';
},
enumerable: true,
},
mentionedJid: {
get() {
const qMentioned = q.contextInfo?.mentionedJid.map(jid => jid).length > 0 ? q.contextInfo?.mentionedJid.map(jid => jid) : self.getQuotedObj()?.mentionedJid.map(jid => jid).length > 0 ? self.getQuotedObj()?.mentionedJid.map(jid => jid) : self.conn.parseMention(this.text).length > 0 ? self.conn.parseMention(this.text) : []
return qMentioned;
},
enumerable: true,
},
groupMentions: {
get() {
if (!q.contextInfo?.groupMentions) return
const qGMentioned = q.contextInfo?.groupMentions.map(jid => jid).length > 0 ? q.contextInfo?.groupMentions.map(jid => jid) : self.getQuotedObj()?.groupMentions.map(jid => jid).length > 0 ? self.getQuotedObj()?.groupMentions.map(jid => jid) : self.conn.parseGroupMention(this.text).length > 0 ? self.conn.parseGroupMention(this.text) : []
return qGMentioned;
},
enumerable: true,
},
name: {
async get() {
const sender = this.sender;
return sender ? await self.conn?.getName(sender) : null;
},
enumerable: true,
},
vM: {
get() {
return proto.WebMessageInfo.create({
key: {
fromMe: this.fromMe,
remoteJid: this.key.remoteJid || this.key.remoteJidAlt,
id: this.id,
},
message: quoted,
...(self.isGroup ? {participant: this.sender} : {}),
});
},
enumerable: true,
},
fakeObj: {
get() {
return this.vM;
},
},
download: {
value(saveToFile = false) {
const mtype = this.mediaType;
return self.conn?.downloadM(this.mediaMessage[mtype], mtype.replace(/message/i, ''), saveToFile);
},
enumerable: true,
configurable: true,
},
reply: {
/**
* Reply to quoted message
* @param {String|Object} text
* @param {String|false} chatId
* @param {Object} options
*/
value(text, chatId, options) {
return self.conn?.reply(chatId ? chatId : this.key.remoteJid || this.key.remoteJidAlt, text, this.vM, options);
},
enumerable: true,
},
copy: {
/**
* Copy quoted message
*/
value() {
const M = proto.WebMessageInfo;
return smsg(this.conn, M.create(M.toObject(this.vM)));
},
enumerable: true,
},
forward: {
/**
* Forward quoted message
* @param {String} jid
*@param {Boolean} forceForward
*/
value(jid, force = false, options) {
return self.conn?.sendMessage(jid, {
forward: this.vM, force, ...options,
}, {...options});
},
enumerable: true,
},
copyNForward: {
/**
* Exact Forward quoted message
* @param {String} jid
* @param {Boolean|Number} forceForward
* @param {Object} options
*/
value(jid, forceForward = false, options) {
return self.conn?.copyNForward(jid, this.vM, forceForward, options);
},
enumerable: true,

},
cMod: {
/**
* Modify quoted Message
* @param {String} jid
* @param {String} text
* @param {String} sender
* @param {Object} options
*/
value(jid, text = '', sender = this.sender, options = {}) {
return self.conn?.cMod(jid, this.vM, text, sender, options);
},
enumerable: true,

},
delete: {
/**
* Delete quoted message
*/
value() {
return self.conn?.sendMessage((this.key.remoteJid || this.key.remoteJidAlt), {delete: this.vM.key});
},
enumerable: true,

},
});
},
enumerable: true,
},
});
return m
}

export function logic(check, inp, out) {
if (inp.length !== out.length) throw new Error('Input and Output must have same length');
for (const i in inp) if (util.isDeepStrictEqual(check, inp[i])) return out[i];
return null;
}

export async function protoType() {
Buffer.prototype.toArrayBuffer = function toArrayBufferV2() {
const ab = new ArrayBuffer(this.length);
const view = new Uint8Array(ab);
for (let i = 0; i < this.length; ++i) {
view[i] = this[i];
}
return ab;
};
/**
* @return {ArrayBuffer}
*/
Buffer.prototype.toArrayBufferV2 = function toArrayBuffer() {
return this.buffer.slice(this.byteOffset, this.byteOffset + this.byteLength);
};
/**
* @return {Buffer}
*/
ArrayBuffer.prototype.toBuffer = function toBuffer() {
return Buffer.from(new Uint8Array(this));
};
Uint8Array.prototype.getFileType = ArrayBuffer.prototype.getFileType = Buffer.prototype.getFileType = async function getFileType() {
return await fileTypeFromBuffer(this);
};
/**
* @returns {Boolean}
*/
String.prototype.isNumber = Number.prototype.isNumber = isNumber;
/**
*
* @return {String}
*/
String.prototype.capitalize = function capitalize() {
return this.charAt(0).toUpperCase() + this.slice(1, this.length);
};
/**
* @return {String}
*/
String.prototype.capitalizeV2 = function capitalizeV2() {
const str = this.split(' ');
return str.map((v) => v.capitalize()).join(' ');
};
String.prototype.decodeJid = function decodeJid() {
if (/:\d+@/gi.test(this)) {
const decode = jidDecode(this) || {};
return (decode.user && decode.server && decode.user + '@' + decode.server || this).trim();
} else return this.trim();
};
/**
* number must be milliseconds
* @return {string}
*/
Number.prototype.toTimeString = function toTimeString() {
// const milliseconds = this % 1000
const seconds = Math.floor((this / 1000) % 60);
const minutes = Math.floor((this / (60 * 1000)) % 60);
const hours = Math.floor((this / (60 * 60 * 1000)) % 24);
const days = Math.floor((this / (24 * 60 * 60 * 1000)));
return (
(days ? `${days} day(s) ` : '') +
(hours ? `${hours} hour(s) ` : '') +
(minutes ? `${minutes} minute(s) ` : '') +
(seconds ? `${seconds} second(s)` : '')
).trim();
};
Number.prototype.getRandom = String.prototype.getRandom = Array.prototype.getRandom = getRandom;
}


function isNumber() {
const int = parseInt(this);
return typeof int === 'number' && !isNaN(int);
}

function getRandom() {
if (Array.isArray(this) || this instanceof String) return this[Math.floor(Math.random() * this.length)];
return Math.floor(Math.random() * this);
}


/**
* ??
* @link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Nullish_coalescing_operator
* @return {boolean}
*/
export function nullish(args) {
return !(args !== null && args !== undefined);
}
