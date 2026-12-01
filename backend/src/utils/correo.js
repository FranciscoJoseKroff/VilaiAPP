// Correo de verificación: token de un solo uso, 24 h de validez, enviado por la API HTTP de Brevo.
// Render gratis bloquea los puertos SMTP, por eso se usa HTTP (fetch de Node), sin librerías.
const crypto = require('crypto');

const VALIDEZ_MS = 24 * 60 * 60 * 1000;
const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Devuelve el token (va solo en el enlace del correo) y lo que se guarda en la base (su hash).
function crearTokenVerificacion() {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    verificacionTokenHash: hashToken(token),
    verificacionExpira: new Date(Date.now() + VALIDEZ_MS),
  };
}

const esc = (texto) => String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function htmlCorreo(nombre, enlace) {
  return `<div style="font-family:Arial,sans-serif;background:#0d1f1a;color:#f2ede0;padding:32px">
  <div style="max-width:480px;margin:0 auto;background:#12281f;border:2px solid #e7b85c;padding:24px">
    <h1 style="color:#e7b85c;font-size:22px;margin:0 0 12px">¡Bienvenido a Vilai${nombre ? `, ${esc(nombre)}` : ''}!</h1>
    <p style="font-size:16px;line-height:24px">Tu aldea ya está fundada. Confirma tu correo para proteger tu cuenta:</p>
    <p style="text-align:center;margin:24px 0"><a href="${esc(enlace)}" style="background:#e7b85c;color:#0d1f1a;padding:12px 20px;text-decoration:none;font-weight:bold">Confirmar mi correo</a></p>
    <p style="font-size:14px;color:#9fb8ae">El enlace vence en 24 horas. Si no creaste esta cuenta, ignora este mensaje.</p>
  </div>
</div>`;
}

// Nunca lanza: el registro no debe fallar porque el correo falle. Devuelve si se envió.
async function enviarCorreoVerificacion({ email, nombre, token }) {
  const BREVO_API_KEY = process.env.BREVO_API_KEY;
  const CORREO_REMITENTE = process.env.CORREO_REMITENTE;
  const URL_PUBLICA_API = process.env.URL_PUBLICA_API;
  if (!BREVO_API_KEY || !CORREO_REMITENTE || !URL_PUBLICA_API) {
    console.warn('Correo de verificación omitido: faltan BREVO_API_KEY, CORREO_REMITENTE o URL_PUBLICA_API.');
    return false;
  }
  const enlace = `${URL_PUBLICA_API.replace(/\/$/, '')}/api/auth/verificar?token=${token}`;
  try {
    const respuesta = await fetch(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Vilai', email: CORREO_REMITENTE },
        to: [{ email, ...(nombre ? { name: nombre } : {}) }],
        subject: 'Confirma tu correo en Vilai',
        htmlContent: htmlCorreo(nombre, enlace),
      }),
    });
    if (!respuesta.ok) {
      // Solo el estado: el cuerpo podría incluir datos del destinatario.
      console.error(`Brevo rechazó el correo de verificación (HTTP ${respuesta.status}).`);
      return false;
    }
    return true;
  } catch (error) {
    console.error('No se pudo contactar a Brevo:', error.message);
    return false;
  }
}

function paginaResultado(ok, mensaje) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vilai</title></head>
<body style="margin:0;font-family:Arial,sans-serif;background:#0d1f1a;color:#f2ede0;display:flex;min-height:100vh;align-items:center;justify-content:center">
<main style="max-width:420px;margin:24px;background:#12281f;border:2px solid ${ok ? '#e7b85c' : '#f28b82'};padding:24px;text-align:center">
<h1 style="color:${ok ? '#e7b85c' : '#f28b82'};font-size:22px">${ok ? '¡Correo confirmado!' : 'No se pudo confirmar'}</h1>
<p style="font-size:16px;line-height:24px">${esc(mensaje)}</p></main></body></html>`;
}

module.exports = { crearTokenVerificacion, hashToken, enviarCorreoVerificacion, paginaResultado, VALIDEZ_MS };
