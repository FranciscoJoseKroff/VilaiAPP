// Simulación larga para comparar el balance antes y después de un cambio en la IA o el ciclo de vida.
// Usa el simulador del servidor (el mismo del progreso offline) sobre varias semillas y muchos años.
// Uso: node scripts/simular-poblacion.mjs [años=600] [semillas=5]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { crearAldeaPorDefecto } = require('../backend/src/utils/villageDefaults.js');
const { asegurarAldeaVida } = require('../backend/src/utils/cicloVida.js');
const { simularSegundo } = require('../backend/src/utils/gameSimulation.js');

const ANIOS = Number(process.argv[2] || 600);
const SEMILLAS = Number(process.argv[3] || 5);
const RECURSOS = ['madera', 'comida', 'hierro', 'trigo', 'harina', 'pan', 'oro'];

const filas = [];
for (let semilla = 0; semilla < SEMILLAS; semilla += 1) {
  const aldea = crearAldeaPorDefecto(`balance-${semilla}`);
  aldea._id = `balance-${semilla}`;
  aldea.poblacionMaxima = 10;
  aldea.recursos.comida = 150;
  aldea.edificios = [
    { _id: `aserradero-${semilla}`, tipoId: 'aserradero', nivel: 2, x: 0, y: 0, completo: true, integridad: 100 },
    { _id: `granja-${semilla}`, tipoId: 'granja', nivel: 2, x: 1, y: 0, completo: true, integridad: 100 },
    { _id: `granero-${semilla}`, tipoId: 'granero', nivel: 2, x: 2, y: 0, completo: true, integridad: 100 },
  ];
  aldea.aldeanos = Array.from({ length: 6 }, (_, i) => ({
    _id: `fundador-${semilla}-${i}`, nombre: `Fundador ${i + 1}`, trabajo: 'libre', modoTrabajo: 'automatico',
  }));
  Object.assign(aldea, asegurarAldeaVida(aldea));

  let producido = 0;
  let segundosAdultos = 0;
  let segundosLibres = 0;
  for (let segundo = 0; segundo < ANIOS * 180; segundo += 1) {
    const antes = Object.fromEntries(RECURSOS.map((r) => [r, aldea.recursos[r] || 0]));
    simularSegundo(aldea);
    // Producción bruta: lo que subió cada recurso en este segundo (no descuenta consumo).
    for (const r of RECURSOS) producido += Math.max(0, (aldea.recursos[r] || 0) - antes[r]);
    // Al cerrar cada año, "el jugador" gasta un cuarto de cada recurso: sin esto los almacenes
    // se llenan, la producción se detiene y la comparación no mide nada.
    if (segundo % 180 === 179) for (const r of RECURSOS) aldea.recursos[r] = Math.floor((aldea.recursos[r] || 0) * 0.75);
    for (const aldeano of aldea.aldeanos) {
      if (Number(aldeano.edadAnios) < 6) continue;
      segundosAdultos += 1;
      if (aldeano.trabajo === 'libre') segundosLibres += 1;
    }
  }
  filas.push({
    semilla,
    produccionPorAnio: Math.round(producido / ANIOS),
    libresPct: Number(((segundosLibres / segundosAdultos) * 100).toFixed(1)),
    poblacionFinal: aldea.aldeanos.length,
    generaciones: aldea.legado.generaciones,
  });
}

const promedio = (clave) => Number((filas.reduce((t, f) => t + f[clave], 0) / filas.length).toFixed(1));
console.table(filas);
console.log(`${ANIOS} años × ${SEMILLAS} semillas · producción/año media ${promedio('produccionPorAnio')} · libres ${promedio('libresPct')} % · población final media ${promedio('poblacionFinal')}`);
