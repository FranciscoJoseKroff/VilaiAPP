// Datos del paisaje quieto de la escena (suelo, senda, estanque, tocones y árboles): la lista de sprites
// de src/data/escena.js y dónde se apoya cada uno, en coordenadas del mapa. Es lógica pura, sin Skia,
// para poder probarla con node --test; PaisajeAldea la dibuja.
import { ESCENA } from '../../data/escena.js';
import { MAPA, caminoDe, generarTrazado, mapaDe, ruido, ruidoSuave } from '../../simulacion/trazado.js';

export { MAPA };

const LADO = 16; // lado de una pieza de suelo
const CELDA_ARBOL = 26;
// Lo que se ve fuera del mapa en pantallas grandes, donde la aldea no llena el marco (múltiplos de 16).
const BORDE = { x: 400, y: 560 };
const ESPECIES = ['arbol_alto', 'arbol_bajo', 'arbol_redondo', 'arbol_pino', 'arbol_pino_bajo', 'arbol_seco'];

export function areaPaisaje(nivel = 0) {
  const mapa = mapaDe(nivel);
  return { x: -BORDE.x, y: -BORDE.y, ancho: mapa.ancho + 2 * BORDE.x, alto: mapa.alto + 2 * BORDE.y };
}

// Cuánto se mete en el bosque un árbol con el pie en (x, y): 0 o menos si pisa el mapa. Arriba cuenta
// lo que mide la copa (33 px), para que ninguna tape la aldea por abajo.
function distanciaAlBorde(mapa, x, y) {
  return Math.max(-x - 10, x - mapa.ancho - 10, -y - 4, y - 36 - mapa.alto);
}

// Devuelve [nombre del sprite, x, y] en orden de dibujo. `semilla` es la de la aldea (semillaDe(_id)):
// con la misma semilla el resultado es idéntico (nunca Math.random). `nivel` es el de expansión
// (trazado.js): al abrir una zona, su bosque se tala y quedan tocones.
export function spritesPaisaje(estacion, semilla = 0, nivel = 0) {
  const mapa = mapaDe(nivel);
  const area = areaPaisaje(nivel);
  const s = semilla | 0;
  // El verano usa los sprites de primavera, sin flores.
  const est = ESCENA[`suelo_${estacion}_1`] ? estacion : 'primavera';
  const nieve = est === 'invierno' ? '_nieve' : '';
  // El pasto liso es un fondo de un color (PASTO); aquí van solo las piezas con matas o flores. Así son un
  // tercio de los dibujos y el cambio de estación no da un tirón.
  const piezas = [];

  for (let x = area.x; x < area.x + area.ancho; x += LADO) {
    for (let y = area.y; y < area.y + area.alto; y += LADO) {
      const r = ruido(x, y, s);
      if (r < 0.17) piezas.push([`suelo_${est}_${r < 0.05 && estacion !== 'verano' ? 3 : 2}`, x, y]);
    }
  }

  // Senda: entra por abajo y cruza la aldea. La última pieza se monta sobre la anterior si no calza justo.
  const { horizontal: h, vertical: v } = caminoDe(nivel);
  const finX = h.x + h.ancho - LADO;
  for (let x = h.x + LADO; x < finX; x += LADO) piezas.push([`senda_${est}_h`, x, h.y]);
  piezas.push([`senda_${est}_fin_o`, h.x, h.y], [`senda_${est}_fin_e`, finX, h.y]);
  for (let y = h.y + h.alto; y < area.y + area.alto; y += LADO) piezas.push([`senda_${est}_v`, v.x, y]);
  piezas.push([`senda_${est}_union`, v.x + 3, h.y + h.alto - 5]);

  const { estanque, arboles: arboledas } = generarTrazado(semilla);
  piezas.push([`estanque_${est}`, estanque.x, estanque.y]);

  // Bosque alrededor del mapa: más denso lejos de la aldea; el ruido suave abre claros para que el borde
  // no parezca un muro parejo.
  const conPie = [[`piedras${nieve}`, estanque.x + 38, estanque.y - 20], [`roca${nieve}`, estanque.x + 47, estanque.y + 24]];
  const arbol = (x, y) => conPie.push([`${ESPECIES[Math.floor(ruido(x, y, s + 7) * 5.4)]}_${est}`, x, y]);
  arboledas.forEach(({ x, y }) => arbol(x, y));
  for (let cx = Math.floor(area.x / CELDA_ARBOL); cx * CELDA_ARBOL < area.x + area.ancho; cx += 1) {
    for (let cy = Math.floor(area.y / CELDA_ARBOL); cy * CELDA_ARBOL < area.y + area.alto + 33; cy += 1) {
      const x = cx * CELDA_ARBOL + Math.floor(ruido(cx, cy + 5, s) * 14);
      const y = cy * CELDA_ARBOL + Math.floor(ruido(cx + 5, cy, s) * 14);
      const claro = (ruidoSuave(cx / 5, cy / 5, s + 202) - 0.5) * 0.6;
      const sorteo = ruido(cx + 41, cy + 13, s);
      const hayArbol = (m) => distanciaAlBorde(m, x, y) > 0 && sorteo < Math.min(0.8, 0.15 + distanciaAlBorde(m, x, y) / 260 + claro);
      const tapaLaSenda = (y > v.y && x + 8 > v.x && x - 8 < v.x + v.ancho) || (y > h.y && y - 12 < h.y + h.alto && x - 8 < h.x + h.ancho && x + 8 > h.x);
      if (tapaLaSenda) continue;
      if (hayArbol(mapa)) arbol(x, y);
      // De los talados se ve uno de cada tres tocones: todos juntos ensucian la zona nueva.
      else if (nivel > 0 && hayArbol(MAPA) && ruido(cx, cy, s + 9) < 0.33) conPie.push([`tocon${nieve}`, x, y]);
    }
  }
  // Lo que tiene pie va de atrás hacia delante.
  return piezas.concat(conPie.sort((a, b) => a[2] - b[2]));
}
