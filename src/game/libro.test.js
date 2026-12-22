import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { avanzarAnioVida } from './cicloVida.js';
import { anotarLibro, crearLibroVisto, edadesVividas, resumenLibro, tituloAldea } from './libro.js';
import { semillaAldea } from './relatos.js';
import { avanzarEdad, elegirSiguienteEdad } from './tiempo.js';

const require = createRequire(import.meta.url);
const { LIBRO, EDADES, EVENTOS_NOCTURNOS, TIPOS_EDIFICIO } = require('../../backend/src/utils/villageDefaults.js');
const catalogo = { libro: LIBRO, edades: EDADES, tiposEdificio: TIPOS_EDIFICIO };
const base = (cambios = {}) => ({
  _id: 'aldea-libro', ciclo: { dia: 12 }, edad: { id: 'calma', numero: 1 },
  aldeanos: [], difuntos: [], edificios: [], cronica: [], legado: {}, libro: [], ...cambios,
});
const ids = (aldea) => anotarLibro(aldea, catalogo).libro.map((pagina) => pagina.id);
// Mismo texto que escribe GameContext.js al defender; la primera prueba lo compara con el archivo.
const DEFENSA = 'el poblado defendió el invierno, sin daños';
const defensa = (tipo) => ({ anio: 3, tipo: 'evento', texto: `${EVENTOS_NOCTURNOS[tipo].nombre}: ${DEFENSA}` });

test('el texto de defensa es el que escribe GameContext, y cada evento anota solo su página', () => {
  const fuente = readFileSync(new URL('../context/GameContext.js', import.meta.url), 'utf8');
  assert.ok(fuente.includes('`${nombreEvento}: ' + DEFENSA + '`'), 'cambió el texto: actualiza CONDICIONES en libro.js');
  for (const tipo of Object.keys(EVENTOS_NOCTURNOS)) {
    assert.deepEqual(ids(base({ cronica: [defensa(tipo)] })), ['edad-calma', `invierno-${tipo}`]);
    const nombre = EVENTOS_NOCTURNOS[tipo].nombre;
    const aceptado = [`${nombre}: Daños: Casa al 72 % de integridad. Puedes repararla en Construir.`, `${nombre}: la aldea recordará que faltó madera.`];
    assert.deepEqual(ids(base({ cronica: aceptado.map((texto) => ({ anio: 3, tipo: 'evento', texto })) })), ['edad-calma']);
  }
});

test('un maestro que ya murió cuenta por la crónica real de cicloVida', () => {
  for (const oficio of ['lenador', 'agricultor', 'minero', 'guardia']) {
    const cierre = avanzarAnioVida(base({
      recursos: {},
      aldeanos: [{ nombre: 'Alba', linajeId: 'a', edadAnios: 61, esperanza: 62, trabajo: oficio, experiencia: { [oficio]: 17 } }],
    }));
    assert.equal(cierre.difuntos.length, 1);
    assert.ok(ids(cierre).includes(`oficio-${oficio}`));
    const vivo = (anios) => ids(base({ aldeanos: [{ experiencia: { [oficio]: anios } }] }));
    assert.ok(vivo(18).includes(`oficio-${oficio}`));
    assert.ok(!vivo(17).includes(`oficio-${oficio}`));
  }
});

test('las edades recalculadas son exactamente las vividas', () => {
  for (const _id of ['uno', 'dos', 'tres']) {
    const aldea = base({ _id, edad: { id: 'calma', numero: 1, inicioAnio: 1, duracionAnios: 10 } });
    const vividas = new Set(['calma']);
    for (let dia = 1; dia <= 160; dia += 1) {
      aldea.ciclo.dia = dia;
      const cambio = avanzarEdad(aldea, EDADES);
      if (cambio.cambio) vividas.add(cambio.a);
      assert.deepEqual(edadesVividas(aldea, EDADES), vividas);
    }
  }
});

test('una edad que no sale de la semilla (partida importada) no inventa las anteriores', () => {
  const propia = [...edadesVividas(base({ edad: { id: 'x', numero: 2 } }), EDADES)];
  assert.deepEqual(propia, ['calma', 'x']);
});

