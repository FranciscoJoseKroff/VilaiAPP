import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acotarCamara, acotarZoom, aPantalla, camaraCentradaEn, escalaBase, focoDeEdificios, limitesCamara, zoomAnclado, zoomAsentado, zoomMinimo, ZOOM_MAXIMO, ZOOM_MINIMO,
} from './camara.js';

const MAPA = { ancho: 760, alto: 360 };
const MARCO = { ancho: 360, alto: 360 };
const cerca = (a, b) => Math.abs(a - b) < 1e-6;

test('la vista nunca muestra lo que hay fuera del mapa', () => {
  const escala = 1.15;
  const limite = limitesCamara(MARCO, MAPA, escala);
  for (const camara of [{ x: 9999, y: 9999 }, { x: -9999, y: -9999 }]) {
    const acotada = acotarCamara(camara, MARCO, MAPA, escala);
    // Los bordes del mapa quedan dentro o justo en el borde del marco.
    const izquierda = aPantalla({ x: 0, y: 0 }, acotada, MARCO, MAPA, escala);
    const derecha = aPantalla({ x: MAPA.ancho, y: MAPA.alto }, acotada, MARCO, MAPA, escala);
    assert.ok(izquierda.x <= 1e-6 && izquierda.y <= 1e-6, JSON.stringify(izquierda));
    assert.ok(derecha.x >= MARCO.ancho - 1e-6 && derecha.y >= MARCO.alto - 1e-6, JSON.stringify(derecha));
    assert.ok(Math.abs(acotada.x) <= limite.x && Math.abs(acotada.y) <= limite.y);
  }
  // Si el mapa es más chico que el marco en un eje, ese eje queda centrado.
  assert.deepEqual(limitesCamara({ ancho: 2000, alto: 100 }, MAPA, 1), { x: 0, y: 130 });
});

test('la escala crece con el marco y siempre es un entero de píxeles de la pantalla', () => {
  // Celular (ideal 1,15): el entero más cercano según la densidad de la pantalla.
  assert.equal(escalaBase({ ancho: 375, alto: 560 }, MAPA), 1);
  assert.equal(escalaBase({ ancho: 375, alto: 560 }, MAPA, 3), 1);
  assert.equal(escalaBase({ ancho: 0, alto: 0 }, MAPA, 2), 1);
  // Computador: ideal 2,13 y, en un marco bajo y ancho (manda el alto), 1,5.
  assert.equal(escalaBase({ ancho: 1832, alto: 1016 }, MAPA), 2);
  assert.equal(escalaBase({ ancho: 1832, alto: 690 }, MAPA, 2), 1.5);
  for (const densidad of [1, 1.25, 1.5, 2, 2.625, 3]) {
    for (let ancho = 320; ancho < 3840; ancho += 97) {
      const marco = { ancho, alto: ancho * 0.6 };
      const base = escalaBase(marco, MAPA, densidad);
      const ideal = Math.max(1.15, Math.min(marco.ancho / 860, marco.alto / 460));
      assert.ok(cerca(base * densidad, Math.round(base * densidad)), `${ancho} a ${densidad}`);
      // Nunca se ve más de un 42 % más cerca o más lejos que lo ideal (raíz de 2, con el paso de 1 a 2).
      assert.ok(Math.max(base / ideal, ideal / base) < 1.42, `${ancho} a ${densidad}: ${base} en vez de ${ideal}`);
    }
  }
});

test('en computador se abre al doble del dibujo y se puede alejar hasta ver el mapa entero', () => {
  const grande = { ancho: 1260, alto: 360 };
  for (const [ancho, alto] of [[1192, 656], [1352, 836], [1832, 1016]]) for (const mapa of [MAPA, grande]) {
    const marco = { ancho, alto };
    assert.equal(escalaBase(marco, mapa, 1, true), 2, `${ancho} con mapa ${mapa.ancho}`);
    const lejos = zoomMinimo(marco, mapa, 2, 1, true);
    assert.equal(zoomAsentado(0.01, 2, 1, -1, lejos), lejos);
    // 1192 px no alcanzan para 1260 ni a escala 1: ahí se llega al dibujo a tamaño real.
    assert.ok(mapa.ancho * 2 * lejos <= ancho || 2 * lejos === 1);
  }
  assert.equal(zoomMinimo({ ancho: 1352, alto: 836 }, MAPA, 2, 1, true), 0.5);
  assert.equal(zoomMinimo({ ancho: 1352, alto: 836 }, MAPA, 2, 2, true), 0.75);
  assert.equal(zoomMinimo({ ancho: 390, alto: 600 }, grande, 1, 3), ZOOM_MINIMO);
});

