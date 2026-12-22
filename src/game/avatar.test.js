import assert from 'node:assert/strict';
import test from 'node:test';
import { svgDeAvatar } from './avatar.js';

test('cada aldeano tiene su propia cara y siempre la misma', () => {
  const ana = svgDeAvatar('ana');
  assert.match(ana, /^<svg [\s\S]+<\/svg>$/);
  assert.equal(svgDeAvatar('ana'), ana);
  assert.notEqual(svgDeAvatar('pedro'), ana);
});
