import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { avisosDeAusencia, pronosticarAusencia, TOPE_AUSENCIA_SEGUNDOS } from './pronostico.js';

const require = createRequire(import.meta.url);
const { obtenerCatalogo } = require('../../backend/src/controllers/catalogController.js');
const { crearAldeaPorDefecto } = require('../../backend/src/utils/villageDefaults.js');
const { aplicarProgresoInactivo } = require('../../backend/src/utils/offlineProgress.js');

let catalogo;
obtenerCatalogo({}, { json: (datos) => { catalogo = datos; } });
// Con un edificio: las aldeas sin edificios no reciben el evento del año.
const aldeaNueva = (id) => ({
  ...JSON.parse(JSON.stringify(crearAldeaPorDefecto(id))), _id: id, edificios: [{ tipoId: 'casa', nivel: 1 }],
});

test('el evento pronosticado es el mismo que genera el progreso offline del servidor', () => {
  for (const id of ['aldea-a', 'aldea-b', 'aldea-c']) {
    const aldea = aldeaNueva(id);
    const { evento } = pronosticarAusencia(aldea, catalogo);
    const servidor = { ...crearAldeaPorDefecto(id), _id: id, edificios: [{ tipoId: 'casa', nivel: 1 }], ultimoGuardado: new Date(Date.now() - 3600 * 1000) };
    aplicarProgresoInactivo(servidor);
    assert.equal(evento.tipo, servidor.eventoNocturno.tipo, id);
    assert.equal(evento.anio, servidor.eventoNocturno.dia, id);
    assert.equal(evento.segundos, 120, 'el evento llega al empezar el invierno (segundo 120)');
  }
});

test('detecta el primer recurso que se llena y no avisa de uno que ya estaba lleno', () => {
  const aldea = aldeaNueva('aldea-llena');
  const { lleno } = pronosticarAusencia(aldea, catalogo);
  assert.equal(lleno.recurso, 'comida');
  assert(lleno.segundos > 0 && lleno.segundos < TOPE_AUSENCIA_SEGUNDOS);

  const comidaLlena = { ...aldea, recursos: { ...aldea.recursos, comida: 250 } };
  assert.notEqual(pronosticarAusencia(comidaLlena, catalogo).lleno?.recurso, 'comida');
});

test('con un evento sin resolver no pronostica otro y respeta el tope de 8 h', () => {
  const aldea = {
    ...aldeaNueva('aldea-quieta'),
    eventoNocturno: { tipo: 'helada', dia: 3 },
    tasasGeneracion: {},
    aldeanos: [],
    edificios: [],
  };
  const inicio = Date.now();
  const resultado = pronosticarAusencia(aldea, catalogo);
  assert.equal(resultado.evento, null);
  assert.equal(resultado.lleno, null, 'sin producción nada se llena');
  assert.equal(resultado.topeSegundos, 8 * 3600);
  // Recorre las 8 h completas: debe ser rápido para correr al salir de la app.
  assert(Date.now() - inicio < 2000, `tardó ${Date.now() - inicio} ms`);
});

test('arma hasta 3 avisos ordenados por hora', () => {
  const avisos = avisosDeAusencia({
    lleno: { recurso: 'madera', segundos: 900 },
    evento: { tipo: 'helada', anio: 2, segundos: 300 },
    topeSegundos: TOPE_AUSENCIA_SEGUNDOS,
  });
  assert.deepEqual(avisos.map((aviso) => [aviso.id, aviso.segundos]), [['evento', 300], ['lleno', 900], ['tope', 28800]]);
  assert.equal(avisos[0].titulo, 'Llega una helada');
  assert.equal(avisos[1].cuerpo, 'Ya no cabe más madera: la producción se detuvo.');
  assert.deepEqual(avisosDeAusencia({ lleno: null, evento: null, topeSegundos: 100 }).map((a) => a.id), ['tope']);
});

test('una aldea sin edificios no recibe el evento del año, ni en el pronóstico ni en el servidor', () => {
  const aldea = { ...aldeaNueva('aldea-sin-edificios'), edificios: [] };
  assert.equal(pronosticarAusencia(aldea, catalogo).evento, null);
  const servidor = { ...crearAldeaPorDefecto('aldea-sin-edificios'), _id: 'aldea-sin-edificios', ultimoGuardado: new Date(Date.now() - 3600 * 1000) };
  aplicarProgresoInactivo(servidor);
  assert.equal(servidor.eventoNocturno.tipo, null);
});
