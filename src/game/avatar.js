import { createAvatar } from '@dicebear/core';
// El módulo entero es el estilo (create + meta + schema): pasar solo su función `create` fallaba y
// todos los aldeanos mostraban la inicial.
import * as pixelArt from '@dicebear/pixel-art';
import { idDe } from './linaje.js';

const cache = new Map();

// linajeId primero (idDe): es lo único que un aldeano conserva al morir.
export const semillaDeCara = (aldeano, indice = 0) => idDe(aldeano) || `${aldeano?.nombre || 'aldeano'}-${indice}`;

// Cara determinista: la misma semilla (semillaDeCara) da siempre el mismo SVG.
export function svgDeAvatar(semilla) {
  if (!cache.has(semilla)) cache.set(semilla, createAvatar(pixelArt, { seed: semilla }).toString());
  return cache.get(semilla);
}
