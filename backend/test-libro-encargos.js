const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const Aldea = require('./src/models/Village');
const { obtenerCatalogo } = require('./src/controllers/catalogController');
const { guardarAldea, importarAldea } = require('./src/controllers/villageController');
const { crearAldeaPorDefecto, LIBRO, ENCARGOS, TIPOS_EDIFICIO, unirLibro, limpiarEncargos } = require('./src/utils/villageDefaults');

async function main() {
  assert.equal(LIBRO.length, 22);
  assert.equal(new Set(LIBRO.map((pagina) => pagina.id)).size, 22);
  assert.equal(ENCARGOS.length, 8);
  for (const encargo of ENCARGOS) {
    assert.ok(TIPOS_EDIFICIO[encargo.requiere], encargo.id);
    // Pedir y dar el mismo recurso rompería el cálculo de lo que cabe.
    assert.ok(Object.keys(encargo.pide).every((recurso) => !(recurso in encargo.da)), encargo.id);
  }
  obtenerCatalogo({}, { json: (catalogo) => {
    assert.equal(catalogo.libro, LIBRO);
    assert.equal(catalogo.encargos, ENCARGOS);
  } });

  // Limpieza: nada desconocido, repetido o con forma rara provoca un rechazo.
  assert.deepEqual(unirLibro(
    [{ id: 'edad-calma', anio: 2 }],
    [{ id: 'edad-calma', anio: 9 }, { id: 'pagina-futura', anio: 3 }, null, { id: 'obra-pan', anio: 'x' }, { id: 'obra-pan', anio: 5 }],
  ), [{ id: 'edad-calma', anio: 2 }, { id: 'obra-pan', anio: 1 }]);
  assert.deepEqual(unirLibro([{ id: 'edad-calma', anio: 2 }], []), [{ id: 'edad-calma', anio: 2 }]);
  assert.deepEqual(unirLibro(undefined, 'texto'), []);
  assert.deepEqual(limpiarEncargos({ anio: 4, hechos: ['orfebre', 'orfebre', 'futuro', {}, 'armera', 'herrero'] }), { anio: 4, hechos: ['orfebre', 'armera'] });
  for (const raro of [null, undefined, 'x', { anio: -1, hechos: 'x' }]) assert.deepEqual(limpiarEncargos(raro), { anio: 0, hechos: [] });

  const mongod = await MongoMemoryServer.create();
  try {
    await mongoose.connect(mongod.getUri());
    const usuario = new mongoose.Types.ObjectId();
    await Aldea.create(crearAldeaPorDefecto(usuario));

    // Partida antigua: el documento no tiene los campos y se lee con los valores por defecto.
    await Aldea.collection.updateOne({ usuario }, { $unset: { libro: 1, encargos: 1 } });
    const antigua = (await Aldea.findOne({ usuario })).toObject();
    assert.deepEqual(antigua.libro, []);
    assert.deepEqual(antigua.encargos, { anio: 0, hechos: [] });
    assert.equal(antigua.recursos.madera, 20);

    // Con los controladores reales: si alguno deja de limpiar o de unir, esto falla.
    const llamar = (controlador, body) => new Promise((resolve) => {
      const res = { codigo: 200, status(codigo) { this.codigo = codigo; return this; }, json(cuerpo) { resolve({ codigo: this.codigo, cuerpo }); } };
      controlador({ usuarioId: usuario, body }, res);
    });
    const actual = JSON.parse(JSON.stringify(antigua));
    const guardar = async (cambios) => {
      const { codigo, cuerpo } = await llamar(guardarAldea, { ...actual, ...cambios });
      assert.equal(codigo, 200, JSON.stringify(cuerpo));
      return Aldea.findOne({ usuario }).lean();
    };
    const libro = LIBRO.map(({ id }, indice) => ({ id, anio: indice + 1 }));
    const encargos = { anio: 5, hechos: ['caravana', 'escriba'] };
    const futuro = { libro: [...libro, { id: 'pagina-futura', anio: 1 }], encargos: { anio: 5, hechos: ['caravana', 'futuro', 'escriba'] } };
    let leida = await guardar(futuro);
    assert.deepEqual(leida.libro, libro);
    assert.deepEqual(leida.encargos, encargos);
    leida = await guardar({ libro: [], encargos });
    assert.deepEqual(leida.libro, libro);
    // Una app antigua no manda estos campos: no se borran.
    const { libro: _libro, encargos: _encargos, ...sinCampos } = actual;
    assert.equal((await llamar(guardarAldea, sinCampos)).codigo, 200);
    assert.deepEqual((await Aldea.findOne({ usuario }).lean()).libro, libro);
    assert.equal((await llamar(importarAldea, { aldea: { ...actual, ...futuro } })).codigo, 200);
    leida = await Aldea.findOne({ usuario }).lean();
    assert.deepEqual(leida.libro, libro);
    assert.deepEqual(leida.encargos, encargos);

    // Red de seguridad del esquema, por si un camino nuevo olvida limpiar.
    const invalida = (cambios) => new Aldea({ ...crearAldeaPorDefecto(usuario), ...cambios }).validate();
    await assert.rejects(invalida({ libro: [{ id: 'pagina-futura', anio: 1 }] }), /libro\.0\.id/);
    await assert.rejects(invalida({ libro: [libro[0], libro[0]] }), /No se puede repetir una página/);
    await assert.rejects(invalida({ encargos: { anio: 2, hechos: ['armera', 'herrero', 'orfebre'] } }), /repetidos o de más/);
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
  console.log('Pruebas del libro y los encargos: catálogo, limpieza, guardar y leer correctos.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
