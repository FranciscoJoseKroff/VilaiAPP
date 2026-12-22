import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { datosConstruccion, seccionesConstruccion } from './construccion.js';

const { TIPOS_EDIFICIO, costoSiguienteNivel } = createRequire(import.meta.url)('../../backend/src/utils/villageDefaults.js');
const catalogo = { tiposEdificio: TIPOS_EDIFICIO };
const total = Object.keys(TIPOS_EDIFICIO).length;
const edificio = (tipoId, nivel) => ({ tipoId, nivel });
const secciones = (aldea, costos) => seccionesConstruccion(datosConstruccion(aldea, catalogo, costos));
const ids = (items) => items.map(({ id }) => id);

test('ningún edificio desaparece: la suma de las secciones es el catálogo completo', () => {
  const edificios = [edificio('taberna', 5), edificio('mina', 12), edificio('casa', 2), edificio('granja', 3), edificio('horno', 1)];
  const costos = {
    taberna: { nivel: 5, error: true },
    mina: { nivel: 12, costo: costoSiguienteNivel('mina', 12) }, // le faltan más de 999 recursos
    casa: { nivel: 2, error: true },
    granja: { nivel: 2, costo: { madera: 1 } }, // precio de un nivel anterior: se está recalculando
  };
  const s = secciones({ recursos: {}, edificios }, costos);
  assert.deepEqual(ids(s.maximos), ['taberna']);
  assert.deepEqual(ids(s.sinPrecio), ['casa']);
  assert.deepEqual(ids(s.cargando).sort(), ['granja', 'horno']);
  assert.ok(ids(s.casi).includes('mina'));
  assert.equal(Object.values(s).flat().length, total);
});

test('la suma se mantiene con la aldea vacía, rica o con todo construido', () => {
  const ricos = Object.fromEntries(['madera', 'comida', 'oro', 'trigo', 'harina', 'pan', 'hierro'].map((r) => [r, 1e6]));
  const todos = Object.keys(TIPOS_EDIFICIO).map((id) => edificio(id, 5));
  for (const aldea of [{ recursos: {}, edificios: [] }, { recursos: ricos, edificios: [] }, { recursos: ricos, edificios: todos }]) {
    const s = secciones(aldea, {});
    assert.equal(Object.values(s).flat().length, total);
    assert.equal(new Set(ids(Object.values(s).flat())).size, total);
  }
});
