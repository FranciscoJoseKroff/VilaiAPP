import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { avanzarAnioVida, asegurarAldeaVida } from './cicloVida.js';
import { crearLlegada } from './llegada.js';
import { personaDelAnio } from './personaDelAnio.js';

const require = createRequire(import.meta.url);
const { crearAldeaPorDefecto } = require('../../backend/src/utils/villageDefaults.js');
const { simularSegundo } = require('../../backend/src/utils/gameSimulation.js');

const ANIO = 50;
// Personas sin nada que contar: comparten edad y carácter, así que nadie destaca (salvo «mayor», que pone Decano).
const persona = (linajeId, extra = {}) => ({ linajeId, nombre: linajeId, edadAnios: 31, padres: [], rasgos: ['gloton', 'sociable'], ...extra });
const aldeaCon = (aldeanos, extra = {}) => ({ _id: 'x', ciclo: { dia: ANIO }, cronica: [], difuntos: [], aldeanos, ...extra });
// Todos los motivos que puede mostrar `id`: se prueban muchos años sin tocar los datos que dependen del año.
const textosDe = (id, aldea, anios = [ANIO]) => new Set(anios.map((dia) => personaDelAnio({ ...aldea, ciclo: { dia } }))
  .filter((hoy) => hoy?.persona.linajeId === id).map(({ motivo, texto }) => `${motivo}: ${texto}`));
const MUCHOS = Array.from({ length: 200 }, (_, i) => 1000 + i);

test('con 2 personas no hay tarjeta; con 3, sí', () => {
  assert.equal(personaDelAnio(aldeaCon([persona('a'), persona('b')])), null);
  assert.ok(personaDelAnio(aldeaCon([persona('a'), persona('b'), persona('c')])));
  assert.equal(personaDelAnio(undefined), null);
});

test('novedades: cada una en su límite y justo fuera de él', () => {
  const novedad = (cambios, extra) => {
    const hoy = personaDelAnio(aldeaCon([persona('Ana', cambios), persona('b'), persona('c')], extra));
    return ['maestro', 'primerHijo', 'luto', 'nacio', 'primerOficio'].includes(hoy.motivo) ? [hoy.persona.nombre, hoy.motivo, hoy.texto] : null;
  };
  assert.deepEqual(novedad({ linajeId: 'nacimiento-50', edadAnios: 0 }), ['Ana', 'nacio', 'Nació este año. La aldea le da la bienvenida.']);
  assert.equal(novedad({ linajeId: 'nacimiento-49', edadAnios: 1 }), null);
  assert.deepEqual(novedad({ edadAnios: 6 }), ['Ana', 'primerOficio', 'Cumplió 6 años. Ya puede elegir su primer oficio.']);
  assert.equal(novedad({ edadAnios: 5 }), null);
  assert.equal(novedad({ edadAnios: 7 }), null);

  const luto = { familiaId: 'f', dueloAniosRestantes: 1 };
  const difunto = (fallecioAnio, familiaId = 'f') => ({ difuntos: [{ linajeId: 'd', nombre: 'Valdaso', familiaId, edadAnios: 70, fallecioAnio }] });
  assert.deepEqual(novedad(luto, difunto(50)), ['Ana', 'luto', 'De luto por Valdaso, de su familia.']);
  assert.equal(novedad(luto, difunto(49)), null);
  assert.equal(novedad(luto, difunto(50, 'otra')), null);
  assert.equal(novedad({ ...luto, dueloAniosRestantes: 0 }, difunto(50)), null);
});

