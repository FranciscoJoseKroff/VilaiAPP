// Trazado procedural de la aldea: dónde va cada edificio, el estanque y los árboles sueltos.
// Es lógica pura (sin React ni Skia) y determinista: la misma semilla (el _id de la aldea) da
// siempre el mismo pueblo, y cada aldea tiene el suyo. Coordenadas de PANTALLA (y hacia abajo).
//
// Técnica: «lotes y validación». El mapa se divide en lotes que no tocan el camino; la semilla elige
// cuál es el estanque y en qué orden se ocupan los demás (primero los cercanos al cruce, así la
// aldea crece desde el camino hacia afuera). Antes cada edificio nuevo se guardaba en
// x = cantidad × 120, y desde el 7.º quedaban fuera del mapa.

export const MAPA = { ancho: 760, alto: 360 };

// Camino de tierra (con su borde): una franja horizontal y una vertical que baja desde el cruce.
export const CAMINO = {
  horizontal: { x: 140, y: 176, ancho: 480, alto: 20 },
  vertical: { x: 370, y: 180, ancho: 20, alto: MAPA.alto - 180 },
};

// Los edificios crecen con el nivel; desde este nivel se dibujan del mismo tamaño para caber en su lote.
export const NIVEL_VISUAL_MAXIMO = 7;

// ── Expansión: con más población el mapa crece hacia el este (solo a lo ancho: el alto no cambia, así
// la conversión de y entre la simulación y el dibujo sigue igual). Es solo visual: no se guarda.
export const ANCHO_ZONA = 250;
export const UMBRALES_EXPANSION = Object.freeze([12, 20]);

export function nivelExpansion(poblacion) {
  return UMBRALES_EXPANSION.filter((umbral) => Number(poblacion) >= umbral).length;
}

export function mapaDe(nivel = 0) {
  return { ancho: MAPA.ancho + Math.max(0, nivel) * ANCHO_ZONA, alto: MAPA.alto };
}

// El camino horizontal llega hasta la última zona abierta.
export function caminoDe(nivel = 0) {
  if (nivel <= 0) return CAMINO;
  const { horizontal } = CAMINO;
  return { ...CAMINO, horizontal: { ...horizontal, ancho: mapaDe(nivel).ancho - 40 - horizontal.x } };
}

