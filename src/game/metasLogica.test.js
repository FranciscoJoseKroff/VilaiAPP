import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoMetas } from '../metas/metas.js';
import { elegirMetaDestacada, esperaDeMeta, estadosDeMetas, idsReclamadas, leerEstadosGuardados, marcarCumplidas, progresoMeta, sugerenciasDinamicas } from './metasLogica.js';

const meta = (id) => catalogoMetas.find((item) => item.id === id);
const conMadera = { recursos: { madera: 210.7 }, edificios: [], aldeanos: [] };

test('una meta reclamada sigue reclamada al reabrir, aunque la aldea la cumpla', () => {
  const primera = marcarCumplidas(leerEstadosGuardados(null), conMadera);
  assert.equal(primera['juntar-madera-200'], 'lista');
  const guardado = JSON.stringify({ ...primera, 'juntar-madera-200': 'reclamada' });
  const reabierta = marcarCumplidas(leerEstadosGuardados(guardado), conMadera);
  assert.equal(reabierta['juntar-madera-200'], 'reclamada');
});

test('la aldea manda en lo cobrado: un premio rechazado vuelve a estar listo y otro teléfono no lo cobra de nuevo', () => {
  const guardados = leerEstadosGuardados('{"juntar-madera-200":"reclamada","aldeanos-8":"lista"}');
  assert.deepEqual(idsReclamadas(guardados), ['juntar-madera-200']);
  const rechazado = estadosDeMetas(guardados, []);
  assert.equal(rechazado['juntar-madera-200'], 'lista');
  assert.equal(rechazado['casa-nivel-3'], 'activa');
  const otroTelefono = estadosDeMetas(marcarCumplidas(leerEstadosGuardados(null), conMadera), ['juntar-madera-200', 'id-antiguo']);
  assert.equal(otroTelefono['juntar-madera-200'], 'reclamada');
  assert.equal(otroTelefono['id-antiguo'], undefined);
});

test('la primera meta se puede pagar al empezar y la segunda pide la casa', () => {
  const [aserradero, casa] = catalogoMetas;
  const juego = {
    aldea: { recursos: { madera: 20, comida: 0 }, edificios: [], aldeanos: [] },
    catalogo: { tiposEdificio: { aserradero: { costoBase: { madera: 20 } }, casa: { costoBase: { madera: 25, comida: 10 } } } },
    costosMejora: {}, produccion: {}, capacidades: { madera: 250, comida: 250 },
  };
  assert.equal(aserradero.id, 'primer-aserradero');
  assert.equal(esperaDeMeta(aserradero, juego).estado, 'alcanza');
  assert.equal(casa.id, 'primera-casa');
  assert.equal(progresoMeta(casa, { edificios: [{ tipoId: 'casa', nivel: 1 }] }).cumplida, true);
});

test('una meta lista no vuelve atrás y sin cambios se devuelve el mismo objeto', () => {
  const estados = leerEstadosGuardados('{"juntar-madera-200":"lista"}');
  assert.equal(marcarCumplidas(estados, { recursos: { madera: 0 } }), estados);
  assert.equal(estados['juntar-madera-200'], 'lista');
});

test('lo guardado dañado o con valores raros no rompe la carga', () => {
  for (const texto of [null, 'null', '{roto', '{"casa-nivel-3":"otro"}']) {
    assert.equal(leerEstadosGuardados(texto)['casa-nivel-3'], 'activa');
  }
});

test('la destacada es la que se puede reclamar; si no hay, una principal', () => {
  const metas = catalogoMetas.map((item) => ({ ...item }));
  assert.equal(elegirMetaDestacada(metas).id, 'primer-aserradero');
  metas.find(({ id }) => id === 'juntar-madera-200').estado = 'lista';
  assert.equal(elegirMetaDestacada(metas).id, 'juntar-madera-200');
  metas.find(({ id }) => id === 'metalurgia').estado = 'lista';
  assert.equal(elegirMetaDestacada(metas).id, 'metalurgia');
  assert.equal(elegirMetaDestacada([]), null);
});

test('el progreso se muestra sin decimales', () => {
  assert.equal(progresoMeta(meta('juntar-madera-200'), { recursos: { madera: 123.4 } }).actual, 123);
  assert.equal(progresoMeta(meta('juntar-madera-200'), { recursos: { madera: 199.9 } }).cumplida, false);
});

test('esperaDeMeta estima recursos y edificios, y nada más', () => {
  const juego = {
    aldea: { recursos: { madera: 0, comida: 250 }, edificios: [{ tipoId: 'casa', nivel: 1 }], aldeanos: [] },
    catalogo: { tiposEdificio: { casa: { costoBase: { madera: 25 } }, centroInvestigacion: { costoBase: { madera: 30 } } } },
    costosMejora: { casa: { nivel: 1, costo: { madera: 40 } } },
    produccion: { madera: 1, comida: 250 },
    capacidades: { madera: 250, comida: 250 },
  };
  assert.equal(esperaDeMeta(meta('juntar-madera-200'), juego).segundos, 200);
  assert.equal(esperaDeMeta(meta('juntar-comida-300'), juego).estado, 'noCabe');
  assert.equal(esperaDeMeta(meta('casa-nivel-3'), juego).segundos, 40);
  assert.equal(esperaDeMeta(meta('centro-investigacion'), juego).segundos, 30);
  assert.equal(esperaDeMeta(meta('casa-nivel-3'), { ...juego, costosMejora: {} }), null);
  for (const id of ['aldeanos-8', 'cadena-pan', 'metalurgia']) assert.equal(esperaDeMeta(meta(id), juego), null);
});

test('«Mejorar la producción» mira la tasa, no las reservas', () => {
  const aldea = { recursos: { madera: 100, comida: 100, oro: 50 }, aldeanos: [{}, {}, {}] };
  const capacidades = { madera: 250, comida: 250, oro: 100 };
  const sugiere = (a, siguiente) => sugerenciasDinamicas(a, capacidades, siguiente).some(({ id }) => id === 'mejorar-produccion');
  assert.equal(sugiere(aldea, { madera: 102, comida: 99, oro: 50 }), true);
  assert.equal(sugiere(aldea, { madera: 100.2, comida: 100.2, oro: 50 }), false);
  assert.equal(sugiere(aldea, { madera: 102, comida: 102, oro: 50 }), false);
  // Todo lleno: la tasa es 0 por falta de espacio, no por producir poco.
  assert.equal(sugiere({ ...aldea, recursos: capacidades }, capacidades), false);
});
