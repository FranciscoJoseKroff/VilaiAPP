// Pregón, metas reclamadas, familia que se sigue y aldeas mezcladas entre teléfonos, con los controladores reales y MongoDB en memoria.
const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Aldea = require('./src/models/Village');
const RespaldoAldea = require('./src/models/RespaldoAldea');
const { obtenerAldea, guardarAldea, importarAldea, aplicarEscenario, restaurarAldea, marcarAldeaDemo } = require('./src/controllers/villageController');
const { obtenerCatalogo } = require('./src/controllers/catalogController');
const { ESCENARIOS } = require('./src/utils/escenarios');
const { evaluarLogros } = require('./src/utils/logros');
const { crearAldeaPorDefecto, TIPOS_EDIFICIO, LOGROS } = require('./src/utils/villageDefaults');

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
const enBase = (usuario) => Aldea.findOne({ usuario }).lean();
const abrir = async (usuario) => (await llamar(obtenerAldea, usuario)).body;
async function crear(cambios = {}) {
  const usuario = new mongoose.Types.ObjectId();
  await Aldea.create({ ...crearAldeaPorDefecto(usuario), ...cambios });
  return usuario;
}

let servidor;
test.before(async () => {
  servidor = await MongoMemoryServer.create();
  await mongoose.connect(servidor.getUri());
  await Promise.all([Aldea.init(), RespaldoAldea.init()]);
});
test.after(async () => {
  await mongoose.disconnect();
  await servidor.stop();
});

test('el pregón y las metas se guardan, se leen y se reemplazan', async () => {
  const usuario = await crear();
  const { aldea } = await abrir(usuario);
  assert.equal(aldea.pregon, null);
  assert.deepEqual(aldea.metasReclamadas, []);
  await llamar(guardarAldea, usuario, { ...aldea, pregon: 'minero', metasReclamadas: ['a', 'b'] });
  let leida = (await abrir(usuario)).aldea;
  assert.equal(leida.pregon, 'minero');
  assert.deepEqual(leida.metasReclamadas, ['a', 'b']);
  // Reemplaza, no une: así un premio rechazado no queda como cobrado. null calla el pregón.
  await llamar(guardarAldea, usuario, { ...leida, pregon: null, metasReclamadas: ['b'] });
  leida = (await abrir(usuario)).aldea;
  assert.equal(leida.pregon, null);
  assert.deepEqual(leida.metasReclamadas, ['b']);
});

test('una partida antigua se abre sin metasReclamadas y sigue distinguiéndose de «ninguna»', async () => {
  const usuario = await crear();
  await Aldea.collection.updateOne({ usuario }, { $unset: { pregon: 1, metasReclamadas: 1 } });
  const { aldea } = await abrir(usuario);
  assert.equal(aldea.pregon, null);
  assert.equal('metasReclamadas' in aldea, false);
  assert.equal((await llamar(guardarAldea, usuario, aldea)).status, 200);
  assert.equal('metasReclamadas' in await enBase(usuario), false);
});

test('una app antigua no envía los campos y no los borra', async () => {
  const usuario = await crear({ pregon: 'lenador', metasReclamadas: ['a'] });
  const { pregon, metasReclamadas, marcaDemo, ...vieja } = (await abrir(usuario)).aldea;
  assert.equal((await llamar(guardarAldea, usuario, vieja)).status, 200);
  const guardada = await enBase(usuario);
  assert.equal(guardada.pregon, 'lenador');
  assert.deepEqual(guardada.metasReclamadas, ['a']);
});

