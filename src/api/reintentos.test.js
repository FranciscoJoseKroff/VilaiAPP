import assert from 'node:assert/strict';
import test from 'node:test';
import { clasificarError, conReintentos, esperaReintento } from './reintentos.js';

const conStatus = (status) => Object.assign(new Error(`Error (${status})`), { status });

test('clasifica sin red, servidor despertando y errores definitivos', () => {
  assert.equal(clasificarError(new TypeError('Failed to fetch')), 'sinRed');
  assert.equal(clasificarError(conStatus(503)), 'despertando');
  assert.equal(clasificarError(conStatus(502)), 'despertando');
  assert.equal(clasificarError(conStatus(401)), 'definitivo');
  assert.equal(clasificarError(conStatus(400)), 'definitivo');
  assert.equal(clasificarError(conStatus(500)), 'despertando');
  assert.equal(clasificarError(conStatus(429)), 'despertando');
});

test('las esperas crecen 2, 4, 8 y se quedan en 15 s', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 10].map(esperaReintento), [2, 4, 8, 15, 15, 15]);
});

test('reintenta sin red hasta que funciona e informa el estado', async () => {
  let llamadas = 0;
  const estados = [];
  const resultado = await conReintentos(async () => {
    llamadas += 1;
    if (llamadas === 1) throw new TypeError('Failed to fetch');
    if (llamadas === 2) throw conStatus(503);
    return 'aldea';
  }, { alEstado: (e) => estados.push(e?.tipo ?? null), msEspera: () => 1 });
  assert.equal(resultado, 'aldea');
  assert.equal(llamadas, 3);
  assert.deepEqual(estados, ['sinRed', 'despertando', null]);
});

test('un error definitivo no se reintenta y "Reintentar ahora" corta la espera', async () => {
  let llamadas = 0;
  await assert.rejects(conReintentos(async () => { llamadas += 1; throw conStatus(401); }, { msEspera: () => 1 }), /401/);
  assert.equal(llamadas, 1);

  let intentos = 0;
  const inicio = Date.now();
  await conReintentos(async () => { intentos += 1; if (intentos === 1) throw new TypeError('Failed to fetch'); return 'ok'; }, {
    msEspera: () => 60000,
    alEstado: (estado) => estado?.reintentar?.(),
  });
  assert(Date.now() - inicio < 1000, 'no esperó los 60 s');
});

test('avisa "despertando" si la petición tarda', async () => {
  const estados = [];
  await conReintentos(() => new Promise((r) => setTimeout(() => r('ok'), 30)), { msDespertando: 5, alEstado: (e) => estados.push(e?.tipo ?? null) });
  assert.deepEqual(estados, ['despertando', null]);
});
