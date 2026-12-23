import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import {
  CICLO_VIDA,
  MAX_DIFUNTOS,
  PAREJA,
  asegurarAldeaVida,
  avanzarAnioVida,
  bonoExperiencia,
  etapaVida,
  nivelOficio,
  parejaDe,
  NIVELES_OFICIO,
  multiplicadorProduccion,
  PROBABILIDAD_NACIMIENTO_ANUAL,
  RASGOS_NACIMIENTO,
} from './cicloVida.js';
import { simularProduccionActiva } from './simulation.js';
import { crearAldeanoVida } from '../simulacion/mundo.js';
import { aleatorio, semillaDe } from './tiempo.js';

const require = createRequire(import.meta.url);
const cicloVidaBackend = require('../../backend/src/utils/cicloVida.js');

test('front y back inicializan y envejecen aldeanos con los mismos valores', () => {
  const aldea = {
    _id: 'aldea-prueba',
    recursos: { comida: 10 },
    ciclo: { dia: 50 },
    aldeanos: [
      { _id: 'nina', nombre: 'Luz', edadAnios: 5, esperanza: 70, trabajo: 'lenador' },
      { _id: 'adulto', nombre: 'Sol', edadAnios: 49, esperanza: 75, trabajo: 'agricultor' },
      { _id: 'anciano', nombre: 'Mar', edadAnios: 50, esperanza: 80, trabajo: 'guardia' },
    ],
  };
  assert.deepEqual(CICLO_VIDA, cicloVidaBackend.CICLO_VIDA);
  assert.deepEqual(asegurarAldeaVida(aldea), cicloVidaBackend.asegurarAldeaVida(aldea));
  assert.deepEqual(avanzarAnioVida(aldea), cicloVidaBackend.avanzarAnioVida(aldea));
  const siguiente = avanzarAnioVida(aldea);
  assert.deepEqual(siguiente.aldeanos.map((aldeano) => etapaVida(aldeano)), ['adulto', 'anciano', 'anciano']);
  assert.deepEqual(siguiente.aldeanos.map((aldeano) => aldeano.edadAnios), [6, 50, 51]);
  assert.equal(siguiente.recursos.comida, 9);
  assert.equal(siguiente.aldeanos[0].trabajo, 'libre');
  assert.equal(siguiente.cronica.length, 2);
  assert.equal(multiplicadorProduccion(siguiente.aldeanos[0]), 1);
  assert.equal(multiplicadorProduccion(siguiente.aldeanos[1]), 0.8);
});

test('edad inicial y esperanza son deterministas y respetan sus rangos', () => {
  const aldea = {
    _id: 'aldea-seed',
    aldeanos: Array.from({ length: 100 }, (_, indice) => ({ _id: `aldeano-${indice}`, nombre: `Aldeano ${indice}` })),
  };
  const front = asegurarAldeaVida(aldea);
  const back = cicloVidaBackend.asegurarAldeaVida(aldea);
  assert.deepEqual(front, back);
  assert.equal(crearAldeanoVida(aldea.aldeanos[0], 0, aldea).esperanza, back.aldeanos[0].esperanza);
  assert.equal(crearAldeanoVida(aldea.aldeanos[0], 0, aldea).edadAnios, back.aldeanos[0].edadAnios);
  for (const aldeano of front.aldeanos) {
    assert(aldeano.edadAnios >= 15 && aldeano.edadAnios <= 40);
    assert(aldeano.esperanza >= 62 && aldeano.esperanza <= 82);
  }
});

test('niños no producen y los ancianos producen el 80 %', () => {
  const catalogo = {
    tiposEdificio: {},
    capacidadesBase: { madera: 100 },
    arbol: [],
    reliquias: {},
    estaciones: { primavera: { general: 1, recursos: {} } },
    edades: { calma: { generacion: 1, recursos: {} } },
    produccionTrabajador: 1,
  };
  const recursosDe = (edadAnios) => simularProduccionActiva({
    recursos: { madera: 0 },
    tasasGeneracion: { madera: 0 },
    aldeanos: [{ edadAnios, trabajo: 'lenador', rasgo: 'polivalente' }],
    edificios: [],
    ciclo: { segundos: 0, dia: 1 },
    edad: { id: 'calma' },
    legado: { reliquias: 0 },
  }, catalogo).madera;
  assert.equal(recursosDe(5), 0);
  assert.equal(recursosDe(30), 1);
  assert.equal(recursosDe(60), 0.8);
});

