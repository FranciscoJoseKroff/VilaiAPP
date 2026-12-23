import test from 'node:test';
import assert from 'node:assert/strict';
import { exportarPartida } from './copiaPartida.js';

test('la copia conserva la partida y deja fuera los datos privados y la ubicación', () => {
  const partida = { recursos: { madera: 100 }, aldeanos: [{ nombre: 'Ana' }], edificios: [], ciclo: { dia: 12, segundos: 65 } };
  const copia = JSON.parse(exportarPartida({
    ...partida,
    usuario: 'interno',
    _id: 'interno',
    marcaDemo: false,
    ubicacion: { latitud: -42.48, longitud: -73.76, lugar: 'Castro' },
  }));
  assert.deepEqual(copia, { formato: 'vilai-partida', version: 1, aldea: partida });
});

test('sin aldea no hay copia', () => {
  assert.throws(() => exportarPartida(null), /No hay una aldea válida/);
});
