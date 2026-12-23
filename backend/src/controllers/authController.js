const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Usuario = require('../models/User');
const Aldea = require('../models/Village');
const { crearAldeaPorDefecto } = require('../utils/villageDefaults');
const { validarApodo } = require('../utils/apodos');
const { crearTokenVerificacion, hashToken, enviarCorreoVerificacion, paginaResultado } = require('../utils/correo');

const google = require('../utils/google');

const ESPERA_REENVIO_MS = 60 * 1000;

const datosPublicos = (usuario) => ({
  id: usuario._id,
  email: usuario.email,
  nombre: usuario.nombre,
  apodo: usuario.apodo || null,
  rankingVisible: Boolean(usuario.rankingVisible),
  emailVerificado: Boolean(usuario.emailVerificado),
});

const MAX_NOMBRE = 60;
const MAX_CORREO = 254;

// Correo y contraseña como textos (un objeto llegaría hasta la consulta), o null si falta alguno.
function leerCredenciales({ email, password } = {}) {
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) return null;
  return { email: email.trim().toLowerCase(), password };
}

function generarToken(usuarioId) {
  return jwt.sign({ id: usuarioId }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

async function registrar(req, res) {
  try {
    const { nombre, apodo } = req.body;
    const credenciales = leerCredenciales(req.body);
    if (!credenciales) {
      return res.status(400).json({ error: 'Email y contraseña son obligatorios' });
    }
    const { email, password } = credenciales;
    // El largo va primero: con un texto enorme la expresión bloquearía el servidor varios segundos.
    if (email.length > MAX_CORREO || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Escribe un correo válido, como nombre@ejemplo.cl' });
    }
    if (nombre != null && (typeof nombre !== 'string' || nombre.trim().length > MAX_NOMBRE)) {
      return res.status(400).json({ error: `El nombre puede tener hasta ${MAX_NOMBRE} caracteres` });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    let apodoLimpio;
    if (apodo != null && apodo !== '') {
      const resultadoApodo = validarApodo(apodo);
      if (!resultadoApodo.valido) return res.status(400).json({ error: resultadoApodo.error });
      apodoLimpio = resultadoApodo.apodo;
    }

    const existente = await Usuario.findOne({ email });
    if (existente) {
      return res.status(409).json({ error: 'Ya existe una cuenta con ese email' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { token: tokenCorreo, ...verificacion } = crearTokenVerificacion();
    const usuario = await Usuario.create({
      email, passwordHash, nombre, ...(apodoLimpio ? { apodo: apodoLimpio } : {}),
      ...verificacion, ultimoEnvioVerificacion: new Date(),
    });
    // Sin await: el jugador entra de inmediato aunque Brevo tarde o falle (la función nunca lanza).
    enviarCorreoVerificacion({ email: usuario.email, nombre: usuario.nombre, token: tokenCorreo });

    // Cada cuenta nueva arranca con su propia aldea (Francisco talando el primer árbol)
    await Aldea.create(crearAldeaPorDefecto(usuario._id));

    const token = generarToken(usuario._id);
    res.status(201).json({
      token,
      usuario: {
        id: usuario._id,
        email: usuario.email,
        nombre: usuario.nombre,
        apodo: usuario.apodo || null,
        rankingVisible: Boolean(usuario.rankingVisible),
        emailVerificado: false,
      },
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.apodo) {
      return res.status(409).json({ error: 'Ese apodo ya está en uso.' });
    }
    res.status(500).json({ error: 'Error al registrar el usuario', detalle: error.message });
  }
}

async function iniciarSesion(req, res) {
  try {
    const credenciales = leerCredenciales(req.body);
    if (!credenciales) {
      return res.status(400).json({ error: 'Email y contraseña son obligatorios' });
    }
    const { email, password } = credenciales;

    const usuario = await Usuario.findOne({ email });
    if (!usuario) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    if (!usuario.passwordHash) {
      return res.status(400).json({ error: 'Esta cuenta usa Google: toca «Continuar con Google».' });
    }
    const coincide = await bcrypt.compare(password, usuario.passwordHash);
    if (!coincide) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const token = generarToken(usuario._id);
    res.json({
      token,
      usuario: {
        id: usuario._id,
        email: usuario.email,
        nombre: usuario.nombre,
        apodo: usuario.apodo || null,
        rankingVisible: Boolean(usuario.rankingVisible),
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al iniciar sesión', detalle: error.message });
  }
}

async function obtenerPerfil(req, res) {
  try {
    const usuario = await Usuario.findById(req.usuarioId).select('apodo rankingVisible emailVerificado').lean();
    if (!usuario) return res.status(404).json({ error: 'No se encontró el usuario.' });
    return res.json({
      usuario: {
        apodo: usuario.apodo || null,
        rankingVisible: Boolean(usuario.rankingVisible),
        emailVerificado: Boolean(usuario.emailVerificado),
      },
    });
  } catch (error) {
    console.error('Error al obtener el perfil:', error.message);
    return res.status(500).json({ error: 'No se pudo cargar el perfil.' });
  }
}

function inicioDiaUTC(fecha) {
  return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
}

async function actualizarPerfil(req, res) {
  const cuerpo = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {};
  const incluyeApodo = Object.hasOwn(cuerpo, 'apodo');
  const incluyeVisibilidad = Object.hasOwn(cuerpo, 'rankingVisible');
  if (!incluyeApodo && !incluyeVisibilidad) {
    return res.status(400).json({ error: 'Indica un apodo o la visibilidad del ranking.' });
  }
  if (incluyeVisibilidad && typeof cuerpo.rankingVisible !== 'boolean') {
    return res.status(400).json({ error: 'Aparecer en el ranking debe ser verdadero o falso.' });
  }

  const validacion = incluyeApodo ? validarApodo(cuerpo.apodo) : null;
  if (validacion && !validacion.valido) {
    return res.status(400).json({ error: validacion.error });
  }

  try {
    const ahora = new Date();
    const usuarioExistente = await Usuario.findById(req.usuarioId);
    if (!usuarioExistente) return res.status(404).json({ error: 'No se encontró el usuario.' });
    const apodoFinal = incluyeApodo ? validacion.apodo : usuarioExistente.apodo;
    if (incluyeVisibilidad && cuerpo.rankingVisible && !apodoFinal) {
      return res.status(400).json({ error: 'Elige un apodo antes de aparecer en el ranking.' });
    }

    const cambioApodo = incluyeApodo && usuarioExistente.apodo !== validacion.apodo;
    if (cambioApodo && usuarioExistente.ultimoCambioApodo
      && inicioDiaUTC(usuarioExistente.ultimoCambioApodo).getTime() === inicioDiaUTC(ahora).getTime()) {
      return res.status(429).json({ error: 'Solo puedes cambiar tu apodo una vez por día.' });
    }

    const cambios = {};
    if (cambioApodo) {
      cambios.apodo = validacion.apodo;
      cambios.ultimoCambioApodo = ahora;
    }
    if (incluyeVisibilidad) cambios.rankingVisible = cuerpo.rankingVisible;

    let usuario;
    if (cambioApodo) {
      const inicioHoy = inicioDiaUTC(ahora);
      usuario = await Usuario.findOneAndUpdate(
        {
          _id: req.usuarioId,
          $or: [
            { ultimoCambioApodo: { $exists: false } },
            { ultimoCambioApodo: null },
            { ultimoCambioApodo: { $lt: inicioHoy } },
          ],
        },
        { $set: cambios },
        { new: true, runValidators: true }
      );
      if (!usuario) {
        const usuarioActual = await Usuario.findById(req.usuarioId);
        if (usuarioActual?.apodo === validacion.apodo) {
          usuario = usuarioActual;
        } else if (usuarioActual) {
          return res.status(429).json({ error: 'Solo puedes cambiar tu apodo una vez por día.' });
        } else {
          return res.status(404).json({ error: 'No se encontró el usuario.' });
        }
      }
    } else {
      usuario = await Usuario.findOneAndUpdate(
        { _id: req.usuarioId },
        { $set: cambios },
        { new: true, runValidators: true }
      );
    }

    if (!usuario) return res.status(404).json({ error: 'No se encontró el usuario.' });
    return res.json({
      usuario: {
        apodo: usuario.apodo || null,
        rankingVisible: Boolean(usuario.rankingVisible),
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'Ese apodo ya está en uso.' });
    }
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ error: 'El perfil contiene datos inválidos.' });
    }
    console.error('Error al actualizar el perfil:', error.message);
    return res.status(500).json({ error: 'No se pudo actualizar el perfil.' });
  }
}

// GET /api/auth/verificar?token=… — se abre desde el enlace del correo, por eso responde HTML.
async function verificarCorreo(req, res) {
  const token = String(req.query.token || '');
  if (!/^[0-9a-f]{64}$/.test(token)) {
    return res.status(400).type('html').send(paginaResultado(false, 'El enlace no es válido.'));
  }
  try {
    const hash = hashToken(token);
    const usuario = await Usuario.findOne({ $or: [{ verificacionTokenHash: hash }, { 'verificacionTokensAnteriores.hash': hash }] })
      .select('+verificacionTokenHash +verificacionExpira +verificacionTokensAnteriores');
    if (!usuario) {
      return res.status(400).type('html').send(paginaResultado(false, 'El enlace no es válido. Pide uno nuevo desde Ajustes.'));
    }
    // Un antivirus de correo puede abrir el enlace antes que la persona: si ya está confirmado, ve el éxito.
    if (usuario.emailVerificado) return res.type('html').send(paginaResultado(true, 'Ya puedes volver a tu aldea.'));
    const expira = usuario.verificacionTokenHash === hash
      ? usuario.verificacionExpira
      : usuario.verificacionTokensAnteriores.find((anterior) => anterior.hash === hash)?.expira;
    if (!expira || expira < new Date()) {
      return res.status(400).type('html').send(paginaResultado(false, 'El enlace venció. Pide uno nuevo desde Ajustes en la app.'));
    }
    usuario.emailVerificado = true;
    await usuario.save();
    return res.type('html').send(paginaResultado(true, 'Ya puedes volver a tu aldea.'));
  } catch (error) {
    console.error('Error al verificar el correo:', error.message);
    return res.status(500).type('html').send(paginaResultado(false, 'Ocurrió un error. Inténtalo más tarde.'));
  }
}

// POST /api/auth/reenviar-verificacion — genera un enlace nuevo; los anteriores siguen sirviendo hasta vencer.
async function reenviarVerificacion(req, res) {
  try {
    const usuario = await Usuario.findById(req.usuarioId)
      .select('+ultimoEnvioVerificacion +verificacionTokenHash +verificacionExpira +verificacionTokensAnteriores');
    if (!usuario) return res.status(404).json({ error: 'No se encontró el usuario.' });
    if (usuario.emailVerificado) return res.json({ emailVerificado: true, enviado: false });
    if (usuario.ultimoEnvioVerificacion && Date.now() - usuario.ultimoEnvioVerificacion.getTime() < ESPERA_REENVIO_MS) {
      return res.status(429).json({ error: 'Ya te enviamos un correo hace poco. Espera un minuto.' });
    }
    const { token, ...verificacion } = crearTokenVerificacion();
    // El enlace anterior sigue sirviendo hasta su propio vencimiento (máximo 3 anteriores).
    const ahora = new Date();
    const anteriores = [
      { hash: usuario.verificacionTokenHash, expira: usuario.verificacionExpira },
      ...(usuario.verificacionTokensAnteriores || []),
    ].filter((anterior) => anterior.hash && anterior.expira > ahora).slice(0, 3);
    Object.assign(usuario, verificacion, { verificacionTokensAnteriores: anteriores, ultimoEnvioVerificacion: ahora });
    await usuario.save();
    const enviado = await enviarCorreoVerificacion({ email: usuario.email, nombre: usuario.nombre, token });
    if (!enviado) return res.status(503).json({ error: 'No se pudo enviar el correo. Inténtalo más tarde.' });
    return res.json({ emailVerificado: false, enviado: true });
  } catch (error) {
    console.error('Error al reenviar la verificación:', error.message);
    return res.status(500).json({ error: 'No se pudo reenviar el correo.' });
  }
}

// POST /api/auth/google — recibe el ID token de Google, lo verifica y entrega el JWT de Vilai.
// Si el correo ya tiene cuenta, la vincula; si no, crea la cuenta (ya verificada) y su aldea.
async function iniciarSesionGoogle(req, res) {
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(503).json({ error: 'El inicio con Google no está configurado.' });
  }
  const { idToken } = req.body || {};
  if (typeof idToken !== 'string' || !idToken) {
    return res.status(400).json({ error: 'Falta el token de Google.' });
  }
  let datos;
  try {
    datos = await google.verificarTokenGoogle(idToken);
  } catch {
    return res.status(401).json({ error: 'No se pudo verificar tu cuenta de Google.' });
  }
  if (!datos?.sub || !datos.email || datos.email_verified !== true) {
    return res.status(401).json({ error: 'Tu cuenta de Google no tiene un correo verificado.' });
  }
  try {
    const email = datos.email.toLowerCase();
    let usuario = await Usuario.findOne({ googleId: datos.sub }) || await Usuario.findOne({ email });
    let creada = false;
    if (!usuario) {
      usuario = await Usuario.create({ email, googleId: datos.sub, nombre: datos.given_name || datos.name, emailVerificado: true });
      await Aldea.create(crearAldeaPorDefecto(usuario._id));
      creada = true;
    } else if (usuario.googleId && usuario.googleId !== datos.sub) {
      return res.status(409).json({ error: 'Ese correo ya está vinculado a otra cuenta de Google.' });
    } else if (!usuario.googleId || !usuario.emailVerificado) {
      // Google ya comprobó el correo: vale como verificación.
      // Si nadie había confirmado el correo, la contraseña pudo ponerla otra persona: deja de servir.
      // Tampoco sirven las sesiones que esa persona tenga abiertas (el JWT cuenta en segundos enteros).
      if (!usuario.emailVerificado) {
        usuario.passwordHash = undefined;
        usuario.sesionesDesde = new Date(Math.floor(Date.now() / 1000) * 1000);
      }
      Object.assign(usuario, { googleId: datos.sub, emailVerificado: true });
      await usuario.save();
    }
    return res.status(creada ? 201 : 200).json({ token: generarToken(usuario._id), usuario: datosPublicos(usuario) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'La cuenta se está creando. Inténtalo de nuevo.' });
    console.error('Error al iniciar sesión con Google:', error.message);
    return res.status(500).json({ error: 'No se pudo iniciar sesión con Google.' });
  }
}

module.exports = { registrar, iniciarSesion, obtenerPerfil, actualizarPerfil, verificarCorreo, reenviarVerificacion, iniciarSesionGoogle };
