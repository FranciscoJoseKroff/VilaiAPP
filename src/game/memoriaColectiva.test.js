import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { RECUERDOS_ALDEA, avanzarAnioVida, olvidarRecuerdos, recuerdoEn } from './cicloVida.js';
import { decidir, evaluarOpciones } from './cerebro.js';
import { recuerdoDeEvento } from './eventEffects.js';
import { razonPrincipal } from './format.js';

const require = createRequire(import.meta.url);
const cicloBack = require('../../backend/src/utils/cicloVida.js');
const cerebroBack = require('../../backend/src/utils/cerebro.js');
const d = require('../../backend/src/utils/villageDefaults.js');

const catalogo = {
  capacidadesBase: d.CAPACIDADES_BASE, objetivosIA: d.OBJETIVOS_IA, topeObjetivo: d.TOPE_OBJETIVO,
  arbol: d.ARBOL_INVESTIGACION, edades: d.EDADES, estaciones: d.ESTACIONES, tiposEdificio: d.TIPOS_EDIFICIO,
  rasgosAldeano: d.RASGOS_ALDEANO, eventosNocturnos: d.EVENTOS_NOCTURNOS,
};

test('memoria compartida: aprende solo de lo que faltó para defender', () => {
  const incendio = d.EVENTOS_NOCTURNOS.incendio; // defensa: 30 de madera
  assert.deepEqual(recuerdoDeEvento({ madera: 10 }, 'incendio', incendio, 12), {
    recuerdos: [{ evento: 'incendio', anio: 12, oficio: 'lenador', valor: 0.08 }],
    texto: 'la aldea recordará que faltó madera',
  });
  // Alcanzaba y se eligió no pagar: fue decisión del jugador, no un error de la aldea.
  assert.deepEqual(recuerdoDeEvento({ madera: 30 }, 'incendio', incendio, 12), { recuerdos: [], texto: null });
  const bestias = recuerdoDeEvento({ madera: 0, comida: 0 }, 'bestias', d.EVENTOS_NOCTURNOS.bestias, 3);
  assert.deepEqual(bestias.recuerdos.map((r) => r.oficio), ['lenador', 'agricultor']);
  assert.equal(bestias.texto, 'la aldea recordará que faltó madera y comida');
});

test('memoria compartida: se olvida un 30 % al año, igual en la app y el servidor', () => {
  const recuerdos = [
    { evento: 'incendio', anio: 2, oficio: 'lenador', valor: 0.08 },
    { evento: 'helada', anio: 1, oficio: 'lenador', valor: 0.001 },
    { evento: 'helada', anio: 1, oficio: 'panadero', valor: 0.08 },
  ];
  assert.deepEqual(olvidarRecuerdos(recuerdos), [{ evento: 'incendio', anio: 2, oficio: 'lenador', valor: 0.056 }]);
  const muchos = Array.from({ length: 7 }, (_, i) => ({ evento: 'helada', anio: i + 1, oficio: 'agricultor', valor: 0.08 }));
  assert.equal(olvidarRecuerdos(muchos).length, RECUERDOS_ALDEA.maximo);
  assert.equal(olvidarRecuerdos(muchos)[0].anio, 3, 'se quedan los más recientes');

  const aldea = {
    _id: 'aldea-recuerdos', recursos: { comida: 100 }, ciclo: { dia: 5 }, recuerdos,
    aldeanos: [{ _id: 'a', nombre: 'Ana', edadAnios: 30, esperanza: 80, trabajo: 'lenador' }],
  };
  const front = avanzarAnioVida(aldea, { capacidadComida: 250 });
  assert.deepEqual(front.recuerdos, [{ evento: 'incendio', anio: 2, oficio: 'lenador', valor: 0.056 }]);
  assert.deepEqual(cicloBack.avanzarAnioVida(aldea, { capacidadComida: 250 }), front);
});

test('memoria compartida: la IA suma el recuerdo (con tope) y puede cambiar la elección', () => {
  const lenadorFuerte = [0.08, 0.08].map((valor, i) => ({ evento: 'incendio', anio: i + 1, oficio: 'lenador', valor }));
  assert.equal(recuerdoEn(lenadorFuerte, 'lenador'), 0.12);
  assert.equal(recuerdoEn(lenadorFuerte, 'agricultor'), 0);

  const aldea = (recuerdos) => ({
    recursos: { madera: 0, comida: 0, hierro: 0, pan: 0 }, edificios: [], ciclo: { segundos: 10, dia: 1 },
    edad: { id: 'calma' }, eventoNocturno: { tipo: null }, tecnologias: {}, recuerdos,
    aldeanos: [{ _id: 'x', trabajo: 'libre', rasgo: 'polivalente', modoTrabajo: 'automatico', rasgos: [] }],
  });
  const sinRecuerdo = decidir(aldea(), aldea().aldeanos[0], 0, catalogo).eleccion.trabajo;
  const otro = sinRecuerdo === 'lenador' ? 'agricultor' : 'lenador';
  const conRecuerdo = aldea([{ evento: 'helada', anio: 4, oficio: otro, valor: 0.08 }]);
  const opciones = evaluarOpciones(conRecuerdo, conRecuerdo.aldeanos[0], 0, catalogo);
  assert.equal(opciones.find((o) => o.trabajo === otro).factores.recuerdo, 0.08);
  assert.equal(decidir(conRecuerdo, conRecuerdo.aldeanos[0], 0, catalogo).eleccion.trabajo, otro);
  assert.deepEqual(opciones, cerebroBack.evaluarOpciones(conRecuerdo, conRecuerdo.aldeanos[0], 0, catalogo));

  // Con el almacén lleno el recuerdo no empuja a nadie (misma condición que la especialidad).
  const lleno = { ...conRecuerdo, recursos: { ...conRecuerdo.recursos, madera: 250, comida: 250 } };
  const opcionesLleno = evaluarOpciones(lleno, lleno.aldeanos[0], 0, catalogo);
  assert.equal(opcionesLleno.find((o) => o.trabajo === otro).factores.recuerdo, 0);
});

test('memoria compartida: el resumen nombra el desastre que recuerda', () => {
  const decision = {
    elegida: 'lenador', libre: false,
    opciones: [{ trabajo: 'lenador', factores: { necesidad: 0, recuerdo: 0.08, variedad: 0.01 } }],
  };
  const recuerdos = [{ evento: 'incendio', anio: 12, oficio: 'lenador', valor: 0.08 }];
  assert.equal(razonPrincipal(decision, catalogo, recuerdos), 'Recuerda: Incendio (año 12)');
  assert.equal(razonPrincipal(decision, catalogo), 'La aldea recuerda un desastre');
});
