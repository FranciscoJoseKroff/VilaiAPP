// Genera los íconos y el splash de la app a partir del logo en píxeles (docs/logo.svg),
// sin librerías: lee los <rect> del SVG y escribe PNG con node:zlib.
// Uso: node scripts/generar-iconos.mjs   (vuelve a generarlos si cambia el logo)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Buffer } from 'node:buffer';

const FONDO = '#0d1f1a'; // theme.colors.fondo
const svg = fs.readFileSync(new URL('../docs/logo.svg', import.meta.url), 'utf8');
const LADO_LOGO = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)[1]);
const rects = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-f]{6})"\/>/gi)]
  .map(([, x, y, ancho, alto, color]) => ({ x: +x, y: +y, ancho: +ancho, alto: +alto, color }));
if (!rects.length) throw new Error('docs/logo.svg no tiene <rect> con color');

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// lado: tamaño del PNG; tamanoLogo: cuánto mide el logo dentro; fondo: color o null (transparente);
// color: si se indica, pinta todo el logo de ese color (ícono monocromo de Android);
// omitir: colores que se dejan transparentes (la puerta y la ventana, para que la silueta se lea).
function dibujar({ lado, tamanoLogo, fondo = null, color = null, omitir = [] }) {
  const pixeles = Buffer.alloc(lado * lado * 4);
  if (fondo) {
    const [r, g, b] = rgb(fondo);
    for (let i = 0; i < lado * lado; i += 1) pixeles.set([r, g, b, 255], i * 4);
  }
  const escala = tamanoLogo / LADO_LOGO;
  const margen = Math.round((lado - tamanoLogo) / 2);
  for (const rect of rects) {
    if (omitir.includes(rect.color)) continue;
    const [r, g, b] = rgb(color || rect.color);
    const x0 = margen + Math.round(rect.x * escala);
    const y0 = margen + Math.round(rect.y * escala);
    const x1 = margen + Math.round((rect.x + rect.ancho) * escala);
    const y1 = margen + Math.round((rect.y + rect.alto) * escala);
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) pixeles.set([r, g, b, 255], (y * lado + x) * 4);
    }
  }
  return codificarPng(lado, pixeles);
}

function bloque(tipo, datos) {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length);
  const tipoYDatos = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(tipoYDatos));
  return Buffer.concat([largo, tipoYDatos, crc]);
}

function codificarPng(lado, pixeles) {
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(lado, 0);
  cabecera.writeUInt32BE(lado, 4);
  cabecera.set([8, 6, 0, 0, 0], 8); // 8 bits por canal, RGBA
  // Cada fila empieza con el byte de filtro 0 (sin filtro).
  const filas = Buffer.alloc(lado * (lado * 4 + 1));
  for (let y = 0; y < lado; y += 1) pixeles.copy(filas, y * (lado * 4 + 1) + 1, y * lado * 4, (y + 1) * lado * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque('IHDR', cabecera),
    bloque('IDAT', zlib.deflateSync(filas, { level: 9 })),
    bloque('IEND', Buffer.alloc(0)),
  ]);
}

// Android recorta el ícono adaptativo con una máscara (círculo, gota…): solo el 66 % central
// es seguro, y en un círculo el logo cuadrado debe caber en ~47 % para no perder las esquinas.
const SALIDAS = {
  'assets/icon.png': { lado: 1024, tamanoLogo: 800, fondo: FONDO },
  'assets/android-icon-foreground.png': { lado: 1024, tamanoLogo: 480 },
  'assets/android-icon-monochrome.png': { lado: 1024, tamanoLogo: 480, color: '#ffffff', omitir: ['#254c3d'] },
  'assets/splash-icon.png': { lado: 1024, tamanoLogo: 960 },
  'assets/favicon.png': { lado: 48, tamanoLogo: 40, fondo: FONDO },
};

for (const [ruta, opciones] of Object.entries(SALIDAS)) {
  const png = dibujar(opciones);
  fs.writeFileSync(new URL(`../${ruta}`, import.meta.url), png);
  console.log(`✔ ${ruta} (${opciones.lado}×${opciones.lado}, ${(png.length / 1024).toFixed(1)} KB)`);
}
