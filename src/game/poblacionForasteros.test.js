// Regresión (QA del 2 de diciembre de 2026): la garantía de "nunca menos de 3 aldeanos" traía
// forasteros sin subir poblacionMaxima y la pestaña Aldeanos mostraba "3 de 1 habitantes".
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { avanzarAnioVida } from './cicloVida.js';

const require = createRequire(import.meta.url);
const { crearAldeaPorDefecto } = require('../../backend/src/utils/villageDefaults.js');
const { aplicarProgresoInactivo } = require('../../backend/src/utils/offlineProgress.js');
const cicloVidaBack = require('../../backend/src/utils/cicloVida.js');

const aldeaNueva = () => ({ ...JSON.parse(JSON.stringify(crearAldeaPorDefecto('forasteros'))), _id: 'forasteros' });

test('cuando llegan forasteros, el máximo sube con ellos (front y servidor igual)', () => {
  const front = avanzarAnioVida(aldeaNueva());
  const back = cicloVidaBack.avanzarAnioVida(aldeaNueva());
  assert.equal(front.aldeanos.length, 3);
  assert.equal(front.poblacionMaxima, 3);
  assert.equal(back.poblacionMaxima, front.poblacionMaxima);
});

test('el progreso offline del servidor guarda el máximo actualizado', () => {
  const aldea = { ...crearAldeaPorDefecto('forasteros'), _id: 'forasteros', ultimoGuardado: new Date(Date.now() - 400_000) };
  aplicarProgresoInactivo(aldea);
  assert.ok(aldea.aldeanos.length >= 3);
  assert.ok(aldea.poblacionMaxima >= aldea.aldeanos.length, `${aldea.aldeanos.length} de ${aldea.poblacionMaxima}`);
});
