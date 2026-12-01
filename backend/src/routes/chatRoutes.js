const express = require('express');
const { rateLimit } = require('express-rate-limit');
const requiereAutenticacion = require('../middleware/auth');
const {
  listarMensajes, enviarMensaje, reportarMensaje, soloModeradores, borrarMensaje, restaurarMensaje, silenciarUsuario,
} = require('../controllers/chatController');

const router = express.Router();
router.use(requiereAutenticacion);

const limitePorUsuario = (windowMs, limit, error) => rateLimit({
  windowMs,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.usuarioId,
  handler: (_req, res) => res.status(429).json({ error }),
});

router.get('/', limitePorUsuario(60 * 1000, 120, 'Demasiadas consultas al chat. Espera un minuto.'), listarMensajes);
// Un mensaje cada 3 segundos por persona.
router.post('/', limitePorUsuario(3000, 1, 'Espera unos segundos antes de enviar otro mensaje.'), enviarMensaje);
router.post('/:id/reportar', limitePorUsuario(60 * 1000, 20, 'Demasiados reportes seguidos. Espera un minuto.'), reportarMensaje);
// Express 4 no captura errores de funciones async: sin esto, un error dejaría la petición colgada.
const seguro = (fn) => (req, res, siguiente) => Promise.resolve(fn(req, res, siguiente)).catch((error) => {
  console.error('Error de moderación del chat:', error.message);
  res.status(500).json({ error: 'No se pudo completar la acción.' });
});

router.delete('/:id', seguro(soloModeradores), seguro(borrarMensaje));
router.post('/:id/restaurar', seguro(soloModeradores), seguro(restaurarMensaje));
router.post('/silenciar/:usuarioId', seguro(soloModeradores), seguro(silenciarUsuario));

module.exports = router;
