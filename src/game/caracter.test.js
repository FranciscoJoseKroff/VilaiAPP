import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { CARACTERES, IDS_CARACTER, caracterValido, sonCompatibles } from './caracter.js';

const require = createRequire(import.meta.url);
const caracterBack = require('../../backend/src/utils/caracter.js');
const { obtenerCatalogo } = require('../../backend/src/controllers/catalogController.js');

const EFECTOS_VALIDOS = ['bonoTodos', 'bonoTrabajo', 'multSaturacion', 'multInercia', 'multVariedad', 'multPregon'];
const OFICIOS = ['lenador', 'agricultor', 'minero', 'guardia'];

test('el catálogo tiene 6 rasgos con nombre, descripción y efectos de tipos cerrados', () => {
  assert.deepEqual(IDS_CARACTER, ['trabajador', 'perezoso', 'valiente', 'sociable', 'gloton', 'inquieto']);
  for (const [id, rasgo] of Object.entries(CARACTERES)) {
    assert(rasgo.nombre && rasgo.descripcion, id);
    for (const [tipo, valor] of Object.entries(rasgo.efectos)) {
      assert(EFECTOS_VALIDOS.includes(tipo), `${id}: efecto desconocido ${tipo}`);
      if (tipo === 'bonoTrabajo') assert(Object.keys(valor).every((oficio) => OFICIOS.includes(oficio)), id);
      // Ningún bono por sí solo supera el umbral de 0,2 más la especialidad: matiza, no domina.
      if (tipo === 'bonoTodos') assert(Math.abs(valor) < 0.2, id);
    }
  }
});

test('front y back comparten el mismo catálogo, y /api/catalogo lo sirve', () => {
  assert.deepEqual(CARACTERES, caracterBack.CARACTERES);
  let catalogo;
  obtenerCatalogo({}, { json: (datos) => { catalogo = datos; } });
  assert.deepEqual(catalogo.caracteresAldeano, caracterBack.CARACTERES);
  assert(catalogo.rasgosAldeano, 'la API sigue enviando la especialidad (cambio aditivo)');
});

test('compatibilidad y validez del carácter', () => {
  assert.equal(sonCompatibles('trabajador', 'perezoso'), false);
  assert.equal(sonCompatibles('perezoso', 'trabajador'), false);
  assert.equal(sonCompatibles('valiente', 'valiente'), false);
  assert.equal(sonCompatibles('valiente', 'sociable'), true);
  assert.equal(caracterValido(['valiente', 'gloton']), true);
  assert.equal(caracterValido(['trabajador']), false, 'hace falta exactamente 2');
  assert.equal(caracterValido(['maderero', 'gloton']), false, 'la especialidad no es carácter');
  assert.equal(caracterValido(['trabajador', 'perezoso']), false);
  assert.equal(caracterValido(undefined), false);
});

test('asignación: 2 rasgos válidos, determinista e igual en front y back', async () => {
  const { asegurarAldeaVida } = await import('./cicloVida.js');
  const cicloBack = require('../../backend/src/utils/cicloVida.js');
  const aldea = {
    _id: 'aldea-caracter',
    aldeanos: Array.from({ length: 300 }, (_, i) => ({ _id: `aldeano-${i}`, nombre: `Aldeano ${i}`, edadAnios: 20 })),
  };
  const front = asegurarAldeaVida(aldea);
  assert.deepEqual(front, cicloBack.asegurarAldeaVida(aldea));
  assert.deepEqual(front, asegurarAldeaVida(aldea), 'misma aldea, mismo carácter');
  assert(front.aldeanos.every((a) => caracterValido(a.rasgos)));
  // Los 6 rasgos aparecen con una frecuencia razonable (cada aldeano tiene 2 de 6: ~1/3 cada uno).
  for (const id of IDS_CARACTER) {
    const frecuencia = front.aldeanos.filter((a) => a.rasgos.includes(id)).length / front.aldeanos.length;
    assert(frecuencia > 0.2 && frecuencia < 0.45, `${id}: ${frecuencia.toFixed(2)}`);
  }
});

