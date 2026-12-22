// Compone el atlas de la escena de Vilai con piezas de 16×16 de Kenney (Tiny Town, Tiny Farm y Tiny
// Dungeon, CC0; las hojas originales están en scripts/fuentes/) más dibujo propio donde Kenney no la tiene.
// Uso: node scripts/generar-escena.mjs
// Escribe assets/escena/aldea.png, assets/escena/portada.png (la casa del ingreso) y src/data/escena.js.
// Es determinista (no usa Math.random) y sin librerías: lee y escribe PNG con node:zlib.
//
// Cómo leer las tablas: 't53' es la pieza 53 de Tiny Town, 'f' es Farm y 'd' es Dungeon.
// Índice = fila × 12 + columna. '.' deja la celda vacía.
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import zlib from 'node:zlib';

const raiz = new URL('../', import.meta.url);

// ───────────────────────── PNG ─────────────────────────
const FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Lee las hojas de Kenney: PNG de paleta, 8 bits por píxel y sin entrelazar. Devuelve RGBA.
function leerPng(archivo) {
  const trozos = {};
  for (let i = 8; i < archivo.length;) {
    const largo = archivo.readUInt32BE(i);
    const tipo = archivo.toString('ascii', i + 4, i + 8);
    trozos[tipo] = Buffer.concat([trozos[tipo] || Buffer.alloc(0), archivo.subarray(i + 8, i + 8 + largo)]);
    i += largo + 12;
  }
  const { IHDR, PLTE, tRNS = Buffer.alloc(0), IDAT } = trozos;
  if (IHDR[8] !== 8 || IHDR[9] !== 3 || IHDR[12] !== 0) throw new Error('Solo se leen PNG de paleta, 8 bits y sin entrelazar');
  const [width, height] = [IHDR.readUInt32BE(0), IHDR.readUInt32BE(4)];
  const crudo = zlib.inflateSync(IDAT);
  const indices = Buffer.alloc(width * height);
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const p = y * width + x;
    const izq = x ? indices[p - 1] : 0;
    const arriba = y ? indices[p - width] : 0;
    const esquina = x && y ? indices[p - width - 1] : 0;
    const [di, da, de] = [Math.abs(arriba - esquina), Math.abs(izq - esquina), Math.abs(izq + arriba - 2 * esquina)];
    const paeth = di <= da && di <= de ? izq : da <= de ? arriba : esquina;
    const filtro = crudo[y * (width + 1)];
    const c = (crudo[y * (width + 1) + 1 + x] + [0, izq, arriba, (izq + arriba) >> 1, paeth][filtro]) & 255;
    indices[p] = c;
    data.set([PLTE[c * 3], PLTE[c * 3 + 1], PLTE[c * 3 + 2], tRNS[c] ?? 255], p * 4);
  }
  return { width, height, data };
}
function escribirPng({ width, height, data }) {
  const bloque = (tipo, datos) => {
    const cuerpo = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
    const [largo, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
    largo.writeUInt32BE(datos.length);
    crc.writeUInt32BE(zlib.crc32(cuerpo));
    return Buffer.concat([largo, cuerpo, crc]);
  };
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(width, 0);
  cabecera.writeUInt32BE(height, 4);
  cabecera.set([8, 6, 0, 0, 0], 8);
  const filas = Buffer.alloc(height * (width * 4 + 1)); // cada fila empieza con el filtro 0
  for (let y = 0; y < height; y += 1) data.copy(filas, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([FIRMA, bloque('IHDR', cabecera), bloque('IDAT', zlib.deflateSync(filas, { level: 9 })), bloque('IEND', Buffer.alloc(0))]);
}

// ───────────────────────── Paleta (toda sale de las hojas de Kenney, salvo donde se indica) ─────
const C = {
  borde: '#3f2631', bordePiedra: '#262b44',
  piedra: '#8b9bb4', piedraLuz: '#c0cbdc', piedraSombra: '#5a6988', blanco: '#ffffff',
  madera: '#bd6c4a', maderaLuz: '#eaa56c', maderaSombra: '#763b36', tabla: '#cf8254', crema: '#fec99c', cremaLuz: '#fdd6b4',
  oro: '#fdbe53', oroSombra: '#e38628', rojo: '#c34b35', rojoLuz: '#f28462', rojoVivo: '#e84537', rojoSombra: '#aa2c23',
  verde: '#84c669', verdeSombra: '#479f4a', verdeLuz: '#c6e58d', cobre: '#43e1b3', cobreSombra: '#25956a',
  azul: '#79a7e8', azulLuz: '#99d8f8', azulVivo: '#0099db', morado: '#9b4ca3', moradoLuz: '#d176d0',
};
// Letras de los dibujos en texto.
const LETRAS = {
  '#': C.borde, n: C.bordePiedra, p: C.piedra, P: C.piedraLuz, s: C.piedraSombra, W: C.blanco,
  m: C.madera, M: C.maderaLuz, d: C.maderaSombra, t: C.tabla, c: C.crema, C: C.cremaLuz,
  o: C.oro, O: C.oroSombra, r: C.rojo, R: C.rojoLuz, v: C.rojoVivo, g: C.verde, G: C.verdeSombra, l: C.verdeLuz,
  a: C.azul, A: C.azulLuz, u: C.morado, U: C.moradoLuz,
};

// ───────────────────────── Recoloreos: { color original: color nuevo } ─────────────────────────
// Techo azul de Kenney (t48-t63) y techo rojo (t52-t67) llevados a otros tonos.
const techo = (base, medio, luz) => ({ '#5a6988': base, '#8b9bb4': medio, '#c0cbdc': luz });
const RECOLOR = {
  techoPaja: techo('#e38628', '#fdbe53', '#ffd896'),
  techoVino: techo('#763b36', '#a1504a', '#cf8254'),
  techoMadera: techo('#b86542', '#cf8254', '#fec99c'),
  techoVerde: { '#c34b35': '#4e974c', '#f28462': '#84c669', '#fcbc8f': '#c6e58d' },
  techoMorado: { '#c34b35': '#9b4ca3', '#f28462': '#d176d0', '#fcbc8f': '#fdd6b4' },
  ventanaEncendida: { '#c0cbdc': '#fee761', '#8b9bb4': '#fdbe53' },
  graneroMadera: { '#c34b35': '#bd6c4a', '#aa2c23': '#763b36', '#fec99c': '#eaa56c' },
  otono: { '#84c669': '#fdbe53', '#479f4a': '#e38628', '#4e974c': '#e38628', '#c6e58d': '#ffd896', '#8bd87d': '#ffd896', '#65a556': '#e38628' },
  otonoRojo: { '#84c669': '#e8764a', '#479f4a': '#c34b35', '#4e974c': '#c34b35', '#c6e58d': '#fcbc8f', '#8bd87d': '#fcbc8f' },
  inviernoArbol: { '#84c669': '#5f9b86', '#479f4a': '#3f7a6b', '#4e974c': '#3f7a6b', '#c6e58d': '#a9d0c4' },
  troncoFrio: { '#eaa56c': '#b98a72', '#cf8254': '#9a6d5c', '#fec99c': '#dcc0b0' },
};
// Suelo por estación: pasto y tierra del camino (los tonos de otoño e invierno son propios).
const SUELO = {
  primavera: {},
  otono: { '#84c669': '#b9b65a', '#65a556': '#98913f', '#8bd87d': '#cfca72', '#eaa56c': '#dd9a63', '#cf8254': '#b97449' },
  invierno: { '#84c669': '#e4edf5', '#65a556': '#b9cbdc', '#8bd87d': '#ffffff', '#eaa56c': '#d8c2b1', '#cf8254': '#b79f92', '#fec99c': '#efe2d8' },
};
const ESTACIONES = Object.keys(SUELO);
const AGUA = {
  primavera: { orilla: '#cf8254', hondo: '#5b8bd6', agua: C.azul, brillo: C.azulLuz },
  otono: { orilla: '#b97449', hondo: '#5480bf', agua: '#6f9bd6', brillo: C.azulLuz },
  invierno: { orilla: '#8c9cb5', hondo: '#99c4e0', agua: '#bfe3f5', brillo: C.blanco },
};

// Personas: pieza base + tonos. Sin etiquetas de género ni origen: solo un número.
const PIEL = { a: {}, b: { '#f7c282': '#d9965f', '#e19a65': '#b87645', '#eaa56c': '#c98554' }, c: { '#f7c282': '#a8694a', '#e19a65': '#854c38', '#eaa56c': '#935a41' } };
const PELO = { castano: {}, negro: { '#763b36': '#4d3340', '#bd6c4a': '#6d4a55' }, claro: { '#763b36': '#e38628', '#bd6c4a': '#fdbe53' }, rojizo: { '#763b36': '#aa2c23', '#bd6c4a': '#d9563a' }, cano: { '#763b36': '#8b9bb4', '#bd6c4a': '#c0cbdc' } };
const ropa = (luz, sombra) => ({ '#c0cbdc': luz, '#8b9bb4': sombra, '#52607c': sombra, '#d176d0': luz, '#9b4ca3': sombra });
const PERSONAS = {
  persona_01: ['d85', PIEL.a, PELO.castano],
  persona_02: ['d99', PIEL.a, PELO.castano],
  persona_03: ['f108', PIEL.c, PELO.negro],
  persona_04: ['d112', PIEL.a, PELO.castano],
  persona_05: ['d98', PIEL.b, PELO.negro, ropa('#e84537', '#aa2c23')],
  persona_06: ['d99', PIEL.c, PELO.negro, ropa('#fdbe53', '#e38628')],
  persona_07: ['d85', PIEL.a, PELO.claro, ropa('#79a7e8', '#52607c')],
  persona_08: ['f109', PIEL.b, PELO.castano],
  persona_09: ['d99', PIEL.b, PELO.rojizo, ropa('#43e1b3', '#25956a')],
  persona_10: ['d86', PIEL.c, PELO.negro],
  anciano_01: ['d100', PIEL.a, {}],
  anciano_02: ['d86', PIEL.b, PELO.cano, { '#e19a65': '#c98554' }],
};
// Niños: dibujo propio (Kenney no trae). x = pelo, X = pelo claro, k = piel, K = sombra, e = ojo, f = ropa, F = sombra.
const NINO = `
.xxxxxx.
xXXXXXXx
XXkXXkXX
XkekkekX
kKekkeKk
.KkkkkK.
.ffffff.
kfffffFk
kfFffFFk
.kk..kk.`;
const NINOS = {
  nino_01: { x: '#763b36', X: '#bd6c4a', k: '#f7c282', K: '#e19a65', f: '#fdbe53', F: '#e38628' },
  nino_02: { x: '#4d3340', X: '#6d4a55', k: '#a8694a', K: '#854c38', f: '#79a7e8', F: '#52607c' },
  nino_03: { x: '#aa2c23', X: '#d9563a', k: '#d9965f', K: '#b87645', f: '#84c669', F: '#479f4a' },
};
// Herramienta por oficio: [pieza, punto de agarre dentro de la pieza de 16×16, espejada para que el filo mire hacia fuera].
const HERRAMIENTAS = {
  herramienta_lenador: ['t127', [6, 11], true],
  herramienta_agricultor: ['t116', [8, 11]],
  herramienta_minero: ['t115', [8, 11]],
  herramienta_guardia: ['d131', [8, 11]],
  herramienta_construccion: ['d117', [8, 11]],
};

// Árboles: piezas de arriba hacia abajo y qué recoloreo lleva en cada estación (nieve: true lo nieva).
const ARBOLES = {
  arbol_alto: { filas: ['t4', 't16'], otono: ['t3', 't15'] },
  arbol_bajo: { filas: ['t28'], otono: ['t27'] },
  arbol_redondo: { filas: ['t5'], recolorOtono: 'otonoRojo' },
  arbol_pino: { filas: ['f3', 'f15'], recolorOtono: null },
  arbol_pino_bajo: { filas: ['f27'], recolorOtono: null },
  arbol_seco: { filas: ['f2', 'f14'], recolorOtono: null },
};
// Sueltos: nombre → pieza. Se nievan los marcados en NEVADOS.
const SUELTOS = {
  roca: 'f89', piedras: 'f77', cartel: 't83', pozo: ['t92', 't104'], colmena: 't94', tronco: 't106', barril: 'd82', caja: 'f76',
  saco: 'f74', heno: 'f96', hongos: 't29', oveja: 'f120', vaca: 'f121', gallina: 'f122',
  cultivo_trigo_1: 'f64', cultivo_trigo_2: 'f65', cultivo_trigo_3: 'f66', cultivo_trigo_4: 'f67',
  cultivo_maiz_1: 'f28', cultivo_maiz_2: 'f29', cultivo_maiz_3: 'f30', cultivo_maiz_4: 'f31',
  cultivo_zanahoria_1: 'f4', cultivo_zanahoria_2: 'f5', cultivo_zanahoria_3: 'f6', cultivo_zanahoria_4: 'f7',
  cultivo_tomate_1: 'f40', cultivo_tomate_2: 'f41', cultivo_tomate_3: 'f42', cultivo_tomate_4: 'f43',
};
const NEVADOS = ['roca', 'piedras', 'pozo', 'tronco', 'cartel'];

// ───────────────────────── Lienzo ─────────────────────────
const hojas = {};
for (const [letra, nombre] of [['t', 'town'], ['f', 'farm'], ['d', 'dungeon']]) {
  hojas[letra] = leerPng(fs.readFileSync(new URL(`scripts/fuentes/kenney_tiny-${nombre}/tilemap_packed.png`, raiz)));
}
const hex = (d, i) => `#${[0, 1, 2].map((j) => d[i + j].toString(16).padStart(2, '0')).join('')}`;
// Ruido determinista por píxel (0 a 1), para bordes de nieve y vetas.
const azar = (x, y) => { const h = Math.imul(x * 73 + 11, 374761393) ^ Math.imul(y * 37 + 5, 668265263); return ((h ^ (h >>> 13)) >>> 0) % 1000 / 1000; };
const OSCUROS = new Set([C.borde, C.bordePiedra, '#3d212d']);

class Lienzo {
  constructor(ancho, alto) { this.ancho = ancho; this.alto = alto; this.px = new Array(ancho * alto).fill(null); }
  ver(x, y) { return x < 0 || y < 0 || x >= this.ancho || y >= this.alto ? null : this.px[y * this.ancho + x]; }
  punto(x, y, color) { if (x >= 0 && y >= 0 && x < this.ancho && y < this.alto) this.px[y * this.ancho + x] = color; return this; }
  rect(x, y, w, h, color) { for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.punto(x + i, y + j, color); return this; }
  // Media luna o disco: pinta los píxeles a menos de `r` del centro; `solo` limita (x, y relativos al centro).
  disco(cx, cy, rx, ry, color, solo = () => true) {
    for (let y = Math.floor(-ry); y <= ry; y += 1) for (let x = Math.floor(-rx); x <= rx; x += 1) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1 && solo(x, y)) this.punto(cx + x, cy + y, color);
    return this;
  }
  pieza(id, x, y, { recolor = {}, desde = [0, 0, 16, 16], espejo = false } = {}) {
    const hoja = hojas[id[0]]; const i = Number(id.slice(1)); const [ox, oy, w, h] = desde;
    for (let j = 0; j < h; j += 1) for (let k = 0; k < w; k += 1) {
      const s = ((Math.floor(i / 12) * 16 + oy + j) * hoja.width + (i % 12) * 16 + ox + k) * 4;
      if (hoja.data[s + 3] < 128) continue;
      const color = hex(hoja.data, s);
      this.punto(x + (espejo ? w - 1 - k : k), y + j, recolor[color] || color);
    }
    return this;
  }
  filas(filas, x, y, opciones) { filas.forEach((f, j) => f.split(' ').forEach((id, i) => { if (id !== '.') this.pieza(id, x + i * 16, y + j * 16, opciones); })); return this; }
  texto(dibujo, x, y, letras = {}) { dibujo.trim().split('\n').forEach((f, j) => [...f].forEach((l, i) => { if (l !== '.' && l !== ' ') this.punto(x + i, y + j, letras[l] || (l === 'e' ? C.bordePiedra : LETRAS[l])); })); return this; }
  pegar(otro, x, y) { otro.px.forEach((c, i) => { if (c) this.punto(x + (i % otro.ancho), y + Math.floor(i / otro.ancho), c); }); return this; }
  mapear(fn) { this.px = this.px.map((c, i) => (c ? fn(c, i % this.ancho, Math.floor(i / this.ancho)) : c)); return this; }
  recolorear(tabla) { return this.mapear((c) => tabla[c] || c); }
  copia() { const l = new Lienzo(this.ancho, this.alto); l.px = [...this.px]; return l; }
  // Contorno de Kenney: 2 píxeles oscuros alrededor de todo lo coloreado (respeta el que ya venga en la pieza).
  contorno(color = C.borde) {
    const antes = this.copia();
    for (let y = 0; y < this.alto; y += 1) for (let x = 0; x < this.ancho; x += 1) {
      if (antes.ver(x, y)) continue;
      let toca = false;
      for (let j = -2; j <= 2 && !toca; j += 1) for (let i = -2; i <= 2 && !toca; i += 1) {
        if (Math.abs(i) + Math.abs(j) > 3) continue;
        const c = antes.ver(x + i, y + j);
        toca = Boolean(c) && !OSCUROS.has(c);
      }
      if (toca) this.punto(x, y, color);
    }
    return this;
  }
  // Nieve: por columna, bajo el contorno de arriba, 3 a 5 píxeles blancos con borde celeste.
  nieve(grosor = 3) {
    for (let x = 0; x < this.ancho; x += 1) {
      let y = 0;
      while (y < this.alto && !this.ver(x, y)) y += 1;
      const inicio = y;
      while (y < this.alto && OSCUROS.has(this.ver(x, y))) y += 1;
      if (y >= this.alto || !this.ver(x, y) || y - inicio > 5) continue;
      const n = grosor + Math.floor(azar(x >> 1, 3) * 3);
      for (let k = 0; k < n; k += 1) {
        const c = this.ver(x, y + k);
        if (!c || OSCUROS.has(c)) break;
        this.punto(x, y + k, k === n - 1 ? C.piedraLuz : C.blanco);
      }
    }
    return this;
  }
  // Recorta al contenido. `apoyo` llega en coordenadas del lienzo y sale en las del sprite.
  recortar(apoyo) {
    let x0 = this.ancho; let y0 = this.alto; let x1 = -1; let y1 = -1;
    this.px.forEach((c, i) => { if (!c) return; const x = i % this.ancho; const y = Math.floor(i / this.ancho); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    const l = new Lienzo(x1 - x0 + 1, y1 - y0 + 1);
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) l.punto(x - x0, y - y0, this.ver(x, y));
    l.apoyo = apoyo ? [apoyo[0] - x0, apoyo[1] - y0] : [Math.floor(l.ancho / 2), l.alto];
    return l;
  }
}

// ───────────────────────── Dibujos propios chicos ─────────────────────────
const BANDERA = `
O..........
mvvvv......
mvvvvvvv...
mvovvvvvvv.
moooovvvvvv
mvovvvvvvv.
mrrrrrr....
mrrr.......
m..........
m..........
m..........`;
const JARRA = `
.WWWWW...
WWWWWWWW.
WWoWWoW.W
ooooooo.W
oOoOoOo.W
oOoOoOoW.
oOoOoOo..
OOOOOOO..`;
const LIBRO = `
.uuuu..uuuu.
uWWWWuuWWWWu
uWppWuuWppWu
uWWWWuuWWWWu
uWppWuuWppWu
uuuuuuuuuuuu`;
const VENTANA = `
mmmmmm
mPPmPm
mPpmpm
mmmmmm
mPpmpm
mmmmmm`;
const FUEGO = `
....o....
..o.oo...
..oooooo.
.oovoovoo
.ovvovvoo
oovvvvvvo
ovvvvvvvo`;
const LOBO = `
...............s..s...
...............ss.ss..
...............sppps..
s.............spppppp.
ss............pppevpppp
.ss..sssssssssppppppPPe
..sssspppppppppppppPPP.
...ssppppppppppppPWPW..
....pppppppppppppPP....
....ppppPPPPpppppP.....
....ppp.....ppppp......
....pp.pp....pp.pp.....
....ss.ss....ss.ss.....`;
const TOCON = `
.MMMMMM.
MmMMMMmM
MMmmmmMM
mMMMMMMm
mdmmmdmm
mmmdmmmm
dmm..mmd`;

// ───────────────────────── Edificios ─────────────────────────
// `ancho` y `alto` en píxeles del cuerpo; (0, 0) es su esquina superior izquierda y la base queda en y = alto.
// `filas`: piezas de Kenney. `detalles`: [nivel visual desde el que aparece, qué, x, y, opciones].
// `antes`/`dibujar`: dibujo propio (antes o después de las piezas). `asta`: dónde va la bandera del nivel 3.
const ventana = (x, y) => (l) => l.texto(VENTANA, x, y);
const EDIFICIOS = {
  casa: {
    ancho: 48, alto: 48, asta: [4, -7],
    filas: ['t52 t53 t54', 't64 t65 t66', 't76 t89 t79'],
    detalles: [[1, 't67', 16, 16], [2, 't55', 16, 0], [2, ventana(6, 36)], [2, ventana(36, 36)], [3, chimenea(34, -9)]],
  },
  taberna: {
    ancho: 64, alto: 48, asta: [54, -7], recolor: 'techoPaja', soloTecho: 32,
    filas: ['t48 t49 t49 t50', 't60 t61 t61 t62', 't72 t84 t85 t75'],
    detalles: [[1, 't84', 16, 32, { recolor: RECOLOR.ventanaEncendida }], [1, letrero(JARRA, 22, 7, 15, 15, C.maderaSombra)], [2, 'd82', -8, 34], [2, ventana(52, 36)], [3, chimenea(6, -9)]],
  },
  almacen: {
    ancho: 64, alto: 48, asta: [4, -7], recolor: 'techoVino', soloTecho: 32,
    filas: ['t48 t49 t49 t50', 't60 t61 t61 t62', 't72 t73 t73 t75'],
    detalles: [[1, porton(14, 28)], [1, 'f76', 54, 36], [2, 'f76', 54, 25], [2, 'd82', -10, 35], [3, 'd82', -9, 24]],
  },
  aserradero: {
    ancho: 64, alto: 50, asta: [4, -7], recolor: 'techoMadera',
    filas: ['t48 t49 t49 t50', 't60 t61 t61 t62'],
    dibujar(l) {
      l.rect(2, 32, 60, 18, C.maderaSombra);
      for (const x of [2, 58]) l.rect(x, 32, 4, 18, C.maderaLuz).rect(x + 3, 32, 1, 18, C.madera);
      l.rect(2, 30, 60, 3, C.tabla).rect(2, 33, 60, 1, C.borde);
      sierra(20, 40)(l); l.rect(12, 43, 16, 7, C.maderaSombra).rect(8, 43, 28, 3, C.maderaLuz).rect(8, 45, 28, 1, C.madera).rect(10, 46, 3, 4, C.madera).rect(31, 46, 3, 4, C.madera);
    },
    detalles: [[1, 't106', 38, 38], [1, 't106', 52, 38], [1, 't106', 45, 29], [1, (l) => l.disco(32, 15, 11.4, 11.4, C.borde).disco(32, 15, 9.4, 9.4, C.maderaSombra)], [1, sierra(32, 15)], [2, 't106', -10, 38], [2, 't106', -6, 29], [3, chimenea(50, -9)]],
  },
  centroInvestigacion: {
    ancho: 64, alto: 62, asta: [54, -7],
    filas: ['t48 t49 t49 t50', 't60 t61 t61 t62'],
    dibujar(l) { l.filas(['t76 t88 t88 t79'], 0, 30).filas(['t76 t89 t77 t79'], 0, 46); },
    detalles: [
      [1, (l) => l.disco(32, 15, 12.4, 12.4, C.borde).disco(32, 15, 10.4, 10.4, C.cremaLuz)], [1, 'd116', 24, 6],
      [2, 't88', 34, 46], [2, tubo(6, -10)],
    ],
  },
  biblioteca: {
    ancho: 64, alto: 54, asta: [31, -12],
    dibujar(l) {
      l.rect(4, 18, 56, 30, C.maderaSombra);
      // Estantes con libros de colores entre las columnas.
      const tonos = [C.rojoVivo, C.azul, C.oro, C.verde, C.moradoLuz, C.cremaLuz];
      for (const [x0, w] of [[9, 11], [44, 11]]) for (const y of [22, 31, 40]) {
        l.rect(x0, y + 7, w, 2, C.maderaLuz);
        for (let i = 0; i * 2 < w; i += 1) { const h = 5 + ((i * 7 + y) % 3); l.rect(x0 + i * 2, y + 7 - h, 2, h, tonos[(i * 5 + y) % 6]); }
      }
      l.pieza('t89', 24, 32, { desde: [2, 1, 12, 15] }).rect(25, 47, 10, 1, C.maderaSombra);
      l.pieza('t89', 26, 32, { desde: [2, 1, 12, 15] });
      for (const x of [3, 19, 39, 55]) l.rect(x, 20, 6, 28, C.piedraLuz).rect(x + 4, 20, 2, 28, C.piedra).rect(x - 1, 18, 8, 3, C.blanco).rect(x - 1, 45, 8, 3, C.piedraLuz);
      // Frontón con techo morado y un libro abierto.
      for (let y = 0; y < 15; y += 1) { const m = 32 - (y + 1) * 2.2; l.rect(Math.round(m), y, Math.round(64 - 2 * m), 1, C.piedraLuz); l.rect(Math.round(m) - 2, y, 6, 1, C.moradoLuz).rect(Math.round(64 - m) - 4, y, 6, 1, C.morado); }
      l.rect(-2, 14, 68, 2, C.morado).rect(-1, 16, 66, 2, C.piedra).texto(LIBRO, 26, 7);
      l.rect(0, 48, 64, 3, C.piedraLuz).rect(-3, 51, 70, 3, C.piedra).rect(-3, 50, 70, 1, C.piedraSombra);
    },
    detalles: [[2, farol(-4, 34)], [2, farol(64, 34)], [3, arbusto(-6, 44)], [3, arbusto(62, 44)]],
  },
  granja: {
    ancho: 48, alto: 66, asta: [34, 2],
    dibujar(l) { l.filas(['f90 f91 f92', 'f126 f127 f128'], 0, 34).filas(['. f82 .', 'f93 f94 f95', 'f105 f106 f107', 'f129 f130 f131'], 0, -8); },
    detalles: [[1, 'f96', 40, 53], [2, 'f96', 45, 41], [2, 'f11', -10, 53], [3, 'f23', -10, 41]],
  },
  granero: {
    ancho: 54, alto: 56, asta: [12, -5],
    dibujar(l) { silo(l, 1, 6, 24, 48); silo(l, 29, 14, 24, 40); l.rect(0, 52, 54, 4, C.piedra).rect(0, 52, 54, 1, C.piedraLuz); },
    detalles: [[1, 'f74', 20, 44], [2, 'f74', 44, 44], [2, 'f74', 32, 45], [3, 'f71', -9, 43]],
  },
  molino: {
    ancho: 48, alto: 64, asta: [34, -4],
    dibujar(l) {
      for (let y = 14; y < 64; y += 1) { const m = Math.round(11 - (y - 14) * 0.1); l.rect(m, y, 48 - 2 * m, 1, C.cremaLuz).rect(48 - m - 6, y, 6, 1, C.maderaLuz).rect(m, y, 2, 1, C.blanco); }
      for (const [x, y] of [[13, 44], [27, 40], [30, 54], [10, 55], [18, 36]]) l.rect(x, y, 4, 1, C.maderaLuz);
      l.rect(6, 60, 36, 4, C.piedra).rect(6, 60, 36, 1, C.piedraLuz);
      l.disco(24, 14, 14, 12, C.rojo, (x, y) => y <= 0).disco(20, 12, 7, 6, C.rojoLuz, (x, y) => y <= 0).rect(9, 14, 30, 3, C.rojoSombra);
      l.pieza('t89', 18, 48, { desde: [2, 2, 12, 14] });
      aspas(l, 24, 20);
    },
    detalles: [[2, 'f74', 36, 52], [3, 'f74', -4, 52]],
  },
  horno: {
    ancho: 50, alto: 44, asta: [14, 0],
    dibujar(l) {
      l.rect(33, -8, 11, 30, C.madera).rect(41, -8, 3, 30, C.maderaSombra).rect(31, -10, 15, 4, C.piedraLuz).rect(31, -7, 15, 1, C.piedra);
      l.disco(25, 32, 24, 26, C.madera, (x, y) => y <= 8).rect(1, 32, 48, 9, C.madera);
      // Ladrillos: hiladas de 5 píxeles trabadas; luz arriba a la izquierda.
      l.mapear((c, x, y) => { if (c !== C.madera) return c; const f = Math.floor(y / 5); if (y % 5 === 4 || (x + (f % 2) * 5) % 10 === 9) return C.maderaSombra; return azar((x + (f % 2) * 5) / 10 | 0, f) < 0.3 ? C.tabla : c; });
      l.disco(25, 32, 13, 14, C.piedraLuz, (x, y) => y <= 8).rect(12, 32, 27, 9, C.piedraLuz).disco(25, 32, 13, 14, C.piedra, (x, y) => y <= 8 && (x + y) % 5 === 0);
      l.disco(25, 33, 9.5, 10, C.borde, (x, y) => y <= 7).rect(16, 33, 19, 8, C.borde).texto(FUEGO, 21, 33);
      l.rect(-1, 40, 52, 4, C.piedra).rect(-1, 40, 52, 1, C.piedraLuz);
    },
    detalles: [[1, pan(-8, 32)], [2, 't106', 42, 31], [2, 't106', 46, 23], [3, pan(-8, 23)]],
  },
  mina: {
    ancho: 64, alto: 50, asta: [31, -7],
    dibujar(l) {
      const monte = (c, dy, k) => l.disco(18, 36, 18 * k, 22 * k, c, (x, y) => y + dy <= 14).disco(34, 28, 20 * k, 26 * k, c, (x, y) => y + dy <= 22).disco(50, 38, 14 * k, 18 * k, c, (x, y) => y + dy <= 12);
      monte(C.piedraSombra, 0, 1);
      l.disco(16, 33, 14, 17, C.piedra).disco(32, 23, 16, 20, C.piedra).disco(48, 35, 10, 13, C.piedra);
      l.disco(12, 26, 7, 7, C.piedraLuz).disco(27, 12, 9, 7, C.piedraLuz).disco(46, 28, 5, 4, C.piedraLuz);
      l.rect(0, 46, 64, 4, C.piedraSombra);
      for (const [x, y] of [[6, 38], [43, 17], [54, 38], [14, 22], [39, 9]]) l.rect(x, y, 3, 2, C.oroSombra).rect(x, y, 2, 1, C.oro);
      l.rect(20, 22, 26, 28, C.borde).rect(24, 27, 18, 23, C.bordePiedra);
      l.rect(21, 24, 4, 26, C.maderaLuz).rect(24, 24, 1, 26, C.madera).rect(41, 24, 4, 26, C.maderaLuz).rect(44, 24, 1, 26, C.madera).rect(18, 21, 30, 5, C.tabla).rect(18, 21, 30, 2, C.maderaLuz).rect(18, 26, 30, 1, C.borde);
      for (const y of [38, 43, 48]) l.rect(27, y, 12, 2, C.madera);
      l.rect(29, 34, 2, 16, C.piedraLuz).rect(35, 34, 2, 16, C.piedraLuz);
    },
    detalles: [[1, carro(48, 36)], [2, farol(14, 30)], [2, 'f77', -6, 38], [3, 'f89', -8, 26]],
  },
  observatorio: {
    ancho: 48, alto: 64,
    dibujar(l) {
      l.filas(['t126 t126 t126', 't126 t126 t126'], 0, 30).rect(-2, 27, 52, 4, C.piedraLuz).rect(-2, 30, 52, 1, C.piedraSombra).rect(-3, 60, 54, 4, C.piedra).rect(-3, 60, 54, 1, C.piedraLuz);
      l.disco(24, 27, 22, 23, C.cobreSombra, (x, y) => y < 0).disco(20, 24, 15, 17, '#38b992', (x, y) => y < 3).disco(15, 18, 6, 7, C.cobre);
      for (const x of [11, 37]) l.rect(x, 12, 1, 15, C.cobreSombra);
      // Ranura del domo y telescopio dorado hacia arriba a la derecha.
      l.rect(22, 5, 11, 22, C.borde).rect(24, 7, 7, 20, C.bordePiedra);
      for (let i = 0; i < 20; i += 1) { l.rect(23 + i, 20 - i, 6, 4, C.oro).rect(24 + i, 23 - i, 5, 2, C.oroSombra); }
      l.rect(40, -3, 7, 8, C.oroSombra).rect(41, -2, 5, 5, C.azulLuz);
      l.pieza('t89', 16, 46, { desde: [2, 0, 12, 14] }).pieza('t89', 18, 46, { desde: [2, 0, 12, 14] });
      // Hiedra: es un edificio antiguo.
      for (const [x, y, h] of [[1, 34, 12], [4, 34, 7], [7, 34, 4], [42, 40, 16], [39, 48, 10], [45, 36, 22]]) for (let k = 0; k < h; k += 1) l.rect(x + (k % 3 === 1 ? 1 : 0), y + k, 2, 1, azar(x, k) < 0.4 ? C.verde : C.verdeSombra);
    },
    detalles: [[2, 't125', 1, 40, { desde: [2, 1, 12, 14] }], [2, farol(-6, 50)], [3, estandarte(35, 35)], [3, 'f89', 44, 50]],
  },
  torreVigilancia: {
    ancho: 36, alto: 66, asta: [16, -8],
    dibujar(l) {
      l.filas(['t126 t126', 't126 t126', 't126 t126'], 2, 18).rect(2, 20, 3, 42, C.piedraLuz).rect(31, 20, 3, 42, C.piedraSombra);
      l.rect(-4, 4, 44, 14, C.piedra).rect(-4, 4, 44, 2, C.piedraLuz).rect(-4, 16, 44, 2, C.piedraSombra).rect(0, 18, 36, 2, C.borde);
      for (const x of [-4, 6, 16, 26]) l.rect(x + 1, -3, 7, 8, C.piedraLuz).rect(x + 6, -3, 2, 8, C.piedra);
      l.rect(37, -3, 3, 8, C.piedraLuz);
      for (const [x, y] of [[0, 9], [12, 12], [22, 8], [30, 12]]) l.rect(x, y, 5, 1, C.piedraSombra);
      l.pieza('t89', 12, 48, { desde: [2, 0, 12, 14] }).pieza('t125', 12, 22, { desde: [2, 1, 12, 14] });
      l.rect(-6, 60, 48, 6, C.piedra).rect(-6, 60, 48, 1, C.piedraLuz).rect(-6, 64, 48, 2, C.piedraSombra);
    },
    detalles: [[2, estandarte(2, 34)], [2, estandarte(25, 34)], [3, farol(-6, 50)]],
  },
};
// Viviendas decorativas de las zonas de expansión: 2 piezas de ancho.
const VIVIENDAS = { vivienda_1: ['rojo', 't76 t79', 't89'], vivienda_2: ['techoVerde', 't72 t75', 't85'], vivienda_3: ['techoMorado', 't76 t79', 't89'] };

function chimenea(x, y) { return (l) => l.rect(x - 2, y - 2, 12, 17, C.borde).rect(x, y, 8, 13, C.piedra).rect(x + 6, y, 2, 13, C.piedraSombra).rect(x, y, 8, 3, C.piedraLuz).rect(x + 1, y, 6, 1, C.borde); }
function letrero(dibujo, x, y, w, h, fondo) { return (l) => l.rect(x - 2, y - 2, w + 4, h + 4, C.borde).rect(x, y, w, h, C.maderaLuz).rect(x + 1, y + 1, w - 2, h - 2, fondo).texto(dibujo, x + 3, y + 4); }
function porton(x, y) {
  return (l) => {
    // Hastial con polea sobre un portón doble con tirantes en X: se lee como bodega y no como casa.
    for (let k = 0; k < 14; k += 1) l.rect(x + 17 - k - 3, y - 16 + k, 2 * k + 8, 1, C.maderaLuz).rect(x + 17 - k, y - 16 + k, 2 * k + 2, 1, k < 2 ? C.maderaLuz : C.madera);
    l.rect(x + 14, y - 9, 8, 6, C.borde).rect(x + 15, y - 8, 6, 5, C.oro).rect(x + 17, y - 8, 1, 5, C.oroSombra);
    l.rect(x, y - 2, 36, 22, C.borde);
    for (const px of [x + 2, x + 19]) {
      l.rect(px, y, 15, 20, C.maderaLuz).rect(px + 2, y + 2, 11, 16, C.maderaSombra);
      for (let k = 0; k < 16; k += 1) { const a = Math.round((k * 9) / 15); l.rect(px + 2 + a, y + 2 + k, 2, 1, C.tabla).rect(px + 11 - a, y + 2 + k, 2, 1, C.tabla); }
    }
  };
}
function sierra(x, y) { return (l) => { for (const [i, j] of [[0, -7], [5, -5], [7, 0], [5, 5], [0, 7], [-5, 5], [-7, 0], [-5, -5]]) l.rect(x + i - (i > 0 ? 1 : 0), y + j - (j > 0 ? 1 : 0), 2, 2, C.piedraLuz); l.disco(x, y, 6, 6, C.piedraLuz).disco(x, y, 3.5, 3.5, C.piedra).rect(x - 1, y - 1, 3, 3, C.bordePiedra); }; }
function tubo(x, y) { return (l) => l.rect(x - 2, y - 2, 9, 18, C.borde).rect(x, y, 5, 14, C.oroSombra).rect(x, y, 2, 14, C.oro).rect(x - 1, y, 7, 3, C.oro); }
function farol(x, y) { return (l) => l.texto('.mm.\nmoom\nmoom\n.mm.\n.dd.\n.dd.\n.dd.\n.dd.\n.dd.\n.dd.', x, y); }
function arbusto(x, y) { return (l) => l.texto('..gggg..\n.glgggg.\nggggglgg\ngGggggGg\nGGgGgGGG\n.GGGGGG.', x, y); }
function estandarte(x, y) { return (l) => l.rect(x, y, 9, 2, C.maderaLuz).texto('vvvvvvv\nvvoovvv\nvooovvv\nvvoovvv\nvvvvvvv\nvvvvvvv\nrvvvvvr\n.rvvvr.\n..rvr..\n...r...', x + 1, y + 2); }
function pan(x, y) { return (l) => l.rect(x - 1, y + 7, 15, 3, C.maderaLuz).rect(x - 1, y + 9, 15, 1, C.madera).texto('..CoooC...\n.oCooCoOo.\noooooooooO\nOoOOoOOoOO\n.OOOOOOOO.', x + 1, y + 2).rect(x, y + 10, 2, 2, C.madera).rect(x + 11, y + 10, 2, 2, C.madera); }
function carro(x, y) { return (l) => l.texto('...oo..PP...\n.PPooOPPpp..\npppOOpppOOp.', x + 2, y - 3).pieza('d54', x, y, { desde: [0, 1, 16, 14] }); }
function silo(l, x, y, w, h) {
  l.rect(x, y + 12, w, h - 12, C.maderaLuz).rect(x, y + 12, 3, h - 12, C.crema).rect(x + w - 5, y + 12, 5, h - 12, C.madera);
  for (let i = 5; i < w - 5; i += 5) l.rect(x + i, y + 12, 1, h - 12, C.tabla);
  for (const k of [20, 32]) if (y + k < y + h - 4) l.rect(x, y + k, w, 2, C.maderaSombra);
  for (let k = 0; k < 13; k += 1) { const m = Math.round(((12 - k) / 12) * (w / 2 - 2)); l.rect(x - 1 + m, y + k, w + 2 - 2 * m, 1, k % 4 === 3 ? C.oroSombra : C.oro).rect(x + w - 1 - m - 3, y + k, 4, 1, C.oroSombra); }
  l.rect(x - 1, y + 13, w + 2, 1, C.borde);
  l.rect(x + w / 2 - 4, y + 24, 8, 7, C.borde).rect(x + w / 2 - 3, y + 25, 6, 5, C.oro).rect(x + w / 2 - 3, y + 28, 6, 2, C.oroSombra);
}
function aspas(l, cx, cy) {
  const a = new Lienzo(56, 56);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) for (let k = 3; k < 23; k += 1) {
    const en = (lado, c) => a.punto(28 + dx * k - dy * lado, 28 + dy * k + dx * lado, c);
    en(0, C.madera); en(1, C.maderaSombra);
    if (k > 6) for (let s = 2; s < 8; s += 1) en(s, k % 5 === 1 || s === 7 ? C.maderaLuz : C.blanco);
  }
  a.rect(26, 26, 5, 5, C.oroSombra).rect(27, 27, 3, 3, C.oro).contorno();
  l.pegar(a, cx - 28, cy - 28);
}

const MARGEN = 24; // aire alrededor del cuerpo mientras se compone
function dibujarEdificio(e, nivel, nevado) {
  // Un sublienzo con el origen corrido: los dibujos usan (0, 0) = esquina del cuerpo.
  const l = new Lienzo(e.ancho + MARGEN * 2, e.alto + MARGEN * 2);
  const { punto } = Lienzo.prototype;
  const m = MARGEN; let corrido = true;
  l.punto = function (x, y, c) { return punto.call(this, corrido ? x + m : x, corrido ? y + m : y, c); };
  const recolor = e.recolor ? RECOLOR[e.recolor] : {};
  if (e.filas) e.filas.forEach((f, j) => l.filas([f], 0, j * 16, { recolor: e.soloTecho != null && j * 16 >= e.soloTecho ? {} : recolor }));
  e.dibujar?.(l);
  const poner = (d) => { if (typeof d[1] === 'function') d[1](l); else l.pieza(d[1], d[2], d[3], d[4]); };
  // Los detalles del nivel 1 forman parte de la silueta; los de niveles superiores se suman encima.
  for (const d of e.detalles) if (d[0] <= nivel) poner(d);
  corrido = false; l.contorno(); if (nevado) l.nieve(5);
  if (nivel >= 3 && e.asta) { const b = new Lienzo(20, 24).texto(BANDERA, 4, 4).contorno(); const [x, y] = e.asta; const atras = l.copia(); l.pegar(b, x + m - 4, y + m - 7); l.px = l.px.map((c, i) => atras.px[i] || c); }
  return l;
}

// Daño: hoyos en el techo con vigas a la vista, grietas y tablas clavadas; recortado a la silueta de cada edificio.
const HOYO = `
...####..####..
..##dd####dd##.
.##dMMdddMMdd##
##ddMMdddMMddd#
#dMMMMMMMMMMMd#
#ddmmmmmmmmmmd#
##ddMMdddMMddd#
.#ddMMdd#MMdd##
.##dMM####dd##.
..#####..####..`;
const GRIETA = `
##....
.##...
..#...
..###.
....##
...##.
..##..
..#...`;
const TABLAS = `
MM........MM
mMMM....MMMm
..mMMMMMMm..
....MMMM....
..MMMmmMMM..
MMMm....mMMM
mm........mm`;
function dibujarDano(e, sano) {
  const d = new Lienzo(sano.ancho, sano.alto); const x = MARGEN; const y = MARGEN; const { ancho: w, alto: h } = e;
  d.texto(HOYO, x + Math.round(w * 0.12), y + Math.round(h * 0.16)).texto(HOYO, x + Math.round(w * 0.62), y + Math.round(h * 0.3));
  d.texto(GRIETA, x + Math.round(w * 0.45), y + Math.round(h * 0.52)).texto(GRIETA, x + Math.round(w * 0.82), y + Math.round(h * 0.68));
  const t = new Lienzo(16, 11).texto(TABLAS, 2, 2).contorno(); d.pegar(t, x + Math.round(w * 0.08), y + Math.round(h * 0.72));
  // Nada fuera del edificio: solo sobre píxeles que ya estaban pintados.
  d.px = d.px.map((c, i) => (sano.px[i] ? c : null));
  return d;
}

function dibujarObra(ancho, alto) {
  const l = new Lienzo(ancho + MARGEN * 2, alto + MARGEN * 2); const m = MARGEN;
  l.rect(m, m + alto - 5, ancho, 5, C.piedra).rect(m, m + alto - 5, ancho, 1, C.piedraLuz);
  const muro = Math.round(alto * 0.36);
  for (let y = 0; y < muro; y += 1) { const w = ancho - 8 - Math.floor(y / 4) * 4; for (let x = 0; x < w; x += 1) { const f = Math.floor(y / 4); l.punto(m + 4 + x, m + alto - 6 - y, y % 4 === 3 || (x + (f % 2) * 4) % 8 === 7 ? C.maderaSombra : C.madera); } }
  const postes = ancho > 50 ? [0, 0.33, 0.66, 1] : [0, 0.5, 1];
  l.rect(m, m + alto - muro - 12, ancho, 3, C.maderaLuz).rect(m, m + alto - muro - 10, ancho, 1, C.madera).rect(m, m + 4, ancho, 3, C.maderaLuz).rect(m, m + 6, ancho, 1, C.madera);
  for (const p of postes) { const x = m + Math.round(p * (ancho - 4)); l.rect(x, m, 4, alto - 4, C.maderaLuz).rect(x + 3, m, 1, alto - 4, C.madera); }
  // Escalera, troncos y martillo.
  const ex = m + Math.round(ancho * 0.2); l.rect(ex, m + 8, 2, alto - 10, C.tabla).rect(ex + 7, m + 8, 2, alto - 10, C.tabla); for (let y = 12; y < alto - 4; y += 5) l.rect(ex, m + y, 9, 2, C.crema);
  l.pieza('t106', m + ancho - 12, m + alto - 13).pieza('d117', m + ancho - 26, m + alto - 14);
  return l.contorno().recortar([m + ancho / 2, m + alto]);
}

// ───────────────────────── Todos los sprites ─────────────────────────
const sprites = {};
const agregar = (nombre, lienzo) => { if (sprites[nombre]) throw new Error(`Sprite repetido: ${nombre}`); sprites[nombre] = lienzo; };

for (const [tipo, e] of Object.entries(EDIFICIOS)) {
  const base = [MARGEN + e.ancho / 2, MARGEN + e.alto];
  for (const nivel of [1, 2, 3]) {
    agregar(`${tipo}_${nivel}`, dibujarEdificio(e, nivel, false).recortar(base));
    agregar(`${tipo}_${nivel}_nieve`, dibujarEdificio(e, nivel, true).recortar(base));
  }
  agregar(`${tipo}_dano`, dibujarDano(e, dibujarEdificio(e, 1, false)).recortar(base));
}
agregar('obra_3', dibujarObra(48, 46)); agregar('obra_4', dibujarObra(64, 46));
for (const [nombre, [tono, pared, puerta]] of Object.entries(VIVIENDAS)) for (const nevado of [false, true]) {
  const l = new Lienzo(40, 48).filas(['t52 t54'], 4, 4, { recolor: RECOLOR[tono] }).pieza('t64', 4, 16, { recolor: RECOLOR[tono], desde: [0, 4, 16, 12] }).pieza('t66', 20, 16, { recolor: RECOLOR[tono], desde: [0, 4, 16, 12] }).filas([pared], 4, 28).pieza(puerta, 7, 29, { desde: [2, 1, 12, 15] }).texto(VENTANA, 24, 33).contorno();
  agregar(`${nombre}${nevado ? '_nieve' : ''}`, (nevado ? l.nieve(5) : l).recortar([20, 44]));
}

for (const [nombre, a] of Object.entries(ARBOLES)) {
  const armar = (piezas, recolor) => { const l = new Lienzo(20, piezas.length * 16 + 4); piezas.forEach((p, i) => l.pieza(p, 2, 2 + i * 16, { recolor })); return l.contorno(); };
  const pie = (l) => l.recortar();
  agregar(`${nombre}_primavera`, pie(armar(a.filas, {})));
  agregar(`${nombre}_otono`, pie(a.otono ? armar(a.otono, {}) : armar(a.filas, a.recolorOtono ? RECOLOR[a.recolorOtono] : {})));
  agregar(`${nombre}_invierno`, pie(armar(a.filas, { ...RECOLOR.inviernoArbol, ...(nombre === 'arbol_seco' ? RECOLOR.troncoFrio : {}) }).nieve(nombre === 'arbol_seco' ? 1 : 4)));
}
const tocon = () => new Lienzo(16, 14).texto(TOCON, 4, 3).contorno();
agregar('tocon', tocon().recortar()); agregar('tocon_nieve', tocon().nieve(1).recortar());
for (const [nombre, piezas] of Object.entries(SUELTOS)) {
  const armar = () => { const lista = [piezas].flat(); const l = new Lienzo(20, lista.length * 16 + 4); lista.forEach((p, i) => l.pieza(p, 2, 2 + i * 16)); return l; };
  agregar(nombre, armar().contorno().recortar());
  if (NEVADOS.includes(nombre)) agregar(`${nombre}_nieve`, armar().contorno().nieve(2).recortar());
}
// Cercas: se encadenan cada 16 píxeles, por eso conservan su celda completa.
for (const [n, id] of [['izquierda', 't80'], ['centro', 't81'], ['derecha', 't82']]) { const l = new Lienzo(16, 16).pieza(id, 0, 0); l.apoyo = [0, 16]; agregar(`cerca_${n}`, l); }
agregar('bestia', new Lienzo(30, 20).texto(LOBO, 3, 3).contorno().recortar());

for (const [nombre, [pieza, ...tonos]] of Object.entries(PERSONAS)) agregar(nombre, new Lienzo(20, 20).pieza(pieza, 2, 1, { recolor: Object.assign({}, ...tonos) }).contorno().recortar([10, 18]));
for (const [nombre, letras] of Object.entries(NINOS)) agregar(nombre, new Lienzo(14, 16).texto(NINO, 3, 3, letras).contorno().recortar([7, 14]));
for (const [nombre, [pieza, agarre, espejo]] of Object.entries(HERRAMIENTAS)) agregar(nombre, new Lienzo(20, 20).pieza(pieza, 2, 2, { espejo }).recortar([agarre[0] + 2, agarre[1] + 2]));

// Suelo, camino, agua y surcos: piezas de 16×16 opacas (sin contorno), una versión por estación.
const NUEVE = ['no', 'n', 'ne', 'o', 'centro', 'e', 'so', 's', 'se'];
const TIERRA = ['t12', 't13', 't14', 't24', 't25', 't26', 't36', 't37', 't38'];
const casilla = (nombre, l) => { l.apoyo = [0, 0]; agregar(nombre, l); };
for (const est of ESTACIONES) {
  const recolor = SUELO[est]; const p = (id) => new Lienzo(16, 16).pieza(id, 0, 0, { recolor });
  casilla(`suelo_${est}_1`, p('t0')); casilla(`suelo_${est}_2`, p('t1'));
  // Flores en primavera, hojas caídas en otoño, nieve pisada en invierno.
  const tercero = { primavera: {}, otono: { '#fdbe53': '#e8764a', '#e38628': '#c34b35', '#ffffff': '#fdbe53' }, invierno: { '#fdbe53': '#ffffff', '#e38628': '#c9d8e6' } }[est];
  casilla(`suelo_${est}_3`, p('t2').recolorear(tercero));
  casilla(`losa_${est}`, p('t43'));
  TIERRA.forEach((id, i) => casilla(`camino_${est}_${NUEVE[i]}`, p(id)));
  ['f60', 'f61', 'f62'].forEach((id, i) => casilla(`surco_${est}_${['o', 'centro', 'e'][i]}`, p(id)));
  // Senda de 20 píxeles de ancho (la medida de CAMINO en trazado.js): mitades de los bordes de Kenney.
  const senda = (w, h, trozos) => { const l = new Lienzo(w, h); trozos.forEach(([id, x, y, desde]) => l.pieza(id, x, y, { recolor, desde })); return l; };
  casilla(`senda_${est}_h`, senda(16, 20, [['t13', 0, 0, [0, 0, 16, 10]], ['t37', 0, 10, [0, 6, 16, 10]]]));
  casilla(`senda_${est}_v`, senda(20, 16, [['t24', 0, 0, [0, 0, 10, 16]], ['t26', 10, 0, [6, 0, 10, 16]]]));
  casilla(`senda_${est}_fin_o`, senda(16, 20, [['t12', 0, 0, [0, 0, 16, 10]], ['t36', 0, 10, [0, 6, 16, 10]]]));
  casilla(`senda_${est}_fin_e`, senda(16, 20, [['t14', 0, 0, [0, 0, 16, 10]], ['t38', 0, 10, [0, 6, 16, 10]]]));
  casilla(`senda_${est}_union`, senda(14, 6, [['t25', 0, 0, [0, 0, 14, 6]]])); // tapa el borde de la senda horizontal donde nace la vertical
  // Agua: la mancha de tierra de Kenney de 3×3 piezas, repintada según la distancia al pasto.
  const mancha = new Lienzo(48, 48); TIERRA.forEach((id, i) => mancha.pieza(id, (i % 3) * 16, Math.floor(i / 3) * 16));
  const pasto = new Set(['#84c669', '#65a556', '#8bd87d']); const a = AGUA[est]; const orig = mancha.copia();
  const distancia = (x, y) => { for (let r = 1; r <= 4; r += 1) for (let j = -r; j <= r; j += 1) for (let i = -r; i <= r; i += 1) if (Math.abs(i) + Math.abs(j) <= r + 1 && pasto.has(orig.ver(x + i, y + j))) return r; return 5; };
  mancha.mapear((c, x, y) => (pasto.has(c) ? recolor[c] || c : [null, a.orilla, a.orilla, a.hondo, a.hondo, a.agua][distancia(x, y)]));
  for (const [x, y, w] of [[21, 20, 6], [23, 27, 3], [12, 24, 4], [35, 22, 4], [22, 9, 5], [24, 38, 4]]) if (mancha.ver(x, y) === a.agua) mancha.rect(x, y, w, 1, a.brillo);
  NUEVE.forEach((n, i) => { const l = new Lienzo(16, 16); for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) l.punto(x, y, mancha.ver((i % 3) * 16 + x, Math.floor(i / 3) * 16 + y)); casilla(`agua_${est}_${n}`, l); });
  // Estanque ovalado con fondo transparente, del tamaño de la laguna (trazado.js: 84×42 más la orilla).
  const estanque = new Lienzo(96, 52);
  for (let y = 0; y < 52; y += 1) for (let x = 0; x < 96; x += 1) {
    const [dx, dy] = [(x - 47.5) / 45, (y - 25.5) / 24];
    const r = (Math.abs(dx) ** 2.6 + Math.abs(dy) ** 2.6) ** (1 / 2.6) + Math.sin(Math.atan2(dy, dx) * 5 + 1) * 0.035;
    const hondura = (1 - r) * 24;
    if (hondura >= 0) estanque.punto(x, y, hondura < 2 ? a.orilla : hondura < 4.5 ? a.hondo : a.agua);
  }
  for (const [x, y, w] of [[24, 16, 8], [28, 18, 4], [58, 12, 5], [40, 27, 7], [66, 30, 8], [70, 32, 3], [20, 33, 5], [48, 40, 6]]) estanque.rect(x, y, w, 1, a.brillo);
  estanque.apoyo = [48, 26]; agregar(`estanque_${est}`, estanque);
}

