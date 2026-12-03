import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acotarCamara, acotarZoom, aPantalla, camaraCentradaEn, focoDeEdificios, limitesCamara, zoomAnclado, ZOOM_MAXIMO, ZOOM_MINIMO,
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
