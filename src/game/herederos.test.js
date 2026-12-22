import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { avisoRelevo, conocidosTrasAusencia, familiaTrasAusencia, fraseConocidos, frasePersona, relevoDe, textoTuFamilia } from './herederos.js';

const require = createRequire(import.meta.url);
const { ESCENARIOS } = require('../../backend/src/utils/escenarios.js');
const { aplicarProgresoInactivo } = require('../../backend/src/utils/offlineProgress.js');

const vivo = (linajeId, nombre, padres = [], edadAnios = 30) => ({ linajeId, nombre, padres, edadAnios });
const difunto = (linajeId, nombre, fallecioAnio, padres = [], edadAnios = 70) => ({ linajeId, nombre, fallecioAnio, padres, edadAnios });
// El jugador salió en el año 100 y volvió en el 160.
const volver = (aldeanos, difuntos = [], anios = 60) => conocidosTrasAusencia({ ciclo: { dia: 160 }, aldeanos, difuntos }, anios);
const nombres = (personas) => personas.map(({ nombre }) => nombre);

test('nadie murió: siguen todos, y quien llegó después no cuenta como conocido', () => {
  const c = volver([vivo('65f0', 'Ana'), vivo('nacimiento-100', 'Luis'), vivo('nacimiento-101', 'Eva'), vivo('forastero-120-0', 'Teo')]);
  assert.deepEqual([c.total, c.siguen, c.fallecidos, c.nuevo], [2, 2, [], null]);
  assert.equal(fraseConocidos(c), 'Siguen todos: 2 personas.');
});

test('sin año nuevo (o sin resumen) todos los vivos son conocidos y no aparece un difunto antiguo', () => {
  const c = volver([vivo('nacimiento-160', 'Eva')], [difunto('a', 'Ana', 160)], 0);
  assert.deepEqual([c.total, c.siguen], [1, 1]);
  assert.equal(fraseConocidos(c), 'Sigue aquí: 1 persona.');
  assert.equal(fraseConocidos(conocidosTrasAusencia(undefined)), '');
});

test('murieron algunos: con familia primero, y la línea extinta lo dice sin culpar', () => {
  const c = volver(
    [vivo('a', 'Ana'), vivo('nacimiento-110', 'Belmira', ['b', 'a'])],
    [difunto('b', 'Bruno', 130), difunto('p', 'Pedro', 101, [], 71), difunto('viejo', 'Aurelio', 100)],
  );
  assert.equal(fraseConocidos(c), 'Sigue 1 de 3.');
  assert.deepEqual(c.fallecidos.map(frasePersona), [
    'Bruno vivió 70 años. Su familia sigue con Belmira.',
    'Pedro vivió 71 años. Su nombre está en el linaje.',
  ]);
});

test('nieto con padre difunto y heredero solo por el segundo padre', () => {
  const c = volver(
    [
      vivo('nacimiento-140', 'Nieta', ['nacimiento-110', 'forastero-120-1']),
      vivo('nacimiento-141', 'Nieto', ['forastero-120-1', 'nacimiento-110']),
      vivo('nacimiento-115', 'Hija', ['forastero-120-1', 'forastero-90-0']),
    ],
    [difunto('65f0', 'Ana', 120, [], 74), difunto('forastero-90-0', 'Omar', 125, [], 80), difunto('nacimiento-110', 'Hijo', 159, ['otro', '65f0'])],
  );
  assert.equal(fraseConocidos(c), 'Pasó una vida entera. Hoy la cuidan sus familias.');
  assert.deepEqual(c.fallecidos.map((p) => [p.nombre, nombres(p.herederos)]), [['Ana', ['Nieta', 'Nieto']], ['Omar', ['Hija']]]);
  assert.equal(frasePersona(c.fallecidos[0]), 'Ana vivió 74 años. Su familia sigue con Nieta y 1 más.');
});

test('sin herederos: presenta a un adulto nuevo, no a un niño', () => {
  const c = volver([vivo('nacimiento-158', 'Niño', [], 2), vivo('forastero-150-0', 'Tarsén', [], 34)], [difunto('a', 'Ana', 120)]);
  assert.equal(fraseConocidos(c), 'Pasó una vida entera. Gente nueva cuida lo que construiste.');
  assert.equal(c.nuevo.nombre, 'Tarsén');
});

