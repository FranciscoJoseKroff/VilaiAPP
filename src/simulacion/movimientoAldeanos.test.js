// Regresión (QA del 2 de diciembre de 2026): los aldeanos se quedaban en fila donde aparecían
// (vagar no los movía) y los trabajadores iban todos al mismo punto, que ni siquiera era el edificio.
import assert from 'node:assert/strict';
import test from 'node:test';
import { crearAldeanoVida, posicionEdificio } from './mundo.js';
import { crearStoreAldeanos } from './villagerStore.js';
import { puestoDeTrabajo, simularAldeanos } from './simularAldeanos.js';
import { aleatorio, semillaDe } from '../game/tiempo.js';

// Determinista: misma clave y paso, mismo valor entre -5 y 5 (igual forma que mundo.random en useAldea).
const randomDe = (paso) => (clave) => aleatorio(semillaDe(clave), String(paso.valor)) * 10 - 5;
const aserradero = { _id: 'a1', tipoId: 'aserradero', x: 0, y: 0, nivel: 1, completo: true };

test('el puesto de trabajo queda frente al edificio dibujado y cada trabajador tiene uno distinto', () => {
  const objetivo = { edificio: aserradero, indice: 0 };
  const dibujo = posicionEdificio(aserradero, 0);
  const puestos = [0, 1, 2, 3, 4].map((puesto) => puestoDeTrabajo(objetivo, puesto));
  assert.equal(new Set(puestos.map((p) => `${p.x}:${p.y}`)).size, puestos.length);
  for (const p of puestos) {
    assert.ok(Math.abs(p.x - dibujo.x) < 60, `x ${p.x} lejos del edificio en ${dibujo.x}`);
    assert.ok(p.y < dibujo.y && dibujo.y - p.y < 80, `y ${p.y} no queda frente a ${dibujo.y}`);
  }
});

test('dos leñadores llegan al aserradero sin quedar uno encima del otro', () => {
  const base = ['1', '2'].map((id, indice) => crearAldeanoVida({ id, nombre: `L${id}`, trabajo: 'lenador' }, indice));
  // Ánimo bajo 55: así no eligen socializar y ambos van a trabajar.
  for (const aldeano of base) aldeano.necesidades = { hambre: 0, energia: 100, animo: 50 };
  const store = crearStoreAldeanos(base);
  const paso = { valor: 0 };
  const mundo = { edificios: [aserradero], recursos: { comida: 100 }, hora: 50, random: randomDe(paso) };
  for (let tick = 0; tick < 400; tick += 1) {
    paso.valor = tick;
    simularAldeanos(store, mundo, 0.1);
  }
  const [a, b] = store.getState();
  const objetivo = { edificio: aserradero, indice: 0 };
  // Al llegar se ve trabajando (antes la rama del viaje tapaba a la de trabajar).
  assert.ok([a, b].some((aldeano) => aldeano.estadoVida === 'trabajar' || aldeano.carga > 0), 'nadie llegó a trabajar');
  assert.ok(Math.hypot(a.posicion.x - b.posicion.x, a.posicion.y - b.posicion.y) >= 10, 'quedaron encimados');
  for (const [aldeano, puesto] of [[a, 0], [b, 1]]) {
    const destino = puestoDeTrabajo(objetivo, puesto);
    assert.ok(Math.hypot(aldeano.posicion.x - destino.x, aldeano.posicion.y - destino.y) <= 12, `${aldeano.nombre} no llegó a su puesto`);
  }
});

test('un aldeano sin edificio de trabajo pasea en vez de quedarse quieto, sin salir del mapa', () => {
  const aldeano = crearAldeanoVida({ id: 'v', nombre: 'Vaga', trabajo: 'libre' }, 0);
  aldeano.necesidades = { hambre: 0, energia: 100, animo: 40 };
  const inicio = { ...aldeano.posicion };
  const store = crearStoreAldeanos([aldeano]);
  const paso = { valor: 0 };
  const mundo = { edificios: [], recursos: { comida: 100 }, hora: 50, random: randomDe(paso) };
  let maximo = 0;
  for (let tick = 0; tick < 300; tick += 1) {
    paso.valor = tick;
    simularAldeanos(store, mundo, 0.1);
    const { posicion } = store.getState()[0];
    maximo = Math.max(maximo, Math.hypot(posicion.x - inicio.x, posicion.y - inicio.y));
    assert.ok(posicion.x >= 0 && posicion.x <= 760 && posicion.y >= 0 && posicion.y <= 360, 'salió del mapa');
  }
  assert.ok(maximo > 10, `apenas se movió (${maximo.toFixed(1)} px)`);
});

// Regresión: la animación de comer restaba la comida real de la aldea y el servidor no la descontaba.
test('comer es solo animación: no gasta los recursos de la aldea', () => {
  const aldeano = crearAldeanoVida({ id: 'h', nombre: 'Hambre', trabajo: 'libre' }, 0);
  aldeano.necesidades = { hambre: 90, energia: 100, animo: 50 };
  const store = crearStoreAldeanos([aldeano]);
  const paso = { valor: 0 };
  const recursos = Object.freeze({ comida: 100 });
  simularAldeanos(store, { edificios: [], recursos, hora: 50, random: randomDe(paso) }, 0.1);
  assert.equal(store.getState()[0].accion, 'comer');
  assert.ok(store.getState()[0].necesidades.hambre < 90, 'comer quita el hambre');
});
