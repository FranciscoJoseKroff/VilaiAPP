import assert from 'node:assert/strict';
import test from 'node:test';
import { rutaDeTecla } from './teclas.js';

test('las teclas 1 a 4 abren las pestañas en orden y el resto no hace nada', () => {
  assert.deepEqual(['1', '2', '3', '4', '0', '5', '12', 'a', 'F1', ''].map((key) => rutaDeTecla({ key })),
    ['/', '/aldeanos', '/construir', '/investigacion', null, null, null, null, null, null]);
});

test('no cambian de pestaña al escribir en un campo ni con atajos del navegador', () => {
  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) assert.equal(rutaDeTecla({ key: '2', target: { tagName } }), null);
  assert.equal(rutaDeTecla({ key: '2', target: { tagName: 'DIV', isContentEditable: true } }), null);
  assert.equal(rutaDeTecla({ key: '2', target: { tagName: 'DIV' } }), '/aldeanos');
  for (const tecla of ['ctrlKey', 'altKey', 'metaKey', 'repeat']) assert.equal(rutaDeTecla({ key: '2', [tecla]: true }), null);
});
