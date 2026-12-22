import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { razonPrincipal } from './format.js';
import { OPCIONES_PREGON, aplicarPregon, avisoPregon, hayAdultos, textoCinta, textoResultado, textoVigente } from './pregon.js';

const require = createRequire(import.meta.url);
const d = require('../../backend/src/utils/villageDefaults.js');
const cerebroBack = require('../../backend/src/utils/cerebro.js');

const catalogo = {
  capacidadesBase: d.CAPACIDADES_BASE, objetivosIA: d.OBJETIVOS_IA, topeObjetivo: d.TOPE_OBJETIVO,
  arbol: d.ARBOL_INVESTIGACION, edades: d.EDADES, estaciones: d.ESTACIONES, tiposEdificio: d.TIPOS_EDIFICIO,
  rasgosAldeano: d.RASGOS_ALDEANO,
};
const persona = (id, extra = {}) => ({
  _id: id, nombre: id, edadAnios: 30, esperanza: 80, trabajo: 'agricultor', modoTrabajo: 'automatico',
  rasgo: 'polivalente', rasgos: ['trabajador'], ...extra,
});
const aldea = (extra = {}) => ({
  _id: 'p', recursos: { madera: 60, comida: 60, pan: 0, hierro: 0 }, edificios: [], ciclo: { dia: 2, segundos: 20 },
  edad: { id: 'calma' }, eventoNocturno: { tipo: null }, tecnologias: {}, pregon: null, aldeanos: [persona('a')], ...extra,
});

test('las opciones son las que acepta el servidor, más ninguna', () => {
  assert.deepEqual(OPCIONES_PREGON.map((o) => o.oficio), [...d.OFICIOS_PREGON, null]);
});

test('al anunciar deciden en el acto y se cuentan solo los adultos en automático', () => {
  // Con más madera que comida, sin pregón se quedarían en la granja.
  const antes = aldea({ recursos: { madera: 90, comida: 60, pan: 0, hierro: 0 }, aldeanos: [
    persona('a'), persona('b'),
    persona('fijo', { modoTrabajo: 'manual' }),
    persona('nino', { edadAnios: 3, trabajo: 'libre' }),
  ] });
  const copia = structuredClone(antes);
  const r = aplicarPregon(antes, 'lenador', catalogo);
  assert.deepEqual(antes, copia, 'no cambia la aldea original');
  assert.equal(r.aldea.pregon, 'lenador');
  assert.equal(r.adultos, 2);
  assert.equal(r.cambiaron, r.aldea.aldeanos.slice(0, 2).filter((x) => x.trabajo !== 'agricultor').length);
  assert.ok(r.cambiaron > 0);
  assert.equal(r.aldea.aldeanos[2].trabajo, 'agricultor');
  assert.equal(r.aldea.aldeanos[3].trabajo, 'libre');
});

test('no se cuenta a quien iba a cambiar de todos modos', () => {
  const r = aplicarPregon(aldea({ recursos: { madera: 0, comida: 200, pan: 0, hierro: 0 } }), 'lenador', catalogo);
  assert.equal(r.aldea.aldeanos[0].trabajo, 'lenador');
  assert.equal(r.cambiaron, 0);
});

test('repetir el vigente, un oficio inválido o la mina sin Mina no hacen nada', () => {
  const { aldea: sonando } = aplicarPregon(aldea(), 'lenador', catalogo);
  assert.equal(aplicarPregon(sonando, 'lenador', catalogo), null);
  assert.equal(aplicarPregon(aldea(), null, catalogo), null);
  assert.equal(aplicarPregon(aldea({ pregon: undefined }), null, catalogo), null);
  assert.equal(aplicarPregon(aldea(), 'guardia', catalogo), null);
  assert.equal(aplicarPregon(aldea(), 'minero', catalogo), null);
  assert.equal(aplicarPregon(null, 'lenador', catalogo), null);
  assert.equal(aplicarPregon(sonando, null, catalogo).aldea.pregon, null);
});

