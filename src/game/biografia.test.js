import assert from 'node:assert/strict';
import test from 'node:test';
import { biografiaDe } from './biografia.js';
import { relatoDeEntrada, retratoDe } from './relatos.js';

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

test('un nacido en la aldea: origen, etapas propias, carácter heredado y duelo, sin repetir lo que ya dice la ficha', () => {
  const biografia = biografiaDe(aldea, aldea.aldeanos[1]);
  // La última frase es el retrato con gramática (src/game/relatos.js): varía por aldeano y aldea.
  assert.match(biografia.at(-1), /^(Dicen|Cuentan en \S+|En la taberna se comenta|Los vecinos aseguran) que .+\.$/);
  assert.deepEqual(biografia.slice(0, -1), [
    'Nació en la aldea el año 30.',
    'El año 36 pasó de niño a adulto.',
    'Heredó lo valiente de Ana y Tomás.',
    'Está de luto por un familiar.',
  ]);
});

test('«y» pasa a «e» antes del sonido i, salvo en diptongo', () => {
  const heredero = (segundo) => biografiaDe({
    ...aldea, difuntos: [], aldeanos: [aldea.aldeanos[0], { linajeId: 'otro', nombre: segundo, edadAnios: 40, padres: [], rasgos: ['valiente'] }],
  }, { ...aldea.aldeanos[1], padres: ['ana', 'otro'] });
  assert(heredero('Inés').includes('Heredó lo valiente de Ana e Inés.'));
  assert(heredero('Hilda').includes('Heredó lo valiente de Ana e Hilda.'));
  assert(heredero('Hierro').includes('Heredó lo valiente de Ana y Hierro.'));
});

test('llegada por crónica y forastero', () => {
  const ana = biografiaDe(aldea, aldea.aldeanos[0]);
  assert.equal(ana[0], 'Llegó a la aldea el año 20.');
  // La misma entrada no vale para alguien nacido después (sería un homónimo anterior).
  assert.equal(biografiaDe(aldea, { ...aldea.aldeanos[0], edadAnios: 30 })[0], 'Vive en la aldea desde sus primeros días.');
  const pedro = biografiaDe(aldea, aldea.aldeanos[3]);
  assert.equal(pedro[0], 'Llegó a la aldea como forastero el año 41.');
  // Un fundador tiene carácter pero no herencia.
  assert(!ana.some((frase) => frase.startsWith('Heredó')));
});

test('la biografía es determinista', () => {
  const luz = biografiaDe(aldea, aldea.aldeanos[2]);
  assert.deepEqual(luz, biografiaDe(aldea, aldea.aldeanos[2]));
  assert.deepEqual(biografiaDe(aldea, null), []);
});

test('relatos con gramática: deterministas, sin reglas sin expandir y sin tocar lo que no tiene gramática', () => {
  const tipos = [
    ['construccion', 'Se construyó el primer molino'], ['aldeano', 'Llegó Belmira'], ['nacimiento', 'Nació Tarsén, hijo de Belmira'],
    ['fallecimiento', 'Odalio falleció a los 70 años'], ['etapa_vida', 'Tarsén pasó de niño a adulto.'],
    ['evento', 'Helada: el poblado defendió el invierno, sin daños'], ['edad', 'Comienza la Edad de la Calma'],
    ['reliquia', 'Se halló una reliquia entre las ruinas'], ['investigacion', 'Se completó Herramientas'],
  ];
  const variantes = new Set();
  for (let semilla = 1; semilla <= 200; semilla += 1) {
    for (const [tipo, texto] of tipos) {
      const entrada = { anio: semilla % 30, tipo, texto };
      const relato = relatoDeEntrada(entrada, semilla);
      assert.equal(relato, relatoDeEntrada(entrada, semilla));
      assert.doesNotMatch(relato, /#|\s{2}|\.\.|\bde el\b/, relato);
      // El hecho guardado sigue presente (sin la mayúscula inicial ni el punto final).
      assert.ok(relato.toLowerCase().includes(texto.replace(/\.$/, '').toLowerCase()), relato);
      variantes.add(relato);
    }
    const retrato = retratoDe({ _id: `a${semilla}` }, { nombre: 'A', trabajo: 'minero', rasgos: ['sociable'] });
    assert.doesNotMatch(retrato, /#/);
  }
  assert.ok(variantes.size > 500, `solo ${variantes.size} variantes`);
  // Logros, bendiciones y demostración se muestran tal cual.
  assert.equal(relatoDeEntrada({ anio: 1, tipo: 'logro', texto: 'Logro desbloqueado: Cronista' }, 5), 'Logro desbloqueado: Cronista');
  assert.equal(relatoDeEntrada({ anio: 1, tipo: 'aldeano', texto: 'Ana recibió una bendición' }, 5), 'Ana recibió una bendición');
});
