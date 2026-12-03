// Datos del paisaje estático de la escena (suelo, camino, estanque, flores y bosque), en coordenadas
// del mapa. Es lógica pura, sin Skia, para poder probarla con node --test; PaisajeAldea la dibuja.
// El mapa de la simulación mide 760×360; el paisaje se extiende más allá para que nunca se vean bordes.
import { theme } from '../../../theme.js';
import { ESTANQUE_FILAS, MAPA, caminoDe, generarTrazado, mapaDe, ruido, ruidoSuave } from '../../simulacion/trazado.js';

export { MAPA, ruido };
// Llega hasta la zona de expansión más lejana (mapaDe(2) mide 1260 de ancho) más el mismo margen.
export const AREA_PAISAJE = { x0: -280, y0: -420, x1: 1540, y1: 780 };

// Todo el ruido es determinista (no Math.random) y depende de la semilla de la aldea: la decoración
// no cambia entre aperturas, pero cada aldea tiene la suya.
const CELDA_SUELO = 24;
const CELDA_ARBOL = 34;

function arbol(piezas, x, y, p, invierno) {
  piezas.push(
    [x - 2, y + 20, 20, 4, p.sueloOscuro],
    [x + 6, y + 14, 5, 8, theme.colors.troncoArbol],
    [x, y + 6, 17, 10, p.copaSombra],
    [x + 1, y + 1, 15, 10, p.copa],
    [x + 4, y - 3, 9, 6, p.copa],
    [x + 4, y + (invierno ? -3 : 1), invierno ? 9 : 5, 3, p.copaLuz],
  );
}

// Devuelve el paisaje como lista de rectángulos [x, y, ancho, alto, color], en orden de dibujo.
// Tocón de un árbol talado al abrir una zona de expansión.
function tocon(piezas, x, y, p) {
  piezas.push([x + 3, y + 18, 11, 4, p.sueloOscuro], [x + 5, y + 14, 7, 6, theme.colors.troncoArbol], [x + 6, y + 14, 5, 2, p.orilla]);
}

// Dentro del mapa ampliado por `nivel` (0 = sin expansión)? Con margen para que el borde respire.
function fueraDe(mapa, x, y) {
  return x < -24 || x > mapa.ancho + 6 || y < -30 || y > mapa.alto + 8;
}
function distanciaAlBorde(mapa, x, y) {
  return Math.max(-x - 24, x - mapa.ancho - 6, -y - 30, y - mapa.alto - 8);
}

