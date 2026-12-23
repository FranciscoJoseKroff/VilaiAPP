// Chat global: permisos para escribir, filtro, límites, reportes, moderación y tiempo real (Socket.IO).
const assert = require('assert');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: conectarSocket } = require('socket.io-client');

async function main() {
  const mongod = await MongoMemoryServer.create();
  Object.assign(process.env, {
    MONGODB_URI: mongod.getUri(),
    JWT_SECRET: 'secreto_chat_de_al_menos_32_caracteres_xyz',
    PORT: '4127',
    NODE_ENV: 'development',
    MODERADORES: 'mod@ejemplo.cl',
  });
  delete process.env.BREVO_API_KEY;

  const mongoose = require('mongoose');
  const Usuario = require('./src/models/User');
  const Mensaje = require('./src/models/Mensaje');
  const { iniciarServidor } = require('./src/server.js');
  const servidor = await iniciarServidor();
  const base = 'http://localhost:4127/api';
  const pedir = async (metodo, ruta, token, cuerpo) => {
    const r = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
    });
    return { status: r.status, body: await r.json() };
  };
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  // Crea una cuenta lista para escribir (verificada y con apodo), salvo que se pida otra cosa.
  const cuenta = async (email, { verificada = true, apodo } = {}) => {
    const { body } = await pedir('POST', '/auth/registro', null, { email, password: '123456', ...(apodo !== null ? { apodo: apodo || email.split('@')[0].slice(0, 12) } : {}) });
    if (verificada) await Usuario.updateOne({ email }, { emailVerificado: true });
    return body.token;
  };

  const ana = await cuenta('ana@ejemplo.cl', { apodo: 'Ana Aldeana' });
  const bruno = await cuenta('bruno@ejemplo.cl');
  const carla = await cuenta('carla@ejemplo.cl');
  const diego = await cuenta('diego@ejemplo.cl');
  const mod = await cuenta('mod@ejemplo.cl');
  const sinVerificar = await cuenta('nuevo@ejemplo.cl', { verificada: false });
  const sinApodo = await cuenta('anonimo@ejemplo.cl', { apodo: null });

  // 1. Tiempo real: sin token no conecta; con token recibe los mensajes nuevos.
  const sinToken = conectarSocket('http://localhost:4127', { path: '/api/socket', auth: {}, reconnection: false });
  const rechazo = await new Promise((resolve) => sinToken.on('connect_error', (e) => resolve(e.message)));
  assert.strictEqual(rechazo, 'No autorizado');
  sinToken.close();
  const socketBruno = conectarSocket('http://localhost:4127', { path: '/api/socket', auth: { token: bruno }, reconnection: false });
  await new Promise((resolve, reject) => { socketBruno.on('connect', resolve); socketBruno.on('connect_error', reject); });
  const recibidos = [];
  const retirados = [];
  socketBruno.on('mensaje', (m) => recibidos.push(m));
  socketBruno.on('mensaje-retirado', (m) => retirados.push(m.id));
  console.log('OK: el socket rechaza conexiones sin token y acepta el JWT de la app');

  // 2. Enviar y leer, sin exponer el correo.
  const enviado = await pedir('POST', '/chat', ana, { texto: '  Hola\n aldea   ' });
  assert.strictEqual(enviado.status, 201);
  assert.strictEqual(enviado.body.mensaje.texto, 'Hola aldea');
  assert.strictEqual(enviado.body.mensaje.propio, true);
  await esperar(100);
  assert.strictEqual(recibidos.length, 1);
  assert.deepStrictEqual({ apodo: recibidos[0].apodo, texto: recibidos[0].texto, propio: recibidos[0].propio }, { apodo: 'Ana Aldeana', texto: 'Hola aldea', propio: false });
  const lista = await pedir('GET', '/chat', bruno);
  assert.strictEqual(lista.body.mensajes.length, 1);
  assert(!JSON.stringify(lista.body).includes('@'), 'el chat nunca expone correos');
  assert.strictEqual(lista.body.moderador, false);
  assert.strictEqual(lista.body.puedeEscribir, null);
  console.log('OK: enviar y leer funciona, en tiempo real y sin exponer correos');

  // 3. Quién no puede escribir y qué textos se rechazan.
  assert.strictEqual((await pedir('POST', '/chat', sinVerificar, { texto: 'hola' })).body.motivo, 'verificar');
  assert.strictEqual((await pedir('POST', '/chat', sinApodo, { texto: 'hola' })).body.motivo, 'apodo');
  assert.strictEqual((await pedir('GET', '/chat', sinApodo)).body.puedeEscribir.motivo, 'apodo');
  assert.strictEqual((await pedir('POST', '/chat', bruno, { texto: '   ' })).status, 400);
  assert.strictEqual((await pedir('POST', '/chat', carla, { texto: 'x'.repeat(201) })).status, 400);
  assert.strictEqual((await pedir('POST', '/chat', diego, { texto: 'qué MIERDA de invierno' })).status, 400);
  assert.strictEqual((await pedir('POST', '/chat', mod, { texto: 'ctm se acabó el pan' })).status, 400);
  // Un mensaje cada 3 s por persona (los intentos rechazados también cuentan).
  await esperar(3100);
  assert.strictEqual((await pedir('POST', '/chat', bruno, { texto: 'uno' })).status, 201);
  assert.strictEqual((await pedir('POST', '/chat', bruno, { texto: 'dos' })).status, 429);
  console.log('OK: sin verificar, sin apodo, groserías, vacío, largo o seguido se rechaza');

  // 4. Reportes: no el propio, uno por persona, con 3 se oculta.
  const id = enviado.body.mensaje.id;
  assert.strictEqual((await pedir('POST', `/chat/${id}/reportar`, ana)).status, 400);
  assert.strictEqual((await pedir('POST', `/chat/${id}/reportar`, bruno)).body.yaReportado, false);
  assert.strictEqual((await pedir('POST', `/chat/${id}/reportar`, bruno)).body.yaReportado, true);
  await pedir('POST', `/chat/${id}/reportar`, carla);
  assert.strictEqual((await Mensaje.findById(id)).oculto, false, 'con 2 reportes sigue visible');
  // Sin confirmar el correo no se puede reportar: tres cuentas recién creadas ocultaban cualquier mensaje.
  const sinConfirmar = await pedir('POST', `/chat/${id}/reportar`, sinVerificar);
  assert.deepStrictEqual([sinConfirmar.status, sinConfirmar.body.motivo], [403, 'verificar']);
  assert.strictEqual((await Mensaje.findById(id)).reportadoPor.length, 2);
  await pedir('POST', `/chat/${id}/reportar`, diego);
  await esperar(100);
  assert.strictEqual((await Mensaje.findById(id)).oculto, true);
  assert(retirados.includes(id), 'el socket avisa que se retiró');
  assert(!(await pedir('GET', '/chat', bruno)).body.mensajes.some((m) => m.id === id), 'los jugadores ya no lo ven');
  const vistaMod = await pedir('GET', '/chat', mod);
  assert.strictEqual(vistaMod.body.moderador, true);
  const oculto = vistaMod.body.mensajes.find((m) => m.id === id);
  assert.deepStrictEqual({ oculto: oculto.oculto, reportes: oculto.reportes }, { oculto: true, reportes: 3 });
  console.log('OK: un reporte por persona, nunca el propio, y con 3 el mensaje se oculta');

  // 5. Moderación: solo moderadores; restaurar, silenciar y borrar.
  assert.strictEqual((await pedir('POST', `/chat/${id}/restaurar`, bruno)).status, 403);
  assert.strictEqual((await pedir('DELETE', `/chat/${id}`, bruno)).status, 403);
  assert.strictEqual((await pedir('POST', `/chat/${id}/restaurar`, mod)).status, 200);
  assert((await pedir('GET', '/chat', bruno)).body.mensajes.some((m) => m.id === id), 'restaurado, vuelve a verse');
  assert.strictEqual((await pedir('POST', `/chat/silenciar/${oculto.autorId}`, mod)).status, 200);
  assert.strictEqual((await pedir('POST', '/chat', ana, { texto: 'sigo aquí' })).body.motivo, 'silenciado');
  assert.strictEqual((await pedir('DELETE', `/chat/${id}`, mod)).status, 200);
  await esperar(100);
  assert.strictEqual(await Mensaje.countDocuments({ _id: id }), 0);
  assert.strictEqual(retirados.filter((r) => r === id).length, 2, 'el borrado también se avisa');
  console.log('OK: solo moderadores restauran, silencian y borran');

  // 6. Paginación por id y TTL de 7 días.
  const ultimo = (await pedir('GET', '/chat', bruno)).body.mensajes.at(-1).id;
  await esperar(3100);
  await pedir('POST', '/chat', bruno, { texto: 'nuevo' });
  const despues = await pedir('GET', `/chat?despues=${ultimo}`, bruno);
  assert.deepStrictEqual(despues.body.mensajes.map((m) => m.texto), ['nuevo']);
  const indices = await Mensaje.collection.indexes();
  assert.strictEqual(indices.find((i) => i.key.createdAt === 1).expireAfterSeconds, 7 * 24 * 60 * 60);
  const guardado = await Usuario.findOne({ email: 'ana@ejemplo.cl' }).lean();
  assert.strictEqual(guardado.chatSilenciado, true, 'chatSilenciado se guarda y se lee');
  console.log('OK: ?despues= trae solo lo nuevo y los mensajes vencen a los 7 días (TTL)');

  socketBruno.close();
  await new Promise((resolve) => servidor.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
