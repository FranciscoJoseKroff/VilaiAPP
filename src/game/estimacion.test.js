import test from 'node:test';
import assert from 'node:assert/strict';
import { formatoEspera, textoEspera, tiempoHasta, vozEspera } from './estimacion.js';

const CAPACIDADES = { madera: 250, comida: 250, oro: 100, hierro: 100, pan: 100 };
const aldeaCon = (recursos, extra = {}) => ({ recursos, edificios: [], aldeanos: [{}], poblacionMaxima: 1, umbralPoblacion: 30, ...extra });
// Inventario del próximo segundo (lo que entrega game.produccion) a partir de tasas.
const estimar = (costo, aldea, tasas) => tiempoHasta(costo, aldea, Object.fromEntries(
  Object.keys(CAPACIDADES).map((r) => [r, (aldea.recursos[r] || 0) + (tasas[r] || 0)]),
), CAPACIDADES);

test('los cinco estados y sus textos', () => {
  const noCabe = estimar({ madera: 312 }, aldeaCon({ madera: 100 }, { edificios: [{ tipoId: 'almacen' }] }), { madera: 5 });
  assert.equal(textoEspera(noCabe), 'Madera: caben 250 y cuesta 312. Amplía el Almacén.');
  assert.equal(textoEspera(estimar({ comida: 300 }, aldeaCon({ comida: 250 }), {}), 'pide'), 'Comida: caben 250 y pide 300. Construye un Granero.');
  const alcanza = estimar({ madera: 20 }, aldeaCon({ madera: 20 }), {});
  assert.equal(alcanza.estado, 'alcanza');
  assert.equal(textoEspera(alcanza), '');
  assert.equal(textoEspera(estimar({ pan: 20 }, aldeaCon({ pan: 5 }), { pan: -0.2 })), 'Pan: se gasta más de lo que llega.');
  assert.equal(textoEspera(estimar({ hierro: 20 }, aldeaCon({}), {})), 'Hierro: sin producción ahora.');
  const espera = estimar({ madera: 100 }, aldeaCon({ madera: 10 }), { madera: 1 });
  assert.deepEqual(espera, { estado: 'espera', recurso: 'madera', segundos: 90 });
  assert.equal(textoEspera(espera), 'Falta ~2 min (madera)');
  assert.equal(vozEspera(espera), 'Faltan unos 2 minutos, por la madera');
});

test('bordes de los tramos de tiempo', () => {
  const casos = {
    1: 'menos de 1 min', 59: 'menos de 1 min', 60: '~1 min', 61: '~2 min', 600: '~10 min', 601: '~15 min',
    3600: '~60 min', 3601: '~2 h', 28800: '~8 h', 28801: 'más de 8 h',
  };
  for (const [segundos, texto] of Object.entries(casos)) assert.equal(formatoEspera(Number(segundos)).visible, texto);
  assert.equal(formatoEspera(60).voz, 'Falta alrededor de 1 minuto');
});

test('manda el recurso más lento y uno detenido gana a cualquier espera', () => {
  const aldea = aldeaCon({});
  assert.equal(estimar({ madera: 100, oro: 50 }, aldea, { madera: 1, oro: 0.1 }).recurso, 'oro');
  assert.deepEqual(estimar({ madera: 100, hierro: 5 }, aldea, { madera: 0.1 }), { estado: 'sinProduccion', recurso: 'hierro' });
  assert.equal(estimar({ hierro: 5, pan: 5 }, aldeaCon({ pan: 2 }), { pan: -0.1 }).estado, 'enBaja');
});

test('la tasa decimal no empuja la espera al tramo siguiente', () => {
  assert.equal(estimar({ madera: 6.3 }, aldeaCon({ madera: 0.3 }), { madera: 0.1 }).segundos, 60);
});

test('la comida cuenta lo que gastará cada aldeano que llegue, solo si hay cupo', () => {
  const costo = { comida: 60 };
  assert.equal(estimar(costo, aldeaCon({ comida: 0 }), { comida: 1 }).segundos, 60);
  // Un cupo: llega a 30, se gasta y vuelve a 0 → 30 + 60. Con dos: 30 + 48 + 60.
  assert.equal(estimar(costo, aldeaCon({ comida: 0 }, { poblacionMaxima: 2 }), { comida: 1 }).segundos, 90);
  assert.equal(estimar(costo, aldeaCon({ comida: 0 }, { poblacionMaxima: 9 }), { comida: 1 }).segundos, 138);
  // El umbral queda por encima del costo: se junta antes de que llegue nadie.
  assert.equal(estimar({ comida: 20 }, aldeaCon({ comida: 0 }, { poblacionMaxima: 9 }), { comida: 1 }).segundos, 20);
});

test('con tasa constante el texto cambia como mucho 2 veces en 60 s', () => {
  const textos = Array.from({ length: 60 }, (_, s) => textoEspera(estimar({ madera: 200 }, aldeaCon({ madera: s }), { madera: 1 })));
  assert.ok(new Set(textos).size <= 3);
});