test('asignación: conserva los rasgos válidos y descarta la especialidad copiada por error', async () => {
  const { asegurarAldeaVida } = await import('./cicloVida.js');
  const [conTrabajador, conEspecialidad, completo, incompatible] = asegurarAldeaVida({
    _id: 'aldea-legado',
    aldeanos: [
      { _id: 'a', nombre: 'A', rasgos: ['trabajador'] },
      { _id: 'b', nombre: 'B', rasgos: ['maderero'] },
      { _id: 'c', nombre: 'C', rasgos: ['valiente', 'gloton'] },
      { _id: 'd', nombre: 'D', rasgos: ['trabajador', 'perezoso'] },
    ],
  }).aldeanos;
  assert.equal(conTrabajador.rasgos[0], 'trabajador');
  assert(caracterValido(conTrabajador.rasgos));
  assert(!conEspecialidad.rasgos.includes('maderero') && caracterValido(conEspecialidad.rasgos));
  assert.deepEqual(completo.rasgos, ['valiente', 'gloton'], 'un carácter válido no se toca');
  assert.equal(incompatible.rasgos[0], 'trabajador');
  assert(caracterValido(incompatible.rasgos), 'el perezoso incompatible se reemplaza');
});

test('asignación: la llegada por comida (sin _id) recibe linajeId y carácter estables', async () => {
  const { asegurarAldeaVida } = await import('./cicloVida.js');
  const cicloBack = require('../../backend/src/utils/cicloVida.js');
  const llegada = { nombre: 'Ana', trabajo: 'libre' };
  const aldea = { _id: 'aldea-llegada', aldeanos: [{ _id: 'x', nombre: 'X' }, llegada] };
  const enFront = asegurarAldeaVida(aldea).aldeanos[1];
  assert.equal(enFront.linajeId, 'Ana:1');
  assert(caracterValido(enFront.rasgos));
  // Lo que guarda el front (con linajeId y rasgos) el servidor lo deja igual.
  const enServidor = cicloBack.asegurarAldeaVida({ ...aldea, aldeanos: [aldea.aldeanos[0], enFront] }).aldeanos[1];
  assert.deepEqual(enServidor.rasgos, enFront.rasgos);
  assert.equal(enServidor.linajeId, enFront.linajeId);
});

test('herencia: entre 55 % y 65 % de los rasgos de los hijos vienen de los padres, igual en front y back', async () => {
  const { heredarCaracter, completarCaracter } = await import('./caracter.js');
  const { aleatorio, semillaDe } = await import('./tiempo.js');
  const semilla = semillaDe('aldea-herencia');
  let heredados = 0;
  let total = 0;
  for (let i = 0; i < 2000; i += 1) {
    const madre = completarCaracter([], (n) => aleatorio(semilla, `madre:${i}:${n}`));
    const padre = completarCaracter([], (n) => aleatorio(semilla, `padre:${i}:${n}`));
    const azar = (clave) => aleatorio(semilla, `hijo:${i}:${clave}`);
    const hijo = heredarCaracter([madre, padre], azar);
    assert(caracterValido(hijo), JSON.stringify(hijo));
    assert.deepEqual(hijo, caracterBack.heredarCaracter([madre, padre], azar));
    heredados += hijo.filter((id) => madre.includes(id) || padre.includes(id)).length;
    total += hijo.length;
  }
  const proporcion = heredados / total;
  assert(proporcion >= 0.55 && proporcion <= 0.65, `heredado: ${(proporcion * 100).toFixed(1)} %`);
});

test('herencia en un nacimiento real: el hijo recibe carácter y el difunto conserva el suyo', async () => {
  const { avanzarAnioVida } = await import('./cicloVida.js');
  const cicloBack = require('../../backend/src/utils/cicloVida.js');
  const { aleatorio, semillaDe } = await import('./tiempo.js');
  const id = 'aldea-nace-caracter';
  // Busca un año en que haya nacimiento (25 % por año, determinista).
  let anio = 2;
  while (aleatorio(semillaDe(id), `nacimiento:probabilidad:${anio}`) >= 0.25) anio += 1;
  const aldea = {
    _id: id, ciclo: { dia: anio }, recursos: { comida: 200 }, poblacionMaxima: 4,
    aldeanos: [
      { _id: 'madre', nombre: 'Alba', edadAnios: 30, esperanza: 70, rasgos: ['valiente', 'gloton'] },
      { _id: 'padre', nombre: 'Bruno', edadAnios: 31, esperanza: 75, rasgos: ['sociable', 'trabajador'] },
      { _id: 'abuela', nombre: 'Rosa', edadAnios: 69, esperanza: 70, rasgos: ['inquieto', 'perezoso'] },
    ],
  };
  const front = avanzarAnioVida(aldea, { capacidadComida: 250 });
  assert.deepEqual(front, cicloBack.avanzarAnioVida(aldea, { capacidadComida: 250 }));
  const hijo = front.aldeanos.find((a) => a.linajeId === `nacimiento-${anio}`);
  assert(hijo && caracterValido(hijo.rasgos));
  assert.deepEqual(front.difuntos.find((d) => d.linajeId === 'abuela').rasgos, ['inquieto', 'perezoso']);
});
