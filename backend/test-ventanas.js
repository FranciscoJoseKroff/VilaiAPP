// Una sola ventana manda: los controladores reales con MongoDB en memoria.
const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Aldea = require('./src/models/Village');
const { obtenerAldea, guardarAldea, aplicarEscenario, restaurarAldea, marcarAldeaDemo, importarAldea } = require('./src/controllers/villageController');

function llamar(controlador, usuarioId, { body, ventana } = {}) {
  return new Promise((resolve) => {
    const res = {
      codigo: 200,
      status(codigo) { this.codigo = codigo; return this; },
      json(cuerpo) { resolve({ status: this.codigo, body: JSON.parse(JSON.stringify(cuerpo)) }); },
    };
    controlador({ usuarioId, body, query: ventana === undefined ? {} : { ventana } }, res);
  });
}
const abrir = async (usuario, ventana) => (await llamar(obtenerAldea, usuario, { ventana })).body.aldea;
const guardar = (usuario, aldea, ventana, madera) => llamar(guardarAldea, usuario, {
  body: { ...aldea, recursos: { ...aldea.recursos, madera }, ...(ventana !== undefined && { ventana }) },
});
const enBase = (usuario) => Aldea.findOne({ usuario }).select('+ventanaActiva').lean();
const esOtraVentana = ({ status, body }) => {
  assert.equal(status, 409);
  assert.equal(body.codigo, 'otra-ventana');
};

let servidor;
test.before(async () => {
  servidor = await MongoMemoryServer.create();
  await mongoose.connect(servidor.getUri());
  await Aldea.init();
});
test.after(async () => {
  await mongoose.disconnect();
  await servidor.stop();
});

test('el campo empieza en null, se guarda, se vuelve a leer y no sale en las respuestas', async () => {
  const usuario = new mongoose.Types.ObjectId();
  const aldea = await abrir(usuario);
  assert.equal((await enBase(usuario)).ventanaActiva, null);
  assert.equal('ventanaActiva' in await abrir(usuario, 'A'), false);
  assert.equal((await enBase(usuario)).ventanaActiva, 'A');
  const { body } = await guardar(usuario, aldea, 'A', 41);
  assert.equal('ventanaActiva' in body.aldea, false);
  assert.equal((await enBase(usuario)).ventanaActiva, 'A');
});

test('dos ventanas: manda la última que abrió y la otra no pisa lo guardado', async () => {
  const usuario = new mongoose.Types.ObjectId();
  const a = await abrir(usuario, 'A');
  assert.equal((await guardar(usuario, a, 'A', 41)).status, 200);
  const b = await abrir(usuario, 'B');
  assert.equal(b.recursos.madera, 41);
  assert.equal((await guardar(usuario, b, 'B', 42)).status, 200);
  esOtraVentana(await guardar(usuario, a, 'A', 1));
  // También si la desplazada trae otra marca o declara una ausencia: el aviso de ventana va primero.
  esOtraVentana(await llamar(guardarAldea, usuario, { body: { ...a, marcaDemo: true, ventana: 'A', segundosSinAcreditar: 900 } }));
  // Volver a pedir la aldea sin tomar el mando no se lo quita a nadie.
  await abrir(usuario);
  assert.equal((await enBase(usuario)).ventanaActiva, 'B');
  assert.equal((await enBase(usuario)).recursos.madera, 42);
});

test('«Jugar aquí» recupera el mando con lo último que guardó la otra', async () => {
  const usuario = new mongoose.Types.ObjectId();
  await abrir(usuario, 'A');
  const b = await abrir(usuario, 'B');
  await guardar(usuario, b, 'B', 43);
  const a = await abrir(usuario, 'A');
  assert.equal(a.recursos.madera, 43);
  assert.equal((await guardar(usuario, a, 'A', 44)).status, 200);
  esOtraVentana(await guardar(usuario, b, 'B', 1));
});

