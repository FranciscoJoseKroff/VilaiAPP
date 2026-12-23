// Verificación de correo: registro, enlace, vencimiento y reenvío.
// No envía correos reales: intercepta el fetch hacia Brevo y guarda el enlace.
const assert = require('assert');
const { MongoMemoryServer } = require('mongodb-memory-server');

async function main() {
  const mongod = await MongoMemoryServer.create();
  Object.assign(process.env, {
    MONGODB_URI: mongod.getUri(),
    JWT_SECRET: 'secreto_verificacion_de_al_menos_32_caracteres',
    PORT: '4125',
    NODE_ENV: 'development',
    BREVO_API_KEY: 'clave-de-prueba',
    CORREO_REMITENTE: 'vilai@ejemplo.cl',
    URL_PUBLICA_API: 'http://localhost:4125',
  });

  const fetchReal = globalThis.fetch;
  const enviados = [];
  let brevoFalla = false;
  globalThis.fetch = async (url, opciones) => {
    if (String(url).startsWith('https://api.brevo.com')) {
      const cuerpo = JSON.parse(opciones.body);
      assert.strictEqual(opciones.headers['api-key'], 'clave-de-prueba');
      enviados.push({ para: cuerpo.to[0].email, enlace: cuerpo.htmlContent.match(/href="([^"]+)"/)[1] });
      return new Response('{}', { status: brevoFalla ? 500 : 201 });
    }
    return fetchReal(url, opciones);
  };
  const esperarCorreos = async (n) => { for (let i = 0; i < 50 && enviados.length < n; i += 1) await new Promise((r) => setTimeout(r, 20)); };

  const mongoose = require('mongoose');
  const Usuario = require('./src/models/User');
  const { iniciarServidor } = require('./src/server.js');
  const servidor = await iniciarServidor();
  const base = 'http://localhost:4125/api/auth';
  const json = (cuerpo, token) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(cuerpo),
  });
  const perfil = async (token) => (await (await fetch(`${base}/perfil`, { headers: { Authorization: `Bearer ${token}` } })).json()).usuario;

  // 1. El registro responde al tiro y envía el correo con el enlace.
  const registro = await fetch(`${base}/registro`, json({ email: 'Ana@Ejemplo.cl', password: '123456', nombre: 'Ana' }));
  assert.strictEqual(registro.status, 201);
  const { token } = await registro.json();
  await esperarCorreos(1);
  assert.strictEqual(enviados[0].para, 'ana@ejemplo.cl');
  assert.match(enviados[0].enlace, /^http:\/\/localhost:4125\/api\/auth\/verificar\?token=[0-9a-f]{64}$/);
  assert.strictEqual((await perfil(token)).emailVerificado, false);
  // En la base solo queda el hash, nunca el token del enlace.
  const guardado = await Usuario.findOne({ email: 'ana@ejemplo.cl' }).select('+verificacionTokenHash').lean();
  assert.notStrictEqual(guardado.verificacionTokenHash, new URL(enviados[0].enlace).searchParams.get('token'));
  console.log('OK: el registro envía el enlace y guarda solo el hash del token');

  // 2. Reenviar antes de un minuto se rechaza.
  assert.strictEqual((await fetch(`${base}/reenviar-verificacion`, json({}, token))).status, 429);

  // 3. El enlace verifica. Un antivirus de correo suele abrirlo antes (HEAD): la persona igual debe ver el éxito.
  assert.strictEqual((await fetch(enviados[0].enlace, { method: 'HEAD' })).status, 200);
  const verificar = await fetch(enviados[0].enlace);
  assert.strictEqual(verificar.status, 200);
  assert.match(await verificar.text(), /Correo confirmado/);
  assert.strictEqual((await perfil(token)).emailVerificado, true);
  // Ya confirmado, el enlace muestra el éxito aunque haya vencido.
  await Usuario.updateOne({ email: 'ana@ejemplo.cl' }, { $set: { verificacionExpira: new Date(Date.now() - 1000) } });
  assert.match(await (await fetch(enviados[0].enlace)).text(), /Correo confirmado/);
  assert.strictEqual((await fetch(`${base}/verificar?token=nada`)).status, 400);
  assert.strictEqual((await fetch(`${base}/verificar?token=${'a'.repeat(64)}`)).status, 400);
  const yaVerificado = await (await fetch(`${base}/reenviar-verificacion`, json({}, token))).json();
  assert.deepStrictEqual(yaVerificado, { emailVerificado: true, enviado: false });
  console.log('OK: el enlace verifica y se puede volver a abrir; los tokens inventados dan 400');

  // 4. Un enlace vencido no sirve; reenviar genera uno nuevo que sí.
  const otro = await (await fetch(`${base}/registro`, json({ email: 'bruno@ejemplo.cl', password: '123456' }))).json();
  await esperarCorreos(2);
  await Usuario.updateOne({ email: 'bruno@ejemplo.cl' }, { $set: { verificacionExpira: new Date(Date.now() - 1000), ultimoEnvioVerificacion: new Date(Date.now() - 120000) } });
  const vencido = await fetch(enviados[1].enlace);
  assert.strictEqual(vencido.status, 400);
  assert.match(await vencido.text(), /venció/);
  const reenvio = await fetch(`${base}/reenviar-verificacion`, json({}, otro.token));
  assert.deepStrictEqual(await reenvio.json(), { emailVerificado: false, enviado: true });
  assert.notStrictEqual(enviados[2].enlace, enviados[1].enlace);
  assert.strictEqual((await fetch(enviados[1].enlace)).status, 400, 'el enlace vencido sigue vencido tras reenviar');
  assert.strictEqual((await fetch(enviados[2].enlace)).status, 200);
  console.log('OK: el enlace vence a las 24 h y el reenvío entrega uno nuevo');

  // 4b. Tras reenviar, el enlace del primer correo (aún vigente) también verifica, y después los dos muestran el éxito.
  const eva = await (await fetch(`${base}/registro`, json({ email: 'eva@ejemplo.cl', password: '123456' }))).json();
  await esperarCorreos(4);
  await Usuario.updateOne({ email: 'eva@ejemplo.cl' }, { $set: { ultimoEnvioVerificacion: new Date(Date.now() - 120000) } });
  assert.deepStrictEqual(await (await fetch(`${base}/reenviar-verificacion`, json({}, eva.token))).json(), { emailVerificado: false, enviado: true });
  await esperarCorreos(5);
  assert.strictEqual((await fetch(enviados[3].enlace)).status, 200, 'el enlace del primer correo sigue sirviendo');
  assert.strictEqual((await perfil(eva.token)).emailVerificado, true);
  assert.strictEqual((await fetch(enviados[4].enlace)).status, 200);
  assert.strictEqual((await fetch(enviados[3].enlace)).status, 200);
  console.log('OK: tras reenviar, el enlace anterior aún vigente también verifica');

  // 5. Si Brevo falla o no está configurado, el registro igual funciona.
  brevoFalla = true;
  assert.strictEqual((await fetch(`${base}/registro`, json({ email: 'carla@ejemplo.cl', password: '123456' }))).status, 201);
  delete process.env.BREVO_API_KEY;
  assert.strictEqual((await fetch(`${base}/registro`, json({ email: 'diego@ejemplo.cl', password: '123456' }))).status, 201);
  console.log('OK: sin Brevo (caído o sin clave) el registro sigue funcionando');

  await new Promise((resolve) => servidor.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
  globalThis.fetch = fetchReal;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