test('los valores inválidos se limpian sin rechazar, al guardar y al importar', async () => {
  const usuario = await crear({ metasReclamadas: ['a'] });
  const { aldea } = await abrir(usuario);
  const muchas = ['a', 'a', 7, null, '', {}, 'x'.repeat(61), ...Array.from({ length: 80 }, (_, i) => `m${i}`)];
  for (const pregon of ['guardia', 'x', 5, {}, ['lenador']]) {
    assert.equal((await llamar(guardarAldea, usuario, { ...aldea, pregon, metasReclamadas: muchas })).status, 200);
    const guardada = await enBase(usuario);
    assert.equal(guardada.pregon, null, JSON.stringify(pregon));
    assert.equal(guardada.metasReclamadas.length, 50);
    assert.deepEqual(guardada.metasReclamadas.slice(0, 2), ['a', 'm0']);
  }
  // Algo que no es una lista no cuenta como «ninguna»: se conserva lo guardado.
  for (const metasReclamadas of [null, 'a', {}]) {
    assert.equal((await llamar(guardarAldea, usuario, { ...aldea, metasReclamadas })).status, 200);
    assert.equal((await enBase(usuario)).metasReclamadas.length, 50);
  }
  assert.equal((await llamar(importarAldea, usuario, { aldea: { ...aldea, pregon: 'guardia', metasReclamadas: ['a', 'a', 3] } })).status, 200);
  assert.equal((await enBase(usuario)).pregon, null);
  assert.deepEqual((await enBase(usuario)).metasReclamadas, ['a']);
  await llamar(importarAldea, usuario, { aldea: { ...aldea, pregon: 'agricultor' } });
  assert.equal((await enBase(usuario)).pregon, 'agricultor');
  // Red de seguridad del esquema, por si un camino nuevo olvida limpiar.
  const invalida = (cambios) => new Aldea({ ...crearAldeaPorDefecto(usuario), ...cambios }).validate();
  await assert.rejects(invalida({ pregon: 'guardia' }), /pregon/);
  await assert.rejects(invalida({ metasReclamadas: muchas.filter((id) => typeof id === 'string') }), /demasiadas metas/);
});

test('la familia que se sigue se guarda, se lee y se limpia sin impedir el guardado', async () => {
  const usuario = await crear();
  const { aldea } = await abrir(usuario);
  assert.equal(aldea.favorito, null);
  // La llegada con la app abierta conserva su id, que es el que se sigue.
  const llegada = { ...aldea.aldeanos[0], _id: undefined, nombre: 'Ana', linajeId: 'llegada-1-1' };
  assert.equal((await llamar(guardarAldea, usuario, { ...aldea, aldeanos: [...aldea.aldeanos, llegada], favorito: 'llegada-1-1' })).status, 200);
  const leida = (await abrir(usuario)).aldea;
  assert.equal(leida.favorito, 'llegada-1-1');
  assert.equal(leida.aldeanos[1].linajeId, 'llegada-1-1');
  // Una app antigua no lo envía y no lo borra.
  const { favorito, ...vieja } = leida;
  assert.equal((await llamar(guardarAldea, usuario, vieja)).status, 200);
  assert.equal((await enBase(usuario)).favorito, 'llegada-1-1');
  assert.equal((await llamar(guardarAldea, usuario, { ...leida, favorito: 'x'.repeat(80) })).status, 200);
  assert.equal((await enBase(usuario)).favorito.length, 80);
  for (const invalido of [7, '', 'x'.repeat(81), {}, ['a'], null]) {
    await Aldea.updateOne({ usuario }, { favorito: 'a' });
    assert.equal((await llamar(guardarAldea, usuario, { ...leida, favorito: invalido })).status, 200);
    assert.equal((await enBase(usuario)).favorito, null, JSON.stringify(invalido));
  }
  await llamar(importarAldea, usuario, { aldea: { ...leida, favorito: 9 } });
  assert.equal((await enBase(usuario)).favorito, null);
  await llamar(importarAldea, usuario, { aldea: leida });
  assert.equal((await enBase(usuario)).favorito, 'llegada-1-1', 'viaja con la partida');
  await assert.rejects(new Aldea({ ...crearAldeaPorDefecto(usuario), favorito: 'x'.repeat(81) }).validate(), /favorito/);
});

test('una ausencia de 8 h no cambia a quién se sigue', async () => {
  const usuario = await crear({ favorito: 'a', ultimoGuardado: new Date(Date.now() - 8 * 3600 * 1000) });
  assert.equal((await abrir(usuario)).aldea.favorito, 'a');
  assert.equal((await enBase(usuario)).favorito, 'a');
});

test('dos teléfonos: el escenario y la aldea real no se pisan (409 en ambos sentidos)', async () => {
  const usuario = await crear({ ciclo: { segundos: 0, dia: 40 }, anclaAntiTrampas: { cicloDia: 40, inicio: new Date() } });
  let real = (await abrir(usuario)).aldea;
  const escenario = (await llamar(aplicarEscenario, usuario, { escenario: 'recorrido' })).body.aldea;
  assert.equal((await llamar(guardarAldea, usuario, real)).status, 409);
  assert.equal((await enBase(usuario)).ciclo.dia, 25);
  assert.equal((await llamar(guardarAldea, usuario, escenario)).status, 200);
  const copiaPrevia = real;
  real = (await llamar(restaurarAldea, usuario)).body.aldea;
  assert.equal((await llamar(guardarAldea, usuario, escenario)).status, 409);
  // Quien tenía la real abierta desde antes del escenario también vuelve a pedirla.
  assert.equal((await llamar(guardarAldea, usuario, copiaPrevia)).status, 409);
  assert.equal((await enBase(usuario)).ciclo.dia, 40);
  assert.equal((await llamar(guardarAldea, usuario, real)).status, 200);
  // Al marcar la aldea, la app debe esperar la respuesta antes de guardar con marcaDemo: true.
  assert.equal((await llamar(guardarAldea, usuario, { ...real, marcaDemo: true })).status, 409);
  await llamar(marcarAldeaDemo, usuario);
  assert.equal((await llamar(guardarAldea, usuario, { ...real, marcaDemo: true })).status, 200);
});