// ───────────────────────── Atlas: estantes ordenados por alto, 1 píxel de aire ─────────────────────────
const ANCHO_ATLAS = 512;
const orden = Object.entries(sprites).sort(([na, a], [nb, b]) => b.alto - a.alto || b.ancho - a.ancho || (na < nb ? -1 : 1));
let cx = 1; let cy = 1; let altoFila = 0; const datos = {};
for (const [nombre, s] of orden) {
  if (cx + s.ancho + 1 > ANCHO_ATLAS) { cx = 1; cy += altoFila + 1; altoFila = 0; }
  datos[nombre] = { x: cx, y: cy, ancho: s.ancho, alto: s.alto, apoyo: s.apoyo };
  cx += s.ancho + 1; altoFila = Math.max(altoFila, s.alto);
}
const png = { width: ANCHO_ATLAS, height: cy + altoFila + 1 };
png.data = Buffer.alloc(png.width * png.height * 4);
for (const [nombre, s] of orden) s.px.forEach((c, i) => {
  if (!c) return;
  const d = ((datos[nombre].y + Math.floor(i / s.ancho)) * png.width + datos[nombre].x + (i % s.ancho)) * 4;
  png.data.set([1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)), d); png.data[d + 3] = 255;
});

// Autochequeo: que no falte ningún edificio y que todos quepan en su lote (trazado.js: 123×82).
for (const tipo of ['aserradero', 'granja', 'casa', 'centroInvestigacion', 'granero', 'almacen', 'molino', 'horno', 'mina', 'observatorio', 'taberna', 'biblioteca', 'torreVigilancia']) for (const n of ['1', '2', '3', '1_nieve', '2_nieve', '3_nieve', 'dano']) {
  const s = datos[`${tipo}_${n}`];
  if (!s) throw new Error(`Falta ${tipo}_${n}`);
  if (s.ancho > 117 || s.alto > 86) throw new Error(`${tipo}_${n} no cabe en su lote: ${s.ancho}×${s.alto}`);
}