// Ruido determinista (no Math.random): la misma celda y semilla dan siempre el mismo valor entre 0 y 1.
export function ruido(a, b, semilla = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(semilla | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Ruido suave (value noise): interpola el ruido de las esquinas de la celda. Da manchas con forma
// (praderas, claros) en vez de puntos sueltos. Dos octavas: la forma grande más un poco de detalle.
function suave(x, y, semilla) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const arriba = ruido(x0, y0, semilla) + (ruido(x0 + 1, y0, semilla) - ruido(x0, y0, semilla)) * sx;
  const abajo = ruido(x0, y0 + 1, semilla) + (ruido(x0 + 1, y0 + 1, semilla) - ruido(x0, y0 + 1, semilla)) * sx;
  return arriba + (abajo - arriba) * sy;
}

export function ruidoSuave(x, y, semilla = 0) {
  return (suave(x, y, semilla) + 0.5 * suave(x * 2.03, y * 2.03, semilla + 1)) / 1.5;
}

// Lotes: 6 por fila sobre el camino (2 filas) y 3 + 3 bajo él, a cada lado del camino vertical.
function lotesBase() {
  const lotes = [];
  const fila = (y, alto, desde, hasta, columnas, junto) => {
    const ancho = (hasta - desde) / columnas;
    for (let c = 0; c < columnas; c += 1) lotes.push({ x: desde + c * ancho, y, ancho, alto, junto });
  };
  const sobre = CAMINO.horizontal.y;
  const bajo = CAMINO.horizontal.y + CAMINO.horizontal.alto;
  const mitadSobre = sobre / 2;
  const mitadBajo = (MAPA.alto - bajo) / 2;
  fila(0, mitadSobre, 0, MAPA.ancho, 6, false);
  fila(mitadSobre, mitadSobre, 0, MAPA.ancho, 6, true);
  for (const [desde, hasta] of [[0, CAMINO.vertical.x], [CAMINO.vertical.x + CAMINO.vertical.ancho, MAPA.ancho]]) {
    fila(bajo, mitadBajo, desde, hasta, 3, true);
    fila(bajo + mitadBajo, mitadBajo, desde, hasta, 3, false);
  }
  return lotes;
}

// Distancia del centro de un lote al camino más cercano.
function distanciaAlCamino(lote) {
  const cx = lote.x + lote.ancho / 2;
  const cy = lote.y + lote.alto / 2;
  const { horizontal: h, vertical: v } = CAMINO;
  const aRect = (r) => Math.hypot(Math.max(r.x - cx, 0, cx - r.x - r.ancho), Math.max(r.y - cy, 0, cy - r.y - r.alto));
  return Math.min(aRect(h), aRect(v));
}

export const ESTANQUE_FILAS = [44, 66, 78, 84, 80, 68, 46];

// Recuadro que ocupa un edificio dibujado (tejado con su chimenea, paredes y letrero de la taberna),
// en pantalla. El tejado a dos aguas y la chimenea (variacionEdificio.js) suben hasta y − 10.
export function cajaEdificio(tipoId, x, y, nivel = NIVEL_VISUAL_MAXIMO) {
  const torre = tipoId === 'torreVigilancia';
  const n = Math.min(Math.max(1, nivel), NIVEL_VISUAL_MAXIMO);
  const ancho = torre ? 28 : 40 + n * 8;
  const alto = torre ? 64 : 30 + n * 4;
  return torre
    ? { x: x - 4, y: y - 7, ancho: ancho + 8, alto: alto + 17 }
    : { x: x - 5, y: y - 10, ancho: ancho + 15, alto: alto + 20 };
}

// Vivienda decorativa de las zonas nuevas: pared de 30×20 con tejado y chimenea (hasta y − 10).
export const VIVIENDA = { ancho: 30, alto: 20 };
export function cajaVivienda(x, y) {
  return { x: x - 4, y: y - 10, ancho: VIVIENDA.ancho + 8, alto: VIVIENDA.alto + 22 };
}

const cache = new Map();

export function generarTrazado(semilla = 0) {
  const clave = semilla >>> 0;
  if (cache.has(clave)) return cache.get(clave);
  const lotes = lotesBase().map((lote, i) => ({ ...lote, i, orden: distanciaAlCamino(lote) + ruido(i, 1, clave) * 70 }));
  // Estanque: en un lote alejado del camino, elegido por la semilla.
  const lejanos = lotes.filter((lote) => !lote.junto);
  const loteEstanque = lejanos[Math.floor(ruido(7, 7, clave) * lejanos.length)];
  const estanque = {
    x: Math.round(loteEstanque.x + loteEstanque.ancho / 2 + (ruido(8, 1, clave) - 0.5) * 16),
    y: Math.round(loteEstanque.y + loteEstanque.alto / 2 + (ruido(8, 2, clave) - 0.5) * 12),
  };
  const libres = lotes.filter((lote) => lote !== loteEstanque).sort((a, b) => a.orden - b.orden);
  // 13 tipos de edificio: los primeros lotes son para ellos; en los que sobran crecen árboles.
  const paraEdificios = libres.slice(0, 13).map((lote) => ({ ...lote, jx: ruido(lote.i, 2, clave), jy: ruido(lote.i, 3, clave) }));
  const arboles = libres.slice(13)
    .filter((lote) => ruido(lote.i, 4, clave) < 0.7)
    .map((lote) => ({
      x: Math.round(lote.x + 12 + ruido(lote.i, 5, clave) * (lote.ancho - 40)),
      y: Math.round(lote.y + 8 + ruido(lote.i, 6, clave) * (lote.alto - 34)),
    }));
  const trazado = { lotes: paraEdificios, estanque, arboles };
  if (cache.size > 20) cache.clear();
  cache.set(clave, trazado);
  return trazado;
}

// Esquina superior izquierda (en pantalla) de un edificio dentro de su lote, con un leve corrimiento
// para que la aldea no se vea como una grilla. `indice` es el orden de construcción.
export function posicionEnLote(tipoId, indice, semilla = 0) {
  const { lotes } = generarTrazado(semilla);
  const lote = lotes[indice % lotes.length];
  const caja = cajaEdificio(tipoId, 0, 0);
  // La caja empieza en (caja.x, caja.y) relativo al edificio; se deja dentro del lote (3 px de aire a
  // los lados; arriba y abajo no sobra: la torre mide 81 px y los lotes bajo el camino, 82).
  const minX = lote.x + 3 - caja.x;
  const maxX = lote.x + lote.ancho - 3 - caja.ancho - caja.x;
  const minY = lote.y - caja.y;
  const maxY = lote.y + lote.alto - caja.alto - caja.y;
  return {
    x: Math.round(minX + Math.max(0, maxX - minX) * lote.jx),
    y: Math.round(minY + Math.max(0, maxY - minY) * lote.jy),
  };
}

// Lotes de una zona de expansión (k = 1, 2…): 2 columnas × 4 filas, sin tocar el camino.
function lotesDeZona(k) {
  const desde = MAPA.ancho + (k - 1) * ANCHO_ZONA;
  const ancho = ANCHO_ZONA / 2;
  const sobre = CAMINO.horizontal.y / 2;
  const bajoInicio = CAMINO.horizontal.y + CAMINO.horizontal.alto;
  const bajo = (MAPA.alto - bajoInicio) / 2;
  const filas = [[0, sobre, false], [sobre, sobre, true], [bajoInicio, bajo, true], [bajoInicio + bajo, bajo, false]];
  const lotes = [];
  for (const [y, alto, junto] of filas) {
    for (let c = 0; c < 2; c += 1) lotes.push({ x: desde + c * ancho, y, ancho, alto, junto, zona: k });
  }
  return lotes;
}

// Viviendas: 1 por cada 4 aldeanos por sobre los 8, en los lotes de las zonas abiertas (primero los
// que dan al camino). Cada una con su corrimiento dentro del lote. Se devuelven en pantalla.
export const ALDEANOS_POR_VIVIENDA = 4;
export function viviendasDe(semilla, poblacion) {
  const nivel = nivelExpansion(poblacion);
  const clave = semilla >>> 0;
  const lotes = [];
  for (let k = 1; k <= nivel; k += 1) lotes.push(...lotesDeZona(k));
  lotes.sort((a, b) => (a.junto === b.junto ? a.zona - b.zona || a.x - b.x || a.y - b.y : a.junto ? -1 : 1));
  const cantidad = Math.min(lotes.length, Math.max(0, Math.floor((Number(poblacion) - 8) / ALDEANOS_POR_VIVIENDA)));
  return lotes.slice(0, cantidad).map((lote) => {
    const id = `${lote.zona}:${Math.round(lote.x)}:${Math.round(lote.y)}`;
    const caja = cajaVivienda(0, 0);
    const libreX = lote.ancho - 6 - caja.ancho;
    const libreY = lote.alto - caja.alto;
    return {
      id,
      x: Math.round(lote.x + 3 - caja.x + ruido(lote.zona * 31 + lote.x, lote.y, clave) * libreX),
      y: Math.round(lote.y - caja.y + ruido(lote.zona * 17 + lote.y, lote.x, clave) * libreY),
    };
  });
}
