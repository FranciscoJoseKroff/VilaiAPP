import assert from 'node:assert/strict';
import test from 'node:test';
import { arbolLinaje, familiaDe } from './linaje.js';
import { asegurarAldeaVida, avanzarAnioVida } from './cicloVida.js';

const aldea = {
  aldeanos: [
    { linajeId: 'alba', nombre: 'Alba', padres: [] },
    { linajeId: 'nacimiento-9', nombre: 'Ana', padres: ['alba', 'bruno'] },
    { linajeId: 'nacimiento-30', nombre: 'Tomás', padres: ['nacimiento-9', 'forastero-3-0'] },
    { linajeId: 'forastero-3-0', nombre: 'Pedro', padres: [] },
  ],
  difuntos: [{ linajeId: 'bruno', nombre: 'Bruno', padres: [], edadAnios: 70, fallecioAnio: 25 }],
};

test('familiaDe junta padres e hijos, vivos y fallecidos', () => {
  const ana = aldea.aldeanos[1];
  const familia = familiaDe(aldea, ana);
  assert.deepEqual(familia.padres.map((p) => [p.nombre, p.vivo]), [['Alba', true], ['Bruno', false]]);
  assert.deepEqual(familia.hijos.map((h) => h.nombre), ['Tomás']);
  // Bruno ya murió, pero sigue teniendo hija.
  assert.deepEqual(familiaDe(aldea, aldea.difuntos[0]).hijos.map((h) => h.nombre), ['Ana']);
  // Un padre que no está en ningún registro aparece como olvidado, no rompe la vista.
  assert.equal(familiaDe(aldea, { padres: ['nadie'] }).padres[0].olvidado, true);
});

test('arbolLinaje cuelga a cada hijo de su primer padre y nombra al otro', () => {
  const arbol = arbolLinaje(aldea);
  assert.deepEqual(arbol.map((rama) => rama.persona.nombre), ['Alba', 'Pedro', 'Bruno']);
  const ana = arbol[0].hijos[0];
  assert.equal(ana.persona.nombre, 'Ana');
  assert.deepEqual(ana.otrosPadres, ['Bruno']);
  assert.equal(ana.hijos[0].persona.nombre, 'Tomás');
  assert.deepEqual(ana.hijos[0].otrosPadres, ['Pedro']);
});

test('arbolLinaje no entra en bucle con datos corruptos', () => {
  const ciclo = { aldeanos: [{ linajeId: 'a', nombre: 'A', padres: ['b'] }, { linajeId: 'b', nombre: 'B', padres: ['a'] }] };
  assert.doesNotThrow(() => arbolLinaje(ciclo));
});

test('el árbol de una simulación larga incluye a todos, vivos y muertos', () => {
  let estado = asegurarAldeaVida({
    _id: 'aldea-arbol',
    poblacionMaxima: 10,
    aldeanos: Array.from({ length: 4 }, (_, i) => ({ _id: `f${i}`, nombre: `F${i}`, edadAnios: 20 + i * 5 })),
  });
  for (let anio = 1; anio <= 120; anio += 1) {
    estado = avanzarAnioVida({ ...estado, ciclo: { dia: anio }, recursos: { comida: 250 } }, { capacidadComida: 250 });
  }
  const contar = (nodo) => 1 + nodo.hijos.reduce((total, hijo) => total + contar(hijo), 0);
  const total = arbolLinaje(estado).reduce((suma, rama) => suma + contar(rama), 0);
  assert.equal(total, estado.aldeanos.length + estado.difuntos.length);
});
