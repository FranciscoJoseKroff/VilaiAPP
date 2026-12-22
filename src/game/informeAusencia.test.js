import assert from 'node:assert/strict';
import { test } from 'node:test';
import { armarInformeAusencia, avisoBreve, formatearAusencia, informePendiente } from './informeAusencia.js';

const resumenTiempo = {
  segundos: 5400,
  anios: 30,
  edadAnterior: 'Edad de Calma',
  edadNueva: 'Edad de Abundancia',
  cambios: [
    { anio: 3, tipo: 'aldeano', texto: 'Llegó Rosa' },
    { anio: 5, tipo: 'etapa_vida', texto: 'Rosa ya es adulta' },
    { anio: 8, tipo: 'nacimiento', texto: 'Nació Bruno' },
    { anio: 9, tipo: 'investigacion', texto: 'Se completó Herramientas calibradas' },
    { anio: 11, tipo: 'edad', texto: 'Comienza la Edad de Abundancia' },
    { anio: 11, tipo: 'reliquia', texto: 'Se halló una reliquia entre las ruinas' },
    { anio: 20, tipo: 'fallecimiento', texto: 'Murió Aurelio' },
    { anio: 21, tipo: 'etapa_vida', texto: 'Bruno ya es joven' },
  ],
};
const resumenOffline = {
  segundosAusente: 5400,
  recursosGenerados: { madera: 120.4, comida: 0.3, oro: 8 },
  logrosDesbloqueados: ['primeraEdad'],
  alcanzoTope8h: false,
};

test('agrupa la crónica de la ausencia por secciones', () => {
  const informe = armarInformeAusencia({ resumenTiempo, resumenOffline, aldea: { eventoNocturno: { tipo: 'bestias', dia: 31 } } });
  assert.equal(informe.mostrar, true);
  assert.equal(informe.tiempo, '1 h 30 min');
  assert.equal(informe.anios, 30);
  assert.deepEqual(informe.cambioEdad, { de: 'Edad de Calma', a: 'Edad de Abundancia' });
  assert.deepEqual(informe.evento, { tipo: 'bestias', anio: 31 });
  assert.deepEqual(informe.poblacion.map((c) => c.texto), ['Llegó Rosa', 'Nació Bruno', 'Murió Aurelio']);
  assert.equal(informe.reliquias.length, 1);
  assert.deepEqual(informe.edades.map((c) => c.anio), [11]);
  assert.equal(informe.investigaciones.length, 1);
  assert.equal(informe.cambiosDeEtapa, 2);
  assert.deepEqual(informe.logros, ['primeraEdad']);
  // Las ganancias menores a 1 no se muestran como "+0".
  assert.deepEqual(informe.recursos.map((r) => r.recurso), ['madera', 'oro']);
  // Cambio de edad, 1 edad, 1 reliquia, 1 investigación, 1 logro, 3 de población y 1 línea de etapas.
  assert.equal(informe.hechos, 9);
});

test('una ausencia corta sin años no muestra el informe', () => {
  const informe = armarInformeAusencia({
    resumenTiempo: { segundos: 30, anios: 0, edadAnterior: 'Edad de Calma', edadNueva: 'Edad de Calma', cambios: [] },
    resumenOffline: { segundosAusente: 30, recursosGenerados: {} },
    aldea: { eventoNocturno: { tipo: null, dia: 0 } },
  });
  assert.equal(informe.mostrar, false);
  assert.equal(informe.cambioEdad, null);
  assert.equal(informe.evento, null);
});

test('unos segundos que cruzan el cambio de año no muestran el informe', () => {
  const informe = armarInformeAusencia({
    resumenTiempo: { segundos: 4, anios: 1, cambios: [] },
    resumenOffline: { segundosAusente: 4, recursosGenerados: {} },
  });
  assert.equal(informe.mostrar, false);
});

test('tolera respuestas antiguas sin resumenTiempo', () => {
  const informe = armarInformeAusencia({ resumenOffline: { segundosAusente: 7200, recursosGenerados: { madera: 10 } } });
  assert.equal(informe.mostrar, true);
  assert.equal(informe.anios, 0);
  assert.deepEqual(informe.poblacion, []);
});

test('avisa que la aldea está llena solo si no queda un cupo', () => {
  const llena = (poblacionMaxima) => armarInformeAusencia({ aldea: { aldeanos: [{ _id: 'a' }, { _id: 'b' }], poblacionMaxima } }).aldeaLlena;
  assert.deepEqual([llena(2), llena(3), armarInformeAusencia().aldeaLlena], [true, false, false]);
});

test('la familia que se sigue solo aparece con favorito y no cambia el resto del informe', () => {
  const aldea = { ciclo: { dia: 40 }, aldeanos: [{ linajeId: 'a', nombre: 'Ana', edadAnios: 63, padres: [] }] };
  const { familia: sinSeguir, ...resto } = armarInformeAusencia({ resumenTiempo, resumenOffline, aldea });
  const { familia, ...mismoResto } = armarInformeAusencia({ resumenTiempo, resumenOffline, aldea: { ...aldea, favorito: 'a' } });
  assert.equal(sinSeguir, null);
  assert.equal(familia.texto, 'Ana sigue aquí. Tiene 63 años.');
  assert.deepEqual(mismoResto, resto);
});

test('el informe deja de estar pendiente al cerrarlo, aunque resumenTiempo siga en memoria', () => {
  assert.equal(informePendiente({ resumenTiempo, resumenOffline }), true);
  assert.equal(informePendiente({ resumenTiempo, resumenOffline: null }), false);
  assert.equal(informePendiente({ resumenTiempo: { segundos: 50 }, resumenOffline: { segundosAusente: 50 } }), false);
});

test('formatea el tiempo ausente', () => {
  assert.equal(formatearAusencia(28800), '8 h');
  assert.equal(formatearAusencia(125), '2 min');
  assert.equal(formatearAusencia(20), 'menos de 1 min');
});

test('una ausencia corta y tranquila se cuenta con un aviso breve', () => {
  const corta = (segundosAusente, cambios = [], extra = {}) => armarInformeAusencia({
    resumenTiempo: { segundos: segundosAusente, anios: 0, cambios, ...extra },
    resumenOffline: { segundosAusente, recursosGenerados: { oro: 2, madera: 172.4, comida: 169, trigo: 90, pan: 0.2 } },
  });
  assert.equal(corta(599).completo, false);
  assert.equal(corta(600).completo, true);
  for (const tipo of ['nacimiento', 'fallecimiento', 'edad']) assert.equal(corta(90, [{ anio: 2, tipo, texto: 'x' }]).completo, true, tipo);
  assert.equal(corta(90, [], { edadAnterior: 'Calma', edadNueva: 'Hielo' }).completo, true);

  const informe = corta(90, [
    { anio: 2, tipo: 'investigacion', texto: 'Se completó Metalurgia' },
    { anio: 2, tipo: 'aldeano', texto: 'Llegó Rosa' },
  ]);
  assert.equal(informe.completo, false);
  assert.equal(avisoBreve(informe), '+172 madera, +169 comida, +90 trigo mientras no mirabas. Se completó Metalurgia. Llegó Rosa.');
  assert.equal(avisoBreve({ recursos: [], investigaciones: [], poblacion: [] }), '');
});
