import assert from 'node:assert/strict';
import test from 'node:test';
import { desplazamientoSacudida, duracionSacudida, sacudirEscena, suscribirSacudida, TRAUMA } from './sensacion.js';

test('la sacudida vuelve exactamente a 0 y crece con trauma²', () => {
  for (const t of [0, 0.1, 0.37, 2]) assert.deepEqual(desplazamientoSacudida(0, t), { x: 0, y: 0 });
  // trauma² : la mitad de trauma da un cuarto de desplazamiento máximo.
  let maxMedia = 0;
  let maxTotal = 0;
  for (let t = 0; t < 1; t += 0.001) {
    maxMedia = Math.max(maxMedia, Math.abs(desplazamientoSacudida(0.5, t).x));
    maxTotal = Math.max(maxTotal, Math.abs(desplazamientoSacudida(1, t).x));
  }
  assert.ok(Math.abs(maxMedia / maxTotal - 0.25) < 0.01, `${maxMedia} / ${maxTotal}`);
  assert.ok(maxTotal <= 16.0001);
});

test('una sacudida grande dura menos de medio segundo y los eventos chicos no sacuden', () => {
  assert.ok(duracionSacudida(TRAUMA.grande) <= 500);
  assert.equal(duracionSacudida(0), 0);
  assert.equal(duracionSacudida(5), duracionSacudida(1));
  assert.equal(TRAUMA.pequeno, 0);
  assert.equal(TRAUMA.medio, 0);
});

test('el canal solo avisa sacudidas reales y se puede desuscribir', () => {
  const recibidas = [];
  const desuscribir = suscribirSacudida((trauma) => recibidas.push(trauma));
  sacudirEscena(0);
  sacudirEscena(0.5);
  desuscribir();
  sacudirEscena(0.5);
  assert.deepEqual(recibidas, [0.5]);
});

test('la ficha de un recurso late con una subida de golpe, no con la producción de cada segundo', async () => {
  // FilaRecursos importa React Native; la regla vive aquí para probarla sin el componente.
  const { esSubidaNotoria } = await import('./sensacion.js');
  assert.equal(esSubidaNotoria(100, 102, 2), false);   // producción normal de un segundo
  assert.equal(esSubidaNotoria(100, 104, 0.5), false); // menos de 5 de golpe
  assert.equal(esSubidaNotoria(100, 125, 2), true);    // recompensa de una meta
  assert.equal(esSubidaNotoria(100, 90, 2), false);    // bajar nunca late
});
