import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { antesYDespues } from './antesYDespues.js';
import { calcularEfectosEdificios } from './buildingEffects.js';
import { calcularCapacidadesAldea, simularProduccionActiva } from './simulation.js';

const { TIPOS_EDIFICIO, CAPACIDADES_BASE } = createRequire(import.meta.url)('../../backend/src/utils/villageDefaults.js');
// nivelUtil se fija aquí para no depender de la versión del catálogo.
const tipos = { ...TIPOS_EDIFICIO, centroInvestigacion: { ...TIPOS_EDIFICIO.centroInvestigacion, nivelUtil: 2 } };
const catalogo = { tiposEdificio: tipos, capacidadesBase: CAPACIDADES_BASE };

// La aldea tal como la dejan construir() y mejorar() en GameContext.js.
function aldeaCon(tipoId, nivel, integridad = 100) {
  const info = tipos[tipoId];
  const poblacion = (info.efectoPoblacion || 0) * nivel;
  const tasasGeneracion = {};
  for (const tasa of [info.efectoTasa, info.efectoTasaSecundario]) if (tasa) tasasGeneracion[tasa.recurso] = tasa.base * nivel;
  return {
    recursos: { madera: 50, comida: 50, trigo: 50, harina: 50, pan: 50 },
    tasasGeneracion,
    poblacionMaxima: 4 + poblacion,
    aldeanos: [{ _id: 'a', edadAnios: 30, trabajo: 'minero' }],
    edificios: nivel ? [{ tipoId, nivel, integridad, contribucionPoblacion: poblacion }] : [],
  };
}
function texto(tipoId, nivel, integridad) {
  const aldea = aldeaCon(tipoId, nivel, integridad);
  return antesYDespues(tipos[tipoId], aldea.edificios[0], aldea, calcularCapacidadesAldea(aldea, catalogo));
}

// [sin construir, nivel 1, nivel máximo (5, 2 en el Centro, o 12 si no tiene tope)]
const TEXTOS = {
  aserradero: ['Madera: +0,4 por segundo', 'Madera: +0,4 → +0,8 por segundo', 'Madera: +4,8 → +5,2 por segundo'],
  granja: ['Comida: +0,4 · trigo: +0,2 por segundo', 'Comida: +0,4 → +0,8 · trigo: +0,2 → +0,4 por segundo', 'Comida: +4,8 → +5,2 · trigo: +2,4 → +2,6 por segundo'],
  casa: ['Lugar para vivir: 5 aldeanos', 'Lugar para vivir: 5 → 6 aldeanos', 'Lugar para vivir: 16 → 17 aldeanos'],
  centroInvestigacion: ['Abre el árbol de investigación', 'Permite construir la Biblioteca', 'Ya hace todo lo que puede.'],
  granero: ['Espacio de comida: 750 (y +500 de trigo, harina y pan)', 'Espacio de comida: 750 → 1.330 (y +580 de trigo, harina y pan)', 'Espacio de comida: 14.240 → 16.618 (y +2.378 de trigo, harina y pan)'],
  almacen: ['Espacio de madera: 750 (y +500 de oro y hierro)', 'Espacio de madera: 750 → 1.330 (y +580 de oro y hierro)', 'Espacio de madera: 14.240 → 16.618 (y +2.378 de oro y hierro)'],
  molino: ['Harina: hasta 0,2 por segundo', 'Harina: hasta 0,2 → 0,4 por segundo', 'Harina: hasta 2,4 → 2,6 por segundo'],
  horno: ['Pan: hasta 0,15 por segundo', 'Pan: hasta 0,15 → 0,3 por segundo', 'Pan: hasta 1,8 → 1,95 por segundo'],
  mina: ['Hierro por minero: 0,1 por segundo (gasta pan)', 'Hierro por minero: 0,1 → 0,2 por segundo (gasta pan)', 'Hierro por minero: 1,2 → 1,3 por segundo (gasta pan)'],
  observatorio: ['Oro: +0,2 por segundo', 'Oro: +0,2 → +0,4 por segundo', 'Oro: +2,4 → +2,6 por segundo'],
  taberna: ['Toda la producción: +2 %', 'Toda la producción: +2 % → +4 %', 'Toda la producción: +10 %'],
  biblioteca: ['Investigas +5 % más rápido', 'Investigas +5 % → +10 % más rápido', 'Investigas +25 % más rápido'],
  torreVigilancia: ['Aviso del evento: 10 s antes · guardias +10 %', 'Aviso del evento: 10 → 20 s antes · guardias +10 % → +20 %', 'Aviso del evento: 50 s antes · guardias +50 %'],
};

