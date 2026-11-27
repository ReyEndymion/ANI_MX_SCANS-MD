/* Codigo hecho por @Fabri115 y mejorado por BrunoSobrino */
// REESCRITO: ya NO borra archivos de sesion ni toca creds.json. Antes
// eliminaba todos los archivos de sesion excepto creds.json y eso empeoraba
// el "esperando mensaje". Ahora solo diagnostica (owner), guarda la store y,
// solo si el archivo de la store esta corrupto, lo renombra a .bak-<fecha>.
// Tambien se corrigio el bug de usar existsSync sin importarlo.
import fs from 'fs';
import path from 'path';

const handler = async (m, {conn, usedPrefix, db, objs, userdb, senderJid}) => {
if (global.userBot !== conn.user.jid) {
return conn.sendWritingText(m.chat, '*[❗] Utiliza este comando directamente en el número principal del Bot.*', userdb, m);
}
const { inMstore, storeFile, authFolder } = objs || {}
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
const sesion = authFolder && fs.existsSync(authFolder) ? fs.readdirSync(authFolder).length : 0
await conn.sendWritingText(m.chat, `*DIAGNOSTICO ESPERANDO MENSAJE (OWNER)*\n\n*Mensajes guardados en la store: ${guardados}*\n*Archivo: ${storeFile || 'no disponible'}*\n*Archivos de sesion presentes: ${sesion} (no se borro ninguno, tampoco creds.json)*${aviso}\n\nSi el bot no responde a un mensaje citado, vuelve a intentarlo: ahora la store guarda hasta 100 mensajes por chat y recarga el citado desde ahi.`, userdb, m);
};
handler.help = ['del_reg_in_session_owner'];
handler.tags = ['owner'];
handler.command = /^(del_reg_in_session_owner|dsowner|clearallsession)$/i;
handler.rowner = true
handler.menu = [
{title: "🗑️ | LIMPIAR SESION", description: "LIMPIA LA SESIÓN SI EL BOT NO MUESTRA SUS MENSAJES", id: `del_reg_in_session_owner`},
];
handler.type = "owners";
handler.disabled = false;

export default handler;