test('primer hijo: solo si nació este año y no hubo otro antes', () => {
  const conHijos = (...ids) => aldeaCon([persona('Ana'), persona('b'), ...ids.map((linajeId) => persona(linajeId, { nombre: 'Edgobel', edadAnios: 1, padres: ['Ana'] }))]);
  // Este año también es novedad el bebé: se mira en las dos posibles respuestas.
  const motivos = (aldea) => ['a', 'b', 'c', 'd', 'e', 'f'].map((sufijo) => {
    const texto = JSON.stringify(aldea).replaceAll('"Ana"', `"Ana-${sufijo}"`);
    return personaDelAnio(JSON.parse(texto));
  });
  assert.ok(motivos(conHijos('nacimiento-50')).some((hoy) => hoy.motivo === 'primerHijo' && hoy.texto === 'Este año nació Edgobel, su primer bebé.'));
  assert.ok(motivos(conHijos('nacimiento-49')).every((hoy) => hoy.motivo !== 'primerHijo'));
  assert.ok(motivos(conHijos('nacimiento-50', 'nacimiento-40')).every((hoy) => hoy.motivo !== 'primerHijo'));
});

test('maestro: reconoce la frase real que cicloVida.js escribe en la crónica', () => {
  const conPractica = (lenador) => avanzarAnioVida(aldeaCon(
    [persona('Ana', { trabajo: 'lenador', esperanza: 80, experiencia: { lenador } }), persona('b', { esperanza: 80 }), persona('c', { esperanza: 80 })],
    { recursos: {}, poblacionMaxima: 3 },
  ));
  const hoy = personaDelAnio(conPractica(17));
  assert.deepEqual([hoy.persona.nombre, hoy.motivo, hoy.texto], ['Ana', 'maestro', 'Este año alcanzó el grado de Maestro.']);
  assert.notEqual(personaDelAnio(conPractica(16)).motivo, 'maestro');
  assert.notEqual(personaDelAnio({ ...conPractica(17), ciclo: { dia: 51 } }).motivo, 'maestro', 'el año siguiente ya no es novedad');
});

test('estados: cada uno en su límite y justo fuera de él', () => {
  const con = (cambios, otros = [], extra = {}) => textosDe('Ana', aldeaCon([persona('Ana', cambios), persona('b'), persona('c'), persona('Decano', { edadAnios: 45 }), ...otros], extra), MUCHOS);
  const practica = (anios) => ({ experiencia: { agricultor: anios } });

  assert.deepEqual([...con(practica(2))], ['unico: Nadie más tiene práctica para trabajar el campo.']);
  assert.equal(con(practica(1)).size, 0);
  assert.equal(con(practica(2), [persona('d', practica(2))]).size, 0);

  assert.deepEqual([...con(practica(10), [persona('d', practica(2))])], ['veterano: Suma 10 años de práctica en el campo.']);
  assert.equal(con(practica(9), [persona('d', practica(2))]).size, 0);

  const hijo = (id) => persona(id, { padres: ['Ana'], rasgos: [] });
  assert.deepEqual([...con({}, [hijo('h1'), hijo('h2')])], ['hijos: Tiene 2 hijos en la aldea.']);
  assert.equal(con({}, [hijo('h1')]).size, 0);
  assert.equal(con({}, [hijo('h1')], { difuntos: [{ ...hijo('h2'), fallecioAnio: 40 }] }).size, 0, 'solo cuentan los vivos');

  const madre = (rasgos) => ({ difuntos: [{ linajeId: 'm', nombre: 'Fadoven', rasgos, padres: [], edadAnios: 70, fallecioAnio: 40 }] });
  assert.deepEqual([...con({ padres: ['m'] }, [], madre(['valiente', 'gloton']))], ['herencia: Heredó de Fadoven su carácter: glotón.']);
  assert.equal(con({ padres: ['m'] }, [], madre(['valiente', 'inquieto'])).size, 0);
  assert.equal(con({ padres: ['olvidada'] }).size, 0);

  assert.deepEqual([...con({ edadAnios: 40 })], ['cumple: Este año cumple 40.']);
  assert.equal(con({ edadAnios: 39 }).size, 0);
  assert.equal(con({ edadAnios: 10 }).size, 0);

  assert.deepEqual([...con({ edadAnios: 45 })], ['mayor: Tiene 45 años. Nadie en la aldea tiene más.']);
  assert.equal(con({ edadAnios: 44 }).size, 0);

  assert.deepEqual([...con({ rasgos: ['valiente', 'gloton'] })], ['caracter: Carácter único en la aldea: valiente.']);
  assert.equal(con({ rasgos: ['valiente', 'gloton'] }, [persona('d', { rasgos: ['valiente', 'gloton'] })]).size, 0);
});

