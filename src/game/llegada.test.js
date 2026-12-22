import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { biografiaDe } from './biografia.js';
import { asegurarAldeaVida, avanzarAnioVida } from './cicloVida.js';
import { conocidosTrasAusencia } from './herederos.js';
import { crearLlegada } from './llegada.js';
import { prepararAldeanoParaGuardar } from '../simulacion/aldeanoEnums.js';
import { crearAldeanoVida } from '../simulacion/mundo.js';

const vidaServidor = createRequire(import.meta.url)('../../backend/src/utils/cicloVida.js');

const aldea = () => ({
  _id: 'rep', ciclo: { dia: 10, segundos: 0 }, poblacionMaxima: 6, recursos: { comida: 0 }, difuntos: [], edificios: [],
  aldeanos: Array.from({ length: 4 }, (_, i) => ({ _id: `v${i}`, nombre: `V${i}`, edadAnios: 20, esperanza: 80 })),
});
const recibir = (actual) => asegurarAldeaVida({ ...actual, aldeanos: [...actual.aldeanos, crearLlegada(actual)] });

test('quien llega tras una muerte no recibe el id ni el nombre del difunto, aunque ocupe su posición', () => {
  let actual = recibir(aldea());
  const primera = actual.aldeanos.at(-1);
  assert.equal(primera.linajeId, 'llegada-10-4');
  Object.assign(primera, { edadAnios: 81, esperanza: 82 });
  actual = avanzarAnioVida({ ...actual, ciclo: { dia: 11 } });
  assert.deepEqual(actual.difuntos.map((d) => d.linajeId), ['llegada-10-4']);
  const segunda = recibir(actual).aldeanos.at(-1);
  assert.notEqual(segunda.nombre, primera.nombre);
  assert.equal(segunda.linajeId, 'llegada-11-4');
});

test('dos llegadas del mismo año tienen ids distintos', () => {
  const ids = recibir(recibir(aldea())).aldeanos.map((a) => a.linajeId);
  assert.deepEqual(ids.slice(-2), ['llegada-10-4', 'llegada-10-5']);
});

test('la escena, el guardado y el servidor conservan el id; las personas ya guardadas también conservan el suyo', () => {
  const [antigua, nueva] = [{ nombre: 'Celsén', linajeId: 'Celsén:4' }, crearLlegada(aldea())];
  for (const persona of [antigua, nueva]) {
    const guardada = prepararAldeanoParaGuardar(crearAldeanoVida(persona, 4, aldea()));
    assert.equal(guardada.linajeId, persona.linajeId);
    assert.equal(vidaServidor.asegurarAldeaVida({ ...aldea(), aldeanos: [guardada] }).aldeanos[0].linajeId, persona.linajeId);
  }
});

test('la biografía saca el año del id y el informe la cuenta como conocida', () => {
  const actual = { ...recibir(aldea()), ciclo: { dia: 30 }, cronica: [] };
  assert.equal(biografiaDe(actual, actual.aldeanos.at(-1))[0], 'Llegó a la aldea el año 10.');
  assert.equal(conocidosTrasAusencia(actual, 20).total, 5, 'llegó el mismo año en que se cerró la app');
});