test('nacimientos son deterministas, respetan condiciones y coinciden entre front y back', () => {
  const aldeaId = 'aldea-nacimiento-paridad';
  const semilla = semillaDe(aldeaId);
  const aniosElegibles = [];
  let anioSinNacimiento = null;
  for (let anio = 2; anio < 10000; anio += 1) {
    const suerte = aleatorio(semilla, `nacimiento:probabilidad:${anio}`);
    if (suerte < PROBABILIDAD_NACIMIENTO_ANUAL) {
      aniosElegibles.push(anio);
    } else if (anioSinNacimiento === null) {
      anioSinNacimiento = anio;
    }
  }
  const anioHerencia = aniosElegibles.find((anio) => (
    aleatorio(semilla, `nacimiento:herencia:${anio}`) < 0.7
  ));
  const anioRasgoAleatorio = aniosElegibles.find((anio) => (
    aleatorio(semilla, `nacimiento:herencia:${anio}`) >= 0.7
  ));
  const crearAldea = (anio, cambios = {}) => ({
    _id: aldeaId,
    ciclo: { dia: anio },
    recursos: { comida: 200 },
    poblacionMaxima: 3,
    aldeanos: [
      { id: 'madre', nombre: 'Alba', edadAnios: 30, esperanza: 70, rasgo: 'maderero', trabajo: 'lenador' },
      { id: 'padre', nombre: 'Bruno', edadAnios: 31, esperanza: 75, rasgo: 'hortelano', trabajo: 'agricultor' },
    ],
    ...cambios,
  });
  const nacimiento = avanzarAnioVida(crearAldea(anioHerencia), { capacidadComida: 250 });
  const repetido = avanzarAnioVida(crearAldea(anioHerencia), { capacidadComida: 250 });
  const nacimientoBackend = cicloVidaBackend.avanzarAnioVida(
    crearAldea(anioHerencia),
    { capacidadComida: 250 }
  );
  const recienNacido = nacimiento.aldeanos[2];
  const adultosAntes = crearAldea(anioHerencia).aldeanos;
  const indicePadre = Math.floor(aleatorio(semilla, `nacimiento:padre:${anioHerencia}`) * adultosAntes.length);
  const indiceOtroPadre = Math.floor(aleatorio(semilla, `nacimiento:otro-padre:${anioHerencia}`));
  const segundoIndice = indiceOtroPadre >= indicePadre ? indiceOtroPadre + 1 : indiceOtroPadre;
  const progenitorElegido = aleatorio(semilla, `nacimiento:progenitor-rasgo:${anioHerencia}`) < 0.5
    ? adultosAntes[indicePadre]
    : adultosAntes[segundoIndice];

  assert.deepEqual(nacimiento, repetido);
  assert.deepEqual(nacimiento, nacimientoBackend);
  assert.equal(recienNacido.edadAnios, 0);
  assert(recienNacido.esperanza >= 62 && recienNacido.esperanza <= 82);
  assert.equal(recienNacido.rasgo, progenitorElegido.rasgo);
  assert.equal(recienNacido.linajeId, `nacimiento-${anioHerencia}`);
  assert.deepEqual([...recienNacido.padres].sort(), ['madre', 'padre']);
  assert.equal(
    nacimiento.cronica.at(-1).texto,
    `Nació ${recienNacido.nombre} en la familia de ${adultosAntes[indicePadre].nombre} y ${adultosAntes[segundoIndice].nombre}`
  );

  const nacimientoConRasgoAleatorio = avanzarAnioVida(
    crearAldea(anioRasgoAleatorio),
    { capacidadComida: 250 }
  );
  const rasgoEsperado = RASGOS_NACIMIENTO[
    Math.floor(aleatorio(semilla, `nacimiento:rasgo:${anioRasgoAleatorio}`) * RASGOS_NACIMIENTO.length)
  ];
  assert.deepEqual(
    nacimientoConRasgoAleatorio,
    avanzarAnioVida(crearAldea(anioRasgoAleatorio), { capacidadComida: 250 })
  );
  assert.equal(nacimientoConRasgoAleatorio.aldeanos[2].rasgo, rasgoEsperado);

  const anioSinNacimientoResultado = avanzarAnioVida(
    crearAldea(anioSinNacimiento),
    { capacidadComida: 250 }
  );
  assert.equal(anioSinNacimientoResultado.aldeanos.length, 3);
  assert(!anioSinNacimientoResultado.cronica.some((entrada) => entrada.tipo === 'nacimiento'));

  const aldeaEnMaximo = avanzarAnioVida(
    crearAldea(anioHerencia, { poblacionMaxima: 2 }),
    { capacidadComida: 250 }
  );
  assert.equal(aldeaEnMaximo.aldeanos.length, 3);
  assert(!aldeaEnMaximo.cronica.some((entrada) => entrada.tipo === 'nacimiento'));
  const aldeaUnAdulto = avanzarAnioVida(
    crearAldea(anioHerencia, {
      aldeanos: [
        { id: 'adulto', nombre: 'Alba', edadAnios: 30, esperanza: 70, rasgo: 'maderero' },
        { id: 'anciano', nombre: 'Bruno', edadAnios: 50, esperanza: 75, rasgo: 'hortelano' },
      ],
    }),
    { capacidadComida: 250 }
  );
  assert.equal(aldeaUnAdulto.aldeanos.length, 3);
  assert(!aldeaUnAdulto.cronica.some((entrada) => entrada.tipo === 'nacimiento'));
  // Con un granero enorme bastan 1000 de comida, no la mitad de la capacidad.
  for (const avanzar of [avanzarAnioVida, cicloVidaBackend.avanzarAnioVida]) {
    const conComida = (comida) => avanzar(crearAldea(anioHerencia, { recursos: { comida } }), { capacidadComida: 50000 })
      .cronica.some((entrada) => entrada.tipo === 'nacimiento');
    assert.equal(conComida(1001), true);
    assert.equal(conComida(900), false);
  }
  const aldeaComidaBaja = avanzarAnioVida(
    crearAldea(anioHerencia, { recursos: { comida: 125 } }),
    { capacidadComida: 250 }
  );
  assert.equal(aldeaComidaBaja.aldeanos.length, 3);
  assert(!aldeaComidaBaja.cronica.some((entrada) => entrada.tipo === 'nacimiento'));
});