test('los motivos comunes solo salen si la persona no tiene otro, y una novedad gana a todo', () => {
  const comun = { rasgos: ['valiente', 'gloton'], experiencia: { minero: 9 } };
  const aldea = (extra) => aldeaCon([persona('Ana', { ...comun, ...extra }), persona('b'), persona('c'), persona('d', { experiencia: { minero: 9 } })]);
  assert.deepEqual([...textosDe('Ana', aldea({ edadAnios: 40 }), MUCHOS)].map((texto) => texto.split(':')[0]).sort(), ['cumple', 'mayor']);
  const conBebe = aldea({ edadAnios: 40 });
  conBebe.aldeanos.push(persona('nacimiento-50', { edadAnios: 0 }));
  assert.equal(personaDelAnio(conBebe).motivo, 'nacio');
});

// Aldeas reales del servidor, 60 años cada una, con la IA y las llegadas de quien juega.
test('en 12 semillas hay tarjeta casi siempre, ningún motivo domina y el resultado no cambia al pasar por JSON', () => {
  const cuenta = {};
  let anios = 0;
  let conTarjeta = 0;
  for (let semilla = 0; semilla < 12; semilla += 1) {
    const gente = [4, 8, 15, 30][semilla % 4];
    const aldea = crearAldeaPorDefecto(`hoy-${semilla}`);
    Object.assign(aldea, {
      _id: `hoy-${semilla}`,
      poblacionMaxima: gente,
      recursos: { ...aldea.recursos, comida: 200, pan: 80 },
      edificios: ['aserradero', 'granja', 'granero', 'casa', 'molino', 'horno', 'mina'].map((tipoId, i) => (
        { _id: tipoId, tipoId, nivel: 2, x: i, y: 0, completo: true, integridad: 100, contribucionPoblacion: tipoId === 'casa' ? gente - 3 : 0 })),
    });
    const llega = () => Object.assign(aldea, asegurarAldeaVida({ ...aldea, aldeanos: [...aldea.aldeanos, crearLlegada(aldea, ['polivalente', 'maderero', 'hortelano', 'minero', 'guardian'])] }));
    while (aldea.aldeanos.length < gente) llega();
    for (let anio = 0; anio < 60; anio += 1) {
      for (let paso = 0; paso < 18; paso += 1) simularSegundo(aldea, 10);
      aldea.eventoNocturno = { tipo: null, dia: 0 };
      // Quien juega gasta: sin esto los almacenes llenos dejan a todos sin oficio.
      for (const recurso of Object.keys(aldea.recursos)) aldea.recursos[recurso] = Math.floor(aldea.recursos[recurso] * (recurso === 'comida' ? 0.9 : 0.75));
      if (aldea.aldeanos.length < gente * 0.85) llega();
      const hoy = personaDelAnio(aldea);
      anios += 1;
      if (!hoy) continue;
      conTarjeta += 1;
      cuenta[hoy.motivo] = (cuenta[hoy.motivo] || 0) + 1;
      assert.ok(aldea.aldeanos.some((aldeano) => aldeano.linajeId === hoy.persona.linajeId));
      if (anio % 10 === 0) assert.deepEqual(personaDelAnio(JSON.parse(JSON.stringify(aldea))), JSON.parse(JSON.stringify(hoy)));
    }
  }
  assert.ok(conTarjeta / anios >= 0.95, `${conTarjeta} de ${anios} años`);
  for (const [motivo, veces] of Object.entries(cuenta)) assert.ok(veces / conTarjeta <= 0.35, `${motivo}: ${veces} de ${conTarjeta}`);
});
