// Datos del paisaje estático de la escena (suelo, camino, estanque, flores y bosque), en coordenadas
// del mapa. Es lógica pura, sin Skia, para poder probarla con node --test; PaisajeAldea la dibuja.
// El mapa de la simulación mide 760×360; el paisaje se extiende más allá para que nunca se vean bordes.
import { theme } from '../../../theme.js';
import { MAPA } from '../../simulacion/mundo.js';

export { MAPA };
export const AREA_PAISAJE = { x0: -280, y0: -420, x1: 1040, y1: 780 };

// Ruido determinista (no Math.random): la misma celda siempre da el mismo valor entre 0 y 1.
// Así la decoración no cambia entre aperturas y se respeta la regla de determinismo del proyecto.
export function ruido(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const CELDA_SUELO = 24;
const CELDA_ARBOL = 34;
// Bajo el camino horizontal y a la izquierda del vertical, dentro de la vista inicial.
const ESTANQUE = { x: 250, y: 300 };
const FILAS_ESTANQUE = [44, 66, 78, 84, 80, 68, 46];
const ARBOLES_INTERIORES = [[22, 40], [728, 52], [740, 236], [18, 210], [300, 18], [520, 342], [660, 340], [196, 344]];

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
export function rectangulosPaisaje(estacion) {
  const p = theme.colors.escena[estacion] || theme.colors.escena.primavera;
  const invierno = estacion === 'invierno';
  const piezas = [];

  // Suelo: color base más manchas claras/oscuras dispersas y matas de pasto.
  piezas.push([AREA_PAISAJE.x0, AREA_PAISAJE.y0, AREA_PAISAJE.x1 - AREA_PAISAJE.x0, AREA_PAISAJE.y1 - AREA_PAISAJE.y0, p.suelo]);
  for (let cx = AREA_PAISAJE.x0 / CELDA_SUELO; cx < AREA_PAISAJE.x1 / CELDA_SUELO; cx += 1) {
    for (let cy = AREA_PAISAJE.y0 / CELDA_SUELO; cy < AREA_PAISAJE.y1 / CELDA_SUELO; cy += 1) {
      const r = ruido(cx, cy);
      const x = cx * CELDA_SUELO;
      const y = cy * CELDA_SUELO;
      if (r < 0.13) piezas.push([x, y + 6, CELDA_SUELO, 12, p.sueloClaro]);
      else if (r > 0.88) {
        // Mancha irregular (dos rectángulos) para que no se lea como una columna.
        piezas.push([x, y + 10, 22, 6, p.sueloOscuro]);
        piezas.push([x + 6, y + 6, 12, 4, p.sueloOscuro]);
      }
      if (ruido(cx + 911, cy) < 0.16) piezas.push([x + 8, y + 10, 4, 2, p.sueloOscuro]);
    }
  }

  // Camino de tierra: entra por abajo y cruza la aldea.
  piezas.push([370, 180, 20, AREA_PAISAJE.y1 - 180, p.caminoBorde]);
  piezas.push([372, 180, 16, AREA_PAISAJE.y1 - 180, p.camino]);
  piezas.push([140, 176, 480, 20, p.caminoBorde]);
  piezas.push([140, 178, 480, 16, p.camino]);

  // Estanque: filas centradas forman una mancha redondeada, con orilla y brillos.
  FILAS_ESTANQUE.forEach((ancho, fila) => {
    const y = ESTANQUE.y - (FILAS_ESTANQUE.length * 6) / 2 + fila * 6;
    piezas.push([ESTANQUE.x - ancho / 2 - 3, y - 3, ancho + 6, 12, p.orilla]);
  });
  FILAS_ESTANQUE.forEach((ancho, fila) => {
    const y = ESTANQUE.y - (FILAS_ESTANQUE.length * 6) / 2 + fila * 6;
    piezas.push([ESTANQUE.x - ancho / 2, y, ancho, 6, p.agua]);
  });
  piezas.push([ESTANQUE.x - 22, ESTANQUE.y - 10, 14, 2, p.aguaLuz]);
  piezas.push([ESTANQUE.x + 6, ESTANQUE.y + 2, 10, 2, p.aguaLuz]);

  // Flores y piedras dentro del mapa (en invierno, sin flores).
  for (let cx = 0; cx < MAPA.ancho / 30; cx += 1) {
    for (let cy = 0; cy < MAPA.alto / 30; cy += 1) {
      const r = ruido(cx + 300, cy + 300);
      const x = cx * 30 + Math.floor(ruido(cx, cy + 77) * 24);
      const y = cy * 30 + Math.floor(ruido(cx + 77, cy) * 24);
      if (p.flores.length && r < 0.1) {
        piezas.push([x, y, 3, 3, p.flores[Math.floor(r * 100) % p.flores.length]]);
        piezas.push([x + 1, y + 3, 1, 2, p.copaSombra]);
      } else if (r > 0.965) {
        piezas.push([x, y + 1, 7, 4, theme.colors.salviaOscura]);
        piezas.push([x + 1, y, 4, 2, theme.colors.niebla]);
      }
    }
  }

  // Bosque: rodea el mapa (fuera de la zona de la aldea) y algunos árboles sueltos en los bordes.
  const arboles = ARBOLES_INTERIORES.map(([x, y]) => ({ x, y }));
  for (let cx = Math.floor(AREA_PAISAJE.x0 / CELDA_ARBOL); cx < AREA_PAISAJE.x1 / CELDA_ARBOL; cx += 1) {
    for (let cy = Math.floor(AREA_PAISAJE.y0 / CELDA_ARBOL); cy < AREA_PAISAJE.y1 / CELDA_ARBOL; cy += 1) {
      const x = cx * CELDA_ARBOL + Math.floor(ruido(cx, cy + 5) * 14);
      const y = cy * CELDA_ARBOL + Math.floor(ruido(cx + 5, cy) * 14);
      const fuera = x < -24 || x > MAPA.ancho + 6 || y < -30 || y > MAPA.alto + 8;
      // Más denso lejos de la aldea; justo en el borde quedan claros para que no parezca un muro.
      const distancia = Math.max(-x - 24, x - MAPA.ancho - 6, -y - 30, y - MAPA.alto - 8);
      if (fuera && ruido(cx + 41, cy + 13) < Math.min(0.85, 0.35 + distancia / 220)) arboles.push({ x, y });
    }
  }
  arboles.sort((a, b) => a.y - b.y);
  arboles.forEach(({ x, y }) => arbol(piezas, x, y, p, invierno));

  return piezas;
}