// Pasto liso: es de un solo color, así que la app lo pinta de una vez como fondo en vez de pieza por pieza.
const PASTO = Object.fromEntries(['primavera', 'otono', 'invierno'].map((est) => {
  const colores = new Set(sprites[`suelo_${est}_1`].px);
  if (colores.size !== 1) throw new Error(`suelo_${est}_1 dejó de ser de un solo color`);
  return [est, [...colores][0]];
}));

// Portada del ingreso: ampliada ×6 porque ahí la dibuja <Image>, que suaviza al agrandar.
const PORTADA = [['arbol_pino', 9, 47], ['arbol_redondo', 27, 49], ['casa_2', 62, 47], ['arbol_alto', 124, 48], ['arbol_pino_bajo', 142, 49]];
const Z = 6;
const portada = new Lienzo(152, 49);
for (const [nombre, x, y] of PORTADA) { const s = sprites[nombre] || sprites[`${nombre}_primavera`]; portada.pegar(s, x - s.apoyo[0], y - s.apoyo[1]); }
const grande = { width: portada.ancho * Z, height: portada.alto * Z };
grande.data = Buffer.alloc(grande.width * grande.height * 4);
for (let y = 0; y < grande.height; y += 1) for (let x = 0; x < grande.width; x += 1) {
  const c = portada.ver(Math.floor(x / Z), Math.floor(y / Z));
  if (c) grande.data.set([...[1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)), 255], (y * grande.width + x) * 4);
}

