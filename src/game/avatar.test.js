import assert from 'node:assert/strict';
import test from 'node:test';
import { semillaDeCara, svgDeAvatar } from './avatar.js';
import { personasDelLinaje } from './linaje.js';

test('cada aldeano tiene su propia cara y siempre la misma', () => {
  const ana = svgDeAvatar('ana');
  assert.match(ana, /^<svg [\s\S]+<\/svg>$/);
  assert.equal(svgDeAvatar('ana'), ana);
  assert.notEqual(svgDeAvatar('pedro'), ana);
});

test('la cara es la misma en la aldea, en el linaje y después de morir', () => {
  const vivo = { _id: 'abc', linajeId: 'nacimiento-12', nombre: 'Ilmo' };
  const [enLinaje] = personasDelLinaje({ aldeanos: [vivo] });
  const [difunto] = personasDelLinaje({ difuntos: [{ linajeId: 'nacimiento-12', nombre: 'Ilmo', edadAnios: 80 }] });
  assert.equal(semillaDeCara(vivo), 'nacimiento-12');
  assert.equal(semillaDeCara(enLinaje), semillaDeCara(vivo));
  assert.equal(semillaDeCara(difunto), semillaDeCara(vivo));
  // Un fundador antiguo sin linaje sigue con la cara de su _id.
  assert.equal(semillaDeCara({ _id: 'abc', nombre: 'Ana' }), 'abc');
});
