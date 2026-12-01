import crypto from 'crypto';
import { areJidsSameUser, proto, delay, encodeNewsletterMessage, encodeBinaryNode, encodeWAMessage, encodeSignedDeviceIdentity, generateMessageID, generateWAMessage, generateWAMessageContent, generateWAMessageFromContent, generateMessageIDV2, getUrlFromDirectPath, generateParticipantHashV2, jidDecode, jidEncode, normalizeMessageContent, prepareWAMessageMedia, isJidGroup, isPnUser, isLidUser, jidNormalizedUser, STORIES_JID } from '@whiskeysockets/baileys';
import { generateTableContent, generateListContent, generateCodeBlockContent, generateRichMessageContent, generateLatexContent, captureUnifiedResponse, generateLatexInlineImageContent } from './message-composer.js';
import * as WABinary_1 from '@whiskeysockets/baileys/lib/WABinary/index.js'
import * as Utils_1 from '@whiskeysockets/baileys/lib/Utils/index.js'
import * as WAProto_1 from '@whiskeysockets/baileys/WAProto/index.js'
import * as report from '@whiskeysockets/baileys/lib/Utils/reporting-utils.js'
import { sBroadCastID, groupID } from '../../config.js';
//import * as link_preview_1 from '@whiskeysockets/baileys/Utils/index.js'
export function completeSocket( config, sock) {  
//constructor {  }  
//let {} = connectionOptionsconnectionOptions   
//let relayWAMessageV2 = sock.relayMessageV2;    
//let sock.waUploadToServer = sock.sock.waUploadToServer;    
//let config = sock.config;    
//sock = sock;        

function detectType(content) {    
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
//:,value {  
async function relayWAMessageV2(jid, message, { messageId: msgId, participant, additionalAttributes, additionalNodes, useUserDevicesCache, useCachedGroupMetadata, statusJidList, AI = false }) {  
const { logger, linkPreviewImageThumbnailWidth, generateHighQualityLinkPreview, options: axiosOptions, patchMessageBeforeSending, cachedGroupMetadata} = config;   

const meId = sock.authState.creds.me.id;  
const meLid = sock.authState.creds.me?.lid;  
const isRetryResend = Boolean(participant?.jid);  
let shouldIncludeDeviceIdentity = isRetryResend;  
const statusJid = sBroadCastID;  
const { user, server } = jidDecode(jid);  
const isGroup = server === groupID;  
const isStatus = jid === statusJid;  
const isLid = server === 'lid';  
const isNewsletter = server === 'newsletter';  
const isGroupOrStatus = isGroup || isStatus;  
const finalJid = jid;  
msgId = msgId || generateMessageIDV2(meId);  
useUserDevicesCache = useUserDevicesCache !== false;  
useCachedGroupMetadata = useCachedGroupMetadata !== false && !isStatus;  
const participants = [];  
const destinationJid = !isStatus ? finalJid : statusJid;  
const binaryNodeContent = [];  
const devices = [];  
let reportingMessage;  
const meMsg = {  
deviceSentMessage: {  
destinationJid,  
message  
},  
messageContextInfo: message.messageContextInfo  
};  
const extraAttrs = {};  
if (participant) {  
if (!isGroup && !isStatus) {  
additionalAttributes = { ...additionalAttributes, device_fanout: 'false' };  
}  
const { user, device } = jidDecode(participant.jid);  
devices.push({  
user,  
device,  
jid: participant.jid  
});  
}  
await sock.authState.keys.transaction(async () => {  
const mediaType = sock.getMediaType(message);  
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
const patched = patchMessageBeforeSending ? await patchMessageBeforeSending(message, []) : message;  
if (Array.isArray(patched)) {  
throw new Error('Per-jid patching is not supported in channel');  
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
type: sock.getMessageType(message),  
...(additionalAttributes || {})  
},  
content: binaryNodeContent  
};  
await sock.sendNode(stanza);  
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
groupData = await sock.groupMetadata(jid);  
}  
return groupData;  
})(),  
(async () => {  
if (!participant && !isStatus) {  
const result = await sock.authState.keys.get('sender-key-memory', [jid]);  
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
const additionalDevices = await sock.getUSyncDevices(participantsList, !!useUserDevicesCache, false);  
devices.push(...additionalDevices);  
if (isGroup) {  
additionalAttributes = {  
...additionalAttributes,  
addressing_mode: groupData?.addressingMode || 'lid'  
};  
}  
if (message?.groupStatusMessageV2 && !message?.messageContextInfo?.messageSecret) {  
const { randomBytes } = await import('node:crypto');  
message = {  
...message,  
messageContextInfo: {  
...(message.messageContextInfo || {}),  
messageSecret: randomBytes(32)  
},  
groupStatusMessageV2: {  
...message.groupStatusMessageV2,  
message: {  
...(message.groupStatusMessageV2.message || {}),  
messageContextInfo: {  
...(message.groupStatusMessageV2.message?.messageContextInfo || {}),  
messageSecret: message.messageContextInfo?.messageSecret || randomBytes(32)  
}  
}  
}  
};  
}  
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
const patched = await patchMessageBeforeSending(message);  
if (Array.isArray(patched)) {  
throw new Boom('Per-jid patching is not supported in groups');  
}  
const bytes = encodeWAMessage(patched);  
reportingMessage = patched;  
const groupAddressingMode = additionalAttributes?.['addressing_mode'] || groupData?.addressingMode || 'lid';  
const groupSenderIdentity = groupAddressingMode === 'lid' && meLid ? meLid : meId;  
const { ciphertext, senderKeyDistributionMessage } = await sock.signalRepository.encryptGroupMessage({  
group: destinationJid,  
data: bytes,  
meId: groupSenderIdentity  
});  
const senderKeyRecipients = [];  
for (const device of devices) {  
const deviceJid = device.jid;  
const hasKey = !!senderKeyMap[deviceJid];  
if ((!hasKey || !!participant) &&  
!WABinary_1.isHostedLidUser(deviceJid) &&  
!WABinary_1.isHostedPnUser(deviceJid) &&  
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
await sock.assertSessions(senderKeySessionTargets);  
const result = await sock.createParticipantNodes(senderKeyRecipients, senderKeyMsg, extraAttrs);  
shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || result.shouldIncludeDeviceIdentity;  
participants.push(...result.nodes);  
}  
binaryNodeContent.push({  
tag: 'enc',  
attrs: { v: '2', type: 'skmsg', ...extraAttrs },  
content: ciphertext  
});  
await sock.authState.keys.set({ 'sender-key-memory': { [jid]: senderKeyMap } });  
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
const sessionDevices = await sock.getUSyncDevices([senderIdentity, jid], true, false);  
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
for (const { user, jid } of devices) {  
const isExactSenderDevice = jid === meId || (meLid && jid === meLid);  
if (isExactSenderDevice) {  
logger.debug({ jid, meId, meLid }, 'Skipping exact sender device (whatsmeow pattern)');  
continue;  
}  
const isMe = user === mePnUser || user === meLidUser;  
if (isMe) {  
meRecipients.push(jid);  
}  
else {  
otherRecipients.push(jid);  
}  
allRecipients.push(jid);  
}  
await sock.assertSessions(allRecipients);  
const [{ nodes: meNodes, shouldIncludeDeviceIdentity: s1 }, { nodes: otherNodes, shouldIncludeDeviceIdentity: s2 }] = await Promise.all([  
sock.createParticipantNodes(meRecipients, meMsg || message, extraAttrs),  
sock.createParticipantNodes(otherRecipients, message, extraAttrs, meMsg)  
]);  
participants.push(...meNodes);  
participants.push(...otherNodes);  
if (meRecipients.length > 0 || otherRecipients.length > 0) {  
extraAttrs['phash'] = generateParticipantHashV2([...meRecipients, ...otherRecipients]);  
}  
shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || s1 || s2;  
}  
if (isRetryResend) {  
const isParticipantLid = isLidUser(participant.jid);  
const isMe = areJidsSameUser(participant.jid, isParticipantLid ? meLid : meId);  
const encodedMessageToSend = isMe  
? encodeWAMessage({  
deviceSentMessage: {  
destinationJid,  
message  
}  
})  
: encodeWAMessage(message);  
const { type, ciphertext: encryptedContent } = await signalRepository.encryptMessage({  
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
type: sock.getMessageType(message),  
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
;  
stanza.content.push({  
tag: 'device-identity',  
attrs: {},  
content: encodeSignedDeviceIdentity(sock.authState.creds.account, true)  
});  
logger.debug({ jid }, 'adding device identity');  
}  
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
;  
stanza.content.push(reportingNode);  
logger.trace({ jid }, 'added reporting token to message');  
}  
}  
catch (error) {  
logger.warn({ jid, trace: error?.stack }, 'failed to attach reporting token');  
}  
}  
const contactTcTokenData = !isGroup && !isRetryResend && !isStatus ? await sock.authState.keys.get('tctoken', [destinationJid]) : {};  
const tcTokenBuffer = contactTcTokenData[destinationJid]?.token;  
if (tcTokenBuffer) {  
;  
stanza.content.push({  
tag: 'tctoken',  
attrs: {},  
content: tcTokenBuffer  
});  
}  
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
if (additionalNodes && additionalNodes.length > 0) {  
stanza.content.push(...additionalNodes);  
}  
logger.debug({ msgId }, `sending message to ${participants.length} devices`);  
await sock.sendNode(stanza);  
if (sock.messageRetryManager && !participant) {  
sock.messageRetryManager.addRecentMessage(destinationJid, msgId, message);  
}  
}, meId);  
return msgId;
//    },
 //   enumerable: true,
//    writable: true,  
}  
async function handlePayment(content, quoted) {    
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
async function handleProduct(content, _jid, _quoted) {    
const { title, description, thumbnail, productId, retailerId, url, body = '', footer = '', buttons = [], priceAmount1000 = null, currencyCode = 'IDR' } = content.productMessage;    
let productImage;    
if (Buffer.isBuffer(thumbnail)) {      
const { imageMessage } = await generateWAMessageContent({ image: thumbnail }, { upload: sock.waUploadToServer });      
productImage = imageMessage;    
}    
else if (typeof thumbnail === 'object' && thumbnail.url) {      
const { imageMessage } = await generateWAMessageContent({ image: { url: thumbnail.url } }, { upload: sock.waUploadToServer });      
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
async function handleInteractive(content, _jid, _quoted) {    
const { title, footer, thumbnail, image, video, document, mimetype, fileName, jpegThumbnail, contextInfo, externalAdReply, buttons = [], nativeFlowMessage, header } = content.interactiveMessage;    
let media = null;    
let _mediaType = null;    
if (thumbnail) {      
media = await prepareWAMessageMedia({ image: { url: thumbnail } }, { upload: sock.waUploadToServer });      
_mediaType = 'image';    
}    
else if (image) {      
const src = typeof image === 'object' && image.url        
? { image: { url: image.url } }        
: { image };      
media = await prepareWAMessageMedia(src, { upload: sock.waUploadToServer });      
_mediaType = 'image';    
}    
else if (video) {      
const src = typeof video === 'object' && video.url        
? { video: { url: video.url } }        
: { video };      
media = await prepareWAMessageMedia(src, { upload: sock.waUploadToServer });      
_mediaType = 'video';    
}    
else if (document) {      
const docPayload = { document };      
if (jpegThumbnail) {        
docPayload.jpegThumbnail = typeof jpegThumbnail === 'object' && jpegThumbnail.url          
? { url: jpegThumbnail.url }          
: jpegThumbnail;      
}      
media = await prepareWAMessageMedia(docPayload, { upload: sock.waUploadToServer });      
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
async function handleInteractiveButtons(content, _jid, _quoted) {    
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
const uploaded = await prepareWAMessageMedia(src, { upload: sock.waUploadToServer });      
headerContent = { ...uploaded };      
mediaAttached = typeof hasMediaAttachment === 'boolean' ? hasMediaAttachment : true;    
}    
else if (video) {      
const src = typeof video === 'object' && video.url ? { video: { url: video.url } } : { video };      
const uploaded = await prepareWAMessageMedia(src, { upload: sock.waUploadToServer });      
headerContent = { ...uploaded };      
mediaAttached = typeof hasMediaAttachment === 'boolean' ? hasMediaAttachment : true;    
}    
else if (document) {      
const docPayload = typeof document === 'object' && document.url        
? { document: { url: document.url } }        
: { document };      
if (mimetype)        
docPayload.mimetype = mimetype;      
const uploaded = await prepareWAMessageMedia(docPayload, { upload: sock.waUploadToServer });      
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
const uploaded = await prepareWAMessageMedia(imgSrc, { upload: sock.waUploadToServer });        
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
async function handleCarousel(content, _jid, _quoted) {  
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
upload: sock.waUploadToServer,     
});     
headerContent = { ...uploaded };    
} else if (card.header.videoMessage) {     
const url = card.header.videoMessage.url || card.header.videoMessage;     
const src =      
typeof url === "string" ? { video: { url } } : { video: url };     
const uploaded = await prepareWAMessageMedia(src, {      
upload: sock.waUploadToServer,     
});     
headerContent = { ...uploaded };    
} else if (card.header.documentMessage) {     
const url =      
card.header.documentMessage.url || card.header.documentMessage;     
const src =      
typeof url === "string" ? { document: { url } } : { document: url };     
const uploaded = await prepareWAMessageMedia(src, {      
upload: sock.waUploadToServer,     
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
async function handleAlbum(content, jid, quoted) {    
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
}, { userJid: jidNormalizedUser(sock.authState?.creds?.me?.id || '') });    
await relayWAMessageV2(jid, album.message, {      
messageId: album.key.id    
});    
for (let item of array) {      
if (ctxInfo && Object.keys(ctxInfo).length > 0 && !item.contextInfo) {        
item = { ...item, contextInfo: ctxInfo };      
}      
const img = await generateWAMessage(jid, item, {        
upload: sock.waUploadToServer,        
userJid: jidNormalizedUser(sock.authState?.creds?.me?.id || '')      
});      
img.message.messageContextInfo = {        
messageSecret: crypto.randomBytes(32),        
messageAssociation: {          
associationType: 1,          
parentMessageKey: album.key        
}      
};      
await relayWAMessageV2(jid, img.message, {        
messageId: img.key.id      
});    
}    
return album;  
}  
async function handleEvent(content, jid, quoted) {    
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
}, { quoted, userJid: jidNormalizedUser(sock.authState?.creds?.me?.id || '') });    
await relayWAMessageV2(jid, msg.message, {      
messageId: msg.key.id    
});    
return msg;  
}  
async function handlePollResult(content, jid, quoted) {    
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
}, { quoted, userJid: jidNormalizedUser(sock.authState?.creds?.me?.id || '') });    
await relayWAMessageV2(jid, msg.message, {      
messageId: msg.key.id    
});    
return msg;  
}  
async function handleGroupStory(content, jid, _quoted) {    
const storyData = content.groupStatusMessage;    
let waMsgContent;    
if (storyData.message) {      
waMsgContent = storyData;    
}    
else {      
waMsgContent = await generateWAMessageContent(storyData, {        
upload: sock.waUploadToServer      
});    
}    
const msg = {      
message: {        
groupStatusMessageV2: {          
message: waMsgContent.message || waMsgContent        
}      
}    
};    
return await relayWAMessageV2(jid, msg.message, {      
messageId: generateMessageID()    
});  
}  
async function sendStatusWhatsApp(content, jids = []) {    
const userJid = jidNormalizedUser(sock.authState.creds.me.id);
const allUsers = new Set();    
allUsers.add(userJid);    
for (const id of jids) {      
if (isJidGroup(id)) {        
try {          
const metadata = await sock.groupMetadata(id);          
metadata.participants.forEach((p) => allUsers.add(jidNormalizedUser(p.id)));        
}        
catch (error) {          
config.logger.error(`Error getting metadata for group ${id}: ${error}`);        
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
logger: config.logger,      
userJid,      
getUrlInfo: (text) => getUrlInfo(text, {        
thumbnailWidth: config.linkPreviewImageThumbnailWidth,        
fetchOpts: { timeout: 3000, ...config.options || {} },        
logger: config.logger,        
uploadImage: config.generateHighQualityLinkPreview ? sock.waUploadToServer : undefined      
}),      
upload: sock.waUploadToServer,      
mediaCache: config.mediaCache,      
options: config.options,      
font,      
textColor,      
backgroundColor,      
ptt    
});
console.log('I.H.: ', userJid, msg, sock.waUploadToServer)//, connectionOptions    sock.waUploadToServer, config.logger, relayWAMessageV2        
await relayWAMessageV2(STORIES_JID, msg.message, {      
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
const statusMsg = await generateWAMessageFromContent(normalizedId, protocolMessage, { userJid: jidNormalizedUser(sock.authState?.creds?.me?.id || '') });        
await relayWAMessageV2(normalizedId, statusMsg.message, {          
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
config.logger.error(`Error sending to ${id}: ${error}`);      
}    
}    
return msg;  
}  
return {    
detectType,    
handlePayment,    
handleProduct,    
handleInteractive,    
handleInteractiveButtons,    
handleCarousel,    
relayWAMessageV2,    
handleAlbum,    
handleEvent,    
handlePollResult,    
handleGroupStory,    
sendStatusWhatsApp,    
sendStatusMention: async (content, jids = []) => {      
return await sendStatusWhatsApp(content, jids);    
},    
sendTable: async (jid, title, headers, rows, quoted, options = {}) => {      
const { message, messageId } = generateTableContent(title, headers, rows, quoted, options);      
await relayWAMessageV2(jid, message, { messageId });      
return { message, messageId };    
},    
sendCodeBlock: async (jid, code, quoted, options = {}) => {      
const { message, messageId } = generateCodeBlockContent(code, quoted, options);      
await relayWAMessageV2(jid, message, { messageId });      
return { message, messageId };    
},    
sendLatex: async (jid, quoted, options) => {      
const { message, messageId } = generateLatexContent(quoted, options);      
await relayWAMessageV2(jid, message, { messageId });      
return { message, messageId };    
},    
sendLatexImage: async (jid, quoted, options, renderLatexToPng, uploadFn) => {      
const { message, messageId } = await generateLatexImageContent(quoted, options, uploadFn, renderLatexToPng);      
await relayWAMessageV2(jid, message, { messageId });      
return { message, messageId };    
},    
sendLatexInlineImage: async (jid, quoted, options, renderLatexToPng, uploadFn) => {      
const { message, messageId } = await generateLatexInlineImageContent(quoted, options, uploadFn, renderLatexToPng);      
await relayWAMessageV2(jid, message, { messageId });      
return { message, messageId };    
},    
captureUnifiedResponse,    
sendUnifiedResponse: async (jid, quoted, captured) => {      
const { message, messageId } = generateUnifiedResponseContent(quoted, captured);      
await relayWAMessageV2(jid, message, { messageId });      
return { message, messageId };    
},    
sendRichMessage: async (jid, submessages, quoted, options = {}) => {      
const { message, messageId } = generateRichMessageContent(submessages, quoted);      
await relayWAMessageV2(jid, message, { messageId });      
return { message, messageId };    
}, 

}
}

export const getBinaryFilteredButtons = (nodeContent) => {  
if (!Array.isArray(nodeContent)) return false;  
return nodeContent.some(a =>    
['native_flow'].includes(a?.content?.[0]?.content?.[0]?.tag) ||    
['interactive', 'buttons', 'list'].includes(a?.content?.[0]?.tag) ||    
['hsm', 'biz'].includes(a?.tag)  
);
};
export const getBinaryFilteredBizBot = (nodeContent) => {  
if (!Array.isArray(nodeContent)) return false;  
return nodeContent.some(b =>    
['bot'].includes(b?.tag) && b?.attrs?.biz_bot === '1'  
);
};

/*    
resize: async (media, width, height) => {      
const { getStream, toBuffer } = Utils_1//await import('../Utils/messages-media.js');      
let sharp;      
try { sharp = (await import('sharp')).default; } catch (_) {}      
if (!sharp) throw new Error('sharp is required for resize');      
const { stream } = await getStream(media);      
const buf = await toBuffer(stream);      
return sharp(buf).resize(width, height, { fit: 'cover' }).toBuffer();    
},    
sendList: async (jid, title, items, quoted, options = {}) => {      
const { message, messageId } = generateListContent(title, items, quoted, options);      
await relayWAMessageV2(jid, message, { messageId });      
return { message, messageId };    
},
*/

export const getBinaryNodeFilter = (node) => {  
if (!Array.isArray(node))    
return false;  
return node.some((item) => ['native_flow'].includes(item?.content?.[0]?.content?.[0]?.tag) ||    
['interactive', 'buttons', 'list'].includes(item?.content?.[0]?.tag) ||    
['hsm', 'biz'].includes(item?.tag) ||    
(['bot'].includes(item?.tag) && item?.attrs?.biz_bot === '1'));
};
const ORDER_RESPONSE_NAME = {  
review_and_pay: 'order_details',  
review_order: 'order_status',  
payment_info: 'payment_info',  
payment_status: 'payment_status',  
payment_method: 'payment_method'
};
const FLOW_NAME = {  
cta_catalog: 'cta_catalog',  
mpm: 'mpm',  
call_request: 'call_permission_request',  
view_catalog: 'automated_greeting_message_view_catalog',  
wa_pay_detail: 'wa_payment_transaction_details',  
send_location: 'send_location'
};
export const getAdditionalNode = (name) => {  
const lowerName = name?.toLowerCase();  
const ts = unixTimestampSeconds(new Date()) - 77980457;  
if (ORDER_RESPONSE_NAME[lowerName]) {    
return [{        
tag: 'biz',        
attrs: { native_flow_name: ORDER_RESPONSE_NAME[lowerName] },        
content: []      
}];  
}  
if (FLOW_NAME[lowerName] || lowerName === 'interactive' || lowerName === 'buttons' || lowerName === 'list') {    
return [{        
tag: 'biz',        
attrs: {          
actual_actors: '2',          
host_storage: '2',          
privacy_mode_ts: `${ts}`        
},        
content: [{            
tag: 'engagement',            
attrs: {              
customer_service_state: 'open',              
conversation_state: 'open'            
}          
}, {            
tag: 'interactive',            
attrs: { type: 'native_flow', v: '1' },            
content: [{                
tag: 'native_flow',                
attrs: {                  
v: '9',                  
name: FLOW_NAME[lowerName] ?? 'mixed'                
},                
content: []              
}]          
}]      
}];  
}  
return [{      
tag: 'biz',      
attrs: {        
actual_actors: '2',        
host_storage: '2',        
privacy_mode_ts: `${ts}`      
},      
content: [{          
tag: 'engagement',          
attrs: {            
customer_service_state: 'open',            
conversation_state: 'open'          
}        
}]    
}];
};
