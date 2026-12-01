// Verifica el ID token que Google entrega a la app: firma, vencimiento y que sea para Vilai.
// Se exporta como objeto para que las pruebas puedan reemplazar la verificación sin llamar a Google.
const { OAuth2Client } = require('google-auth-library');

const cliente = new OAuth2Client();

module.exports = {
  // Devuelve el payload (sub, email, email_verified, name…) o lanza si el token no es válido.
  async verificarTokenGoogle(idToken) {
    const ticket = await cliente.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
    return ticket.getPayload();
  },
};