test('si otro teléfono vuelve a la aldea real justo entre la lectura y la escritura, tampoco se pisa', async (t) => {
  const usuario = await crear();
  const escenario = (await llamar(aplicarEscenario, usuario, { escenario: 'recorrido' })).body.aldea;
  const original = Aldea.findOneAndUpdate;
  t.mock.method(Aldea, 'findOneAndUpdate', async function conDemora(...args) {
    await llamar(restaurarAldea, usuario);
    return original.apply(this, args);
  });
  assert.equal((await llamar(guardarAldea, usuario, escenario)).status, 409);
  assert.equal((await enBase(usuario)).ciclo.dia, 1);
  assert.equal(await Aldea.countDocuments({ usuario }), 1);
});

test('una aldea real que ya tenía la marca demo tampoco se pisa desde un escenario abierto en otro teléfono', async () => {
  const usuario = await crear({ marcaDemo: true, ciclo: { dia: 3, segundos: 5 } });
  const escenario = (await llamar(aplicarEscenario, usuario, { escenario: 'aldea-viva' })).body.aldea;
  const real = (await llamar(restaurarAldea, usuario)).body.aldea;
  assert.equal((await llamar(guardarAldea, usuario, escenario)).status, 409);
  assert.equal((await enBase(usuario)).ciclo.dia, 3);
  assert.equal((await llamar(guardarAldea, usuario, real)).status, 200);
});

test('volver a la aldea real no restaura un respaldo viejo si ya se está en ella', async () => {
  const usuario = await crear({ ciclo: { dia: 12, segundos: 5 } });
  await RespaldoAldea.create({ usuario, aldea: { ...crearAldeaPorDefecto(usuario), ciclo: { dia: 2, segundos: 0 } } });
  assert.equal((await llamar(restaurarAldea, usuario)).status, 404);
  assert.equal((await enBase(usuario)).ciclo.dia, 12);
});

test('abrir la app mientras otro teléfono vuelve a la aldea real no la pisa', async (t) => {
  const usuario = await crear({ ciclo: { dia: 10, segundos: 5 } });
  await llamar(aplicarEscenario, usuario, { escenario: 'aldea-viva' });
  const guardar = Aldea.prototype.save;
  let cruces = 0;
  t.mock.method(Aldea.prototype, 'save', async function cruzado(...args) {
    if (cruces === 0) {
      cruces += 1;
      await llamar(restaurarAldea, usuario);
    }
    return guardar.apply(this, args);
  });
  const { status, body } = await llamar(obtenerAldea, usuario);
  assert.equal(cruces, 1);
  assert.equal(status, 200);
  assert.equal(body.aldea.ciclo.dia, 10);
  assert.equal((await enBase(usuario)).ciclo.dia, 10);
  assert.equal(body.tieneRespaldo, false);
});

test('tras 3 escenarios seguidos la aldea real vuelve igual, con sus metas, su pregón y su familia', async () => {
  const usuario = await crear({ pregon: 'agricultor', favorito: 'a', metasReclamadas: ['cadena-pan'], recursos: { madera: 77 } });
  await abrir(usuario);
  const comparable = async () => {
    const { ultimoGuardado, anclaAntiTrampas, createdAt, updatedAt, __v, ...resto } = await enBase(usuario);
    return JSON.parse(JSON.stringify(resto));
  };
  const antes = await comparable();
  for (const escenario of ['recorrido', 'aldea-viva', 'recorrido']) {
    const { status, body } = await llamar(aplicarEscenario, usuario, { escenario });
    assert.equal(status, 200);
    // Cada visitante empieza limpio, aunque el anterior haya cobrado metas y elegido un pregón.
    assert.deepEqual(body.aldea.metasReclamadas, []);
    assert.equal(body.aldea.pregon, null);
    assert.equal(body.aldea.favorito, null);
    assert.equal((await llamar(guardarAldea, usuario, { ...body.aldea, pregon: 'minero', favorito: 'otra', metasReclamadas: ['x'] })).status, 200);
  }
  assert.equal((await abrir(usuario)).tieneRespaldo, true);
  assert.equal((await llamar(restaurarAldea, usuario)).status, 200);
  assert.deepEqual(await comparable(), antes);
  assert.equal(await RespaldoAldea.countDocuments({ usuario }), 0);
});