test('datos con un ciclo de padres no cuelgan la app', () => {
  const c = volver([vivo('b', 'Beto', ['a'])], [difunto('a', 'Ana', 120, ['b'])]);
  assert.deepEqual(nombres(c.fallecidos[0].herederos), ['Beto']);
});

const nombresRelevo = (aldeanos, difuntos, id = 'a') => {
  const relevo = relevoDe({ aldeanos, difuntos }, id);
  return relevo && [relevo.seguida?.nombre ?? null, relevo.actual?.nombre ?? null];
};
const ana = difunto('a', 'Ana', 150, ['p', 'm'], 74);

test('relevo: ella misma, hijo antes que nieto, nieto con el hijo muerto, hermano, sobrino, nadie', () => {
  const hijo = vivo('h', 'Hijo', ['a'], 20);
  const nieta = vivo('n', 'Nieta', ['h'], 40);
  assert.deepEqual(nombresRelevo([vivo('a', 'Ana'), hijo], []), ['Ana', 'Ana']);
  assert.deepEqual(nombresRelevo([nieta, hijo], [ana]), ['Ana', 'Hijo'], 'la generación pesa más que la edad');
  assert.deepEqual(nombresRelevo([nieta], [ana, difunto('h', 'Hijo', 155, ['a'])]), ['Ana', 'Nieta']);
  const hermano = vivo('s', 'Hermano', ['m', 'otro'], 60);
  const sobrina = vivo('z', 'Sobrina', ['s'], 61);
  assert.deepEqual(nombresRelevo([hijo, hermano], [ana]), ['Ana', 'Hijo'], 'un hijo antes que un hermano');
  assert.deepEqual(nombresRelevo([sobrina, hermano], [ana]), ['Ana', 'Hermano']);
  assert.deepEqual(nombresRelevo([sobrina], [ana, difunto('s', 'Hermano', 152, ['m'])]), ['Ana', 'Sobrina']);
  assert.deepEqual(nombresRelevo([vivo('x', 'Ajeno')], [ana]), ['Ana', null]);
});

test('relevo: en la misma generación, la persona mayor, aunque su padre se registrara después', () => {
  const difuntos = [ana, difunto('h1', 'H1', 151, ['a']), difunto('h2', 'H2', 152, ['a'])];
  assert.deepEqual(nombresRelevo([vivo('n1', 'Menor', ['h1'], 12), vivo('n2', 'Mayor', ['h2'], 33)], difuntos), ['Ana', 'Mayor']);
});

test('relevo: sin favorito o con un id desconocido no hay nada que mostrar; con el nombre olvidado siguen sus hijos', () => {
  for (const id of [null, undefined, '', 'desconocido']) assert.equal(relevoDe({ aldeanos: [vivo('x', 'Ajeno')] }, id), null);
  assert.equal(relevoDe(undefined, 'a'), null);
  assert.deepEqual(nombresRelevo([vivo('h', 'Hijo', ['a'])], []), [null, 'Hijo']);
});

test('avisos del relevo con la app abierta', () => {
  const aviso = (aldeanos) => avisoRelevo(relevoDe({ aldeanos, difuntos: [ana] }, 'a'));
  assert.equal(aviso([vivo('h', 'Odalio', ['a'])]), 'Ana vivió 74 años. Ahora sigues a Odalio, de su familia.');
  assert.equal(aviso([]), 'Ana vivió 74 años. Su nombre queda en el árbol familiar.');
});

test('la familia en el informe: sigue, relevo, nadie, nombre olvidado y final ya contado', () => {
  const informe = (aldeanos, difuntos = [ana], favorito = 'a', anios = 60) => {
    const familia = familiaTrasAusencia({ ciclo: { dia: 160 }, aldeanos, difuntos, favorito }, anios);
    return familia && [familia.titulo, familia.texto, familia.enlace?.texto ?? null];
  };
  assert.deepEqual(informe([vivo('a', 'Ana', [], 63)], []), ['La familia de Ana', 'Ana sigue aquí. Tiene 63 años.', null]);
  assert.deepEqual(informe([vivo('h', 'Odalio', ['a'], 31)]), ['La familia de Ana', 'Ana vivió 74 años. Odalio sigue la familia.', 'Ver a Odalio, 31 años']);
  const ajenos = [vivo('x', 'Norlián', [], 28), vivo('y', 'Norlián', [], 28), vivo('z', 'Norlián', [], 28)];
  assert.deepEqual(informe(ajenos), ['La familia de Ana', 'Ana vivió 74 años. Su nombre queda en el árbol familiar.', 'Conoce a Norlián, 28 años']);
  assert.deepEqual(informe([vivo('h', 'Odalio', ['a'], 31)], []), ['La familia que sigues', 'Pasaron muchos años. Odalio sigue la familia.', 'Ver a Odalio, 31 años']);
  assert.equal(informe(ajenos, [ana], 'a', 10), null, 'murió en el 150, antes de salir: ya se contó');
  assert.equal(informe(ajenos, [ana], null), null);
});