// `semilla` es la de la aldea (semillaDe(_id)); con la misma semilla el resultado es idéntico.
// `nivel` es el de expansión (trazado.js): al abrir una zona, su bosque se tala y quedan tocones.
export function rectangulosPaisaje(estacion, semilla = 0, nivel = 0) {
  const mapa = mapaDe(nivel);
  const p = theme.colors.escena[estacion] || theme.colors.escena.primavera;
  const invierno = estacion === 'invierno';
  const piezas = [];
  const { estanque, arboles: arbolesSueltos } = generarTrazado(semilla);
  const s = semilla | 0;

  // Suelo: color base, praderas claras y zonas oscuras con forma (ruido suave), y matas de pasto.
  piezas.push([AREA_PAISAJE.x0, AREA_PAISAJE.y0, AREA_PAISAJE.x1 - AREA_PAISAJE.x0, AREA_PAISAJE.y1 - AREA_PAISAJE.y0, p.suelo]);
  for (let cx = AREA_PAISAJE.x0 / CELDA_SUELO; cx < AREA_PAISAJE.x1 / CELDA_SUELO; cx += 1) {
    for (let cy = AREA_PAISAJE.y0 / CELDA_SUELO; cy < AREA_PAISAJE.y1 / CELDA_SUELO; cy += 1) {
      const zona = ruidoSuave(cx / 6, cy / 6, s + 101);
      const r = ruido(cx, cy, s);
      const x = cx * CELDA_SUELO;
      const y = cy * CELDA_SUELO;
      // Las manchas se agrupan donde el ruido suave es alto (pradera) o bajo (tierra húmeda).
      if (zona > 0.64 && r < 0.55) piezas.push([x, y + 6, CELDA_SUELO, 12, p.sueloClaro]);
      else if (zona < 0.33 && r > 0.55) {
        // Mancha irregular (dos rectángulos) para que no se lea como una columna.
        piezas.push([x, y + 10, 22, 6, p.sueloOscuro]);
        piezas.push([x + 6, y + 6, 12, 4, p.sueloOscuro]);
      }
      if (ruido(cx + 911, cy, s) < 0.16) piezas.push([x + 8, y + 10, 4, 2, p.sueloOscuro]);
    }
  }

  // Camino de tierra: entra por abajo y cruza la aldea.
  const { horizontal: h, vertical: v } = caminoDe(nivel);
  piezas.push([v.x, v.y, v.ancho, AREA_PAISAJE.y1 - v.y, p.caminoBorde]);
  piezas.push([v.x + 2, v.y, v.ancho - 4, AREA_PAISAJE.y1 - v.y, p.camino]);
  piezas.push([h.x, h.y, h.ancho, h.alto, p.caminoBorde]);
  piezas.push([h.x, h.y + 2, h.ancho, h.alto - 4, p.camino]);

  // Estanque: filas centradas forman una mancha redondeada, con orilla y brillos.
  ESTANQUE_FILAS.forEach((ancho, fila) => {
    const y = estanque.y - (ESTANQUE_FILAS.length * 6) / 2 + fila * 6;
    piezas.push([estanque.x - ancho / 2 - 3, y - 3, ancho + 6, 12, p.orilla]);
  });
  ESTANQUE_FILAS.forEach((ancho, fila) => {
    const y = estanque.y - (ESTANQUE_FILAS.length * 6) / 2 + fila * 6;
    piezas.push([estanque.x - ancho / 2, y, ancho, 6, p.agua]);
  });
  piezas.push([estanque.x - 22, estanque.y - 10, 14, 2, p.aguaLuz]);
  piezas.push([estanque.x + 6, estanque.y + 2, 10, 2, p.aguaLuz]);

  // Flores y piedras dentro del mapa (en invierno, sin flores).
  for (let cx = 0; cx < mapa.ancho / 30; cx += 1) {
    for (let cy = 0; cy < MAPA.alto / 30; cy += 1) {
      const r = ruido(cx + 300, cy + 300, s);
      const x = cx * 30 + Math.floor(ruido(cx, cy + 77, s) * 24);
      const y = cy * 30 + Math.floor(ruido(cx + 77, cy, s) * 24);
      if (p.flores.length && r < 0.1) {
        piezas.push([x, y, 3, 3, p.flores[Math.floor(r * 100) % p.flores.length]]);
        piezas.push([x + 1, y + 3, 1, 2, p.copaSombra]);
      } else if (r > 0.965) {
        piezas.push([x, y + 1, 7, 4, theme.colors.salviaOscura]);
        piezas.push([x + 1, y, 4, 2, theme.colors.niebla]);
      }
    }
  }

  // Bosque: rodea el mapa (fuera de la zona de la aldea), más árboles sueltos en los lotes sin edificio.
  // Al expandirse, los árboles que había dentro de la zona nueva quedan como tocones (fuera del camino).
  const arboles = arbolesSueltos.map(({ x, y }) => ({ x, y }));
  const tocones = [];
  for (let cx = Math.floor(AREA_PAISAJE.x0 / CELDA_ARBOL); cx < AREA_PAISAJE.x1 / CELDA_ARBOL; cx += 1) {
    for (let cy = Math.floor(AREA_PAISAJE.y0 / CELDA_ARBOL); cy < AREA_PAISAJE.y1 / CELDA_ARBOL; cy += 1) {
      const x = cx * CELDA_ARBOL + Math.floor(ruido(cx, cy + 5, s) * 14);
      const y = cy * CELDA_ARBOL + Math.floor(ruido(cx + 5, cy, s) * 14);
      // Más denso lejos de la aldea; el ruido suave abre claros y bosquecillos para que el borde no
      // parezca un muro parejo.
      const claro = (ruidoSuave(cx / 4, cy / 4, s + 202) - 0.5) * 0.6;
      const sorteo = ruido(cx + 41, cy + 13, s);
      const hayArbol = (m) => fueraDe(m, x, y) && sorteo < Math.min(0.88, 0.2 + distanciaAlBorde(m, x, y) / 220 + claro);
      if (hayArbol(mapa)) arboles.push({ x, y });
      else if (nivel > 0 && hayArbol(MAPA) && !(y + 22 > h.y && y + 14 < h.y + h.alto)) tocones.push({ x, y });
    }
  }
  tocones.forEach(({ x, y }) => tocon(piezas, x, y, p));
  arboles.sort((a, b) => a.y - b.y);
  arboles.forEach(({ x, y }) => arbol(piezas, x, y, p, invierno));

  return piezas;
}
