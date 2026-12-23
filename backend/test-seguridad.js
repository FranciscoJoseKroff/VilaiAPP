const assert = require('assert');
const { MongoMemoryServer } = require('mongodb-memory-server');

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  process.env.JWT_SECRET = 'secreto_seguridad_de_al_menos_32_caracteres';
  process.env.PORT = '4124';
  process.env.NODE_ENV = 'development';
  process.env.CORS_ORIGINS = 'https://app.permitida.test';

  const mongoose = require('mongoose');
  const { iniciarServidor } = require('./src/server.js');
  const servidor = await iniciarServidor();
  const base = 'http://localhost:4124';

  const salud = await fetch(`${base}/api/salud`);
  assert.strictEqual(salud.status, 200);
  assert.deepStrictEqual(await salud.json(), { estado: 'ok', mongo: 'conectado', version: require('./package.json').version });
  console.log('OK: /api/salud informa Mongo conectado');

  const corsPermitido = await fetch(`${base}/api/salud`, {
    headers: { Origin: 'https://app.permitida.test' },
  });
  assert.strictEqual(corsPermitido.headers.get('access-control-allow-origin'), 'https://app.permitida.test');

  const corsNoPermitido = await fetch(`${base}/api/salud`, {
    headers: { Origin: 'https://app.no-permitida.test' },
  });
  assert.strictEqual(corsNoPermitido.status, 403);

  const sinOrigin = await fetch(`${base}/api/salud`);
  assert.strictEqual(sinOrigin.status, 200);
  console.log('OK: CORS permite origen configurado, rechaza otro y permite apps sin Origin');

  const ipAuth = '198.51.100.10';
  const registro = await fetch(`${base}/api/auth/registro`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ipAuth },
    body: JSON.stringify({ email: 'limite@test.com', password: '123456', nombre: 'Limite' }),
  });
  assert.strictEqual(registro.status, 201);
  const registroBody = await registro.json();

  let estadoUltimoFallido;
  for (let intento = 1; intento <= 21; intento += 1) {
    const respuesta = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ipAuth },
      body: JSON.stringify({ email: 'limite@test.com', password: 'incorrecta' }),
    });
    estadoUltimoFallido = respuesta.status;
    if (intento === 20) assert.strictEqual(respuesta.status, 401);
    if (intento === 21) assert.strictEqual(respuesta.status, 429);
  }
  assert.strictEqual(estadoUltimoFallido, 429);
  // Otro compañero en la misma red (misma IP) no queda bloqueado por los errores del primero.
  const otroDeLaMismaRed = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ipAuth },
    body: JSON.stringify({ email: 'otro@test.com', password: 'incorrecta' }),
  });
  assert.strictEqual(otroDeLaMismaRed.status, 401);
  console.log('OK: /api/auth cuenta intentos fallidos y limita con 429 (por cuenta, sin bloquear a toda la red)');

  const loginExitoso = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.11' },
    body: JSON.stringify({ email: 'limite@test.com', password: '123456' }),
  });
  assert.strictEqual(loginExitoso.status, 200);
  console.log('OK: un acceso exitoso no incrementa el contador de fallidos');

  // El guardado escribe el cuerpo con $set: una clave con punto entraría a un campo interno sin pasar por el antitrampas.
  const Aldea = require('./src/models/Village');
  const guardar = (cuerpo) => fetch(`${base}/api/aldea`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${registroBody.token}` },
    body: JSON.stringify(cuerpo),
  });
  const enBase = () => Aldea.findOne({ usuario: registroBody.usuario.id }).select('+sospechosa +poblacionRanking').lean();
  const intacta = await enBase();
  assert(intacta.aldeanos.length > 0);
  for (const trampa of [{ 'ciclo.dia': 900 }, { 'legado.reliquias': 77 }, { 'recursos.madera': 99999 }, { $inc: { __v: 1 } }]) {
    assert.strictEqual((await guardar(trampa)).status, 400, `se aceptó ${JSON.stringify(trampa)}`);
  }
  assert.deepStrictEqual(await enBase(), intacta);
  console.log('OK: un guardado con claves con punto o $ se rechaza y no toca la base');

  // Sin la lista de aldeanos (o con algo que no es una lista) la población se conserva; una lista sí se guarda.
  for (const cuerpo of [{}, { aldeanos: null }, { aldeanos: 'x' }]) {
    assert.strictEqual((await guardar(cuerpo)).status, 200);
    const guardada = await enBase();
    assert.deepStrictEqual(guardada.aldeanos, intacta.aldeanos);
    assert.strictEqual(guardada.poblacionRanking, intacta.aldeanos.length);
  }
  assert.strictEqual((await guardar({ aldeanos: [...intacta.aldeanos, { ...intacta.aldeanos[0], _id: undefined, linajeId: 'otro' }] })).status, 200);
  assert.strictEqual((await enBase()).aldeanos.length, intacta.aldeanos.length + 1);
  console.log('OK: un guardado sin aldeanos conserva la población');

  // Topes de texto y de listas: holgados para una partida real, imposibles de inflar.
  const persona = (indice, extra = {}) => ({ nombre: 'Ana', x: 1, y: 1, linajeId: `p${indice}`, edadAnios: 30, esperanza: 80, ...extra });
  const difunto = (_, indice) => ({ linajeId: `d${indice}`, nombre: 'Ana' });
  const lista = (cantidad, crear) => Array.from({ length: cantidad }, crear);
  for (const [cuerpo, estado] of [
    [{ aldeanos: [persona(0, { nombre: 'x'.repeat(61) })] }, 400],
    [{ aldeanos: [persona(0, { pensamientoActual: 'x'.repeat(301) })] }, 400],
    [{ aldeanos: lista(301, (_, indice) => persona(indice)) }, 400],
    [{ difuntos: lista(301, difunto) }, 400],
    [{ difuntos: [{ linajeId: 'd', nombre: 'x'.repeat(61) }] }, 400],
    [{ aldeanos: [persona(0, { nombre: 'x'.repeat(60), pensamientoActual: 'x'.repeat(300) })], difuntos: lista(200, difunto) }, 200],
    [{ aldeanos: lista(300, (_, indice) => persona(indice)) }, 200],
  ]) assert.strictEqual((await guardar(cuerpo)).status, estado, JSON.stringify(cuerpo).slice(0, 80));
  assert.strictEqual((await enBase()).aldeanos.length, 300);
  console.log('OK: nombres, pensamientos, aldeanos y difuntos tienen tope');

  // breve: la app no usa la aldea de vuelta. Sin el dato, la respuesta es la de siempre.
  const breve = await guardar({ aldeanos: [persona(0)], breve: true });
  assert.deepStrictEqual([breve.status, await breve.json()], [200, { ok: true }]);
  assert.strictEqual((await enBase()).aldeanos.length, 1);
  assert.strictEqual((await (await guardar({ aldeanos: [persona(0)] })).json()).aldea.aldeanos.length, 1);
  console.log('OK: el guardado breve guarda y no devuelve la aldea');

  for (const tipo of ['constructor', '__proto__', 'noExiste']) {
    assert.strictEqual((await fetch(`${base}/api/catalogo/${tipo}/mejora/1`)).status, 404, tipo);
  }
  assert.strictEqual((await fetch(`${base}/api/catalogo/aserradero/mejora/1`)).status, 200);

  const auth = (ruta, ip, cuerpo) => fetch(`${base}/api/auth/${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify(cuerpo),
  });
  const valido = { email: 'valido@test.com', password: '123456' };
  for (const cambio of [
    { email: { $ne: null } }, { password: { length: 9 } }, { email: 'hola4556' }, { email: 'a@b' }, { email: 'a b@c.cl' },
    { nombre: 'x'.repeat(61) }, { nombre: { a: 1 } },
  ]) assert.strictEqual((await auth('registro', '198.51.100.30', { ...valido, ...cambio })).status, 400, JSON.stringify(cambio).slice(0, 60));
  for (const cambio of [{ email: { $ne: null } }, { password: { $ne: null } }]) {
    assert.strictEqual((await auth('login', '198.51.100.30', { ...valido, ...cambio })).status, 400);
  }
  const inicioLargo = Date.now();
  assert.strictEqual((await auth('registro', '198.51.100.30', { ...valido, email: `a@${'.'.repeat(60000)}@` })).status, 400);
  assert(Date.now() - inicioLargo < 1000, 'un correo enorme no debe bloquear el servidor');
  assert.strictEqual((await auth('registro', '198.51.100.30', { ...valido, email: ' Valido@test.com ', nombre: 'x'.repeat(60) })).status, 201);
  assert.strictEqual((await auth('login', '198.51.100.30', valido)).status, 200);
  console.log('OK: el registro y el ingreso validan tipos, correo y largo del nombre');

  // Solo cuentan las altas logradas: los rechazos de arriba no gastan el cupo de la red.
  for (let alta = 2; alta <= 100; alta += 1) {
    assert.strictEqual((await auth('registro', '198.51.100.30', { ...valido, email: `alta${alta}@test.com` })).status, 201, `alta ${alta}`);
  }
  const altaDeMas = await auth('registro', '198.51.100.30', { ...valido, email: 'alta101@test.com' });
  assert.strictEqual(altaDeMas.status, 429);
  assert.match((await altaDeMas.json()).error, /una hora/);
  assert.strictEqual((await auth('registro', '198.51.100.31', { ...valido, email: 'alta101@test.com' })).status, 201);
  assert.strictEqual((await auth('login', '198.51.100.30', valido)).status, 200);
  console.log('OK: cada red puede crear 100 cuentas por hora, sin afectar los ingresos');

  let estadoUltimoAldea;
  for (let intento = 1; intento <= 241; intento += 1) {
    const respuesta = await fetch(`${base}/api/aldea`, {
      headers: { Authorization: `Bearer ${registroBody.token}`, 'X-Forwarded-For': '198.51.100.20' },
    });
    estadoUltimoAldea = respuesta.status;
  }
  assert.strictEqual(estadoUltimoAldea, 429);
  console.log('OK: /api/aldea aplica el límite por usuario');

  servidor.close(async () => {
    await mongoose.disconnect();
    await mongod.stop();
    console.log('\nTODOS LOS TESTS DE SEGURIDAD PASARON ✅');
  });
}

main().catch((error) => {
  console.error('FALLÓ EL TEST DE SEGURIDAD:', error);
  process.exit(1);
});
