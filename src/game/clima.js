// Clima visual (skill procedural-gen): cada estación de cada año tiene su clima, elegido con la semilla
// de la aldea. Es SOLO visual (partículas y niebla): no cambia la producción ni los eventos.
import { aleatorio } from './tiempo.js';

export const CLIMAS = Object.freeze({
  despejado: { id: 'despejado', nombre: 'despejado' },
  lluvia: { id: 'lluvia', nombre: 'lluvia' },
  niebla: { id: 'niebla', nombre: 'niebla' },
  nevada: { id: 'nevada', nombre: 'nevada' },
});

// Pesos relativos por estación: la primavera llueve, el otoño trae niebla, el invierno nieva fuerte.
const PESOS = Object.freeze({
  primavera: [['despejado', 45], ['lluvia', 40], ['niebla', 15]],
  verano: [['despejado', 80], ['lluvia', 20]],
  'otoño': [['despejado', 35], ['lluvia', 30], ['niebla', 35]],
  invierno: [['despejado', 50], ['nevada', 35], ['niebla', 15]],
});

// Latitud de la aldea (GPS, ver servicios/ubicacion.js): en el trópico (|lat| < 23,5°) no nieva, y lejos del
// ecuador nieva y hay niebla más seguido. `frio` va de 0 (trópico) a 1 (círculo polar, 66,5°).
// Sin ubicación la tabla queda igual que antes.
export function pesosPorLatitud(tabla, latitud) {
  if (!Number.isFinite(latitud)) return tabla;
  const abs = Math.abs(latitud);
  const frio = Math.min(1, Math.max(0, (abs - 23.5) / 43));
  return tabla.map(([id, peso]) => {
    if (id === 'nevada') return [id, abs < 23.5 ? 0 : peso * (0.5 + frio)];
    if (id === 'niebla') return [id, peso * (0.75 + frio * 0.5)];
    return [id, peso];
  });
}

export function climaDe(semilla, anio, estacionId, latitud) {
  const tabla = pesosPorLatitud(PESOS[estacionId === 'otono' ? 'otoño' : estacionId] || PESOS.verano, latitud);
  const total = tabla.reduce((suma, [, peso]) => suma + peso, 0);
  let punto = aleatorio(semilla, `clima:${anio}:${estacionId}`) * total;
  for (const [id, peso] of tabla) {
    punto -= peso;
    if (punto < 0) return CLIMAS[id];
  }
  return CLIMAS[tabla[0][0]];
}
