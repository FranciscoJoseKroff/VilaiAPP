import test from 'node:test';
import assert from 'node:assert/strict';
import { segundosAdelantados } from './puntosInvestigacion.js';

test('1 punto adelanta 1 segundo, sin pasar la duración de la investigación', () => {
  assert.equal(segundosAdelantados({ puntosInvestigacion: 35 }, 1), 35);
  assert.equal(segundosAdelantados({ puntosInvestigacion: 100 }, 1), 60);
  assert.equal(segundosAdelantados({ puntosInvestigacion: 100 }, 2), 100);
});

test('sin puntos (o en partidas antiguas sin el campo) no adelanta nada', () => {
  assert.equal(segundosAdelantados({}, 1), 0);
  assert.equal(segundosAdelantados({ puntosInvestigacion: 0 }, 3), 0);
});
