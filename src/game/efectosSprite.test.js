import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { EFECTOS } from '../data/efectos.js';
import { cuadroDeEfecto, duracionEfectoMs, origenDeCuadro } from './efectosSprite.js';

const polvo = { cuadros: 25, columnas: 5, ancho: 112, alto: 92, fps: 15, bucle: false };

test('efecto de una vez: recorre los cuadros y se oculta al terminar', () => {
  assert.equal(cuadroDeEfecto(polvo, -0.1), -1);
  assert.equal(cuadroDeEfecto(polvo, 0), 0);
  assert.equal(cuadroDeEfecto(polvo, 0.5), 12);
  assert.equal(cuadroDeEfecto(polvo, 0.9999), 24);
  assert.equal(cuadroDeEfecto(polvo, 1), -1);
  assert.deepEqual(origenDeCuadro(polvo, 7), { x: 2 * 112, y: 92 });
  assert.equal(duracionEfectoMs(polvo), 1667);
});

test('bucle: cada vuelta repite los cuadros sin ocultarse', () => {
  const mariposa = { ...polvo, cuadros: 48, bucle: true };
  assert.equal(cuadroDeEfecto(mariposa, 1.25), cuadroDeEfecto(mariposa, 0.25));
  assert.equal(cuadroDeEfecto(mariposa, 3), 0);
});

test('las hojas generadas coinciden con src/data/efectos.js', () => {
  for (const [id, datos] of Object.entries(EFECTOS)) {
    const png = fs.readFileSync(new URL(`../../assets/efectos/${id}.png`, import.meta.url));
    // Ancho y alto del PNG están en la cabecera IHDR (bytes 16 a 23).
    const ancho = png.readUInt32BE(16);
    const alto = png.readUInt32BE(20);
    assert.equal(ancho, datos.columnas * datos.ancho, id);
    assert.equal(alto, Math.ceil(datos.cuadros / datos.columnas) * datos.alto, id);
    assert.ok(datos.pivote[0] <= datos.ancho && datos.pivote[1] <= datos.alto, id);
  }
});
