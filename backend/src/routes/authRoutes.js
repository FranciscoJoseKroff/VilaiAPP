const express = require('express');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { registrar, iniciarSesion, obtenerPerfil, actualizarPerfil, verificarCorreo, reenviarVerificacion, iniciarSesionGoogle } = require('../controllers/authController');
const requiereAutenticacion = require('../middleware/auth');

const router = express.Router();
// Intentos fallidos (contraseña incorrecta, correo ya registrado, enlace inválido…). Antes había un solo
// límite de 20 por IP: en la universidad los compañeros comparten IP pública, y los errores de unos pocos
// bloqueaban el acceso de todo el curso. Ahora hay dos límites:
// - por cuenta y red (correo + IP): quien se equivoca con su contraseña solo se bloquea a sí mismo;
// - por IP, más alto: sigue frenando a quien pruebe muchos correos desde la misma red.
const respuestaLimite = (req, res) => res.status(429).json({
  error: 'Demasiados intentos de acceso fallidos. Espera quince minutos e inténtalo nuevamente.',
});
const opcionesFallidos = {
  windowMs: 15 * 60 * 1000,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: respuestaLimite,
};
const limiteFallidosPorIp = rateLimit({ ...opcionesFallidos, limit: 100 });
const limiteFallidosPorCuenta = rateLimit({
  ...opcionesFallidos,
  limit: 20,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.email || '').trim().toLowerCase()}`,
});

router.use(limiteFallidosPorIp, limiteFallidosPorCuenta);
// Cuentas nuevas por red. Holgado porque una sala comparte IP; solo cuentan las creadas.
const limiteAltasPorIp = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 100,
  skipFailedRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({
    error: 'Se crearon muchas cuentas desde esta red. Espera una hora e inténtalo nuevamente.',
  }),
});
router.post('/registro', limiteAltasPorIp, registrar);
router.post('/login', iniciarSesion);
router.post('/google', iniciarSesionGoogle);
router.get('/perfil', requiereAutenticacion, obtenerPerfil);
// Los enlaces fallidos cuentan para los límites de fallidos: frena a quien intente adivinar tokens.
router.get('/verificar', verificarCorreo);
router.post('/reenviar-verificacion', requiereAutenticacion, reenviarVerificacion);
const limitePerfilPorUsuario = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.usuarioId,
  handler: (_req, res) => res.status(429).json({
    error: 'Demasiadas actualizaciones de perfil. Espera un minuto e inténtalo nuevamente.',
  }),
});
router.patch('/perfil', requiereAutenticacion, limitePerfilPorUsuario, actualizarPerfil);

module.exports = router;
