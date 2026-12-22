import assert from 'node:assert/strict';
import test from 'node:test';
import { aplicarPremioMeta } from './premioMeta.js';

const catalogo = { capacidadesBase: { madera: 250 }, tiposEdificio: {}, arbol: [], logros: [] };
const meta = { id: 'm1', titulo: 'Meta', recompensa: { recursos: { madera: 35 }, aldeanos: 1, puntosInvestigacion: 5 } };
const aldea = { recursos: { madera: 10 }, aldeanos: [{ nombre: 'Ana' }], edificios: [], poblacionMaxima: 1, metasReclamadas: ['m0'] };

test('el premio y la marca van en la misma aldea, y no se cobra dos veces', () => {
  const premio = aplicarPremioMeta(aldea, meta, catalogo, ['m0', 'm1']);
  assert.equal(premio.aldea.recursos.madera, 45);
  assert.equal(premio.aldea.aldeanos.length, 2);
  assert.equal(premio.aldea.poblacionMaxima, 2);
  assert.equal(premio.aldea.puntosInvestigacion, 5);
  assert.deepEqual(premio.aldea.metasReclamadas, ['m0', 'm1']);
  assert.equal(aplicarPremioMeta(premio.aldea, meta, catalogo, ['m0', 'm1']), null);
});

test('sin la lista no se inventa el campo (la siembra debe poder distinguirlo)', () => {
  const { metasReclamadas, ...antigua } = aldea;
  assert.deepEqual(metasReclamadas, ['m0']);
  assert.equal('metasReclamadas' in aplicarPremioMeta(antigua, meta, catalogo).aldea, false);
});