test('la pareja guarda luto aunque sea de otra familia, igual en front y back', () => {
  const aldea = {
    _id: 'aldea-viudez', ciclo: { dia: 20 }, recursos: { comida: 0 }, poblacionMaxima: 4,
    aldeanos: [
      { id: 'ana', nombre: 'Ana', edadAnios: 63, esperanza: 64, familiaId: 'familia-a' },
      { id: 'beto', nombre: 'Beto', edadAnios: 60, esperanza: 80, familiaId: 'familia-b' },
      { id: 'hija', nombre: 'Luz', edadAnios: 30, esperanza: 75, familiaId: 'familia-a', padres: ['ana', 'beto'] },
      { id: 'vecina', nombre: 'Sol', edadAnios: 40, esperanza: 75, familiaId: 'familia-c' },
    ],
  };
  const front = avanzarAnioVida(aldea);
  assert.deepEqual(front, cicloVidaBackend.avanzarAnioVida(aldea));
  assert.deepEqual(front.aldeanos.map(({ id, dueloAniosRestantes }) => [id, dueloAniosRestantes]), [['beto', 1], ['hija', 1], ['vecina', 0]]);
});

test('muertes, duelo familiar, generaciones y población mínima son idénticos en front y back', () => {
  const aldeaMuerte = {
    _id: 'aldea-muerte',
    ciclo: { dia: 20 },
    recursos: { comida: 0 },
    poblacionMaxima: 5,
    legado: { generaciones: 4 },
    aldeanos: [
      { id: 'abuelo', nombre: 'Tomás', edadAnios: 63, esperanza: 64, familiaId: 'familia-a', rasgo: 'maderero' },
      { id: 'nieta', nombre: 'Luz', edadAnios: 30, esperanza: 75, familiaId: 'familia-a', rasgo: 'hortelano' },
      { id: 'vecino-1', nombre: 'Sol', edadAnios: 25, esperanza: 70, familiaId: 'familia-b', rasgo: 'minero' },
      { id: 'vecino-2', nombre: 'Mar', edadAnios: 24, esperanza: 70, familiaId: 'familia-c', rasgo: 'guardian' },
    ],
  };
  const front = avanzarAnioVida(aldeaMuerte);
  const back = cicloVidaBackend.avanzarAnioVida(aldeaMuerte);
  assert.deepEqual(front, back);
  assert.equal(front.aldeanos.length, 3);
  assert(!front.aldeanos.some((aldeano) => aldeano.id === 'abuelo'));
  assert.equal(front.legado.generaciones, 5);
  assert(front.cronica.some((entrada) => entrada.texto === 'Tomás falleció a los 64 años'));
  const familiarSuperviviente = front.aldeanos.find((aldeano) => aldeano.id === 'nieta');
  assert.equal(familiarSuperviviente.dueloAniosRestantes, 1);
  assert.equal(multiplicadorProduccion(familiarSuperviviente), 0.95);
  assert.equal(multiplicadorProduccion(front.aldeanos.find((aldeano) => aldeano.id === 'vecino-1')), 1);

  const finDuelo = avanzarAnioVida(front);
  assert.equal(finDuelo.aldeanos.find((aldeano) => aldeano.id === 'nieta').dueloAniosRestantes, 0);
  assert.equal(multiplicadorProduccion(finDuelo.aldeanos.find((aldeano) => aldeano.id === 'nieta')), 1);

  const caidaBajoMinimo = avanzarAnioVida({
    ...aldeaMuerte,
    _id: 'aldea-minimo',
    ciclo: { dia: 21 },
    aldeanos: aldeaMuerte.aldeanos.slice(0, 2),
  });
  assert.equal(caidaBajoMinimo.aldeanos.length, 3);
  assert(caidaBajoMinimo.cronica.some((entrada) => entrada.tipo === 'aldeano'));
  assert(caidaBajoMinimo.aldeanos.every((aldeano) => aldeano.familiaId));
});

