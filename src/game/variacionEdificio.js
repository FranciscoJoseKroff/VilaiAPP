// Variación de edificios (skill procedural-gen): tejado, chimenea, ventanas y puerta elegidos con la
// semilla de la aldea y una clave (el tipo de edificio o el lote de la vivienda). Determinista y solo
// visual. Antes siete tipos (casa, granero, almacén, molino…) se dibujaban idénticos.
import { aleatorio } from './tiempo.js';
import { theme } from '../../theme.js';

// Tejados posibles para los edificios sin color propio y para las viviendas (colores del tema).
export const COLORES_TEJADO = Object.freeze([
  theme.colors.tejaRoja, theme.colors.terracota, theme.colors.vino, theme.colors.castañoOscuro, theme.colors.azulBruma,
]);
export const FORMAS_TEJADO = Object.freeze(['plano', 'dosAguas', 'escalonado']);
const PUERTAS = Object.freeze(['centro', 'izquierda', 'derecha']);

export function variacionEdificio(semilla, clave) {
  const azar = (campo) => aleatorio(semilla, `variacion:${clave}:${campo}`);
  return {
    tejado: COLORES_TEJADO[Math.floor(azar('tejado') * COLORES_TEJADO.length)],
    forma: FORMAS_TEJADO[Math.floor(azar('forma') * FORMAS_TEJADO.length)],
    chimenea: azar('chimenea') < 0.5,
    ventanas: Math.floor(azar('ventanas') * 3),
    puerta: PUERTAS[Math.floor(azar('puerta') * PUERTAS.length)],
  };
}

// Rectángulos del tejado [x, y, ancho, alto] para una pared que empieza en (x, y + 10) y mide `ancho`.
// Nunca suben de y − 4 (la chimenea, hasta y − 10): así caben en la caja de trazado.js.
export function rectangulosTejado(forma, x, y, ancho) {
  if (forma === 'dosAguas') {
    return [[x - 5, y + 6, ancho + 10, 8], [x, y + 1, ancho, 6], [x + ancho * 0.25, y - 4, ancho * 0.5, 6]];
  }
  if (forma === 'escalonado') {
    return [[x - 5, y + 6, ancho + 10, 8], [x + 3, y, ancho - 6, 7]];
  }
  return [[x - 5, y + 2, ancho + 10, 12]];
}

// Posición x de la puerta (8 px de ancho) y de las ventanas (7 px) sobre una pared de `ancho`.
export function detallesFachada(variacion, x, ancho) {
  const puerta = variacion.puerta === 'izquierda' ? x + 6 : variacion.puerta === 'derecha' ? x + ancho - 14 : x + ancho / 2 - 4;
  const huecos = [x + 5, x + ancho - 12].filter((hx) => hx + 7 <= puerta - 2 || hx >= puerta + 10);
  return { puerta, ventanas: huecos.slice(0, variacion.ventanas) };
}
