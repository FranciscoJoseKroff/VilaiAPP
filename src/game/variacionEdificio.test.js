import assert from 'node:assert/strict';
import test from 'node:test';
import { COLORES_TEJADO, FORMAS_TEJADO, detallesFachada, rectangulosTejado, variacionEdificio } from './variacionEdificio.js';

test('variación de edificios: determinista, del tema, y el tejado no sale de su caja', () => {
  const combinaciones = new Set();
  for (let semilla = 1; semilla <= 200; semilla += 1) {
    const v = variacionEdificio(semilla, 'casa');
    assert.deepEqual(variacionEdificio(semilla, 'casa'), v);
    assert.ok(COLORES_TEJADO.includes(v.tejado) && FORMAS_TEJADO.includes(v.forma));
    combinaciones.add(JSON.stringify(v));
    for (const ancho of [30, 48, 84]) {
      for (const [x, y, w, h] of rectangulosTejado(v.forma, 100, 50, ancho)) {
        assert.ok(y >= 50 - 4 && x >= 100 - 5 && x + w <= 100 + ancho + 5 && h > 0, `${v.forma} ${ancho}`);
      }
      const { puerta, ventanas } = detallesFachada(v, 100, ancho);
      assert.ok(puerta >= 100 && puerta + 8 <= 100 + ancho);
      // Las ventanas nunca tapan la puerta.
      for (const vx of ventanas) assert.ok(vx + 7 <= puerta - 2 || vx >= puerta + 10, `${ancho}: ${vx} / ${puerta}`);
    }
  }
  assert.ok(COLORES_TEJADO.every(Boolean), 'falta un color en theme.js');
  assert.ok(combinaciones.size > 50, `solo ${combinaciones.size} combinaciones`);
});
