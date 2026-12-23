// Chat global. Todo se valida aquí; el socket (utils/tiempoReal.js) solo avisa a los conectados.
const mongoose = require('mongoose');
const Mensaje = require('../models/Mensaje');
const Usuario = require('../models/User');
const { contienePalabraProhibida } = require('../utils/apodos');
const { emitirPorPersona, esModerador } = require('../utils/tiempoReal');

const MAX_CARACTERES = 100;
const MENSAJES_POR_PAGINA = 50;
const REPORTES_PARA_OCULTAR = 3;

// Lo que ve cada persona de un mensaje: nunca el correo. Los moderadores ven además el estado y el autor.
function aPublico(mensaje, { usuarioId, moderador }) {
  return {
    id: String(mensaje._id),
    apodo: mensaje.apodo,
    texto: mensaje.texto,
    fecha: mensaje.createdAt,
    propio: String(mensaje.usuario) === String(usuarioId),
    ...(moderador ? { oculto: mensaje.oculto, reportes: mensaje.reportadoPor.length, autorId: String(mensaje.usuario) } : {}),
  };
}

// Avisa en tiempo real: los moderadores ven también los ocultos; el resto, que se retiró.
function avisarCambio(mensaje) {
  return emitirPorPersona('mensaje', (persona) => (
    mensaje.oculto && !persona.moderador ? null : aPublico(mensaje, persona)
  )).then(() => (mensaje.oculto ? emitirPorPersona('mensaje-retirado', (persona) => (persona.moderador ? null : { id: String(mensaje._id) })) : null));
}

async function personaActual(req) {
  const usuario = await Usuario.findById(req.usuarioId).select('email apodo emailVerificado chatSilenciado').lean();
  return usuario && { ...usuario, usuarioId: req.usuarioId, moderador: esModerador(usuario.email) };
}

function limpiarTexto(texto) {
  // Quita caracteres de control y junta los espacios; se muestra como texto plano en la app.
  return String(texto ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

// GET /api/chat?despues=<id>
async function listarMensajes(req, res) {
  try {
    const persona = await personaActual(req);
    if (!persona) return res.status(404).json({ error: 'No se encontró el usuario.' });
    const filtro = persona.moderador ? {} : { oculto: false };
    if (mongoose.isValidObjectId(req.query.despues)) filtro._id = { $gt: new mongoose.Types.ObjectId(String(req.query.despues)) };
    const mensajes = await Mensaje.find(filtro).sort({ _id: -1 }).limit(MENSAJES_POR_PAGINA).lean();
    return res.json({
      mensajes: mensajes.reverse().map((mensaje) => aPublico(mensaje, persona)),
      moderador: persona.moderador,
      puedeEscribir: puedeEscribir(persona),
    });
  } catch (error) {
    console.error('Error al listar el chat:', error.message);
    return res.status(500).json({ error: 'No se pudo cargar el chat.' });
  }
}

const SIN_VERIFICAR = { motivo: 'verificar', error: 'Confirma tu correo para escribir en el chat.' };

// Devuelve null si puede escribir, o el motivo por el que no.
function puedeEscribir(persona) {
  if (persona.chatSilenciado) return { motivo: 'silenciado', error: 'Un moderador te silenció en el chat.' };
  if (!persona.emailVerificado) return SIN_VERIFICAR;
  if (!persona.apodo) return { motivo: 'apodo', error: 'Elige un apodo en Ajustes para escribir en el chat.' };
  return null;
}

// POST /api/chat
async function enviarMensaje(req, res) {
  try {
    const persona = await personaActual(req);
    if (!persona) return res.status(404).json({ error: 'No se encontró el usuario.' });
    const impedimento = puedeEscribir(persona);
    if (impedimento) return res.status(403).json(impedimento);
    const texto = limpiarTexto(req.body?.texto);
    if (!texto) return res.status(400).json({ error: 'Escribe un mensaje.' });
    if ([...texto].length > MAX_CARACTERES) return res.status(400).json({ error: `El mensaje puede tener hasta ${MAX_CARACTERES} caracteres.` });
    if (contienePalabraProhibida(texto)) return res.status(400).json({ error: 'Tu mensaje tiene palabras no permitidas.' });
    const mensaje = await Mensaje.create({ usuario: persona.usuarioId, apodo: persona.apodo, texto });
    await avisarCambio(mensaje);
    return res.status(201).json({ mensaje: aPublico(mensaje, persona) });
  } catch (error) {
    console.error('Error al enviar al chat:', error.message);
    return res.status(500).json({ error: 'No se pudo enviar el mensaje.' });
  }
}

// POST /api/chat/:id/reportar — cada persona una vez; con 3 reportes distintos se oculta solo.
async function reportarMensaje(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'No existe ese mensaje.' });
    const persona = await personaActual(req);
    if (!persona) return res.status(404).json({ error: 'No se encontró el usuario.' });
    // Sin esto, tres cuentas recién creadas ocultan cualquier mensaje.
    if (!persona.emailVerificado) return res.status(403).json(SIN_VERIFICAR);
    const yo = new mongoose.Types.ObjectId(String(req.usuarioId));
    const mensaje = await Mensaje.findById(req.params.id);
    if (!mensaje) return res.status(404).json({ error: 'No existe ese mensaje.' });
    if (mensaje.usuario.equals(yo)) return res.status(400).json({ error: 'No puedes reportar tu propio mensaje.' });
    if (mensaje.reportadoPor.some((id) => id.equals(yo))) return res.json({ reportado: true, yaReportado: true });
    // $addToSet evita duplicados aunque lleguen dos reportes a la vez.
    const actualizado = await Mensaje.findByIdAndUpdate(mensaje._id, { $addToSet: { reportadoPor: yo } }, { new: true });
    if (!actualizado.oculto && actualizado.reportadoPor.length >= REPORTES_PARA_OCULTAR) {
      actualizado.oculto = true;
      await actualizado.save();
      await avisarCambio(actualizado);
    }
    return res.json({ reportado: true, yaReportado: false });
  } catch (error) {
    console.error('Error al reportar:', error.message);
    return res.status(500).json({ error: 'No se pudo reportar el mensaje.' });
  }
}

