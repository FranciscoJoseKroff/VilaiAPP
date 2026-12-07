const express = require('express');
const { rateLimit } = require('express-rate-limit');
const requiereAutenticacion = require('../middleware/auth');
const { obtenerAldea, guardarAldea, aplicarEscenario, marcarAldeaDemo, importarAldea, restaurarAldea, guardarUbicacion, olvidarUbicacion } = require('../controllers/villageController');

const router = express.Router();
const limiteEscenariosPorUsuario = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.usuarioId,
  handler: (_req, res) => res.status(429).json({
    error: 'Ya aplicaste varios escenarios. Espera un minuto e inténtalo nuevamente.',
  }),
});
const limitePorUsuario = rateLimit({
  windowMs: 60 * 1000,
  limit: 240,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.usuarioId,
  handler: (req, res) => res.status(429).json({
    error: 'Demasiadas peticiones a tu aldea. Espera un minuto e inténtalo nuevamente.',
  }),
});

router.use(requiereAutenticacion);
router.use(limitePorUsuario);
router.post('/escenario', limiteEscenariosPorUsuario, aplicarEscenario);
// Sin el límite de escenarios: volver a la aldea real nunca debe quedar bloqueado.
router.post('/restaurar', restaurarAldea);
router.post('/marca-demo', marcarAldeaDemo);
router.post('/importar', importarAldea);
router.get('/', obtenerAldea);
router.put('/', guardarAldea);
// Ubicación de la fundación (GPS): se guarda y se borra aparte del estado del juego.
router.put('/ubicacion', guardarUbicacion);
router.delete('/ubicacion', olvidarUbicacion);

module.exports = router;