test('texto bajo «Tu familia», el primero que corresponda', () => {
  const texto = (cambios, aldeanos = [], poblacionMaxima = 1, difuntos = []) => {
    const persona = { ...vivo('a', 'Ana'), ...cambios };
    return textoTuFamilia({ aldeanos: [persona, ...aldeanos], difuntos, poblacionMaxima }, persona);
  };
  assert.equal(texto({}, [vivo('h', 'H', ['a'])]), 'Tiene 1 hijo en la aldea.');
  assert.equal(texto({}, [vivo('h', 'H', ['a']), vivo('i', 'I', ['a'])]), 'Tiene 2 hijos en la aldea.');
  for (const edadAnios of [18, 49]) assert.equal(texto({ edadAnios }), 'Sin hijos todavía. Hacen falta casas libres.');
  assert.equal(texto({ edadAnios: 17 }), 'Adulto · sin oficio');
  assert.equal(texto({ edadAnios: 50, trabajo: 'guardia' }), 'Anciano · guardia');
  assert.equal(texto({ trabajo: 'lenador' }, [], 2), 'Adulto · leñador', 'hay casas libres');
  assert.equal(texto({}, [], 1, [difunto('h', 'H', 150, ['a'])]), 'Adulto · sin oficio', 'tuvo un hijo: no es «todavía»');
  assert.equal(texto({ edadAnios: 5 }), 'Está creciendo. Elegirá oficio a los 6 años.');
});

// Simulación real del servidor. La verdad se obtiene al revés: subiendo desde cada vivo hasta sus antepasados.
test('coincide con la simulación real en ausencias de 10 min, 1 h y 8 h', () => {
  let conHerederos = 0;
  for (const segundos of [600, 3600, 28800]) {
    for (let cuenta = 0; cuenta < 3; cuenta += 1) {
      const aldea = JSON.parse(JSON.stringify(ESCENARIOS['aldea-viva'](`cuenta-${cuenta}`)));
      aldea._id = `cuenta-${cuenta}`;
      aldea.poblacionMaxima += cuenta; // con cupos libres nacen hijos
      aldea.ultimoGuardado = new Date(Date.now() - segundos * 1000);
      const alSalir = aldea.aldeanos.map(({ linajeId }) => linajeId).sort();
      // Los años se restan aquí: resumenTiempo.anios solo es correcto con un documento de Mongoose, no con un objeto simple.
      const salida = aldea.ciclo.dia;
      aplicarProgresoInactivo(aldea);

      const c = conocidosTrasAusencia(aldea, aldea.ciclo.dia - salida);
      const vivos = new Set(aldea.aldeanos.map(({ linajeId }) => linajeId));
      assert.deepEqual([...c.fallecidos.map(({ linajeId }) => linajeId), ...alSalir.filter((id) => vivos.has(id))].sort(), alSalir);
      assert.equal(c.total, alSalir.length);

      const padresDe = new Map([...aldea.difuntos, ...aldea.aldeanos].map((p) => [p.linajeId, p.padres]));
      const desciende = (id, antepasado) => (padresDe.get(id) || []).some((padre) => padre === antepasado || desciende(padre, antepasado));
      for (const { linajeId, herederos } of c.fallecidos) {
        conHerederos += herederos.length;
        assert.deepEqual(herederos.map((p) => p.linajeId).sort(), [...vivos].filter((id) => desciende(id, linajeId)).sort());
      }
    }
  }
  assert.ok(conHerederos > 0, 'la prueba no llegó a comparar ninguna descendencia');
});