test('al soltar, el zoom queda en un paso entero y en la dirección del gesto', () => {
  // Base de 3 píxeles por píxel de dibujo: los pasos son tercios.
  assert.ok(cerca(zoomAsentado(1.4, 1, 3), 4 / 3));
  assert.ok(cerca(zoomAsentado(1.1, 1, 3, 1), 4 / 3));
  assert.ok(cerca(zoomAsentado(1.6, 1, 3, -1), 4 / 3));
  // Un temblor no cambia de paso, y ya en un paso se queda ahí en cualquier dirección.
  assert.equal(zoomAsentado(1.01, 1, 3, 1), 1);
  assert.ok(cerca(zoomAsentado(4 / 3, 1, 3, 1), 4 / 3) && cerca(zoomAsentado(4 / 3, 1, 3, -1), 4 / 3));
  // Límites: del mínimo al paso más cercano a 2,5.
  assert.equal(zoomAsentado(0.3, 1, 3, -1), ZOOM_MINIMO);
  assert.ok(cerca(zoomAsentado(9, 1, 3, 1), 8 / 3));
  assert.equal(zoomAsentado(9, 1, 1, 1), 3);
  for (let zoom = 1; zoom <= 2.5; zoom += 0.07) {
    for (const [base, densidad] of [[1, 1], [2, 1], [1.5, 2], [3 / 2.625, 2.625]]) {
      const pasos = zoomAsentado(zoom, base, densidad, 1) * base * densidad;
      assert.ok(cerca(pasos, Math.round(pasos)));
    }
  }
});

test('el zoom anclado deja quieto el punto bajo los dedos', () => {
  const camara = { x: 40, y: -10 };
  const ancla = { x: 250, y: 120 };
  const antes = 1.15;
  const despues = 2.3;
  // Punto del mapa bajo el ancla antes del zoom.
  const mapaX = (ancla.x - MARCO.ancho / 2 - camara.x) / antes + MAPA.ancho / 2;
  const mapaY = (ancla.y - MARCO.alto / 2 - camara.y) / antes + MAPA.alto / 2;
  const nueva = zoomAnclado(camara, antes, despues, ancla, MARCO, MAPA);
  const enPantalla = aPantalla({ x: mapaX, y: mapaY }, nueva, MARCO, MAPA, despues);
  assert.ok(cerca(enPantalla.x, ancla.x) && cerca(enPantalla.y, ancla.y), JSON.stringify(enPantalla));
});

test('centrar en un punto lo deja en el medio del marco, salvo en los bordes del mapa', () => {
  const escala = 2;
  const centro = camaraCentradaEn({ x: 380, y: 180 }, MARCO, MAPA, escala);
  assert.deepEqual(aPantalla({ x: 380, y: 180 }, centro, MARCO, MAPA, escala), { x: 180, y: 180 });
  // Un punto en la esquina no puede quedar al centro sin mostrar fuera del mapa: se queda en el borde.
  const esquina = camaraCentradaEn({ x: 0, y: 0 }, MARCO, MAPA, escala);
  assert.deepEqual(esquina, acotarCamara(esquina, MARCO, MAPA, escala));
  assert.ok(aPantalla({ x: 0, y: 0 }, esquina, MARCO, MAPA, escala).x <= 0);
});

test('el zoom se queda entre sus límites y el foco ignora a los aldeanos', () => {
  assert.equal(acotarZoom(0.2), ZOOM_MINIMO);
  assert.equal(acotarZoom(9), ZOOM_MAXIMO);
  assert.equal(acotarZoom(1.7), 1.7);
  assert.deepEqual(focoDeEdificios([], MAPA), { x: 380, y: 180 });
  assert.deepEqual(focoDeEdificios([{ x: 100, y: 50 }, { x: 300, y: 150 }], MAPA), { x: 200, y: 100 });
});