test('los 13 edificios, sin construir, en nivel 1 y al máximo', () => {
  assert.deepEqual(Object.keys(TEXTOS).sort(), Object.keys(tipos).sort());
  for (const [id, esperados] of Object.entries(TEXTOS)) {
    const maximo = tipos[id].maxNivel ?? tipos[id].nivelUtil ?? 12;
    assert.deepEqual([0, 1, maximo].map((nivel) => texto(id, nivel).texto), esperados, id);
  }
});

test('el «después» es el estado real tras mejorar', () => {
  const despues = (id, nivel, integridad) => texto(id, nivel, integridad).texto.split(' · ')
    .map((parte) => Number((/→ \+?([\d.,]+)/.exec(parte) || /([\d.,]+)/.exec(parte))[1].replace('.', '').replace(',', '.')));
  for (const nivel of [0, 1, 4]) {
    const tras = (id, integridad) => aldeaCon(id, nivel + 1, integridad);
    const efectos = (id) => calcularEfectosEdificios(tras(id), tipos);
    const iguales = (id, reales) => assert.deepEqual(despues(id, nivel), reales.map((valor) => Number(valor.toFixed(2))), `${id} ${nivel}`);
    for (const id of ['aserradero', 'granja', 'observatorio']) iguales(id, Object.values(tras(id).tasasGeneracion));
    iguales('casa', [tras('casa').poblacionMaxima]);
    iguales('granero', [calcularCapacidadesAldea(tras('granero'), catalogo).comida]);
    iguales('almacen', [calcularCapacidadesAldea(tras('almacen'), catalogo).madera]);
    iguales('taberna', [efectos('taberna').produccionGeneral * 100]);
    iguales('biblioteca', [(efectos('biblioteca').velocidadInvestigacion - 1) * 100]);
    iguales('torreVigilancia', [efectos('torreVigilancia').avisoEventoSegundos, (efectos('torreVigilancia').multiplicadorGuardia - 1) * 100]);
  }
  // Un segundo de simulación real: 0,1 es el redondeo del juego.
  for (const [id, recurso] of [['molino', 'harina'], ['horno', 'pan'], ['mina', 'hierro']]) {
    const tras = aldeaCon(id, 2);
    const ganado = simularProduccionActiva(tras, catalogo)[recurso] - (tras.recursos[recurso] || 0);
    assert.ok(Math.abs(ganado - despues(id, 1)[0]) < 0.06, `${id}: ${ganado}`);
  }
  // Servidor anterior a `factorCapacidad`: cada nivel suma lo mismo, como lo calcula ese servidor.
  const viejo = { ...catalogo, tiposEdificio: { ...tipos, almacen: { ...tipos.almacen, factorCapacidad: undefined } } };
  assert.equal(calcularCapacidadesAldea(aldeaCon('almacen', 12), viejo).madera, 250 + 500 * 12);
  // Un almacén dañado suma menos espacio, y así se anuncia.
  assert.equal(despues('almacen', 1, 50)[0], calcularCapacidadesAldea(aldeaCon('almacen', 2, 50), catalogo).madera);
});

test('el lector de pantalla oye «de… a…», nunca la flecha', () => {
  assert.equal(texto('aserradero', 1).voz, 'Madera: de +0,4 a +0,8 por segundo, sin contar estación ni bonos');
  assert.equal(texto('molino', 1).voz, 'Harina: de hasta 0,2 a 0,4 por segundo, sin contar estación ni bonos');
  assert.equal(texto('casa', 1).voz, 'Lugar para vivir: de 5 a 6 aldeanos');
  assert.equal(texto('centroInvestigacion', 1).voz, 'Permite construir la Biblioteca');
  for (const id of Object.keys(tipos)) assert.doesNotMatch(texto(id, 1).voz, /→/);
});

test('sin nivelUtil en el catálogo, el Centro se describe como antes', () => {
  const { nivelUtil: _, ...antiguo } = tipos.centroInvestigacion;
  assert.equal(antesYDespues(antiguo, { nivel: 3 }, {}).texto, 'Desbloquea investigación para la aldea.');
});
