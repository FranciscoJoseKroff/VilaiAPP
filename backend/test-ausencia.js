// Progreso offline de punta a punta con los controladores reales y MongoDB en memoria.
const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Aldea = require('./src/models/Village');
const { obtenerAldea, guardarAldea } = require('./src/controllers/villageController');
const { crearAldeaPorDefecto } = require('./src/utils/villageDefaults');

const HORA = 3600;
const tiempoDeJuego = (aldea) => aldea.ciclo.dia * 180 + aldea.ciclo.segundos;
// Los segundos reales que tarda la prueba también se acreditan.
const casi = (valor, esperado) => assert.ok(Math.abs(valor - esperado) <= 5, `${valor} debía ser cercano a ${esperado}`);

function llamar(controlador, usuarioId, body) {
  return new Promise((resolve) => {
    const res = {
      codigo: 200,
      status(codigo) { this.codigo = codigo; return this; },
      json(cuerpo) { resolve({ status: this.codigo, body: JSON.parse(JSON.stringify(cuerpo)) }); },
    };
    controlador({ usuarioId, body }, res);
  });
}

async function crear(segundosAusente, cambios = {}) {
  const usuario = new mongoose.Types.ObjectId();
  const ultimoGuardado = new Date(Date.now() - segundosAusente * 1000);
  await Aldea.create({
    ...crearAldeaPorDefecto(usuario),
    ultimoGuardado,
    anclaAntiTrampas: { cicloDia: 1, inicio: ultimoGuardado },
    ...cambios,
  });
  return { usuario, aldea: JSON.parse(JSON.stringify(await Aldea.findOne({ usuario }))) };
}

const avanzar = (aldea, segundos) => {
  const total = aldea.ciclo.segundos + segundos;
  return { ...aldea, ciclo: { segundos: total % 180, dia: aldea.ciclo.dia + Math.floor(total / 180) } };
};

let servidor;
test.before(async () => {
  servidor = await MongoMemoryServer.create();
  await mongoose.connect(servidor.getUri());
});
test.after(async () => {
  await mongoose.disconnect();
  await servidor.stop();
});

test('la investigación que termina con la app cerrada queda guardada', async () => {
  const { usuario } = await crear(120, { investigacionEnCurso: { id: 'metalurgia', nivelObjetivo: 1, progresoSegundos: 10 } });
  const { body } = await llamar(obtenerAldea, usuario);
  assert.equal(body.aldea.tecnologias.metalurgia, 1);
  const releida = await Aldea.findOne({ usuario }).lean();
  assert.equal(releida.tecnologias.metalurgia, 1);
  assert.equal(releida.investigaciones.metalurgia, true);
  assert.equal(releida.investigacionEnCurso.id, null);
});

test('un guardado normal no deja ausencia por acreditar', async () => {
  const { usuario, aldea } = await crear(HORA);
  assert.equal((await llamar(guardarAldea, usuario, aldea)).status, 200);
  casi((await llamar(obtenerAldea, usuario)).body.resumenOffline.segundosAplicados, 0);
});

test('un guardado que declara su ausencia no la borra, y se acredita una sola vez', async () => {
  const { usuario, aldea } = await crear(HORA);
  const cuerpo = { ...aldea, segundosSinAcreditar: HORA };
  // Repetir el guardado (reintento de red) no suma de nuevo.
  assert.equal((await llamar(guardarAldea, usuario, cuerpo)).status, 200);
  assert.equal((await llamar(guardarAldea, usuario, cuerpo)).status, 200);
  const primera = (await llamar(obtenerAldea, usuario)).body;
  casi(primera.resumenOffline.segundosAplicados, HORA);
  casi(tiempoDeJuego(primera.aldea) - tiempoDeJuego(aldea), HORA);
  casi((await llamar(obtenerAldea, usuario)).body.resumenOffline.segundosAplicados, 0);
});

test('lo que la aldea avanzó en segundo plano se descuenta, aunque la app declare de más', async () => {
  const { usuario, aldea } = await crear(HORA);
  const jugada = avanzar(aldea, 1000);
  await llamar(guardarAldea, usuario, { ...jugada, segundosSinAcreditar: 1e9 });
  const { body } = await llamar(obtenerAldea, usuario);
  casi(body.resumenOffline.segundosAplicados, HORA - 1000);
  casi(tiempoDeJuego(body.aldea) - tiempoDeJuego(aldea), HORA);
});

test('si la respuesta con la ausencia se perdió, el guardado atrasado no la borra', async () => {
  const { usuario, aldea } = await crear(HORA);
  const acreditada = (await llamar(obtenerAldea, usuario)).body.aldea;
  const { status } = await llamar(guardarAldea, usuario, { ...avanzar(aldea, 20), segundosSinAcreditar: HORA });
  assert.equal(status, 409);
  const { body } = await llamar(obtenerAldea, usuario);
  assert.ok(tiempoDeJuego(body.aldea) >= tiempoDeJuego(acreditada));
});

test('una ausencia con un valor inválido se ignora', async () => {
  for (const segundosSinAcreditar of [-50, 'mucho', null, {}]) {
    const { usuario, aldea } = await crear(HORA);
    assert.equal((await llamar(guardarAldea, usuario, { ...aldea, segundosSinAcreditar })).status, 200);
    casi((await llamar(obtenerAldea, usuario)).body.resumenOffline.segundosAplicados, 0);
  }
});
