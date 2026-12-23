import test from 'node:test';
import assert from 'node:assert/strict';
import { aportePorOficio, formatoCorto } from './format.js';

test('formatoCorto abrevia miles y millones sin redondear hacia arriba', () => {
  assert.equal(formatoCorto(0), '0');
  assert.equal(formatoCorto(999.9), '999');
  assert.equal(formatoCorto(1000), '1K');
  assert.equal(formatoCorto(1250), '1,2K');
  assert.equal(formatoCorto(1299), '1,2K');
  assert.equal(formatoCorto(3_400_000), '3,4M');
  assert.equal(formatoCorto(undefined), '0');
});

test('el aporte cuenta la edad: un anciano rinde ×0,8 y un niño nada', () => {
  const catalogo = { produccionTrabajador: 0.5, rasgosAldeano: { polivalente: { bono: 0 } } };
  const aporte = (edadAnios) => aportePorOficio({ trabajo: 'lenador', rasgo: 'polivalente', edadAnios }, {}, catalogo, {});
  assert.equal(aporte(30), '+0,5 madera/s');
  assert.equal(aporte(60), '+0,4 madera/s');
  assert.equal(aporte(4), '+0 madera/s');
});
