import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { decidir, evaluarOpciones } from './cerebro.js';

const require = createRequire(import.meta.url);
const d = require('../../backend/src/utils/villageDefaults.js');
const cerebroBack = require('../../backend/src/utils/cerebro.js');

const catalogo = {
  capacidadesBase: d.CAPACIDADES_BASE, objetivosIA: d.OBJETIVOS_IA, topeObjetivo: d.TOPE_OBJETIVO,
  arbol: d.ARBOL_INVESTIGACION, edades: d.EDADES, estaciones: d.ESTACIONES, tiposEdificio: d.TIPOS_EDIFICIO,
  rasgosAldeano: d.RASGOS_ALDEANO,
};
const aldea = (recursos, aldeanos, extra = {}) => ({
  recursos: { madera: 0, comida: 0, hierro: 0, pan: 0, ...recursos }, edificios: [], ciclo: { segundos: 10, dia: 1 },
  edad: { id: 'calma' }, eventoNocturno: { tipo: null }, tecnologias: {}, aldeanos, ...extra,
});
const aldeano = (rasgos, trabajo = 'libre') => ({ trabajo, rasgo: 'polivalente', modoTrabajo: 'automatico', rasgos });

test('la suma de los factores sigue siendo el puntaje, y front y back coinciden', () => {
  const caso = aldea({ madera: 40, comida: 60 }, [aldeano(['sociable', 'gloton']), aldeano([], 'lenador')]);
  const opciones = evaluarOpciones(caso, caso.aldeanos[0], 0, catalogo);
  for (const opcion of opciones) {
    const suma = Object.values(opcion.factores).reduce((t, v) => t + v, 0);
    assert(Math.abs(suma - opcion.puntaje) < 1e-9, opcion.trabajo);
    assert('caracter' in opcion.factores);
  }
  assert.deepEqual(opciones, cerebroBack.evaluarOpciones(caso, caso.aldeanos[0], 0, catalogo));
});

test('sin necesidad, el carácter no empuja a trabajar (glotón y trabajador con almacenes llenos)', () => {
  const lleno = { madera: 250, comida: 250 };
  for (const rasgos of [['gloton', 'valiente'], ['trabajador', 'sociable']]) {
    const caso = aldea(lleno, [aldeano(rasgos)]);
    const resultado = decidir(caso, caso.aldeanos[0], 0, catalogo);
    assert.equal(resultado.eleccion.trabajo, 'libre', rasgos.join('+'));
    assert(resultado.opciones.every((o) => o.factores.caracter === 0));
  }
});

test('un aldeano sin carácter decide exactamente igual que antes de A1', () => {
  const caso = aldea({ madera: 40, comida: 60 }, [aldeano([])]);
  const opciones = evaluarOpciones(caso, caso.aldeanos[0], 0, catalogo);
  assert(opciones.every((o) => o.factores.caracter === 0));
});

test('el inquieto cambia de oficio más que los demás, pero no en cada decisión', () => {
  // 100 decisiones seguidas (cada 10 s) con dos oficios igual de necesarios: su punto más inestable.
  const cambios = (rasgos) => {
    let trabajo = 'libre';
    let total = 0;
    for (let i = 0; i < 100; i += 1) {
      const caso = aldea({ madera: 52, comida: 50 }, [{ ...aldeano(rasgos, trabajo), _id: 'inquieto' }], { ciclo: { segundos: (i * 10) % 180, dia: 1 + Math.floor(i / 18) } });
      const elegido = decidir(caso, caso.aldeanos[0], 0, catalogo).eleccion.trabajo;
      if (i > 0 && elegido !== trabajo) total += 1;
      trabajo = elegido;
    }
    return total;
  };
  const inquieto = cambios(['inquieto', 'sociable']);
  const tranquilo = cambios(['sociable', 'gloton']);
  assert(inquieto > tranquilo, `inquieto ${inquieto} vs tranquilo ${tranquilo}`);
  // Con inercia × 0,5 y variedad × 2 cambia ~23 de 99 veces aquí; con × 0 y × 3 eran 51 (casi siempre).
  assert(inquieto < 40, `cambió ${inquieto} de 99 veces`);
});

test('A1b: iaBonoRasgo de la investigación suma al factor de especialidad (front y back iguales)', () => {
  // Nodo de prueba: hoy ningún nodo del árbol real usa iaBonoRasgo (lo traerá "mentores", T4).
  const arbol = [...catalogo.arbol, { id: 'mentoresPrueba', efectos: [{ tipo: 'iaBonoRasgo', valor: 0.05 }] }];
  const conArbol = { ...catalogo, arbol };
  const maderero = { ...aldeano([]), rasgo: 'maderero' };
  const factorRasgo = (tecnologias) => {
    const caso = aldea({ madera: 40, comida: 60 }, [maderero], { tecnologias });
    const lenador = evaluarOpciones(caso, maderero, 0, conArbol).find((o) => o.trabajo === 'lenador');
    assert.deepEqual(lenador, cerebroBack.evaluarOpciones(caso, maderero, 0, conArbol).find((o) => o.trabajo === 'lenador'));
    return lenador.factores.rasgo;
  };
  assert.equal(factorRasgo({}), 0.28);
  assert(Math.abs(factorRasgo({ mentoresPrueba: 2 }) - 0.38) < 1e-9);
});

test('la especialidad empuja a trabajar mientras quepa el recurso, no con el almacén lleno', () => {
  const hortelano = { ...aldeano([]), rasgo: 'hortelano' };
  const opcionAgricultor = (comida) => {
    const caso = aldea({ madera: 250, comida }, [hortelano]);
    const resultado = decidir(caso, hortelano, 0, catalogo);
    assert.deepEqual(resultado, cerebroBack.decidir(caso, hortelano, 0, catalogo));
    return { eleccion: resultado.eleccion.trabajo, rasgo: resultado.opciones.find((o) => o.trabajo === 'agricultor').factores.rasgo };
  };
  // Sobre el objetivo de la IA (40 % de 250) pero con espacio: sigue cultivando.
  assert.deepEqual(opcionAgricultor(200), { eleccion: 'agricultor', rasgo: 0.28 });
  // Granero lleno: descansa.
  assert.deepEqual(opcionAgricultor(250), { eleccion: 'libre', rasgo: 0 });
});
