export function seleccionarEdificiosAfectados(edificios, tipoEvento, evento) {
  const lista = Array.isArray(edificios) ? edificios : [];
  const objetivos = evento?.edificiosObjetivo
    || (tipoEvento === 'helada' ? ['granja', 'horno'] : ['casa', 'aserradero', 'mina']);
  const vulnerables = lista.filter((edificio) => objetivos.includes(edificio.tipoId));
  // Solo daña los edificios que el evento anuncia. Antes, si no había ninguno, dañaba el primero de la
  // lista (una helada sin granjas rompía la casa, aunque el aviso dijera «Daño en granjas y hornos»).
  return tipoEvento === 'incendio' ? vulnerables : vulnerables.slice(0, 1);
}