test('linaje: los fallecidos pasan a difuntos con sus padres, sin repetirse y con tope', () => {
  const aldea = {
    _id: 'aldea-linaje',
    ciclo: { dia: 40 },
    recursos: { comida: 0 },
    aldeanos: [
      { _id: 'abuela', nombre: 'Rosa', edadAnios: 69, esperanza: 70 },
      { _id: 'nieto', nombre: 'Tomás', edadAnios: 20, esperanza: 70, padres: ['hija', 'yerno'] },
      { _id: 'hija', nombre: 'Elena', edadAnios: 45, esperanza: 70, padres: ['abuela'] },
    ],
  };
  const siguiente = avanzarAnioVida(aldea);
  const [{ rasgos, ...difunto }] = siguiente.difuntos;
  assert.deepEqual(difunto, {
    linajeId: 'abuela', nombre: 'Rosa', rasgo: 'polivalente', padres: [], familiaId: 'familia-abuela', edadAnios: 70, fallecioAnio: 40,
  });
  assert.equal(rasgos.length, 2, 'el difunto conserva su carácter');
  // Quedan 2, así que llega un forastero sin padres para mantener el mínimo de 3.
  assert.deepEqual(siguiente.aldeanos.map((aldeano) => aldeano.linajeId), ['nieto', 'hija', 'forastero-40-0']);
  assert.deepEqual(siguiente.aldeanos[2].padres, []);
  assert.deepEqual(siguiente.aldeanos[0].padres, ['hija', 'yerno']);
  assert.deepEqual(siguiente, cicloVidaBackend.avanzarAnioVida(aldea));

  // Si el mismo difunto llega dos veces (por ejemplo, un año repetido), no se duplica.
  const repetido = avanzarAnioVida({ ...aldea, difuntos: siguiente.difuntos });
  assert.equal(repetido.difuntos.length, 1);

  const lleno = Array.from({ length: MAX_DIFUNTOS }, (_, i) => ({ linajeId: `viejo-${i}`, nombre: `Viejo ${i}` }));
  const conTope = avanzarAnioVida({ ...aldea, difuntos: lleno });
  assert.equal(conTope.difuntos.length, MAX_DIFUNTOS);
  assert.equal(conTope.difuntos.at(-1).linajeId, 'abuela');
});

