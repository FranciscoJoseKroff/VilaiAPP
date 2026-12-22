import { createAvatar } from '@dicebear/core';
// El módulo entero es el estilo (create + meta + schema): pasar solo su función `create` fallaba y
// todos los aldeanos mostraban la inicial.
import * as pixelArt from '@dicebear/pixel-art';

const cache = new Map();

// Cara determinista: la misma semilla (el id del aldeano) da siempre el mismo SVG.
export function svgDeAvatar(semilla) {
  if (!cache.has(semilla)) cache.set(semilla, createAvatar(pixelArt, { seed: semilla }).toString());
  return cache.get(semilla);
}
