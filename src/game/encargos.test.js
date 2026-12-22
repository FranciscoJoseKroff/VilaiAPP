import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { encargosDelAnio, entregarEncargo, premioEncargo } from './encargos.js';

const require = createRequire(import.meta.url);
const back = require('../../backend/src/utils/villageDefaults.js');
const { evaluarAldea } = require('../../backend/src/utils/antiTrampas.js');
const catalogo = {
  encargos: back.ENCARGOS, tiposEdificio: back.TIPOS_EDIFICIO, capacidadesBase: back.CAPACIDADES_BASE, arbol: back.ARBOL_INVESTIGACION,
};
const TODOS = ['aserradero', 'granja', 'molino', 'horno', 'mina', 'centroInvestigacion'];
const aldea = (cambios = {}, tipos = TODOS, nivel = 3) => ({
  _id: 'aldea-encargos',
  ciclo: { dia: 5, segundos: 0 },
  recursos: { madera: 100.5, comida: 200, oro: 0, trigo: 100, harina: 100, pan: 100, hierro: 50 },
  puntosInvestigacion: 7,
  edificios: tipos.map((tipoId) => ({ tipoId, nivel: tipoId === 'aserradero' ? nivel : 1 })),
  ...cambios,
});
const listar = (estado) => encargosDelAnio(estado, catalogo);

test('misma aldea y año dan los mismos 2; cambian con los años y salen los 8', () => {
  assert.deepEqual(listar(aldea()), listar(structuredClone(aldea())));
  const vistos = new Set();
  for (let dia = 2; dia < 60; dia += 1) {
    const lista = listar(aldea({ ciclo: { dia } }));
    assert.equal(lista.length, 2);
    lista.forEach((encargo) => vistos.add(encargo.id));
  }
  assert.equal(vistos.size, 8);
});

test('sin catálogo, sin aserradero o en el año 1 no hay encargos', () => {
  assert.deepEqual(encargosDelAnio(aldea(), {}), []);
  assert.deepEqual(encargosDelAnio(null, catalogo), []);
  assert.deepEqual(listar(aldea({ ciclo: { dia: 1 } })), []);
  assert.deepEqual(listar(aldea({}, ['granja'])), []);
  assert.deepEqual(listar(aldea({}, ['aserradero'])).map((encargo) => encargo.id), ['orfebre']);
});

test('no se ofrece un encargo que pide más de lo que cabe', () => {
  for (let dia = 2; dia < 60; dia += 1) {
    for (const { pide } of listar(aldea({ ciclo: { dia } }, TODOS, 22))) {
      for (const [recurso, cantidad] of Object.entries(pide)) assert.ok(cantidad <= back.CAPACIDADES_BASE[recurso], `${recurso}: ${cantidad}`);
    }
  }
});

test('cada encargo cobra lo pedido, paga lo prometido y se entrega una sola vez', () => {
  for (const { id, pide, da, requiere } of back.ENCARGOS) {
    // Con solo ese encargo en el catálogo no hay que buscar el año en que toca.
    const uno = { ...catalogo, encargos: back.ENCARGOS.filter((encargo) => encargo.id === id) };
    const antes = aldea({}, ['aserradero', requiere].filter((tipo, i, lista) => lista.indexOf(tipo) === i));
    const copia = structuredClone(antes);
    const despues = entregarEncargo(antes, id, uno);
    assert.deepEqual(antes, copia);
    const esperado = { ...antes.recursos };
    for (const [recurso, cantidad] of Object.entries(pide)) esperado[recurso] -= cantidad * 3;
    const { puntosInvestigacion = 0, ...recursos } = da;
    for (const [recurso, cantidad] of Object.entries(recursos)) esperado[recurso] += cantidad * 3;
    assert.deepEqual(despues.recursos, esperado);
    assert.equal(despues.puntosInvestigacion, 7 + puntosInvestigacion * 3);
    assert.deepEqual(despues.encargos, { anio: 5, hechos: [id] });
    assert.equal(entregarEncargo(despues, id, uno), null);
    assert.equal(encargosDelAnio(despues, uno)[0].entregado, true);
    // Al año siguiente vuelve a contar como pendiente.
    assert.equal(encargosDelAnio({ ...despues, ciclo: { dia: 6 } }, uno)[0].entregado, false);
  }
});

test('no se entrega sin recursos ni algo que no está en la oferta', () => {
  const [primero] = listar(aldea());
  assert.equal(entregarEncargo(aldea({ recursos: {} }), primero.id, catalogo), null);
  const fuera = back.ENCARGOS.find((encargo) => !listar(aldea()).some((item) => item.id === encargo.id));
  assert.equal(entregarEncargo(aldea(), fuera.id, catalogo), null);
});

test('tras 2 entregas, construir algo nuevo no ofrece un tercero ni mueve las filas', () => {
  let estado = aldea({}, ['aserradero', 'granja']);
  const oferta = listar(estado).map((encargo) => encargo.id);
  assert.equal(oferta.length, 2);
  for (const id of [...oferta].reverse()) estado = entregarEncargo(estado, id, catalogo);
  const lista = listar({ ...estado, edificios: [...estado.edificios, { tipoId: 'mina', nivel: 1 }, { tipoId: 'horno', nivel: 1 }] });
  assert.deepEqual(lista.map((encargo) => [encargo.id, encargo.entregado]), oferta.map((id) => [id, true]));
});

test('con el almacén casi lleno avisa lo que sobra y el servidor acepta el guardado', () => {
  const caravana = { ...catalogo, encargos: back.ENCARGOS.filter((encargo) => encargo.id === 'caravana') };
  const llena = aldea({ recursos: { ...aldea().recursos, madera: 240 } });
  const [encargo] = encargosDelAnio(llena, caravana);
  assert.deepEqual(premioEncargo(llena, encargo, caravana).sobrante, { madera: 8 });
  const despues = entregarEncargo(llena, 'caravana', caravana);
  assert.equal(despues.recursos.madera, 250);
  assert.deepEqual(evaluarAldea(despues, { ...llena, ultimoGuardado: new Date() }), { rechazo: null, marcarSospechosa: false });
});
