import assert from 'node:assert/strict';
import test from 'node:test';
import { climaDe } from './clima.js';

test('el clima es determinista, respeta la estación y sale con frecuencias parecidas a sus pesos', () => {
  const conteo = { primavera: {}, verano: {}, 'otoño': {}, invierno: {} };
  for (let semilla = 1; semilla <= 50; semilla += 1) {
    for (let anio = 1; anio <= 40; anio += 1) {
      for (const estacion of Object.keys(conteo)) {
        const { id } = climaDe(semilla, anio, estacion);
        assert.equal(climaDe(semilla, anio, estacion).id, id);
        conteo[estacion][id] = (conteo[estacion][id] || 0) + 1;
      }
    }
  }
  // 2000 muestras por estación: sin nieve fuera del invierno ni niebla en verano.
  assert.deepEqual(Object.keys(conteo.verano).sort(), ['despejado', 'lluvia']);
  assert.ok(!conteo.primavera.nevada && !conteo['otoño'].nevada);
  assert.ok(Math.abs(conteo.verano.despejado / 2000 - 0.8) < 0.05, JSON.stringify(conteo.verano));
  assert.ok(Math.abs(conteo['otoño'].niebla / 2000 - 0.35) < 0.05, JSON.stringify(conteo['otoño']));
  // El mismo año cambia de clima entre aldeas: depende de la semilla.
  assert.ok(new Set(Array.from({ length: 20 }, (_, i) => climaDe(i, 5, 'otoño').id)).size > 1);
});