test('avisos y textos de cada estado', () => {
  const conMina = aldea({ edificios: [{ tipoId: 'mina', nivel: 1 }] });
  assert.equal(avisoPregon(aldea(), 'minero').impide, true);
  assert.equal(avisoPregon(conMina, 'minero').impide, false);
  assert.equal(avisoPregon({ ...conMina, recursos: { pan: 1 } }, 'minero'), null);
  assert.equal(avisoPregon(aldea(), 'lenador'), null);

  const lena = aldea({ pregon: 'lenador' });
  assert.equal(textoResultado(lena, { cambiaron: 1, adultos: 4 }), '1 de 4 cambió de oficio.');
  assert.equal(textoResultado(lena, { cambiaron: 2, adultos: 4 }), '2 de 4 cambiaron de oficio.');
  assert.match(textoResultado(lena, { cambiaron: 0, adultos: 4 }), /^Nadie cambió por ahora/);
  assert.match(textoResultado(lena, { cambiaron: 0, adultos: 0 }), /oficio fijo/);
  assert.match(textoResultado({ ...conMina, pregon: 'minero' }, { cambiaron: 1, adultos: 4 }), /^Sin pan/);
  assert.equal(textoResultado(aldea(), { cambiaron: 0, adultos: 4 }), 'El pregonero guarda silencio.');

  assert.match(textoVigente(lena), /hasta que lo cambies/);
  assert.match(textoVigente(aldea({ aldeanos: [persona('a', { modoTrabajo: 'manual' })] })), /oficio fijo/);
  assert.equal(hayAdultos(aldea({ aldeanos: [persona('a', { edadAnios: 2 })] })), false);

  assert.equal(textoCinta('lenador', 2), 'Pregón: leña · 2 encargos');
  assert.equal(textoCinta('minero', 1), 'Pregón: mina · 1 encargo');
  assert.equal(textoCinta('agricultor'), 'Pregón: cosecha');
  assert.equal(textoCinta(null, 2), 'Encargos del año: 2 por entregar');
  assert.equal(textoCinta(undefined), 'Sin pregón · elige qué pedir');
});

test('«Oyó el pregón» solo si fue decisivo, igual que el pensamiento', () => {
  const opcion = (trabajo, factores) => ({
    trabajo, factores, puntaje: Object.values(factores).reduce((total, valor) => total + valor, 0),
  });
  const decision = (...opciones) => ({ elegida: opciones[0].trabajo, libre: false, opciones });
  const sinDecidir = decision(opcion('lenador', { necesidad: 0.3, pregon: 0.375 }), opcion('agricultor', { necesidad: 0.1, pregon: 0 }));
  assert.equal(razonPrincipal(sinDecidir), 'Falta madera', 'es el factor más alto, pero habría ido igual');
  assert.equal(razonPrincipal(decision(opcion('lenador', { necesidad: 0.3, pregon: 0.25 }), opcion('agricultor', { necesidad: 0.4, pregon: 0 }))), 'Oyó el pregón');
  assert.equal(razonPrincipal(decision(opcion('lenador', { necesidad: 0.1, pregon: 0.25 }))), 'Oyó el pregón', 'sin él habría quedado libre');

  let decisivos = 0;
  for (let i = 0; i < 60; i += 1) {
    const r = aplicarPregon(aldea({ recursos: { madera: i * 2, comida: 60, pan: 0, hierro: 0 }, aldeanos: [persona(`a${i}`)] }), 'lenador', catalogo);
    const [a] = r.aldea.aldeanos;
    const oyo = a.pensamientoActual.startsWith('Oí el pregón');
    assert.equal(razonPrincipal(a.decision, catalogo) === 'Oyó el pregón', oyo);
    assert.equal(!a.decision.libre && cerebroBack.esFactorDecisivo(a.decision.opciones, 'pregon'), oyo);
    decisivos += oyo ? 1 : 0;
  }
  assert.ok(decisivos > 0 && decisivos < 60, `se prueban los dos casos (${decisivos} de 60)`);
});
