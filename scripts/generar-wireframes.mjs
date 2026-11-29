// Genera los wireframes de baja fidelidad (docs/wf-*.svg) de la interfaz actual y los exporta
// a PNG (docs/wf-*.png, al doble de resolución) con el Chromium de Playwright, que ya usa e2e/.
// Uso: node scripts/generar-wireframes.mjs      (--solo-svg para no exportar PNG)
import fs from 'node:fs';

const ANCHO = 390;
const ALTO_TELEFONO = 844;
const FUENTE = 'Inter, DejaVu Sans, sans-serif';
const PIXEL = '"Press Start 2P", monospace';

const esc = (texto) => String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- Primitivas (escala de grises, como los wireframes originales) ----------
const caja = (x, y, w, h, { fill = '#e9e9e9', rx = 8, stroke = '#8a8a8a', dash = false } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
const texto = (x, y, contenido, { size = 12, weight = 400, fill = '#333', anchor = 'start', font = FUENTE } = {}) =>
  `<text x="${x}" y="${y}" font-family='${font}' font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${esc(contenido)}</text>`;
const barra = (x, y, w, avance = 0.4) =>
  `<rect x="${x}" y="${y}" width="${w}" height="8" rx="4" fill="#d6d6d6" stroke="#999" stroke-width="1"/><rect x="${x}" y="${y}" width="${Math.round(w * avance)}" height="8" rx="4" fill="#888"/>`;
const icono = (x, y, lado = 20, fill = '#9a9a9a') => `<rect x="${x}" y="${y}" width="${lado}" height="${lado}" rx="4" fill="${fill}"/>`;
const insignia = (n, x, y) =>
  `<circle cx="${x}" cy="${y}" r="11" fill="#222"/>${texto(x, y + 4, n, { size: 12, weight: 700, fill: '#fff', anchor: 'middle' })}`;
const chip = (x, y, w, etiqueta, opciones = {}) =>
  caja(x, y, w, 28, { rx: 14, fill: opciones.activo ? '#9a9a9a' : '#e3e3e3', ...opciones })
  + texto(x + w / 2, y + 18, etiqueta, { size: 11, anchor: 'middle', weight: opciones.activo ? 700 : 400 });
const boton = (x, y, w, etiqueta, { h = 44, primario = true } = {}) =>
  caja(x, y, w, h, { fill: primario ? '#9a9a9a' : '#e3e3e3', stroke: '#555' })
  + texto(x + w / 2, y + h / 2 + 5, etiqueta, { size: 13, weight: 700, anchor: 'middle', fill: primario ? '#111' : '#333' });

// ---------- Partes comunes ----------
function zonaPulgar(desde, hasta) {
  return `<rect x="1" y="${desde}" width="388" height="${hasta - desde}" fill="url(#h)" opacity="0.55"/>`
    + texto(195, hasta - 6, '▲ Zona fácil del pulgar ▲', { size: 10, weight: 700, fill: '#666', anchor: 'middle' });
}

function marco(contenido, { conPestanas = true, activa = 0 } = {}) {
  const pestanas = ['Aldea', 'Aldeanos', 'Construir', 'Investigación'];
  const barraPestanas = conPestanas
    ? `<rect x="1" y="746" width="388" height="64" fill="#e8e8e8" stroke="#8a8a8a" stroke-width="1.5"/>`
      + pestanas.map((nombre, i) => {
        const cx = 49 + i * 97;
        return icono(cx - 12, 754, 24, i === activa ? '#555' : '#bdbdbd')
          + texto(cx, 798, nombre, { size: 11, weight: i === activa ? 700 : 400, fill: i === activa ? '#111' : '#666', anchor: 'middle' });
      }).join('')
    : '';
  return `<rect x="1" y="1" width="388" height="842" rx="28" fill="#f4f4f4" stroke="#444" stroke-width="2"/>`
    + contenido
    + barraPestanas
    + `<path d="M1 29 A28 28 0 0 1 29 1 H361 A28 28 0 0 1 389 29 V45 H1 Z" fill="#e0e0e0" stroke="#444" stroke-width="2"/>`
    + texto(195, 28, 'Zona segura superior (notch)', { size: 11, fill: '#777', anchor: 'middle' })
    + `<path d="M1 810 H389 V815 A28 28 0 0 1 361 843 H29 A28 28 0 0 1 1 815 Z" fill="#e0e0e0" stroke="#444" stroke-width="2"/>`
    + texto(195, 832, 'Zona segura (barra de gestos)', { size: 11, fill: '#777', anchor: 'middle' });
}

// Encabezado común de las pestañas: título, detalle, ajustes y fila de recursos siempre visible.
function encabezado(titulo, detalle = '') {
  const recursos = ['Madera', 'Comida', 'Oro', 'Hierro', 'Trigo'];
  return texto(16, 80, titulo, { size: 15, weight: 700, font: PIXEL })
    + (detalle ? texto(28 + titulo.length * 10, 80, detalle, { size: 13, fill: '#666' }) : '')
    + `<circle cx="352" cy="74" r="22" fill="#dcdcdc" stroke="#8a8a8a" stroke-width="1.5"/>`
    + texto(352, 79, '⚙', { size: 15, anchor: 'middle' })
    + recursos.map((nombre, i) => caja(16 + i * 76, 104, 68, 40, { fill: '#e3e3e3' })
      + icono(24 + i * 76, 112, 12) + texto(42 + i * 76, 123, nombre, { size: 10 })
      + barra(24 + i * 76, 130, 52, 0.3)).join('')
    + `<rect x="374" y="100" width="14" height="48" fill="#f4f4f4"/>`
    + texto(386, 128, '›', { size: 16, anchor: 'end', fill: '#888' });
}

const botonMetas = () => `<circle cx="346" cy="702" r="26" fill="#9a9a9a" stroke="#555" stroke-width="2"/>`
  + texto(346, 707, 'Metas', { size: 10, anchor: 'middle' });

// ---------- Pantallas ----------
const PANTALLAS = {
  login: {
    pestanas: false,
    cuerpo: () => caja(115, 60, 160, 70, { fill: '#cfcfcf' })
      + texto(195, 100, 'Logo (escena en píxeles)', { size: 11, anchor: 'middle', fill: '#555' })
      + texto(195, 160, 'VILAI', { size: 20, weight: 700, anchor: 'middle', font: PIXEL })
      + insignia(1, 115, 66)
      + texto(24, 214, 'Bienvenido de vuelta', { size: 20, weight: 700 })
      + texto(24, 238, 'Inicia sesión para seguir construyendo.', { size: 13, fill: '#666' })
      + texto(24, 276, 'Correo electrónico', { size: 12, weight: 700 })
      + caja(24, 284, 342, 48) + texto(40, 313, 'nombre@ejemplo.com', { size: 13, fill: '#888' })
      + insignia(2, 366, 284)
      + texto(24, 360, 'Contraseña', { size: 12, weight: 700 })
      + caja(24, 368, 342, 48) + texto(40, 397, 'Mínimo 6 caracteres', { size: 13, fill: '#888' })
      + `<circle cx="340" cy="392" r="12" fill="#bdbdbd"/>` + insignia(3, 352, 374)
      + zonaPulgar(430, 800)
      + boton(24, 440, 342, 'Entrar', { h: 50 }) + insignia(4, 24, 446)
      + texto(195, 524, '¿No tienes cuenta? Regístrate', { size: 13, anchor: 'middle', fill: '#444', weight: 700 })
      + insignia(5, 86, 520),
    leyenda: [
      'Logo y nombre: identidad de Vilai desde la entrada',
      'Etiquetas visibles sobre cada campo, no solo el ejemplo',
      'Mostrar u ocultar la contraseña, con área táctil de 44 pt',
      'Acción principal destacada y de ancho completo',
      'Cambiar a registro sin salir de la pantalla',
    ],
  },

  aldea: {
    activa: 0,
    cuerpo: () => caja(16, 54, 124, 40, { fill: '#e3e3e3' })
      + icono(24, 64, 18) + texto(48, 72, 'Verano · Año 61', { size: 11, weight: 700 }) + barra(48, 79, 80, 0.35)
      + insignia(1, 18, 56)
      + [0, 1, 2].map((i) => caja(150 + i * 50, 54, 42, 40, { fill: '#e3e3e3' }) + icono(161 + i * 50, 64, 20)).join('')
      + `<circle cx="352" cy="74" r="20" fill="#dcdcdc" stroke="#8a8a8a" stroke-width="1.5"/>` + texto(352, 79, '⚙', { size: 15, anchor: 'middle' })
      + insignia(2, 152, 56)
      + ['Madera', 'Comida', 'Oro', 'Hierro', 'Trigo'].map((nombre, i) => caja(16 + i * 76, 104, 68, 40, { fill: '#e3e3e3' })
        + icono(24 + i * 76, 112, 12) + texto(42 + i * 76, 123, nombre, { size: 10 }) + barra(24 + i * 76, 130, 52, 0.3)).join('')
      + insignia(3, 18, 106)
      + `<rect x="1" y="152" width="388" height="594" fill="#cfcfcf"/>`
      + texto(195, 420, 'Escena de la aldea a pantalla completa (canvas)', { size: 13, anchor: 'middle' })
      + texto(195, 440, 'Tocar un aldeano abre su hoja (familia, oficio)', { size: 11, anchor: 'middle', fill: '#555' })
      + caja(12, 162, 160, 28, { fill: '#e9e9e9' }) + texto(22, 181, 'Aviso: Tu aldea despierta', { size: 11 })
      + caja(284, 160, 40, 40, { fill: '#e3e3e3' }) + texto(304, 186, '−', { size: 18, anchor: 'middle' })
      + caja(332, 160, 40, 40, { fill: '#e3e3e3' }) + texto(352, 186, '+', { size: 18, anchor: 'middle' })
      + insignia(5, 372, 160) + insignia(4, 36, 416)
      + zonaPulgar(600, 746)
      + caja(12, 674, 366, 56) + icono(24, 686, 18) + texto(52, 698, 'Meta actual: Dar hogar a la aldea', { size: 13, weight: 700 })
      + texto(366, 698, '0/3', { size: 12, anchor: 'end', weight: 700 }) + barra(52, 710, 280, 0.1)
      + insignia(6, 20, 676),
    leyenda: [
      'Estación, año y avance del año siempre visibles',
      'Accesos a crónica, estadísticas, logros y ajustes',
      'Recursos siempre visibles, con barra de capacidad',
      'La escena ocupa toda la pantalla: es el juego',
      'Zoom con botones de 40 pt además del gesto',
      'Meta actual con progreso, en la zona del pulgar',
    ],
  },

  aldeanos: {
    activa: 1,
    cuerpo: () => encabezado('Aldeanos', '3 de 3 habitantes') + insignia(1, 18, 106)
      + caja(16, 156, 358, 44) + icono(28, 168, 20) + texto(58, 183, 'Árbol familiar', { size: 13, weight: 700 })
      + texto(362, 184, '›', { size: 16, anchor: 'end' }) + insignia(2, 18, 158)
      + caja(16, 208, 358, 44) + texto(28, 235, 'Crónica de la aldea (plegable)', { size: 13, weight: 700 }) + texto(362, 235, '⌄', { size: 14, anchor: 'end' })
      + caja(16, 260, 358, 110) + texto(28, 282, 'Resumen de oficios', { size: 13, weight: 700 })
      + [0, 1, 2, 3, 4].map((i) => caja(28 + i * 66, 292, 58, 30, { fill: '#e3e3e3' }) + icono(36 + i * 66, 299, 16) + texto(70 + i * 66, 312, '0', { size: 12, weight: 700, anchor: 'middle' })).join('')
      + boton(28, 330, 334, 'Poner a todos en Auto', { h: 32 }) + insignia(3, 18, 262)
      + chip(16, 382, 70, 'Todos', { activo: true }) + chip(92, 382, 82, 'Leñador') + chip(180, 382, 88, 'Agricultor') + chip(274, 382, 80, 'Minero')
      + insignia(4, 18, 384)
      + caja(16, 422, 358, 140) + `<rect x="30" y="456" width="56" height="56" rx="10" fill="#cfcfcf" stroke="#8a8a8a"/>`
      + texto(58, 490, 'Avatar', { size: 10, anchor: 'middle', fill: '#555' })
      + texto(100, 448, 'Nombre del aldeano', { size: 14, weight: 700 }) + caja(300, 434, 44, 22, { rx: 6, fill: '#f4f4f4' }) + texto(322, 449, 'Auto', { size: 10, anchor: 'middle' })
      + texto(100, 468, 'Rasgo', { size: 12, fill: '#555' }) + texto(100, 486, 'Etapa de vida · edad', { size: 12, fill: '#666' })
      + texto(100, 506, 'Modo · oficio actual', { size: 12, weight: 700 }) + texto(100, 526, 'Decisión y pensamiento del aldeano', { size: 12, fill: '#666' })
      + texto(362, 496, '›', { size: 16, anchor: 'end' }) + insignia(5, 18, 424)
      + caja(16, 570, 358, 140, { dash: true, fill: '#efefef' }) + texto(195, 644, 'Más aldeanos (lista con FlatList)', { size: 12, anchor: 'middle', fill: '#777' })
      + zonaPulgar(600, 746) + botonMetas() + insignia(6, 366, 682),
    leyenda: [
      'Encabezado común: recursos siempre visibles',
      'Árbol familiar: padres, hijos y fallecidos',
      'Resumen de oficios y "Poner a todos en Auto"',
      'Filtros por oficio, desplazables en horizontal',
      'Tarjeta del aldeano: al tocarla muestra "Por qué lo hizo"',
      'Metas a un toque, dentro de la zona del pulgar',
    ],
  },

  construir: {
    activa: 2,
    cuerpo: () => encabezado('Construir') + insignia(1, 18, 106)
      + caja(16, 156, 358, 72) + texto(28, 180, 'Estado de la aldea', { size: 14, weight: 700 })
      + texto(28, 200, 'Recomendación: qué construir ahora', { size: 12, fill: '#666' }) + texto(28, 216, 'y por qué', { size: 12, fill: '#666' })
      + insignia(2, 18, 158)
      + texto(16, 252, 'Disponibles ahora', { size: 11, weight: 700, font: PIXEL })
      + caja(16, 264, 358, 178) + caja(28, 276, 44, 44, { fill: '#cfcfcf' })
      + texto(84, 294, 'Edificio', { size: 14, weight: 700 }) + texto(84, 312, 'Sin construir · nivel', { size: 12, weight: 700, fill: '#555' })
      + texto(28, 342, 'Qué produce · tasa por nivel', { size: 12, fill: '#666' })
      + chip(28, 352, 96, 'Madera 20') + chip(130, 352, 96, 'Comida 5') + insignia(3, 30, 354)
      + boton(28, 390, 334, 'Construir') + insignia(4, 30, 392)
      + caja(16, 452, 358, 120, { dash: true, fill: '#efefef' }) + texto(195, 516, 'Siguiente edificio disponible', { size: 12, anchor: 'middle', fill: '#777' })
      + texto(16, 598, 'Casi disponibles', { size: 11, weight: 700, font: PIXEL })
      + caja(16, 608, 358, 44) + texto(28, 635, 'Bloqueados: plegados, con el motivo', { size: 12 }) + texto(362, 635, '⌄', { size: 14, anchor: 'end' })
      + insignia(5, 18, 610)
      + zonaPulgar(600, 746) + botonMetas(),
    leyenda: [
      'Encabezado común: recursos siempre visibles',
      'Recomendación del estado de la aldea',
      'Costos en chips con ícono: se ve qué falta',
      'Construir: botón de ancho completo, 44 pt de alto',
      'Lo bloqueado se pliega y explica qué falta',
    ],
  },

  investigacion: {
    activa: 3,
    cuerpo: () => encabezado('Investigación') + insignia(1, 18, 106)
      + chip(16, 156, 196, 'Reliquias: 7 disponibles / 7') + chip(218, 156, 156, 'Centro · nivel 1') + insignia(2, 18, 158)
      + texto(16, 210, 'Bonos activos', { size: 11, weight: 700, font: PIXEL })
      + chip(16, 220, 200, '+21 % de producción') + chip(222, 220, 150, '+10 % madera')
      + caja(16, 260, 358, 52) + texto(28, 282, 'En curso: Herramientas calibradas', { size: 12, weight: 700 }) + barra(28, 294, 334, 0.55)
      + insignia(3, 18, 262)
      + chip(16, 324, 84, 'Economía', { activo: true }) + chip(106, 324, 84, 'Industria') + chip(196, 324, 80, 'Defensa') + chip(282, 324, 66, 'Saber')
      + insignia(4, 18, 326)
      + caja(16, 364, 172, 112) + texto(28, 388, 'Herramientas', { size: 13, weight: 700 }) + texto(28, 406, 'Nivel 2/5', { size: 12, fill: '#666' })
      + texto(28, 426, 'Efecto del nivel', { size: 11, fill: '#666' }) + chip(28, 438, 90, 'Disponible')
      + caja(202, 364, 172, 112, { stroke: '#222' }) + caja(286, 370, 80, 20, { rx: 10, fill: '#555', stroke: '#555' })
      + texto(326, 384, 'Sugerido', { size: 10, weight: 700, anchor: 'middle', fill: '#fff' })
      + texto(214, 406, 'Rutas', { size: 13, weight: 700 }) + texto(214, 424, 'Nivel 0/3', { size: 12, fill: '#666' }) + chip(214, 438, 96, 'Investigable')
      + insignia(5, 204, 366)
      + `<line x1="102" y1="476" x2="102" y2="494" stroke="#8a8a8a" stroke-width="2"/>`
      + caja(16, 494, 172, 96, { fill: '#efefef', dash: true }) + texto(102, 540, 'Nodo bloqueado', { size: 12, anchor: 'middle', fill: '#777' })
      + texto(102, 558, '(requisito pendiente)', { size: 11, anchor: 'middle', fill: '#777' })
      + zonaPulgar(600, 746)
      + caja(16, 610, 358, 120, { fill: '#e3e3e3', stroke: '#555' }) + texto(28, 634, 'Hoja de detalle (al tocar un nodo)', { size: 13, weight: 700 })
      + texto(28, 654, 'Efecto actual · siguiente nivel · requisitos · costo', { size: 11, fill: '#666' })
      + boton(28, 670, 334, 'Investigar') + insignia(6, 18, 612),
    leyenda: [
      'Encabezado común: recursos siempre visibles',
      'Reliquias y nivel del Centro de Investigación',
      'Investigación en curso con su progreso',
      'Una rama a la vez en el teléfono (pestañas)',
      'Nodo "Sugerido": el más barato de lo que ya se puede',
      'El detalle y "Investigar" quedan en la zona del pulgar',
    ],
  },
};

function svgDe({ cuerpo, leyenda, pestanas = true, activa = 0 }) {
  const alto = ALTO_TELEFONO + 30 + leyenda.length * 26 + 16;
  const filas = leyenda.map((linea, i) => insignia(i + 1, 24, 870 + i * 26) + texto(44, 874 + i * 26, linea, { size: 12 })).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${alto}" viewBox="0 0 ${ANCHO} ${alto}">`
    + '<defs><pattern id="h" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="#c9c9c9" stroke-width="2"/></pattern></defs>'
    + `<rect width="${ANCHO}" height="${alto}" fill="#fff"/>`
    + marco(cuerpo(), { conPestanas: pestanas, activa })
    + filas
    + '</svg>\n';
}

const archivos = [];
for (const [nombre, pantalla] of Object.entries(PANTALLAS)) {
  const ruta = new URL(`../docs/wf-${nombre}.svg`, import.meta.url);
  fs.writeFileSync(ruta, svgDe({ ...pantalla, pestanas: pantalla.pestanas !== false }));
  archivos.push(nombre);
  console.log(`✔ docs/wf-${nombre}.svg`);
}

if (!process.argv.includes('--solo-svg')) {
  const { chromium } = await import('@playwright/test');
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage({ deviceScaleFactor: 2 });
  for (const nombre of archivos) {
    const svg = fs.readFileSync(new URL(`../docs/wf-${nombre}.svg`, import.meta.url), 'utf8');
    const [, ancho, alto] = svg.match(/width="(\d+)" height="(\d+)"/).map(Number);
    await pagina.setViewportSize({ width: ancho, height: alto });
    await pagina.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    await pagina.screenshot({ path: new URL(`../docs/wf-${nombre}.png`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true });
    console.log(`✔ docs/wf-${nombre}.png (${ancho * 2}×${alto * 2})`);
  }
  await navegador.close();
}
