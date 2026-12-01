// Inicio con Google: crea cuenta, no duplica, vincula por correo y rechaza tokens malos.
// No llama a Google: reemplaza la verificación del ID token por una tabla de tokens falsos.
const assert = require('assert');
const { MongoMemoryServer } = require('mongodb-memory-server');

async function main() {
  const mongod = await MongoMemoryServer.create();
  Object.assign(process.env, {
    MONGODB_URI: mongod.getUri(),
    JWT_SECRET: 'secreto_google_de_al_menos_32_caracteres_x',
    PORT: '4126',
    NODE_ENV: 'development',
    GOOGLE_CLIENT_ID: 'web-client-id.apps.googleusercontent.com',
  });
  delete process.env.BREVO_API_KEY;

  const TOKENS = {
    'token-ana': { sub: 'g-ana', email: 'Ana@Gmail.com', email_verified: true, given_name: 'Ana' },
    'token-ana-otra': { sub: 'g-ana-otra', email: 'ana@gmail.com', email_verified: true },
    'token-bruno': { sub: 'g-bruno', email: 'bruno@ejemplo.cl', email_verified: true, name: 'Bruno' },
    'token-sin-verificar': { sub: 'g-x', email: 'x@gmail.com', email_verified: false },
  };
  const google = require('./src/utils/google');
  google.verificarTokenGoogle = async (idToken) => {
    if (!TOKENS[idToken]) throw new Error('Firma inválida, vencido o de otra audiencia');
    return TOKENS[idToken];
  };

  const mongoose = require('mongoose');
  const Usuario = require('./src/models/User');
  const Aldea = require('./src/models/Village');
  const { iniciarServidor } = require('./src/server.js');
  const servidor = await iniciarServidor();
  const post = async (ruta, cuerpo) => {
    const r = await fetch(`http://localhost:4126/api/auth${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    return { status: r.status, body: await r.json() };
  };

  // 1. Primera vez: crea la cuenta (verificada, sin contraseña) y su aldea.
  const primera = await post('/google', { idToken: 'token-ana' });
  assert.strictEqual(primera.status, 201);
  assert(primera.body.token);
  assert.deepStrictEqual({ ...primera.body.usuario, id: undefined }, { id: undefined, email: 'ana@gmail.com', nombre: 'Ana', apodo: null, rankingVisible: false, emailVerificado: true });
  const ana = await Usuario.findOne({ email: 'ana@gmail.com' }).lean();
  assert.strictEqual(ana.googleId, 'g-ana');
  assert.strictEqual(ana.passwordHash, undefined);
  assert.strictEqual(await Aldea.countDocuments({ usuario: ana._id }), 1);
  console.log('OK: Google crea la cuenta verificada, sin contraseña y con su aldea');

  // 2. Segunda vez: entra a la misma cuenta, sin duplicar usuario ni aldea.
  const segunda = await post('/google', { idToken: 'token-ana' });
  assert.strictEqual(segunda.status, 200);
  assert.strictEqual(await Usuario.countDocuments({ email: 'ana@gmail.com' }), 1);
  assert.strictEqual(await Aldea.countDocuments({ usuario: ana._id }), 1);
  // Otra cuenta de Google con el mismo correo no se apropia de la cuenta.
  assert.strictEqual((await post('/google', { idToken: 'token-ana-otra' })).status, 409);
  console.log('OK: volver a entrar no duplica, y otra cuenta de Google no toma el mismo correo');

  // 3. Un correo registrado con contraseña se vincula y queda verificado; la contraseña sigue sirviendo.
  assert.strictEqual((await post('/registro', { email: 'bruno@ejemplo.cl', password: '123456' })).status, 201);
  const vinculo = await post('/google', { idToken: 'token-bruno' });
  assert.strictEqual(vinculo.status, 200);
  assert.strictEqual(vinculo.body.usuario.emailVerificado, true);
  assert.strictEqual(await Usuario.countDocuments({ email: 'bruno@ejemplo.cl' }), 1);
  assert.strictEqual((await post('/login', { email: 'bruno@ejemplo.cl', password: '123456' })).status, 200);
  console.log('OK: un correo ya registrado se vincula a Google sin perder la contraseña');

  // 4. Login con contraseña en una cuenta solo de Google: mensaje claro, no un 500.
  const sinClave = await post('/login', { email: 'ana@gmail.com', password: 'cualquiera' });
  assert.strictEqual(sinClave.status, 400);
  assert.match(sinClave.body.error, /Continuar con Google/);

  // 5. Tokens rechazados.
  assert.strictEqual((await post('/google', { idToken: 'token-falso' })).status, 401);
  assert.strictEqual((await post('/google', { idToken: 'token-sin-verificar' })).status, 401);
  assert.strictEqual((await post('/google', {})).status, 400);
  delete process.env.GOOGLE_CLIENT_ID;
  assert.strictEqual((await post('/google', { idToken: 'token-ana' })).status, 503);
  console.log('OK: tokens inválidos, sin correo verificado o sin configuración se rechazan');

  await new Promise((resolve) => servidor.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
