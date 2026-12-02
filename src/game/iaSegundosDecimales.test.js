// Regresión (QA del 2 de diciembre de 2026): el progreso offline dejaba ciclo.segundos con decimales
// (p. ej. 116.562) y la IA, que solo decidía con `segundos % 10 === 0`, no volvía a decidir nunca.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { actualizarAgentesAutonomos } from './simulation.js';

const require = createRequire(import.meta.url);
const d = require('../../backend/src/utils/villageDefaults.js');
const { actualizarAgentes } = require('../../backend/src/utils/agentBrain.js');
const { aplicarProgresoInactivo } = require('../../backend/src/utils/offlineProgress.js');

const catalogo = {
  capacidadesBase: d.CAPACIDADES_BASE, objetivosIA: d.OBJETIVOS_IA, topeObjetivo: d.TOPE_OBJETIVO,
  arbol: d.ARBOL_INVESTIGACION, edades: d.EDADES, estaciones: d.ESTACIONES, tiposEdificio: d.TIPOS_EDIFICIO,
  rasgosAldeano: d.RASGOS_ALDEANO,
};
const aldea = (segundos) => ({
  recursos: { madera: 0, comida: 0, hierro: 0, pan: 0 }, edificios: [], ciclo: { segundos, dia: 3 },
  edad: { id: 'calma' }, eventoNocturno: { tipo: null }, tecnologias: {},
  aldeanos: [{ nombre: 'Francisco', trabajo: 'libre', rasgo: 'maderero', modoTrabajo: 'automatico', edadAnios: 30 }],
});

test('front: con segundos decimales la IA decide al pasar por un múltiplo de 10', () => {
  assert.equal(actualizarAgentesAutonomos(aldea(120.562), catalogo)[0].decision?.elegida, 'lenador');
  assert.equal(actualizarAgentesAutonomos(aldea(121.562), catalogo)[0].decision, undefined);
});

test('servidor: con segundos decimales la IA decide al pasar por un múltiplo de 10', () => {
  const caso = aldea(120.562);
  actualizarAgentes(caso);
  assert.equal(caso.aldeanos[0].trabajo, 'lenador');
});

test('el progreso offline aplica solo segundos enteros', () => {
  const caso = { ...d.crearAldeaPorDefecto(), ciclo: { segundos: 10, dia: 1 }, ultimoGuardado: new Date(Date.now() - 7_562) };
  aplicarProgresoInactivo(caso);
  assert.ok(Number.isInteger(caso.ciclo.segundos), `quedó ${caso.ciclo.segundos}`);
});
