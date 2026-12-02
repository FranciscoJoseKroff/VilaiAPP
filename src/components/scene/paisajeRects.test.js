import assert from 'node:assert/strict';
import test from 'node:test';
import { rectangulosPaisaje } from './paisajeRects.js';

test('el paisaje son miles de rectángulos válidos y siempre los mismos (determinista)', () => {
  for (const estacion of ['primavera', 'verano', 'otono', 'invierno']) {
    const rectangulos = rectangulosPaisaje(estacion);
    // Por esto conviene grabarlo una vez en un Picture en vez de dibujar un nodo por rectángulo.
    assert.ok(rectangulos.length > 1000, `${estacion}: ${rectangulos.length}`);
    for (const [x, y, ancho, alto, color] of rectangulos) {
      assert.ok([x, y, ancho, alto].every(Number.isFinite) && ancho > 0 && alto > 0);
      assert.match(color, /^#[0-9a-f]{6}$/i);
    }
    assert.deepEqual(rectangulos, rectangulosPaisaje(estacion));
  }
});
