import assert from 'node:assert/strict';
import test from 'node:test';
import { ESCENA } from '../data/escena.js';
import { spriteHerramienta, spritePersona } from './spritePersona.js';

const GENTE = Array.from({ length: 300 }, (_, i) => ({ linajeId: `linaje-${i}`, edadAnios: 20, trabajo: 'libre' }));

test('cada persona adulta conserva su sprite: no cambia con la edad, el nombre, el id ni el oficio', () => {
  for (const persona of GENTE) {
    const sprite = spritePersona(persona);
    assert.ok(ESCENA[sprite], sprite);
    for (const cambio of [{ edadAnios: 6 }, { edadAnios: 49 }, { nombre: 'Otra' }, { id: 'x' }, { trabajo: 'minero' }]) {
      assert.equal(spritePersona({ ...persona, ...cambio }), sprite);
    }
  }
  // Se reparten: sin el linajeId en la cuenta, todos saldrían iguales.
  assert.equal(new Set(GENTE.map(spritePersona)).size, 9);
});

test('niño hasta los 6 años y anciano desde los 50', () => {
  for (const persona of GENTE) {
    assert.match(spritePersona({ ...persona, edadAnios: 5 }), /^nino_/);
    assert.match(spritePersona({ ...persona, edadAnios: 6 }), /^persona_/);
    assert.match(spritePersona({ ...persona, edadAnios: 49 }), /^persona_/);
    assert.match(spritePersona({ ...persona, edadAnios: 50 }), /^anciano_/);
  }
});

test('el sombrero de campo solo aparece trabajando de agricultor', () => {
  const conSombrero = (trabajo) => GENTE.filter((p) => spritePersona({ ...p, trabajo }) === 'persona_08');
  for (const trabajo of ['libre', 'lenador', 'minero', 'guardia']) assert.equal(conSombrero(trabajo).length, 0, trabajo);
  assert.ok(conSombrero('agricultor').length > 0);
  // El resto de los agricultores sigue siendo reconocible: solo cambia quien tiene sombrero.
  const otros = GENTE.filter((p) => !conSombrero('agricultor').includes(p));
  for (const p of otros) assert.equal(spritePersona({ ...p, trabajo: 'agricultor' }), spritePersona(p));
});

test('la herramienta es la del oficio, el martillo si construye y ninguna en niños o sin oficio', () => {
  for (const trabajo of ['lenador', 'agricultor', 'minero', 'guardia']) {
    assert.ok(ESCENA[spriteHerramienta({ edadAnios: 20, trabajo })], trabajo);
  }
  assert.equal(spriteHerramienta({ edadAnios: 20, trabajo: 'minero', estado: 'construyendo' }), 'herramienta_construccion');
  assert.equal(spriteHerramienta({ edadAnios: 20, trabajo: 'libre' }), null);
  assert.equal(spriteHerramienta({ edadAnios: 3, trabajo: 'minero' }), null);
});
