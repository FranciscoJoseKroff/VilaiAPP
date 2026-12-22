import { useWindowDimensions } from 'react-native';
import { ANCHO_ESCRITORIO } from './useEscritorio';

const ANCHO_RIEL = 88; // pestañas a la izquierda en computador, (tabs)/_layout.js
export const ANCHO_REJILLA = 1280;
const ANCHO_MINIMO_REJILLA = 700;

// Ancho que queda para una pestaña, sin el riel.
export function useAnchoPestana() {
  const { width } = useWindowDimensions();
  return width - (width >= ANCHO_ESCRITORIO ? ANCHO_RIEL : 0);
}

// Cuántas tarjetas de al menos `minimo` px caben por fila. Bajo 700 px, siempre una (celular).
export function useColumnas(minimo) {
  const { width } = useWindowDimensions();
  const ancho = Math.min(ANCHO_REJILLA, useAnchoPestana()) - 24;
  return width < ANCHO_MINIMO_REJILLA ? 1 : Math.max(1, Math.floor((ancho + 12) / (minimo + 12)));
}
