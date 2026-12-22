import test from 'node:test';
import assert from 'node:assert/strict';
import { VISITA_NUEVA, cintaDePaso, conTope, crearRecorrido, pasoRecorrido, resumenVisita, sumarToque, vistaRecorrido } from './recorrido.js';

const visita = { ...VISITA_NUEVA, anio: 25 };
const aldea = (segundos, dia = 25, tipo = null) => ({ ciclo: { segundos, dia }, eventoNocturno: { tipo, dia: 25 } });

test('el paso sale del estado de la aldea y de lo que hizo la persona', () => {
  assert.equal(pasoRecorrido(aldea(40), visita), 'decidir');
  assert.equal(pasoRecorrido(aldea(50), { ...visita, eligio: true }), 'mirar');
  assert.equal(pasoRecorrido(aldea(50), { ...visita, eligio: true, miro: true }), 'esperar');
  assert.equal(pasoRecorrido(aldea(120, 25, 'helada'), visita), 'evento');
  assert.equal(pasoRecorrido(aldea(121), visita), 'pasar', 'si no eligió, no se le reclama');
  assert.equal(pasoRecorrido(aldea(3, 26, 'helada'), visita), 'evento', 'el año nuevo espera a que resuelva');
  assert.equal(pasoRecorrido(aldea(3, 26), visita), 'cierre');
});

test('la cinta de cada paso trae texto y solo se toca cuando hace algo', () => {
  const acciones = ['decidir', 'mirar', 'esperar', 'evento', 'pasar', 'cierre'].map((paso) => {
    const cinta = cintaDePaso(paso, aldea(150), visita);
    assert.ok(cinta.texto && cinta.icono);
    return cinta.accion;
  });
  assert.deepEqual(acciones, ['pregon', undefined, undefined, undefined, undefined, 'siguiente']);
  assert.equal(cintaDePaso('pasar', aldea(150), visita).avance, 0.5);
});

test('una sola hoja a la vez; la salida del autor gana también en la Bienvenida', () => {
  assert.equal(vistaRecorrido({ hoja: null, visita: null }), 'bienvenida');
  assert.equal(vistaRecorrido({ hoja: 'salida', visita: null }), 'salida');
  assert.equal(vistaRecorrido({ hoja: 'menu', visita, paso: 'cierre' }), 'menu');
  assert.equal(vistaRecorrido({ hoja: null, visita, paso: 'cierre' }), 'cierre');
  assert.equal(vistaRecorrido({ hoja: null, visita: { ...visita, cerrada: true }, paso: 'cierre' }), null);
  assert.equal(vistaRecorrido({ hoja: null, visita, paso: 'mirar' }), null);
});

test('el cierre cuenta la elección y el evento de ese año', () => {
  const cronica = [
    { anio: 24, tipo: 'evento', texto: 'viejo' },
    { anio: 25, tipo: 'evento', texto: 'Helada invernal: el poblado defendió el invierno, sin daños' },
    { anio: 25, tipo: 'evento', texto: 'Helada invernal: recuerdo.' },
  ];
  assert.deepEqual(resumenVisita({ cronica }, visita), ['Dejaste que cada uno decidiera.', cronica[1].texto]);
  const con = (cambios) => resumenVisita({}, { ...visita, ...cambios });
  assert.deepEqual(con({ oficio: 'lenador', cambiaron: 3 }), ['Pediste leña y 3 vecinos cambiaron de oficio.']);
  assert.deepEqual(con({ oficio: 'agricultor', cambiaron: 1 }), ['Pediste más cosecha y 1 vecino cambió de oficio.']);
  assert.deepEqual(con({ oficio: 'minero' }), ['Pediste bajar a la mina; cada vecino siguió su idea.']);
});

test('los toques del autor se cuentan solo si son seguidos', () => {
  let toques = { cantidad: 0, ultimo: 0 };
  for (const ahora of [10_000, 10_500, 11_000, 11_500, 12_000]) toques = sumarToque(toques, ahora);
  assert.equal(toques.cantidad, 5);
  assert.equal(sumarToque(toques, 15_000).cantidad, 1);
});

test('conTope corta la espera sin cancelar la petición', async () => {
  let llego = false;
  const lenta = new Promise((resolve) => setTimeout(() => { llego = true; resolve('tarde'); }, 30));
  await assert.rejects(conTope(lenta, 5));
  assert.equal(await conTope(lenta, 200), 'tarde');
  assert.equal(llego, true);
});

function almacenFalso(inicial = {}) {
  const datos = { ...inicial };
  return {
    datos,
    getItem: async (clave) => datos[clave] ?? null,
    setItem: async (clave, valor) => { datos[clave] = valor; },
    removeItem: async (clave) => { delete datos[clave]; },
  };
}

test('al reabrir se recuerda la aldea pero no la visita, y cada visitante empieza limpio', async () => {
  const almacen = almacenFalso();
  const recorrido = crearRecorrido(almacen);
  await recorrido.iniciar('a1');
  recorrido.empezarVisita(25);
  recorrido.anotar({ eligio: true, oficio: 'minero', cambiaron: 2 });
  recorrido.abrir('menu');
  recorrido.siguiente();
  assert.equal(recorrido.leer().visita, null);
  assert.equal(recorrido.leer().hoja, null);
  recorrido.empezarVisita(25);
  assert.deepEqual(recorrido.leer().visita, visita);

  const reabierto = crearRecorrido(almacen);
  await reabierto.cargar();
  assert.deepEqual(reabierto.leer(), { leido: true, aldeaId: 'a1', visita: null, hoja: null });
  await reabierto.terminar();
  assert.deepEqual(almacen.datos, {});
});

test('cerrar sesión mientras se lee el teléfono no deja el recorrido pegado', async () => {
  const recorrido = crearRecorrido(almacenFalso({ vilai_recorrido: 'a1' }));
  const lectura = recorrido.cargar();
  recorrido.terminar();
  await lectura;
  assert.equal(recorrido.leer().aldeaId, null);
});
