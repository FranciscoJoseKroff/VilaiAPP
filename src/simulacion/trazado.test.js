// Barrido de semillas del trazado procedural: para 200 aldeas distintas, todo edificio queda dentro del
// mapa, sin chocar con otro, con el camino ni con el estanque, y la misma semilla da el mismo pueblo.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMINO, ESTANQUE_FILAS, MAPA, cajaEdificio, cajaVivienda, caminoDe, generarTrazado, mapaDe, nivelExpansion, posicionEnLote, viviendasDe,
} from './trazado.js';
import { posicionEdificio } from './mundo.js';
import { semillaDe } from '../game/tiempo.js';

const TIPOS = ['casa', 'aserradero', 'granja', 'centroInvestigacion', 'granero', 'almacen', 'molino', 'horno', 'mina', 'observatorio', 'taberna', 'biblioteca', 'torreVigilancia'];
const choca = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
const dentro = (c) => c.x >= 0 && c.y >= 0 && c.x + c.ancho <= MAPA.ancho && c.y + c.alto <= MAPA.alto;
const cajaEstanque = ({ x, y }) => {
  const ancho = Math.max(...ESTANQUE_FILAS) + 6;
  const alto = ESTANQUE_FILAS.length * 6 + 6;
  return { x: x - ancho / 2, y: y - alto / 2 - 3, ancho, alto };
};
const SEMILLAS = Array.from({ length: 200 }, (_, i) => semillaDe(`aldea-${i}`));

test('barrido de 200 semillas: edificios dentro del mapa, sin choques, fuera del camino y del estanque', () => {
  const fallas = [];
  const firmas = new Set();
  for (const semilla of SEMILLAS) {
    const trazado = generarTrazado(semilla);
    const estanque = cajaEstanque(trazado.estanque);
    const prohibidas = [estanque, CAMINO.horizontal, CAMINO.vertical];
    // Peor caso: cada lote probado con el edificio más ancho (nivel máximo visual) y con la torre (la más alta).
    const cajas = [];
    for (let indice = 0; indice < TIPOS.length; indice += 1) {
      for (const tipo of ['casa', 'torreVigilancia']) {
        const { x, y } = posicionEnLote(tipo, indice, semilla);
        cajas.push({ indice, ...cajaEdificio(tipo, x, y) });
      }
    }
    for (const caja of cajas) {
      if (!dentro(caja)) fallas.push([semilla, 'fuera del mapa', caja]);
      if (prohibidas.some((zona) => choca(caja, zona))) fallas.push([semilla, 'sobre el camino o el estanque', caja]);
      if (cajas.some((otra) => otra.indice !== caja.indice && choca(caja, otra))) fallas.push([semilla, 'choque', caja]);
    }
    if (!dentro(estanque)) fallas.push([semilla, 'estanque fuera', estanque]);
    for (const arbol of trazado.arboles) {
      const copa = { x: arbol.x - 2, y: arbol.y - 3, ancho: 22, alto: 27 };
      if (cajas.some((caja) => choca(copa, caja)) || choca(copa, estanque)) fallas.push([semilla, 'árbol encima', arbol]);
    }
    assert.deepEqual(generarTrazado(semilla), trazado);
    firmas.add(JSON.stringify(trazado));
  }
  assert.deepEqual(fallas.slice(0, 5), []);
  // Casi todas las aldeas tienen un pueblo distinto (si la semilla no llegara al generador, habría 1).
  assert.ok(firmas.size > 190, `solo ${firmas.size} trazados distintos`);
});

test('el 13.º edificio también se ve: ya no se usa x = cantidad × 120', () => {
  const semilla = semillaDe('aldea-real');
  for (let indice = 0; indice < TIPOS.length; indice += 1) {
    const edificio = { tipoId: TIPOS[indice], x: indice * 120, y: 0, nivel: 30 };
    const { x, y } = posicionEdificio(edificio, indice, semilla);
    assert.ok(x >= 0 && x < MAPA.ancho && y > 0 && y <= MAPA.alto, `${edificio.tipoId}: ${x}, ${y}`);
  }
});

test('el mapa crece con la población: viviendas dentro de la zona nueva, sin choques ni sobre el camino', () => {
  assert.deepEqual([0, 11, 12, 19, 20, 99].map(nivelExpansion), [0, 0, 1, 1, 2, 2]);
  const fallas = [];
  for (const semilla of SEMILLAS.slice(0, 50)) {
    const { estanque } = generarTrazado(semilla);
    for (const poblacion of [10, 12, 16, 20, 40]) {
      const nivel = nivelExpansion(poblacion);
      const mapa = mapaDe(nivel);
      const camino = caminoDe(nivel);
      const viviendas = viviendasDe(semilla, poblacion);
      if (nivel === 0 && viviendas.length) fallas.push([semilla, poblacion, 'viviendas sin expansión']);
      const cajas = viviendas.map((v) => cajaVivienda(v.x, v.y));
      cajas.forEach((caja, i) => {
        const fuera = caja.x < MAPA.ancho || caja.y < 0 || caja.x + caja.ancho > mapa.ancho || caja.y + caja.alto > mapa.alto;
        if (fuera) fallas.push([semilla, poblacion, 'vivienda fuera de la zona nueva', caja]);
        if (choca(caja, camino.horizontal) || choca(caja, cajaEstanque(estanque))) fallas.push([semilla, poblacion, 'sobre el camino', caja]);
        if (cajas.some((otra, j) => j !== i && choca(caja, otra))) fallas.push([semilla, poblacion, 'choque', caja]);
      });
      // Determinista y estable: crecer no mueve las viviendas que ya estaban.
      assert.deepEqual(viviendasDe(semilla, poblacion), viviendas);
      assert.deepEqual(viviendasDe(semilla, poblacion + 4).slice(0, viviendas.length), viviendas);
    }
  }
  assert.deepEqual(fallas.slice(0, 5), []);
});