test('las 22 páginas son alcanzables, se anotan con el año actual y no se pierden', () => {
  // La edad n.º 200 que de verdad le toca a esta semilla.
  let edadActual = 'calma';
  for (let numero = 2; numero <= 200; numero += 1) edadActual = elegirSiguienteEdad(semillaAldea(base()), numero, edadActual, EDADES);
  const completa = base({
    edad: { id: edadActual, numero: 200 },
    cronica: Object.keys(EVENTOS_NOCTURNOS).map(defensa),
    legado: { generaciones: 1 },
    aldeanos: [
      { linajeId: 'hijo', padres: ['abuela'], experiencia: { lenador: 18, agricultor: 18, minero: 18, guardia: 18 } },
      { linajeId: 'nieto', padres: ['hijo'] },
    ],
    difuntos: [{ linajeId: 'abuela', edadAnios: 75 }],
    edificios: Object.keys(TIPOS_EDIFICIO).map((tipoId) => ({ tipoId, nivel: 5 })),
  });
  const original = structuredClone(completa);
  const anotada = anotarLibro(completa, catalogo);
  assert.deepEqual(completa, original);
  assert.deepEqual(anotada.libro, LIBRO.map(({ id }) => ({ id, anio: 12 })));
  assert.strictEqual(anotarLibro(anotada, catalogo), anotada);
  assert.strictEqual(anotarLibro(base({ libro: anotada.libro }), catalogo).libro, anotada.libro);
});

test('sin libro en el catálogo no se anota nada, y una partida sin el campo funciona', () => {
  const aldea = base({ libro: undefined });
  assert.strictEqual(anotarLibro(aldea, { edades: EDADES }), aldea);
  assert.deepEqual(ids(aldea), ['edad-calma']);
  assert.equal(anotarLibro(null, catalogo), null);
});

test('título en cada umbral', () => {
  const esperados = { 0: 'Caserío', 3: 'Caserío', 4: 'Aldea joven', 8: 'Aldea joven', 9: 'Aldea con historia', 13: 'Aldea con historia', 14: 'Aldea de renombre', 17: 'Aldea de renombre', 18: 'Aldea memorable', 21: 'Aldea memorable', 22: 'Aldea de leyenda' };
  for (const [paginas, nombre] of Object.entries(esperados)) assert.equal(tituloAldea(Number(paginas)).nombre, nombre);
  assert.equal(tituloAldea(0).siguiente.desde, 4);
  assert.equal(tituloAldea(22).siguiente, null);
});

test('páginas nuevas: nada antes de cargar, todas la primera vez, solo la diferencia después', () => {
  const aldea = base({ libro: [{ id: 'edad-calma', anio: 1 }, { id: 'obra-pan', anio: 4 }] });
  assert.equal(resumenLibro(aldea, catalogo, undefined).nuevas, 0);
  assert.equal(resumenLibro(aldea, catalogo, null).nuevas, 2);
  assert.equal(resumenLibro(aldea, catalogo, ['edad-calma']).nuevas, 1);
  assert.equal(resumenLibro(null, null, null).total, 0);
});

test('lo visto no se toca sin aldea ni tras una lectura fallida, y se une con lo guardado', async () => {
  const datos = { 'vilai_libro_visto:a': '["edad-calma"]', 'vilai_libro_visto:rota': '{' };
  let falla = true;
  let lecturas = 0;
  const visto = crearLibroVisto({
    getItem: async (clave) => { lecturas += 1; if (falla) throw new Error('disco'); return datos[clave] ?? null; },
    setItem: async (clave, valor) => { datos[clave] = valor; },
  });
  await visto.marcar(null, ['obra-pan']);
  assert.equal(lecturas, 0);
  await visto.marcar('a', ['obra-pan']);
  assert.equal(datos['vilai_libro_visto:a'], '["edad-calma"]');
  assert.equal(visto.leer('a'), undefined);
  falla = false;
  await visto.marcar('a', ['obra-pan']);
  assert.deepEqual(JSON.parse(datos['vilai_libro_visto:a']), ['edad-calma', 'obra-pan']);
  assert.equal(await visto.cargar('nueva'), null);
  assert.equal(await visto.cargar('rota'), null);
  assert.equal(Object.keys(datos).length, 2);
});
