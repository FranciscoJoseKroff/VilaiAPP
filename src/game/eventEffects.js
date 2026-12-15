import { RECUERDOS_ALDEA } from './cicloVida.js';

const OFICIO_DE_RECURSO = Object.freeze({ madera: 'lenador', comida: 'agricultor', hierro: 'minero' });
const NOMBRE_RECURSO = Object.freeze({ madera: 'madera', comida: 'comida', hierro: 'hierro' });

export function seleccionarEdificiosAfectados(edificios, tipoEvento, evento) {
  const lista = Array.isArray(edificios) ? edificios : [];
  const objetivos = evento?.edificiosObjetivo
    || (tipoEvento === 'helada' ? ['granja', 'horno'] : ['casa', 'aserradero', 'mina']);
  const vulnerables = lista.filter((edificio) => objetivos.includes(edificio.tipoId));
  // Solo daña los edificios que el evento anuncia. Antes, si no había ninguno, dañaba el primero de la
  // lista (una helada sin granjas rompía la casa, aunque el aviso dijera «Daño en granjas y hornos»).
  return tipoEvento === 'incendio' ? vulnerables : vulnerables.slice(0, 1);
}

// Memoria compartida: si se aceptó el daño porque no alcanzaba para defender, la aldea recuerda qué faltó
// y empuja a todos hacia el oficio que lo produce. Si alcanzaba y se eligió no pagar, no hay lección.
export function recuerdoDeEvento(recursos, tipoEvento, evento, anio) {
  const faltantes = Object.entries(evento?.costoDefensa || {})
    .filter(([recurso, costo]) => OFICIO_DE_RECURSO[recurso] && Number(recursos?.[recurso] || 0) < costo)
    .map(([recurso]) => recurso);
  return {
    recuerdos: faltantes.map((recurso) => ({
      evento: tipoEvento,
      anio,
      oficio: OFICIO_DE_RECURSO[recurso],
      valor: RECUERDOS_ALDEA.valor,
    })),
    texto: faltantes.length
      ? `la aldea recordará que faltó ${faltantes.map((recurso) => NOMBRE_RECURSO[recurso]).join(' y ')}`
      : null,
  };
}
