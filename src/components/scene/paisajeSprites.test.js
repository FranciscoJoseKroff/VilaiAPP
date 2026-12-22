import assert from 'node:assert/strict';
import test from 'node:test';
import { ESCENA, PASTO } from '../../data/escena.js';
import { cajaSprite, caminoDe, mapaDe } from '../../simulacion/trazado.js';
import { areaPaisaje, spritesPaisaje } from './paisajeSprites.js';

const ESTACIONES = ['primavera', 'verano', 'otono', 'invierno'];

test('el paisaje usa sprites que existen, cubre el área y es determinista', () => {
  for (const nivel of [0, 1, 2]) {
    const area = areaPaisaje(nivel);
    for (const estacion of ESTACIONES) {
      const piezas = spritesPaisaje(estacion, 123, nivel);
      // Presupuesto: pintarlo se nota como un tirón al cambiar de estación.
      assert.ok(piezas.length < 6000, `${estacion}: ${piezas.length}`);
      for (const [nombre, x, y] of piezas) assert.ok(ESCENA[nombre] && Number.isInteger(x) && Number.isInteger(y), `${nombre} ${x} ${y}`);
      assert.ok(!piezas.some(([nombre]) => /^suelo_.*_1$/.test(nombre)), 'el pasto liso va como fondo');
      const hastaElBorde = piezas.filter(([nombre]) => nombre.startsWith('suelo_')).map(([, x]) => x);
      assert.ok(Math.min(...hastaElBorde) < area.x + 64 && Math.max(...hastaElBorde) > area.x + area.ancho - 80);
      assert.deepEqual(piezas, spritesPaisaje(estacion, 123, nivel));
    }
  }
  assert.notDeepEqual(spritesPaisaje('primavera', 1), spritesPaisaje('primavera', 2));
});

test('cada estación se distingue: flores en primavera, no en verano; nieve solo en invierno', () => {
  const nombres = (estacion) => new Set(spritesPaisaje(estacion, 5, 1).map(([nombre]) => nombre));
  assert.ok(nombres('primavera').has('suelo_primavera_3') && !nombres('verano').has('suelo_primavera_3'));
  assert.ok(nombres('otono').has('suelo_otono_2'));
  assert.equal(new Set(Object.values(PASTO)).size, 3);
  assert.ok(nombres('invierno').has('tocon_nieve') && !nombres('otono').has('tocon_nieve'));
});

test('ningún árbol tapa la senda, y los del bosque no se asoman sobre la aldea', () => {
  const choca = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
  for (let semilla = 1; semilla <= 30; semilla += 1) for (const nivel of [0, 2]) {
    const { horizontal, vertical } = caminoDe(nivel);
    const mapa = mapaDe(nivel);
    for (const [nombre, x, y] of spritesPaisaje('primavera', semilla, nivel).filter(([n]) => n.startsWith('arbol_'))) {
      const caja = cajaSprite(nombre, x, y);
      assert.ok(!choca(caja, vertical) && !choca({ ...caja, y: y - 12, alto: 12 }, horizontal), `${nombre} en ${x}, ${y} (semilla ${semilla})`);
      if (y > mapa.alto && caja.x < mapa.ancho && caja.x + caja.ancho > 0) assert.ok(caja.y >= mapa.alto, `${nombre} se asoma por abajo en ${x}, ${y}`);
    }
  }
});
