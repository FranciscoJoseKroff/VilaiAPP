import assert from 'node:assert/strict';
import test from 'node:test';
import { climaDe } from './clima.js';
import { semillaDe } from './tiempo.js';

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

test('la latitud del GPS cambia el clima: en el trópico no nieva y lejos del ecuador nieva más', () => {
  const contar = (latitud) => {
    let nevadas = 0;
    for (let anio = 1; anio <= 2000; anio += 1) if (climaDe(semillaDe('aldea-gps'), anio, 'invierno', latitud).id === 'nevada') nevadas += 1;
    return nevadas;
  };
  assert.equal(contar(-12), 0, 'trópico (Lima): sin nieve');
  assert.ok(contar(-60) > contar(undefined), 'cerca de la Antártica nieva más que sin ubicación');
  assert.equal(contar(undefined), contar(Number.NaN), 'sin ubicación válida queda igual que antes');
});
