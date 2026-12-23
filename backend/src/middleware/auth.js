const jwt = require('jsonwebtoken');
const Usuario = require('../models/User');

// Un token emitido antes de `sesionesDesde` ya no sirve (véase iniciarSesionGoogle).
const sesionRevocada = (usuario, payload) => Boolean(usuario?.sesionesDesde) && payload.iat * 1000 < usuario.sesionesDesde.getTime();

async function requiereAutenticacion(req, res, next) {
  const encabezado = req.headers.authorization;
  if (!encabezado || !encabezado.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Falta el token de autenticación' });
  }
  const token = encabezado.split(' ')[1];
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
  try {
    const usuario = await Usuario.findById(payload.id).select('sesionesDesde').lean();
    if (sesionRevocada(usuario, payload)) return res.status(401).json({ error: 'Token inválido o expirado' });
  } catch (error) {
    // Un fallo de la base no es una sesión vencida: con 401 la app cerraría la sesión.
    console.error('Error al comprobar la sesión:', error.message);
    return res.status(503).json({ error: 'No se pudo comprobar la sesión. Inténtalo de nuevo.' });
  }
  req.usuarioId = payload.id;
  return next();
}

module.exports = requiereAutenticacion;
module.exports.sesionRevocada = sesionRevocada;