test('un respaldo viejo de un escenario que falló no se restaura sobre el progreso nuevo', async (t) => {
  const usuario = await crear();
  const { aldea } = await abrir(usuario);
  const falla = t.mock.method(Aldea, 'findOneAndReplace', async () => { throw new Error('sin conexión'); });
  assert.equal((await llamar(aplicarEscenario, usuario, { escenario: 'recorrido' })).status, 500);
  falla.mock.restore();
  assert.equal((await abrir(usuario)).tieneRespaldo, false, 'sigue en su aldea: no se le ofrece «volver»');
  await llamar(guardarAldea, usuario, { ...aldea, recursos: { ...aldea.recursos, madera: 123 } });
  assert.equal((await llamar(aplicarEscenario, usuario, { escenario: 'recorrido' })).status, 200);
  assert.equal((await llamar(restaurarAldea, usuario)).body.aldea.recursos.madera, 123);
});

test('una ausencia sigue el pregón, lo conserva tras 8 h y guarda su factor en cada decisión', async () => {
  // Ids fijos: la IA y el azar de la simulación dependen de ellos.
  const id = (n) => new mongoose.Types.ObjectId(String(n).padStart(24, '0'));
  const _id = id(99);
  const ausente = async (pregon, segundos) => {
    const usuario = new mongoose.Types.ObjectId();
    const escenario = ESCENARIOS['aldea-viva'](usuario);
    const aldeanos = escenario.aldeanos.map((aldeano, indice) => ({ ...aldeano, _id: id(indice) }));
    await Aldea.create({ ...escenario, aldeanos, _id, marcaDemo: true, pregon, ultimoGuardado: new Date(Date.now() - segundos * 1000) });
    const { body, status } = await llamar(obtenerAldea, usuario);
    assert.equal(status, 200, JSON.stringify(body));
    const guardada = await enBase(usuario);
    await Aldea.deleteOne({ _id });
    const factores = guardada.aldeanos.flatMap((a) => a.decision?.opciones || []).map((o) => o.factores.pregon);
    return { segundos: body.resumenOffline.segundosAplicados, guardada, factores };
  };
  const larga = await ausente('lenador', 8 * 3600);
  assert.equal(larga.segundos, 8 * 3600);
  assert.equal(larga.guardada.pregon, 'lenador', 'sigue vigente al volver');
  // El efecto se mira en 1 min: en 8 h los almacenes se llenan y el factor vale 0.
  const con = await ausente('lenador', 60);
  const sin = await ausente(null, 60);
  assert.ok(con.factores.some((valor) => valor > 0));
  assert.ok(sin.factores.every((valor) => valor === 0));
  const lenadores = ({ guardada }) => guardada.aldeanos.filter((aldeano) => aldeano.trabajo === 'lenador').length;
  assert.ok(lenadores(con) > lenadores(sin), `${lenadores(con)} contra ${lenadores(sin)}`);
});

test('catálogo: «Manos constructoras» se puede cumplir y el Centro 3 se abre y se guarda', async () => {
  const constructor = { edificios: Object.keys(TIPOS_EDIFICIO).map((tipoId) => ({ tipoId, nivel: 1 })), estadisticas: { contadores: {} } };
  assert.ok(evaluarLogros(constructor, LOGROS).includes('constructor'));
  let catalogo;
  obtenerCatalogo({}, { json: (datos) => { catalogo = datos; } });
  assert.equal(catalogo.tiposEdificio.centroInvestigacion.nivelUtil, 2);
  assert.equal(catalogo.tiposEdificio.centroInvestigacion.maxNivel, undefined);
  // Quien ya pasó los topes nuevos conserva sus niveles.
  const usuario = await crear({
    edificios: [{ tipoId: 'centroInvestigacion', x: 0, y: 0, nivel: 3, completo: true }],
    tecnologias: { herramientas: 12, logistica: 0, defensa: 10, metalurgia: 1, planosAntiguos: 0 },
  });
  const { aldea } = await abrir(usuario);
  assert.equal(aldea.edificios[0].nivel, 3);
  assert.equal(aldea.tecnologias.herramientas, 12);
  assert.equal((await llamar(guardarAldea, usuario, aldea)).status, 200);
});
