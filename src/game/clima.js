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

export function climaDe(semilla, anio, estacionId) {
  const tabla = PESOS[estacionId === 'otono' ? 'otoño' : estacionId] || PESOS.verano;
  const total = tabla.reduce((suma, [, peso]) => suma + peso, 0);
  let punto = aleatorio(semilla, `clima:${anio}:${estacionId}`) * total;
  for (const [id, peso] of tabla) {
    punto -= peso;
    if (punto < 0) return CLIMAS[id];
  }
  return CLIMAS[tabla[0][0]];
}