// --- Solo moderadores (correos en la variable MODERADORES) ---

async function soloModeradores(req, res, siguiente) {
  const persona = await personaActual(req).catch(() => null);
  if (!persona?.moderador) return res.status(403).json({ error: 'Solo los moderadores pueden hacer esto.' });
  req.persona = persona;
  return siguiente();
}

// DELETE /api/chat/:id
async function borrarMensaje(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'No existe ese mensaje.' });
  const borrado = await Mensaje.findByIdAndDelete(req.params.id);
  if (!borrado) return res.status(404).json({ error: 'No existe ese mensaje.' });
  await emitirPorPersona('mensaje-retirado', () => ({ id: String(borrado._id) }));
  return res.json({ borrado: true });
}

// POST /api/chat/:id/restaurar — vuelve a mostrar un mensaje oculto por reportes.
async function restaurarMensaje(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'No existe ese mensaje.' });
  const mensaje = await Mensaje.findByIdAndUpdate(req.params.id, { oculto: false, reportadoPor: [] }, { new: true });
  if (!mensaje) return res.status(404).json({ error: 'No existe ese mensaje.' });
  await avisarCambio(mensaje);
  return res.json({ restaurado: true });
}

// POST /api/chat/silenciar/:usuarioId
async function silenciarUsuario(req, res) {
  if (!mongoose.isValidObjectId(req.params.usuarioId)) return res.status(404).json({ error: 'No existe esa cuenta.' });
  if (String(req.params.usuarioId) === String(req.usuarioId)) return res.status(400).json({ error: 'No puedes silenciarte a ti mismo.' });
  const usuario = await Usuario.findByIdAndUpdate(req.params.usuarioId, { chatSilenciado: true }, { new: true });
  if (!usuario) return res.status(404).json({ error: 'No existe esa cuenta.' });
  return res.json({ silenciado: true });
}

module.exports = { listarMensajes, enviarMensaje, reportarMensaje, soloModeradores, borrarMensaje, restaurarMensaje, silenciarUsuario, MAX_CARACTERES };
