import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { costoMejora, datosConstruccion, hayConstruccionDisponible, idsPorSeccion, seccionesConstruccion } from './construccion.js';

const { FACTOR_COSTO_MEJORA, TIPOS_EDIFICIO, costoSiguienteNivel } = createRequire(import.meta.url)('../../backend/src/utils/villageDefaults.js');
const catalogo = { tiposEdificio: TIPOS_EDIFICIO };
const total = Object.keys(TIPOS_EDIFICIO).length;
const edificio = (tipoId, nivel) => ({ tipoId, nivel });
const secciones = (aldea, costos) => seccionesConstruccion(datosConstruccion(aldea, catalogo, costos));
const ids = (items) => items.map(({ id }) => id);

test('ningún edificio desaparece: la suma de las secciones es el catálogo completo', () => {
  const edificios = [edificio('taberna', 5), edificio('mina', 12), edificio('casa', 2), edificio('granja', 3), edificio('horno', 1)];
  const costos = {
    taberna: { nivel: 5, error: true },
    mina: { nivel: 12, costo: costoSiguienteNivel('mina', 12) }, // le faltan más de 999 recursos
    casa: { nivel: 2, error: true },
    granja: { nivel: 2, costo: { madera: 1 } }, // precio de un nivel anterior: se está recalculando
  };
  const s = secciones({ recursos: {}, edificios }, costos);
  assert.deepEqual(ids(s.maximos), ['taberna']);
  assert.deepEqual(ids(s.sinPrecio), ['casa']);
  assert.deepEqual(ids(s.cargando).sort(), ['granja', 'horno']);
  assert.ok(ids(s.casi).includes('mina'));
  assert.equal(Object.values(s).flat().length, total);
});

test('la suma se mantiene con la aldea vacía, rica o con todo construido', () => {
  const ricos = Object.fromEntries(['madera', 'comida', 'oro', 'trigo', 'harina', 'pan', 'hierro'].map((r) => [r, 1e6]));
  const todos = Object.keys(TIPOS_EDIFICIO).map((id) => edificio(id, 5));
  for (const aldea of [{ recursos: {}, edificios: [] }, { recursos: ricos, edificios: [] }, { recursos: ricos, edificios: todos }]) {
    const s = secciones(aldea, {});
    assert.equal(Object.values(s).flat().length, total);
    assert.equal(new Set(ids(Object.values(s).flat())).size, total);
  }
});

test('el Centro en su nivel útil no se ofrece ni enciende la insignia, aunque alguien ya lo haya pasado', () => {
  const { nivelUtil: _, ...antiguo } = TIPOS_EDIFICIO.centroInvestigacion;
  const con = (info) => ({ tiposEdificio: { centroInvestigacion: info } });
  const costos = (nivel) => ({ centroInvestigacion: { nivel, costo: { madera: 1 } } });
  const aldea = (nivel) => ({ recursos: { madera: 9 }, edificios: [edificio('centroInvestigacion', nivel)] });
  const ofrecido = (info, nivel) => hayConstruccionDisponible(aldea(nivel), con(info), costos(nivel));
  const util = { ...antiguo, nivelUtil: 2 };
  assert.deepEqual([1, 2, 3].map((nivel) => ofrecido(util, nivel)), [true, false, false]);
  const [item] = datosConstruccion(aldea(3), con(util), costos(3));
  assert.deepEqual([item.maximo, item.costo], [true, null]);
  assert.equal(ofrecido(antiguo, 3), true); // un catálogo sin el campo se comporta como antes
});

test('el precio de mejora calculado en la app es el del servidor', () => {
  for (const [id, info] of Object.entries(TIPOS_EDIFICIO)) {
    for (let nivel = 1; nivel < (info.maxNivel ?? 80); nivel += 1) assert.deepEqual(costoMejora(info, nivel, FACTOR_COSTO_MEJORA), costoSiguienteNivel(id, nivel), `${id} ${nivel}`);
  }
  assert.equal(costoMejora(TIPOS_EDIFICIO.casa, 1, undefined), null);
});

test('con el orden fijo, comprar no mueve las tarjetas', () => {
  const costos = { aserradero: { nivel: 1, costo: { madera: 50 } }, casa: { nivel: 1, costo: { madera: 50 } } };
  const edificios = [edificio('aserradero', 1), edificio('casa', 1)];
  const antes = secciones({ recursos: { madera: 60 }, edificios }, costos);
  const luego = datosConstruccion({ recursos: { madera: 10 }, edificios }, catalogo, costos);
  assert.ok(ids(antes.disponibles).includes('casa') && !ids(seccionesConstruccion(luego).disponibles).includes('casa'));
  assert.deepEqual(idsPorSeccion(seccionesConstruccion(luego, idsPorSeccion(antes))), idsPorSeccion(antes));
  assert.equal(seccionesConstruccion(luego, idsPorSeccion(antes)).disponibles.find(({ id }) => id === 'casa').puede, false);
});
