import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { MEMORIA_OFICIO, avanzarAnioVida, memoriaTrasAnio } from './cicloVida.js';
import { decidir, evaluarOpciones } from './cerebro.js';

const require = createRequire(import.meta.url);
const cicloBack = require('../../backend/src/utils/cicloVida.js');
const cerebroBack = require('../../backend/src/utils/cerebro.js');
const d = require('../../backend/src/utils/villageDefaults.js');

const capacidades = { madera: 250, comida: 250, hierro: 100 };
const vacia = { lenador: 0, agricultor: 0, minero: 0, guardia: 0 };

test('memoria por oficio: baja si el almacén terminó lleno, sube si terminó escaso', () => {
  assert.deepEqual(memoriaTrasAnio({ trabajo: 'lenador' }, { madera: 245 }, capacidades), { ...vacia, lenador: -0.04 });
  assert.deepEqual(memoriaTrasAnio({ trabajo: 'agricultor' }, { comida: 20 }, capacidades), { ...vacia, agricultor: 0.04 });
  // Entre 25 % y 95 % no hay lección; libre, guardia o sin capacidad conocida solo olvidan.
  assert.deepEqual(memoriaTrasAnio({ trabajo: 'lenador' }, { madera: 125 }, capacidades), vacia);
  assert.deepEqual(memoriaTrasAnio({ trabajo: 'libre', memoria: { minero: 0.1 } }, {}, capacidades), { ...vacia, minero: 0.07 });
  assert.deepEqual(memoriaTrasAnio({ trabajo: 'lenador', memoria: { lenador: 0.1 } }, { madera: 0 }), { ...vacia, lenador: 0.07 });
});

test('memoria por oficio: olvida un 30 % al año y nunca pasa el tope', () => {
  let aldeano = { trabajo: 'agricultor' };
  for (let anio = 0; anio < 30; anio += 1) {
    aldeano = { ...aldeano, memoria: memoriaTrasAnio(aldeano, { comida: 0 }, capacidades) };
    assert.ok(aldeano.memoria.agricultor <= MEMORIA_OFICIO.tope);
  }
  // Con 0,04 por año y 30 % de olvido se estabiliza cerca de 0,04 / 0,3 ≈ 0,12: el tope.
  assert.equal(aldeano.memoria.agricultor, 0.12);
  aldeano = { trabajo: 'libre', memoria: aldeano.memoria };
  for (let anio = 0; anio < 20; anio += 1) aldeano = { ...aldeano, memoria: memoriaTrasAnio(aldeano, {}, capacidades) };
  assert.equal(aldeano.memoria.agricultor, 0, 'sin práctica se olvida del todo');
  // Un valor guardado fuera de rango (trampa o error) se recorta al tope antes de olvidar.
  assert.equal(memoriaTrasAnio({ trabajo: 'libre', memoria: { minero: 9 } }, {}, capacidades).minero, 0.084);
});

test('memoria por oficio: el año la actualiza igual en la app y en el servidor', () => {
  const aldea = {
    _id: 'aldea-memoria',
    recursos: { madera: 250, comida: 10 },
    ciclo: { dia: 4 },
    aldeanos: [
      { _id: 'a', nombre: 'Ana', edadAnios: 30, esperanza: 80, trabajo: 'lenador' },
      { _id: 'b', nombre: 'Beto', edadAnios: 30, esperanza: 80, trabajo: 'agricultor', memoria: { minero: 0.05 } },
    ],
  };
  const front = avanzarAnioVida(aldea, { capacidadComida: 250, capacidades });
  assert.deepEqual(front.aldeanos[0].memoria, { ...vacia, lenador: -0.04 });
  assert.deepEqual(front.aldeanos[1].memoria, { ...vacia, agricultor: 0.04, minero: 0.035 });
  assert.deepEqual(cicloBack.avanzarAnioVida(aldea, { capacidadComida: 250, capacidades }), front);
});

test('memoria por oficio: la IA la suma como factor y puede cambiar la elección', () => {
  const catalogo = {
    capacidadesBase: d.CAPACIDADES_BASE, objetivosIA: d.OBJETIVOS_IA, topeObjetivo: d.TOPE_OBJETIVO,
    arbol: d.ARBOL_INVESTIGACION, edades: d.EDADES, estaciones: d.ESTACIONES, tiposEdificio: d.TIPOS_EDIFICIO,
    rasgosAldeano: d.RASGOS_ALDEANO,
  };
  const aldea = (memoria) => ({
    recursos: { madera: 0, comida: 0, hierro: 0, pan: 0 }, edificios: [], ciclo: { segundos: 10, dia: 1 },
    edad: { id: 'calma' }, eventoNocturno: { tipo: null }, tecnologias: {},
    aldeanos: [{ _id: 'x', trabajo: 'libre', rasgo: 'polivalente', modoTrabajo: 'automatico', rasgos: [], memoria }],
  });
  const sinMemoria = decidir(aldea(), aldea().aldeanos[0], 0, catalogo).eleccion.trabajo;
  const otro = sinMemoria === 'lenador' ? 'agricultor' : 'lenador';
  const conMemoria = aldea({ [sinMemoria]: -0.12, [otro]: 0.12 });
  const opciones = evaluarOpciones(conMemoria, conMemoria.aldeanos[0], 0, catalogo);
  assert.equal(opciones.find((o) => o.trabajo === otro).factores.memoria, 0.12);
  assert.equal(decidir(conMemoria, conMemoria.aldeanos[0], 0, catalogo).eleccion.trabajo, otro);
  assert.deepEqual(opciones, cerebroBack.evaluarOpciones(conMemoria, conMemoria.aldeanos[0], 0, catalogo));
});
