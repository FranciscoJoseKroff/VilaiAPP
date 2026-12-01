import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { CARACTERES, IDS_CARACTER, caracterValido, sonCompatibles } from './caracter.js';

const require = createRequire(import.meta.url);
const caracterBack = require('../../backend/src/utils/caracter.js');
const { obtenerCatalogo } = require('../../backend/src/controllers/catalogController.js');

const EFECTOS_VALIDOS = ['bonoTodos', 'bonoTrabajo', 'multSaturacion', 'multInercia', 'multVariedad'];
const OFICIOS = ['lenador', 'agricultor', 'minero', 'guardia'];

test('el catálogo tiene 6 rasgos con nombre, descripción y efectos de tipos cerrados', () => {
  assert.deepEqual(IDS_CARACTER, ['trabajador', 'perezoso', 'valiente', 'sociable', 'gloton', 'inquieto']);
  for (const [id, rasgo] of Object.entries(CARACTERES)) {
    assert(rasgo.nombre && rasgo.descripcion, id);
    for (const [tipo, valor] of Object.entries(rasgo.efectos)) {
      assert(EFECTOS_VALIDOS.includes(tipo), `${id}: efecto desconocido ${tipo}`);
      if (tipo === 'bonoTrabajo') assert(Object.keys(valor).every((oficio) => OFICIOS.includes(oficio)), id);
      // Ningún bono por sí solo supera el umbral de 0,2 más la especialidad: matiza, no domina.
      if (tipo === 'bonoTodos') assert(Math.abs(valor) < 0.2, id);
    }
  }
});

test('front y back comparten el mismo catálogo, y /api/catalogo lo sirve', () => {
  assert.deepEqual(CARACTERES, caracterBack.CARACTERES);
  let catalogo;
  obtenerCatalogo({}, { json: (datos) => { catalogo = datos; } });
  assert.deepEqual(catalogo.caracteresAldeano, caracterBack.CARACTERES);
  assert(catalogo.rasgosAldeano, 'la API sigue enviando la especialidad (cambio aditivo)');
});

test('compatibilidad y validez del carácter', () => {
  assert.equal(sonCompatibles('trabajador', 'perezoso'), false);
  assert.equal(sonCompatibles('perezoso', 'trabajador'), false);
  assert.equal(sonCompatibles('valiente', 'valiente'), false);
  assert.equal(sonCompatibles('valiente', 'sociable'), true);
  assert.equal(caracterValido(['valiente', 'gloton']), true);
  assert.equal(caracterValido(['trabajador']), false, 'hace falta exactamente 2');
  assert.equal(caracterValido(['maderero', 'gloton']), false, 'la especialidad no es carácter');
  assert.equal(caracterValido(['trabajador', 'perezoso']), false);
  assert.equal(caracterValido(undefined), false);
});