test('linaje: 120 años simulados dan el mismo árbol en front y back', () => {
  let front = asegurarAldeaVida({
    _id: 'aldea-linaje-larga',
    ciclo: { dia: 1 },
    recursos: { comida: 250 },
    poblacionMaxima: 10,
    aldeanos: Array.from({ length: 4 }, (_, i) => ({ _id: `fundador-${i}`, nombre: `Fundador ${i}`, edadAnios: 20 + i * 5 })),
  });
  let back = front;
  for (let anio = 1; anio <= 120; anio += 1) {
    front = avanzarAnioVida({ ...front, ciclo: { dia: anio }, recursos: { comida: 250 } }, { capacidadComida: 250 });
    back = cicloVidaBackend.avanzarAnioVida({ ...back, ciclo: { dia: anio }, recursos: { comida: 250 } }, { capacidadComida: 250 });
  }
  assert.deepEqual(front, back);
  assert(front.difuntos.length >= 4, 'los fundadores ya murieron');
  const conocidos = new Set([...front.aldeanos, ...front.difuntos].map((persona) => persona.linajeId));
  const nacidos = [...front.aldeanos, ...front.difuntos].filter((persona) => persona.padres.length === 2);
  assert(nacidos.length > 0, 'hubo nacimientos');
  // Todo padre referenciado sigue vivo o está en difuntos.
  for (const persona of nacidos) for (const padre of persona.padres) assert(conocidos.has(padre), padre);
});

test('al crecer, el pensamiento de niño se reemplaza (también en aldeas ya guardadas)', () => {
  const aldea = {
    _id: 'aldea-pensamiento',
    ciclo: { dia: 10 },
    aldeanos: [
      { _id: 'crecio', nombre: 'Luz', edadAnios: 19, esperanza: 70, modoTrabajo: 'manual', pensamientoActual: 'Aún es niño y no tiene oficio.' },
      { _id: 'nino', nombre: 'Sol', edadAnios: 3, esperanza: 70, pensamientoActual: 'Aún es niño y no tiene oficio.' },
      { _id: 'otro', nombre: 'Mar', edadAnios: 30, esperanza: 70, pensamientoActual: 'Falta madera.' },
    ],
  };
  const front = asegurarAldeaVida(aldea);
  assert.deepEqual(front.aldeanos.map((a) => a.pensamientoActual), [
    'Ya es adulto y busca dónde ayudar.',
    'Aún es niño y no tiene oficio.',
    'Falta madera.',
  ]);
  assert.deepEqual(front, cicloVidaBackend.asegurarAldeaVida(aldea));
  // Quien cumple 6 años deja de pensar como niño en el siguiente paso de la simulación.
  const cumple = avanzarAnioVida({ ...aldea, aldeanos: [{ _id: 'x', nombre: 'Rio', edadAnios: 5, esperanza: 70 }] });
  assert.equal(asegurarAldeaVida(cumple).aldeanos[0].pensamientoActual, 'Ya es adulto y busca dónde ayudar.');
});

test('nombreLibre genera nombres por sílabas, sin repetir a nadie vivo, iguales en front y servidor', async () => {
  const { nombreLibre, nombreAceptable, nombreDeAldea, lugaresDeAldea } = await import('./nombres.js');
  const servidor = require('../../backend/src/utils/nombres.js');
  const generados = new Set();
  for (let i = 0; i < 500; i += 1) {
    const azar = i / 500;
    const nombre = nombreLibre(azar, []);
    assert.ok(nombreAceptable(nombre), nombre);
    assert.equal(nombre, nombreLibre(azar, []));
    // Paridad: el servidor nombra igual a quien nace o llega mientras la app está cerrada.
    assert.equal(servidor.nombreLibre(azar, []), nombre);
    assert.equal(servidor.nombreDeAldea(i * 7919), nombreDeAldea(i * 7919));
    assert.deepEqual(servidor.lugaresDeAldea(i * 7919), lugaresDeAldea(i * 7919));
    generados.add(nombre);
  }
  // Con sílabas hay muchos más nombres que los 40 del banco anterior.
  assert.ok(generados.size > 300, `solo ${generados.size} nombres distintos`);
  // Si el que toca está ocupado, busca otro; nunca devuelve uno ocupado.
  const ocupado = nombreLibre(0.25, []);
  assert.notEqual(nombreLibre(0.25, [ocupado]), ocupado);
  assert.equal(nombreAceptable('Putamira'), false);
  assert.equal(nombreAceptable('Dardodor'), false);
});

