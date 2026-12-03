// Genera los efectos pixel art de la escena como sprite sheets (PNG transparente) con la librería
// pixelfx (MIT, https://github.com/patch-gg/pixelfx), recoloreados con la paleta de theme.js.
//   git clone https://github.com/patch-gg/pixelfx ~/pixelfx      (una vez, fuera del proyecto)
//   node scripts/generar-efectos.mjs                             (o PIXELFX_DIR=/otra/ruta node ...)
// Escribe assets/efectos/<id>.png y src/data/efectos.js (tamaño de cuadro, columnas, fps y pivote).
// Es determinista: pixelfx no usa Math.random y cada efecto lleva su semilla.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { colors as c } from '../theme.js';

const PIXELFX = process.env.PIXELFX_DIR || path.join(os.homedir(), 'pixelfx');
const raiz = fileURLToPath(new URL('..', import.meta.url));
const salidaPng = path.join(raiz, 'assets', 'efectos');
const salidaDatos = path.join(raiz, 'src', 'data', 'efectos.js');
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'vilai-efectos-'));
// 15 cuadros por segundo: la mitad de peso que a 30 y se sigue viendo fluido en pixel art.
const FPS = 15;

// Rampas de oscuro a claro, todas con colores del tema (nada de neón: la escena es de día).
const EFECTOS = [
  {
    id: 'polvo', fx: 'spawn/poof',
    opciones: {
      palette: [c.castañoOscuro, c.maderaTenue, c.doradoMadera, c.papelPergamino, c.pergamino, c.blancoCalido],
      stars: [c.acento, c.luzVentana, c.blancoCalido],
      // Menos brillo aditivo: sobre la pradera de día el destello blanco se veía lavado.
      light: 0.45,
    },
  },
  {
    id: 'destello', fx: 'pickups/collect-burst',
    opciones: { palette: [c.troncoOscuro, c.castañoOscuro, c.maderaTenue, c.terracota, c.acento, c.oro, c.luzVentana, c.blancoCalido], light: 0.35 },
  },
  {
    id: 'mariposa', fx: 'critters/butterfly',
    opciones: {
      palette: [c.troncoOscuro, c.borgonaOscura, c.adobeOscuro, c.terracota, c.coral, c.oro, c.luzVentana],
      spots: [c.troncoOscuro, c.castañoOscuro, c.muroCalido, c.blancoCalido],
      light: 0.3,
    },
  },
];

if (!fs.existsSync(path.join(PIXELFX, 'tools', 'render.mjs'))) {
  console.error(`No encuentro pixelfx en ${PIXELFX}. Clónalo ahí o define PIXELFX_DIR.`);
  process.exit(1);
}
fs.mkdirSync(salidaPng, { recursive: true });

const datos = {};
for (const efecto of EFECTOS) {
  const args = ['tools/render.mjs', efecto.fx, '--sheet', '--fps', String(FPS), '--opts', JSON.stringify(efecto.opciones), '--out', temporal];
  const r = spawnSync(process.execPath, args, { cwd: PIXELFX, encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    process.exit(1);
  }
  const nombre = efecto.fx.split('/')[1];
  const dir = path.join(temporal, efecto.fx);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${nombre}.json`), 'utf8')).meta.pixelfx;
  fs.copyFileSync(path.join(dir, `${nombre}.png`), path.join(salidaPng, `${efecto.id}.png`));
  const [ancho, alto] = meta.frameSize;
  datos[efecto.id] = { fx: efecto.fx, ancho, alto, columnas: meta.columns, cuadros: meta.frames, fps: meta.fps, bucle: meta.loop, pivote: meta.pivot };
  const kb = (fs.statSync(path.join(salidaPng, `${efecto.id}.png`)).size / 1024).toFixed(0);
  console.log(`${efecto.id.padEnd(9)} ${efecto.fx.padEnd(22)} ${meta.frames} cuadros ${ancho}x${alto}  ${kb} KB`);
}

fs.writeFileSync(salidaDatos, `// Generado por scripts/generar-efectos.mjs a partir de pixelfx (MIT). No editar a mano.
// Cada hoja es una cuadrícula de \`columnas\` cuadros de ancho × alto; el pivote es el punto que se apoya en la escena.
export const EFECTOS = ${JSON.stringify(datos, null, 2)};
`);
fs.rmSync(temporal, { recursive: true, force: true });
console.log(`Listo: ${Object.keys(datos).length} efectos en assets/efectos/ y src/data/efectos.js`);
