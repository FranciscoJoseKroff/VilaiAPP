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

test('asignación: 2 rasgos válidos, determinista e igual en front y back', async () => {
  const { asegurarAldeaVida } = await import('./cicloVida.js');
  const cicloBack = require('../../backend/src/utils/cicloVida.js');
  const aldea = {
    _id: 'aldea-caracter',
    aldeanos: Array.from({ length: 300 }, (_, i) => ({ _id: `aldeano-${i}`, nombre: `Aldeano ${i}`, edadAnios: 20 })),
  };
  const front = asegurarAldeaVida(aldea);
  assert.deepEqual(front, cicloBack.asegurarAldeaVida(aldea));
  assert.deepEqual(front, asegurarAldeaVida(aldea), 'misma aldea, mismo carácter');
  assert(front.aldeanos.every((a) => caracterValido(a.rasgos)));
  // Los 6 rasgos aparecen con una frecuencia razonable (cada aldeano tiene 2 de 6: ~1/3 cada uno).
  for (const id of IDS_CARACTER) {
    const frecuencia = front.aldeanos.filter((a) => a.rasgos.includes(id)).length / front.aldeanos.length;
    assert(frecuencia > 0.2 && frecuencia < 0.45, `${id}: ${frecuencia.toFixed(2)}`);
  }
});

test('asignación: conserva los rasgos válidos y descarta la especialidad copiada por error', async () => {
  const { asegurarAldeaVida } = await import('./cicloVida.js');
  const [conTrabajador, conEspecialidad, completo, incompatible] = asegurarAldeaVida({
    _id: 'aldea-legado',
    aldeanos: [
      { _id: 'a', nombre: 'A', rasgos: ['trabajador'] },
      { _id: 'b', nombre: 'B', rasgos: ['maderero'] },
      { _id: 'c', nombre: 'C', rasgos: ['valiente', 'gloton'] },
      { _id: 'd', nombre: 'D', rasgos: ['trabajador', 'perezoso'] },
    ],
  }).aldeanos;
  assert.equal(conTrabajador.rasgos[0], 'trabajador');
  assert(caracterValido(conTrabajador.rasgos));
  assert(!conEspecialidad.rasgos.includes('maderero') && caracterValido(conEspecialidad.rasgos));
  assert.deepEqual(completo.rasgos, ['valiente', 'gloton'], 'un carácter válido no se toca');
  assert.equal(incompatible.rasgos[0], 'trabajador');
  assert(caracterValido(incompatible.rasgos), 'el perezoso incompatible se reemplaza');
});

test('asignación: la llegada por comida (sin _id) recibe linajeId y carácter estables', async () => {
  const { asegurarAldeaVida } = await import('./cicloVida.js');
  const cicloBack = require('../../backend/src/utils/cicloVida.js');
  const llegada = { nombre: 'Ana', trabajo: 'libre' };
  const aldea = { _id: 'aldea-llegada', aldeanos: [{ _id: 'x', nombre: 'X' }, llegada] };
  const enFront = asegurarAldeaVida(aldea).aldeanos[1];
  assert.equal(enFront.linajeId, 'Ana:1');
  assert(caracterValido(enFront.rasgos));
  // Lo que guarda el front (con linajeId y rasgos) el servidor lo deja igual.
  const enServidor = cicloBack.asegurarAldeaVida({ ...aldea, aldeanos: [aldea.aldeanos[0], enFront] }).aldeanos[1];
  assert.deepEqual(enServidor.rasgos, enFront.rasgos);
  assert.equal(enServidor.linajeId, enFront.linajeId);
});
