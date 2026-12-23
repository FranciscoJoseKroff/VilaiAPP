// Chat en tiempo real: Socket.IO solo AVISA de mensajes nuevos o retirados.
// Enviar, reportar y moderar pasan por la API REST, que es donde se valida todo.
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const Usuario = require('../models/User');
const { sesionRevocada } = require('../middleware/auth');

let io = null;

function esModerador(email) {
  const moderadores = (process.env.MODERADORES || '').split(',').map((correo) => correo.trim().toLowerCase()).filter(Boolean);
  return Boolean(email) && moderadores.includes(String(email).toLowerCase());
}

function iniciarTiempoReal(servidorHttp, esOrigenPermitido) {
  io = new Server(servidorHttp, {
    path: '/api/socket',
    cors: { origin: (origen, listo) => listo(null, !origen || esOrigenPermitido(origen)) },
  });
  // Mismo JWT que la API: sin token válido no hay conexión.
  io.use(async (socket, siguiente) => {
    try {
      const payload = jwt.verify(String(socket.handshake.auth?.token || ''), process.env.JWT_SECRET);
      const usuario = await Usuario.findById(payload.id).select('email sesionesDesde').lean();
      if (!usuario || sesionRevocada(usuario, payload)) return siguiente(new Error('No autorizado'));
      socket.data.usuarioId = String(payload.id);
      socket.data.moderador = esModerador(usuario.email);
      return siguiente();
    } catch {
      return siguiente(new Error('No autorizado'));
    }
  });
  return io;
}

// Envía a cada conectado su propia versión del evento (propio, datos de moderación).
// shortcut: recorre todos los sockets en cada evento; con miles de conectados conviene usar salas.
async function emitirPorPersona(evento, armarDatos) {
  if (!io) return;
  for (const socket of await io.fetchSockets()) {
    const datos = armarDatos(socket.data);
    if (datos) socket.emit(evento, datos);
  }
}

function cerrarTiempoReal() {
  io?.close();
  io = null;
}

module.exports = { iniciarTiempoReal, emitirPorPersona, cerrarTiempoReal, esModerador };