test('una app anterior, sin el dato, sigue guardando y no cambia el mando', async () => {
  const usuario = new mongoose.Types.ObjectId();
  const aldea = await abrir(usuario, 'A');
  for (const ventana of [undefined, '', null, 7, { $gt: '' }, 'x'.repeat(65)]) {
    assert.equal((await guardar(usuario, aldea, ventana, 45)).status, 200);
  }
  // Ni aunque devuelva el campo con otro nombre dentro de la aldea.
  assert.equal((await guardar(usuario, { ...aldea, ventanaActiva: 'Z' }, undefined, 45)).status, 200);
  await abrir(usuario, { $gt: '' });
  assert.equal((await enBase(usuario)).ventanaActiva, 'A');
});

test('una aldea sin mando (abierta con el servidor anterior) la toma la primera que guarda', async () => {
  const usuario = new mongoose.Types.ObjectId();
  const aldea = await abrir(usuario);
  await Aldea.collection.updateOne({ usuario }, { $unset: { ventanaActiva: 1 } });
  assert.equal((await guardar(usuario, aldea, 'A', 46)).status, 200);
  esOtraVentana(await guardar(usuario, aldea, 'B', 1));
});

test('un guardado a mitad de camino no entra si otra ventana abre entre su lectura y su escritura', async () => {
  const usuario = new mongoose.Types.ObjectId();
  const a = await abrir(usuario, 'A');
  const original = Aldea.findOneAndUpdate;
  Aldea.findOneAndUpdate = function interponer(...args) {
    Aldea.findOneAndUpdate = original;
    return Aldea.updateOne({ usuario }, { $set: { ventanaActiva: 'B' } }).then(() => original.apply(Aldea, args));
  };
  assert.equal((await guardar(usuario, a, 'A', 1)).status, 409);
  const guardada = await enBase(usuario);
  assert.equal(guardada.ventanaActiva, 'B');
  assert.equal(guardada.recursos.madera, a.recursos.madera);
});

test('escenario, demo, importar y restaurar: conservan el mando y se rechazan desde otra ventana', async () => {
  const usuario = new mongoose.Types.ObjectId();
  const real = await abrir(usuario, 'A');
  await guardar(usuario, real, 'A', 47);
  const escenario = (ventana) => llamar(aplicarEscenario, usuario, { body: { escenario: 'aldea-viva', ventana } });
  esOtraVentana(await escenario('B'));
  assert.equal((await enBase(usuario)).marcaDemo, false);

  const cargado = await escenario('A');
  assert.equal(cargado.status, 200);
  assert.equal('ventanaActiva' in cargado.body.aldea, false);
  assert.equal((await enBase(usuario)).ventanaActiva, 'A');
  assert.equal((await guardar(usuario, cargado.body.aldea, 'A', 100)).status, 200);

  for (const accion of [restaurarAldea, marcarAldeaDemo]) esOtraVentana(await llamar(accion, usuario, { body: { ventana: 'B' } }));
  esOtraVentana(await llamar(importarAldea, usuario, { body: { aldea: cargado.body.aldea, ventana: 'B' } }));
  assert.equal((await llamar(marcarAldeaDemo, usuario, { body: { ventana: 'A' } })).status, 200);

  // La otra ventana abre en pleno escenario y vuelve a la aldea real: ella queda con el mando.
  await abrir(usuario, 'B');
  const vuelta = await llamar(restaurarAldea, usuario, { body: { ventana: 'B' } });
  assert.equal(vuelta.status, 200);
  assert.equal('ventanaActiva' in vuelta.body.aldea, false);
  const guardada = await enBase(usuario);
  assert.equal(guardada.ventanaActiva, 'B');
  assert.equal(guardada.recursos.madera, 47);
  esOtraVentana(await guardar(usuario, cargado.body.aldea, 'A', 1));

  // Importar, y restaurar desde una app anterior (sin el dato), tampoco sueltan el mando.
  assert.equal((await llamar(importarAldea, usuario, { body: { aldea: vuelta.body.aldea, ventana: 'B' } })).status, 200);
  assert.equal((await enBase(usuario)).ventanaActiva, 'B');
  await escenario('B');
  assert.equal((await llamar(restaurarAldea, usuario, { body: {} })).status, 200);
  assert.equal((await enBase(usuario)).ventanaActiva, 'B');
});
