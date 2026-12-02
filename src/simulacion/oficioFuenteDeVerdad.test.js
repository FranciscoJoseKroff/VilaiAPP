// Regresión (QA del 2 de diciembre de 2026): el oficio que se guardaba no era el que elegía la IA
// o el jugador, sino el que repartía la simulación visual; y un leñador sin aserradero no producía.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { crearAldeanoVida, sincronizarAldeanoConVida } from './mundo.js';
import { crearStoreAldeanos } from './villagerStore.js';
import { simularAldeanos } from './simularAldeanos.js';
import { simularProduccionActiva } from '../game/simulation.js';

const require = createRequire(import.meta.url);
const d = require('../../backend/src/utils/villageDefaults.js');

test('la sincronización respeta el oficio recién asignado y conserva la posición de la escena', () => {
  const vivo = crearAldeanoVida({ _id: 'a1', nombre: 'Francisco', trabajo: 'libre' }, 0);
  vivo.posicion = { x: 99, y: 77 };
  const asignado = { _id: 'a1', nombre: 'Francisco', trabajo: 'lenador', modoTrabajo: 'manual' };
  const resultado = crearAldeanoVida(sincronizarAldeanoConVida(asignado, vivo, 0), 0);
  assert.equal(resultado.trabajo, 'lenador');
  assert.equal(resultado.profesion, 'lenador');
  assert.equal(resultado.modoTrabajo, 'manual');
  assert.deepEqual(resultado.posicion, { x: 99, y: 77 });
});

test('la simulación visual ya no reparte oficios por su cuenta', () => {
  const store = crearStoreAldeanos([crearAldeanoVida({ _id: 'b1', nombre: 'Ana', trabajo: 'libre' }, 0)]);
  const mundo = { edificios: [{ tipoId: 'aserradero', x: 100, y: 100 }], recursos: { comida: 50 }, hora: 50, random: () => 0 };
  for (let tick = 0; tick < 20; tick += 1) simularAldeanos(store, mundo, 0.1);
  assert.equal(store.getState()[0].trabajo, 'libre');
  assert.equal(store.getState()[0].profesion, 'sin_oficio');
});

test('un leñador produce madera sin aserradero, aunque tenga necesidades (igual que el servidor)', () => {
  const catalogo = { tiposEdificio: d.TIPOS_EDIFICIO, capacidadesBase: d.CAPACIDADES_BASE, rasgosAldeano: d.RASGOS_ALDEANO, estaciones: d.ESTACIONES, edades: d.EDADES, arbol: d.ARBOL_INVESTIGACION };
  const aldea = {
    recursos: { madera: 0, comida: 10 }, tasasGeneracion: {}, edificios: [], ciclo: { segundos: 10, dia: 1 },
    edad: { id: 'calma' }, tecnologias: {},
    aldeanos: [{ nombre: 'Francisco', trabajo: 'lenador', rasgo: 'maderero', edadAnios: 30, necesidades: { hambre: 35, energia: 80, animo: 70 } }],
  };
  assert.ok(simularProduccionActiva(aldea, catalogo).madera > 0);
});