fs.mkdirSync(new URL('assets/escena/', raiz), { recursive: true });
const atlas = escribirPng(png);
fs.writeFileSync(new URL('assets/escena/aldea.png', raiz), atlas);
fs.writeFileSync(new URL('assets/escena/portada.png', raiz), escribirPng(grande));
const lineas = Object.keys(datos).sort().map((n) => {
  const { x, y, ancho, alto, apoyo } = datos[n];
  return `  ${n}: { x: ${x}, y: ${y}, ancho: ${ancho}, alto: ${alto}, apoyo: [${apoyo.join(', ')}] },`;
});
fs.writeFileSync(new URL('src/data/escena.js', raiz), `// Generado por scripts/generar-escena.mjs a partir de los paquetes Tiny de Kenney (CC0). No editar a mano.
// Dónde está cada sprite en assets/escena/aldea.png; \`apoyo\` es el punto que se posa en el mapa.
export const ESCENA = {
${lineas.join('\n')}
};
// Color del pasto liso de cada estación (suelo_*_1).
export const PASTO = { ${Object.entries(PASTO).map(([est, color]) => `${est}: '${color}'`).join(', ')} };
`);
console.log(`${orden.length} sprites, ${png.width}×${png.height}, ${(atlas.length / 1024).toFixed(1)} KB`);
