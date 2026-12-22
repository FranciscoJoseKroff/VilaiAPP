// «Falta ~2 min»: cuánto falta para juntar un costo al ritmo actual. Funciones puras, sin simular hacia adelante.
// Es una estimación («~»): usa la estación y los oficios de ahora, no prevé que cambien.

const FEMENINOS = new Set(['madera', 'comida', 'harina']);
const DEL_ALMACEN = new Set(['madera', 'oro', 'hierro']); // el resto se guarda en el granero

const conMayuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);

// `siguiente` es game.produccion: el inventario del próximo segundo, no una tasa. La tasa es la diferencia,
// redondeada como en FilaRecursos para que coincida con la que ve el jugador.
export function tasaDe(recurso, recursos, siguiente) {
  return Math.round((Number(siguiente?.[recurso] || 0) - Number(recursos?.[recurso] || 0)) * 10) / 10;
}

// Cada aldeano que llega gasta `umbralPoblacion` de comida y sube el umbral (useAldea.js, simularPasos).
// Mientras haya cupo, esa comida también hay que producirla antes de llegar al costo.
function comidaDeLlegadas(aldea, cantidad, factorUmbral) {
  let cupo = Number(aldea.poblacionMaxima || 0) - (aldea.aldeanos || []).length;
  let umbral = Number(aldea.umbralPoblacion || 0);
  let total = 0;
  while (cupo > 0 && umbral <= cantidad) {
    total += umbral;
    umbral *= factorUmbral;
    cupo -= 1;
  }
  return total;
}

// Devuelve { estado, recurso, segundos }. Estados: noCabe, alcanza, enBaja, sinProduccion y espera.
// `recurso` es el que manda: el primero que bloquea o, si todos llegan, el que más tarda.
export function tiempoHasta(costo, aldea, siguiente, capacidades, factorUmbral = 1.6) {
  const recursos = aldea?.recursos || {};
  const faltantes = Object.entries(costo || {}).filter(([recurso, cantidad]) => Number(recursos[recurso] || 0) < cantidad);
  if (!faltantes.length) return { estado: 'alcanza' };

  const noCabe = faltantes.find(([recurso, cantidad]) => cantidad > (capacidades?.[recurso] ?? Infinity));
  if (noCabe) {
    const [recurso, cantidad] = noCabe;
    const [tipoId, nombre] = DEL_ALMACEN.has(recurso) ? ['almacen', 'Almacén'] : ['granero', 'Granero'];
    const construido = (aldea.edificios || []).some((edificio) => edificio.tipoId === tipoId);
    return {
      estado: 'noCabe', recurso, cantidad, capacidad: Math.floor(capacidades[recurso]),
      consejo: construido ? `Amplía el ${nombre}.` : `Construye un ${nombre}.`,
    };
  }

  const tasas = faltantes.map(([recurso, cantidad]) => ({ recurso, cantidad, tasa: tasaDe(recurso, recursos, siguiente) }));
  const enBaja = tasas.find(({ tasa }) => tasa < 0);
  if (enBaja) return { estado: 'enBaja', recurso: enBaja.recurso };
  const detenido = tasas.find(({ tasa }) => tasa === 0);
  if (detenido) return { estado: 'sinProduccion', recurso: detenido.recurso };

  return tasas
    .map(({ recurso, cantidad, tasa }) => {
      const falta = cantidad - Number(recursos[recurso] || 0)
        + (recurso === 'comida' ? comidaDeLlegadas(aldea, cantidad, factorUmbral) : 0);
      // −1e-9: 6 / 0,1 no da 60 exacto y el tramo saltaría un minuto.
      return { estado: 'espera', recurso, segundos: Math.ceil(falta / tasa - 1e-9) };
    })
    .reduce((mayor, actual) => (actual.segundos > mayor.segundos ? actual : mayor));
}

// Siempre hacia arriba y en tramos, nunca una cuenta regresiva en segundos.
export function formatoEspera(segundos) {
  if (segundos < 60) return { visible: 'menos de 1 min', voz: 'Falta menos de 1 minuto' };
  if (segundos <= 3600) {
    const paso = segundos <= 600 ? 1 : 5;
    const minutos = Math.ceil(segundos / (paso * 60)) * paso;
    return { visible: `~${minutos} min`, voz: minutos === 1 ? 'Falta alrededor de 1 minuto' : `Faltan unos ${minutos} minutos` };
  }
  if (segundos <= 28800) {
    const horas = Math.ceil(segundos / 3600);
    return { visible: `~${horas} h`, voz: `Faltan unas ${horas} horas` };
  }
  return { visible: 'más de 8 h', voz: 'Faltan más de 8 horas' };
}

// Texto de la línea; vacío si ya alcanza. `verbo`: un edificio «cuesta», una meta «pide».
export function textoEspera(espera, verbo = 'cuesta') {
  switch (espera?.estado) {
    case 'noCabe': return `${conMayuscula(espera.recurso)}: caben ${espera.capacidad} y ${verbo} ${espera.cantidad}. ${espera.consejo}`;
    case 'enBaja': return `${conMayuscula(espera.recurso)}: se gasta más de lo que llega.`;
    case 'sinProduccion': return `${conMayuscula(espera.recurso)}: sin producción ahora.`;
    case 'espera': return `Falta ${formatoEspera(espera.segundos).visible} (${espera.recurso})`;
    default: return '';
  }
}

// Lo mismo para el lector de pantalla: sin «~» ni abreviaturas.
export function vozEspera(espera, verbo) {
  if (espera?.estado !== 'espera') return textoEspera(espera, verbo);
  return `${formatoEspera(espera.segundos).voz}, por ${FEMENINOS.has(espera.recurso) ? 'la' : 'el'} ${espera.recurso}`;
}