test('un forastero no toma el nombre de alguien que murió hace poco (front y servidor iguales)', () => {
  let repeticiones = 0;
  for (let semilla = 0; semilla < 200; semilla += 1) {
    // Un anciano que muere este año y dos adultos: llega 1 forastero para mantener 3 aldeanos.
    const aldea = asegurarAldeaVida({
      _id: `nombres-${semilla}`,
      ciclo: { dia: 40, segundos: 0 },
      recursos: { comida: 0 },
      poblacionMaxima: 3,
      aldeanos: [
        { _id: 'viejo', nombre: 'Elena', edadAnios: 82, esperanza: 62, trabajo: 'libre' },
        { _id: 'a', nombre: 'Gaspar', edadAnios: 30, esperanza: 80, trabajo: 'libre' },
        { _id: 'b', nombre: 'Paz', edadAnios: 30, esperanza: 80, trabajo: 'libre' },
      ],
    });
    const siguiente = avanzarAnioVida(aldea);
    assert.deepEqual(siguiente, cicloVidaBackend.avanzarAnioVida(aldea));
    const recientes = siguiente.difuntos.map((difunto) => difunto.nombre);
    assert.ok(recientes.includes('Elena'), 'el anciano debía morir');
    const llegados = siguiente.aldeanos.filter((aldeano) => !['Gaspar', 'Paz'].includes(aldeano.nombre));
    if (llegados.some((aldeano) => recientes.includes(aldeano.nombre))) repeticiones += 1;
  }
  assert.equal(repeticiones, 0);
});

