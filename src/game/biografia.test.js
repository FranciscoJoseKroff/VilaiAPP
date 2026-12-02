import assert from 'node:assert/strict';
import test from 'node:test';
import { biografiaDe } from './biografia.js';

const catalogo = {
  rasgosAldeano: {
    polivalente: { nombre: 'Polivalente', trabajo: null, bono: 0.1 },
    maderero: { nombre: 'Maderero', trabajo: 'lenador', bono: 0.25 },
  },
};

const aldea = {
  ciclo: { dia: 60 },
  aldeanos: [
    { linajeId: 'ana', nombre: 'Ana', edadAnios: 50, padres: [], rasgo: 'polivalente', rasgos: ['valiente', 'trabajador'], trabajo: 'agricultor', modoTrabajo: 'manual' },
    { linajeId: 'nacimiento-30', nombre: 'Mateo', edadAnios: 30, padres: ['ana', 'tomas'], rasgo: 'maderero', rasgos: ['valiente', 'gloton'], trabajo: 'lenador', modoTrabajo: 'automatico', pensamientoActual: 'Falta madera.', dueloAniosRestantes: 1 },
    { linajeId: 'nacimiento-55', nombre: 'Luz', edadAnios: 5, padres: ['nacimiento-30'], trabajo: 'libre' },
    { linajeId: 'forastero-41-0', nombre: 'Pedro', edadAnios: 40, padres: [], trabajo: 'libre' },
  ],
  difuntos: [{ linajeId: 'tomas', nombre: 'Tomás', padres: [], rasgos: ['valiente', 'sociable'], edadAnios: 70, fallecioAnio: 58 }],
  cronica: [
    // Un "Mateo" anterior, que murió antes de que naciera el actual: no debe aparecer en su historia.
    { anio: 12, tipo: 'etapa_vida', texto: 'Mateo pasó de adulto a anciano.' },
    { anio: 36, tipo: 'etapa_vida', texto: 'Mateo pasó de niño a adulto.' },
    { anio: 36, tipo: 'etapa_vida', texto: 'Mateo 2 pasó de niño a adulto.' },
    { anio: 20, tipo: 'aldeano', texto: 'Llegó Ana' },
  ],
};

test('un nacido en la aldea: padres, etapas propias, especialidad, carácter heredado, oficio por decisión, hijos y duelo', () => {
  assert.deepEqual(biografiaDe(aldea, aldea.aldeanos[1], catalogo), [
    'Nació en la aldea el año 30. Sus padres son Ana y Tomás ✝.',
    'Hoy tiene 30 años y es adulto.',
    'El año 36 pasó de niño a adulto.',
    'Su especialidad es maderero: rinde un 25 % más como leñador.',
    'Es valiente y glotón.',
    'Heredó lo valiente de Ana y Tomás.',
    'Trabaja como leñador por decisión propia. Piensa: «Falta madera.»',
    'Tiene 1 hijo: Luz.',
    'Está de luto por un familiar.',
  ]);
});

test('llegada por crónica, oficio asignado y forastero', () => {
  const ana = biografiaDe(aldea, aldea.aldeanos[0], catalogo);
  assert.equal(ana[0], 'Llegó a la aldea el año 20.');
  // La misma entrada no vale para alguien nacido después (sería un homónimo anterior).
  assert.equal(biografiaDe(aldea, { ...aldea.aldeanos[0], edadAnios: 30 }, catalogo)[0], 'Vive en la aldea desde sus primeros días.');
  assert(ana.includes('Trabaja como agricultor porque tú se lo asignaste.'));
  assert(ana.includes('Tiene 1 hijo: Mateo.'));
  const pedro = biografiaDe(aldea, aldea.aldeanos[3], catalogo);
  assert.equal(pedro[0], 'Llegó a la aldea como forastero el año 41.');
  assert(pedro.includes('Por ahora no tiene oficio.'));
  assert(pedro.includes('Aún no tiene hijos.'));
  // Un fundador tiene carácter pero no herencia.
  assert(ana.includes('Es valiente y trabajador.'));
  assert(!ana.some((frase) => frase.startsWith('Heredó')));
});

test('un niño no trabaja y la biografía es determinista', () => {
  const luz = biografiaDe(aldea, aldea.aldeanos[2], catalogo);
  assert(luz.includes('Aún es niño y no trabaja.'));
  assert.deepEqual(luz, biografiaDe(aldea, aldea.aldeanos[2], catalogo));
  assert.deepEqual(biografiaDe(aldea, null), []);
});
