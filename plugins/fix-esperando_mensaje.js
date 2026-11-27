/* Codigo hecho por @Fabri115 y mejorado por BrunoSobrino */
// REESCRITO: ya NO borra archivos de sesion. Antes borraba los archivos de
// sesion que coincidian con el chat y eso empeoraba el "esperando mensaje"
// (perdia llaves de sesion y el descifrado fallaba mas). Ahora solo
// diagnostica, guarda la store en disco y, solo si el archivo de la store
// esta corrupto, lo renombra a .bak-<fecha> para no perderlo.
import fs from 'fs';
import path from 'path';

const handler = async (m, {conn, usedPrefix, db, objs, userdb, senderJid}) => {
if (global.userBot !== conn.user.jid) {
return conn.sendWritingText(m.chat, '*[❗] Utiliza este comando directamente en el número principal del Bot*', userdb, m);
}
const { inMstore, storeFile } = objs || {}
let guardados = 0
try {
if (inMstore && storeFile) {
if (typeof inMstore.scheduleWrite === 'function') inMstore.scheduleWrite(storeFile, 0)
else if (typeof inMstore.writeToFile === 'function') inMstore.writeToFile(storeFile)
guardados = Object.values(inMstore.messages || {}).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0)
}
} catch (err) {
console.error('Error guardando la store:', err)
}
let aviso = ''
if (storeFile && fs.existsSync(storeFile)) {
try { JSON.parse(fs.readFileSync(storeFile, 'utf8')) } catch (err) {
const bak = `${storeFile}.${Date.now()}.bak`
try { fs.renameSync(storeFile, bak); aviso = `\n*[❗] La store estaba corrupta y se respaldo como ${path.basename(bak)} (no se borro nada).*` } catch (e) { aviso = `\n*[❗] La store parece corrupta y no se pudo respaldar.*` }
}
}
return conn.sendWritingText(m.chat, `*DIAGNOSTICO ESPERANDO MENSAJE*\n\n*Mensajes guardados en la store: ${guardados}*\n*Archivo: ${storeFile || 'no disponible'}*\n*No se borro ningun archivo de sesion.*${aviso}\n\nSi el bot no responde a un mensaje citado, vuelve a intentarlo: ahora la store guarda hasta 100 mensajes por chat y recarga el citado desde ahi.`, userdb, m);
};
handler.help = ['fixmsgespera'];
handler.tags = ['fix'];
handler.command = /^(fixmsgespera|ds)$/i;
handler.menu = [
{title: '🗑️ | FIX: ESPERANDO(users)', description: 'El usuario que note este problema de "*_Esperando mensaje_*" podra usar el comando #ds en el chat problematico', id: 'ds'}
];
handler.type = "herramientas";
handler.disabled = false;

export default handler;