test('experiencia por oficio: niveles por años y bono de 5 % por nivel', () => {
  const niveles = [0, 1, 2, 4, 5, 9, 10, 17, 18, 40].map(nivelOficio);
  assert.deepEqual(niveles, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(NIVELES_OFICIO[nivelOficio(18)].nombre, 'Maestro');
  const aldeano = { trabajo: 'minero', experiencia: { minero: 10, lenador: 3 } };
  assert.ok(Math.abs(bonoExperiencia(aldeano) - 0.15) < 1e-9);
  assert.equal(bonoExperiencia(aldeano, 'lenador'), 0.05);
  assert.equal(bonoExperiencia({ trabajo: 'libre', experiencia: { minero: 30 } }), 0, 'libre no tiene bono');
});

test('experiencia por oficio: un año suma solo al oficio actual, nunca a niños ni libres', () => {
  const aldea = {
    _id: 'aldea-experiencia',
    recursos: { comida: 0 },
    ciclo: { dia: 10 },
    aldeanos: [
      { _id: 'a', nombre: 'Ana', edadAnios: 30, esperanza: 80, trabajo: 'lenador', experiencia: { lenador: 1, minero: 4 } },
      { _id: 'b', nombre: 'Beto', edadAnios: 30, esperanza: 80, trabajo: 'libre' },
      { _id: 'c', nombre: 'Cami', edadAnios: 3, esperanza: 80, trabajo: 'lenador' },
    ],
  };
  const despues = avanzarAnioVida(aldea);
  assert.deepEqual(despues.aldeanos[0].experiencia, { lenador: 2, agricultor: 0, minero: 4, guardia: 0 });
  assert.deepEqual(despues.aldeanos[1].experiencia, { lenador: 0, agricultor: 0, minero: 0, guardia: 0 });
  assert.deepEqual(despues.aldeanos[2].experiencia, { lenador: 0, agricultor: 0, minero: 0, guardia: 0 });
  // Subir a oficial no va a la crónica; llegar a maestro (18 años) sí, igual en front y servidor.
  assert.ok(!despues.cronica.some((e) => e.tipo === 'oficio'));
  assert.deepEqual(cicloVidaBackend.avanzarAnioVida(aldea), despues);
  const casiMaestra = { ...aldea, aldeanos: [{ ...aldea.aldeanos[0], experiencia: { lenador: 17 } }] };
  assert.ok(avanzarAnioVida(casiMaestra).cronica.some((e) => e.tipo === 'oficio' && e.texto === 'Ana llegó a maestro como leñador.'));
});

test('experiencia por oficio: un maestro produce un 20 % más que un aprendiz', () => {
  const catalogo = {
    tiposEdificio: {},
    capacidadesBase: { madera: 100 },
    arbol: [],
    reliquias: {},
    estaciones: { primavera: { general: 1, recursos: {} } },
    edades: { calma: { generacion: 1, recursos: {} } },
    produccionTrabajador: 1,
  };
  const recursosDe = (experiencia) => simularProduccionActiva({
    recursos: { madera: 0 },
    tasasGeneracion: { madera: 0 },
    aldeanos: [{ edadAnios: 30, trabajo: 'lenador', rasgo: 'polivalente', experiencia }],
    edificios: [],
    ciclo: { segundos: 0, dia: 1 },
    edad: { id: 'calma' },
    legado: { reliquias: 0 },
  }, catalogo).madera;
  assert.equal(recursosDe(undefined), 1);
  assert.ok(Math.abs(recursosDe({ lenador: 18 }) - 1.2) < 1e-9);
});

// Regresión: los forasteros del primer año ocupaban el cupo de una casa construida antes.
test('una casa aporta el mismo cupo si se construye antes o después del primer año, igual en front y back', () => {
  const casa = { tipoId: 'casa', nivel: 2, contribucionPoblacion: 2 };
  const aldea = (cambios) => ({ _id: 'cupo', ciclo: { dia: 1 }, recursos: { comida: 0 }, aldeanos: [{ _id: 'a', nombre: 'A', edadAnios: 20, esperanza: 80 }], edificios: [], poblacionMaxima: 1, ...cambios });
  const antes = avanzarAnioVida(aldea({ edificios: [casa], poblacionMaxima: 3 }));
  const sinCasa = avanzarAnioVida(aldea());
  assert.equal(sinCasa.poblacionMaxima, 3);
  assert.equal(antes.poblacionMaxima, sinCasa.poblacionMaxima + casa.contribucionPoblacion);
  assert.equal(avanzarAnioVida(aldea({ poblacionMaxima: 12 })).poblacionMaxima, 12, 'nunca baja');
  assert.deepEqual(antes, cicloVidaBackend.avanzarAnioVida(aldea({ edificios: [casa], poblacionMaxima: 3 })));
});

// Avanza un año con comida de sobra; `anio` es el que termina.
const vivirAnio = (aldea, ciclo = { avanzarAnioVida }) => ciclo.avanzarAnioVida(
  { ...aldea, recursos: { ...aldea.recursos, comida: 250 }, ciclo: { dia: Number(aldea.ciclo.dia) + 1, segundos: 0 } },
  { capacidadComida: 250 }
);
const persona = (linajeId, extra = {}) => ({
  _id: linajeId, linajeId, nombre: linajeId, edadAnios: 30, esperanza: 82, trabajo: 'libre', rasgo: 'polivalente', padres: [], ...extra,
});
const conGente = (aldeanos, extra = {}) => ({
  _id: 'parejas', recursos: { comida: 250 }, ciclo: { dia: 1, segundos: 0 }, poblacionMaxima: 8, edificios: [], aldeanos, difuntos: [], cronica: [], ...extra,
});

test('en 160 años nadie tiene hijos con un pariente directo, siendo menor ni con mucha diferencia de edad', () => {
  let nacimientos = 0;
  for (let semilla = 0; semilla < 60; semilla += 1) {
    const conocidos = new Map();
    let aldea = asegurarAldeaVida(conGente([0, 1, 2, 3].map((i) => persona(`f${i}`, { edadAnios: undefined, edad: undefined })), { _id: `parejas-${semilla}`, poblacionMaxima: [4, 8, 15][semilla % 3] }));
    aldea.aldeanos.forEach((a) => conocidos.set(a.linajeId, a));
    for (let anio = 0; anio < 160; anio += 1) {
      const maximo = aldea.poblacionMaxima;
      aldea = { ...vivirAnio(aldea), poblacionMaxima: maximo };
      for (const nuevo of aldea.aldeanos.filter((a) => !conocidos.has(a.linajeId))) {
        conocidos.set(nuevo.linajeId, nuevo);
        if (!nuevo.padres.length) continue;
        nacimientos += 1;
        const [a, b] = nuevo.padres.map((id) => aldea.aldeanos.find((x) => x.linajeId === id));
        assert.ok(a.edadAnios >= PAREJA.edadMinima && b.edadAnios >= PAREJA.edadMinima);
        assert.ok(!a.padres.includes(b.linajeId) && !b.padres.includes(a.linajeId), 'padre o madre con hijo');
        assert.ok(!a.padres.some((id) => b.padres.includes(id)), 'hermanos');
        assert.ok(Math.abs(a.edadAnios - b.edadAnios) <= PAREJA.diferenciaMaxima);
      }
    }
  }
  assert.ok(nacimientos > 300, `muy pocos nacimientos: ${nacimientos}`);
});

test('si tocaba nacer y nadie puede formar pareja, llega un forastero con su carácter, igual en app y servidor', () => {
  const hermanos = conGente(['h1', 'h2', 'h3'].map((id) => persona(id, { padres: ['p', 'm'] })));
  let llegadas = 0;
  for (let dia = 1; dia <= 40; dia += 1) {
    const app = vivirAnio({ ...hermanos, ciclo: { dia } });
    assert.deepEqual(app, vivirAnio({ ...hermanos, ciclo: { dia } }, cicloVidaBackend));
    assert.ok(!app.aldeanos.some((a) => a.linajeId.startsWith('nacimiento-')));
    if (app.aldeanos.length === 4) {
      llegadas += 1;
      // Sin carácter al llegar, la IA de la app y la del servidor elegían oficios distintos ese segundo.
      assert.equal(app.aldeanos[3].rasgos.length, 2);
      assert.deepEqual(asegurarAldeaVida(app).aldeanos[3].rasgos, app.aldeanos[3].rasgos);
    }
  }
  assert.ok(llegadas > 3);
});

test('la pareja es estable, y quien enviuda puede empezar otra', () => {
  const hija = persona('hija', { edadAnios: 3, padres: ['ana', 'leo'] });
  const juntos = [persona('ana'), persona('leo'), persona('eva'), persona('teo'), hija];
  assert.equal(parejaDe(juntos, juntos[0]).linajeId, 'leo');
  const padresDe = (aldeanos) => {
    const vistos = new Set();
    for (let dia = 1; dia <= 120; dia += 1) {
      const nuevo = vivirAnio(conGente(aldeanos, { ciclo: { dia } })).aldeanos.find((a) => a.linajeId.startsWith('nacimiento-'));
      if (nuevo) vistos.add([...nuevo.padres].sort().join('+'));
    }
    return [...vistos].sort();
  };
  assert.deepEqual(padresDe(juntos), ['ana+leo', 'eva+teo']);
  const viuda = juntos.filter((a) => a.linajeId !== 'leo');
  assert.equal(parejaDe(viuda, viuda[0]), undefined);
  assert.ok(padresDe(viuda).some((par) => par.includes('ana')));
});

test('la pareja es mutua aunque los padres se eligieran al azar, y quien aún no tiene datos no rompe nada', () => {
  const gente = [
    persona('ana'), persona('leo'), persona('eva'),
    persona('hijo1', { edadAnios: 5, padres: ['ana', 'leo'] }), persona('hijo2', { edadAnios: 2, padres: ['leo', 'eva'] }),
    { nombre: 'Recién', linajeId: 'llegada-3-5' },
  ];
  const parejas = gente.slice(0, 3).map((quien) => parejaDe(gente, quien)?.linajeId);
  assert.deepEqual(parejas, [undefined, 'eva', 'leo']);
  assert.equal(parejaDe(gente, gente[5]), undefined);
});
