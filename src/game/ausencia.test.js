import test from 'node:test';
import assert from 'node:assert/strict';
import { SIN_AUSENCIA, alOcultar, alVolver, debeAcreditar, latir, segundosSinAcreditar } from './ausencia.js';

const T0 = 1_000_000;
const ocultaEn = (ms, extra = {}) => ({ ...SIN_AUSENCIA, ocultoDesde: ms, ...extra });

test('sin ausencia, el guardado no declara nada y no se pide la aldea', () => {
  assert.equal(segundosSinAcreditar(SIN_AUSENCIA, T0), 0);
  assert.equal(debeAcreditar(SIN_AUSENCIA, T0), false);
});

test('volver antes de un minuto no cambia nada', () => {
  const ausencia = alVolver(ocultaEn(T0), T0 + 60_000);
  assert.deepEqual(ausencia, SIN_AUSENCIA);
});

test('volver después de una hora deja la hora pendiente hasta acreditarla', () => {
  const ausencia = alVolver(ocultaEn(T0), T0 + 3_600_000);
  assert.equal(segundosSinAcreditar(ausencia, T0 + 3_700_000), 3600);
  assert.equal(debeAcreditar(ausencia, T0 + 3_600_000), true);
});

test('un guardado en segundo plano declara el tiempo oculto y no acredita todavía', () => {
  const oculta = ocultaEn(T0, { pendientes: 100 });
  assert.equal(segundosSinAcreditar(oculta, T0 + 30_000), 130);
  assert.equal(debeAcreditar(oculta, T0 + 30_000), false);
});

test('si no se pudo acreditar, la ausencia se conserva, se suma a la siguiente y se espera para reintentar', () => {
  const fallida = { ...SIN_AUSENCIA, pendientes: 300, reintentarDesde: T0 + 60_000 };
  assert.equal(debeAcreditar(fallida, T0 + 59_999), false);
  assert.equal(debeAcreditar(fallida, T0 + 60_000), true);
  assert.equal(alVolver({ ...fallida, ocultoDesde: T0 }, T0 + 120_000).pendientes, 420);
  assert.equal(alVolver({ ...fallida, ocultoDesde: T0 }, T0 + 10_000).pendientes, 300);
});

test('recibir «active» sin haberse ocultado, o con el reloj atrasado, no inventa ausencias', () => {
  assert.deepEqual(alVolver(SIN_AUSENCIA, T0), SIN_AUSENCIA);
  assert.deepEqual(alVolver(ocultaEn(T0), T0 - 500_000), SIN_AUSENCIA);
});

const HORA = 3_600_000;

test('suspendido con la pestaña a la vista: el hueco entre dos ticks cuenta una vez', () => {
  const antes = latir(SIN_AUSENCIA, T0);
  // El autoguardado puede correr antes que el primer tick: también lo declara.
  assert.equal(segundosSinAcreditar(antes, T0 + HORA), 3600);
  const despues = latir(latir(antes, T0 + HORA), T0 + HORA + 1000);
  assert.equal(segundosSinAcreditar(despues, T0 + HORA + 1000), 3600);
  assert.equal(latir(antes, T0 + 60_000).pendientes, 0);
});

test('hueco y aviso de la pestaña, en cualquier orden, no se suman dos veces', () => {
  const antes = latir(SIN_AUSENCIA, T0);
  // Se ocultó al suspender; al despertar llega primero el tick o primero «visible».
  assert.equal(latir(alVolver(latir(alOcultar(antes, T0), T0 + HORA), T0 + HORA), T0 + HORA + 1000).pendientes, 3600);
  assert.equal(latir(alVolver(alOcultar(antes, T0), T0 + HORA), T0 + HORA + 1000).pendientes, 3600);
  // Suspendido a la vista; al despertar llega primero «oculta» o «visible», y no se pierde.
  assert.equal(segundosSinAcreditar(latir(alOcultar(antes, T0 + HORA), T0 + HORA + 1000), T0 + HORA + 1000), 3601);
  assert.equal(latir(alVolver(antes, T0 + HORA), T0 + HORA + 1000).pendientes, 3600);
});

test('con la simulación en pausa (otra ventana o demostración) no hay hueco', () => {
  const enPausa = { ...latir(SIN_AUSENCIA, T0), latido: null };
  assert.equal(segundosSinAcreditar(enPausa, T0 + HORA), 0);
  assert.equal(latir(enPausa, T0 + HORA).pendientes, 0);
  assert.equal(alVolver(enPausa, T0 + HORA).latido, null);
});
