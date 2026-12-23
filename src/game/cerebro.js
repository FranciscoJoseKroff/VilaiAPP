import { esInvierno, estacionEn, semillaDe, aleatorio } from './tiempo.js';
import { efectosActivos } from './investigacion.js';
import { CARACTERES } from './caracter.js';
import { experienciaEn, nivelOficio, recuerdoEn } from './cicloVida.js';

const OBJETIVOS_IA_BASE = { madera: 0.42, comida: 0.40, hierro: 0.15 };
const TOPE_OBJETIVO_BASE = null;

const CAPACIDADES_BASE = {
  madera: 250,
  comida: 250,
  oro: 100,
  trigo: 100,
  harina: 100,
  pan: 100,
  hierro: 100,
};

const PENSAMIENTOS_PREGON = {
  lenador: 'Oí el pregón; voy al bosque.',
  agricultor: 'Oí el pregón; voy a los surcos.',
  minero: 'Oí el pregón; bajo a la mina.',
};

const RASGOS_BASE = {
  polivalente: { trabajo: null },
  maderero: { trabajo: 'lenador' },
  hortelano: { trabajo: 'agricultor' },
  minero: { trabajo: 'minero' },
  guardian: { trabajo: 'guardia' },
};

export function objetivosDeRecursos(capacidades, fracciones = OBJETIVOS_IA_BASE, tope = TOPE_OBJETIVO_BASE) {
  return Object.fromEntries(Object.entries(fracciones).map(([recurso, fraccion]) => {
    const objetivo = (capacidades[recurso] || 0) * fraccion;
    return [recurso, tope == null ? objetivo : Math.min(tope, objetivo)];
  }));
}

// Lo que cabe gracias a un almacén de ese nivel. Cada nivel rinde un poco más que el anterior: si no, los
// precios (×1,15 por nivel) terminaban superando lo que cabe. Sin factor en el catálogo (servidor anterior), 1.
export function capacidadDeNivel(info, porNivel, nivel) {
  return Math.round(porNivel * nivel * (info.factorCapacidad ?? 1) ** (nivel - 1));
}

function calcularCapacidades(aldea, catalogo) {
  const capacidades = { ...CAPACIDADES_BASE, ...(catalogo.capacidadesBase || {}) };
  const efectos = efectosActivos(aldea, catalogo.arbol || []);
  for (const recurso of Object.keys(capacidades)) {
    const plana = (efectos.capacidadPlana['*'] || 0) + (efectos.capacidadPlana[recurso] || 0);
    const porcentaje = (efectos.capacidadPct['*'] || 0) + (efectos.capacidadPct[recurso] || 0);
    capacidades[recurso] = (capacidades[recurso] + plana) * (1 + porcentaje);
  }
  for (const edificio of aldea.edificios || []) {
    const info = catalogo.tiposEdificio?.[edificio.tipoId] || {};
    const eficiencia = Math.max(0, Math.min(1, (edificio.integridad ?? 100) / 100));
    for (const [recurso, capacidadPorNivel] of Object.entries(info.efectoCapacidad || {})) {
      capacidades[recurso] = (capacidades[recurso] || 0)
        + capacidadDeNivel(info, capacidadPorNivel, edificio.nivel || 1) * eficiencia;
    }
  }
  return capacidades;
}

export function evaluarOpciones(aldea, aldeano, indice = 0, catalogo = {}) {
  const capacidades = calcularCapacidades(aldea, catalogo);
  const fracciones = catalogo.objetivosIA || OBJETIVOS_IA_BASE;
  const tope = Object.prototype.hasOwnProperty.call(catalogo, 'topeObjetivo')
    ? catalogo.topeObjetivo
    : TOPE_OBJETIVO_BASE;
  const objetivos = objetivosDeRecursos(capacidades, fracciones, tope);
  const recursos = aldea.recursos || {};
  const aldeanos = aldea.aldeanos || [];
  const conteos = { lenador: 0, agricultor: 0, minero: 0, guardia: 0 };
  for (let otroIndice = 0; otroIndice < aldeanos.length; otroIndice += 1) {
    if (otroIndice === indice) continue;
    const trabajo = aldeanos[otroIndice].trabajo;
    if (conteos[trabajo] !== undefined) conteos[trabajo] += 1;
  }

  const rasgos = catalogo.rasgosAldeano || RASGOS_BASE;
  const rasgo = rasgos[aldeano.rasgo] || rasgos.polivalente || {};
  const trabajoPreferido = rasgo.trabajo;
  // Carácter (fase A1): bonos y multiplicadores del catálogo de caracter.js.
  const catalogoCaracter = catalogo.caracteresAldeano || CARACTERES;
  const efectosCaracter = (Array.isArray(aldeano.rasgos) ? aldeano.rasgos : [])
    .map((id) => catalogoCaracter[id]?.efectos)
    .filter(Boolean);
  const multiplicador = (clave) => efectosCaracter.reduce((total, efectos) => total * (efectos[clave] ?? 1), 1);
  const multSaturacion = multiplicador('multSaturacion');
  const multInercia = multiplicador('multInercia');
  const multVariedad = multiplicador('multVariedad');
  const ciclo = aldea.ciclo || { segundos: 0, dia: 1 };
  const edadId = aldea.edad?.id || 'calma';
  const edad = catalogo.edades?.[edadId];
  const estacionId = estacionEn(ciclo.segundos || 0).id;
  const estacionClave = estacionId === 'otoño' ? 'otono' : estacionId;
  const pesosEdad = edad?.pesosIA || {};
  const pesosEstacion = catalogo.estaciones?.[estacionClave]?.pesosIA || {};
  const efectos = efectosActivos(aldea, catalogo.arbol || []);
  const sinPan = (recursos.pan || 0) < 1;
  const identidad = aldeano._id != null ? String(aldeano._id) : `${aldeano.nombre || ''}:${indice}`;
  const claveVariedad = `${identidad}:${ciclo.dia || 1}:${ciclo.segundos || 0}`;
  const semillaVariedad = semillaDe(claveVariedad);
  const clamp = (valor) => Math.max(0, Math.min(1, valor));
  const RECURSO_DE = { lenador: 'madera', agricultor: 'comida', minero: 'hierro' };
  const hayEspacio = (trabajo) => RECURSO_DE[trabajo] != null && (recursos[RECURSO_DE[trabajo]] || 0) < capacidades[RECURSO_DE[trabajo]];
  // Con hierro de sobra, ser buen minero no basta para bajar: gastaban todo el pan y nada se construía.
  // El pregón y el recuerdo sí cuentan mientras quepa: son peticiones, no costumbre.
  const sirveSuOficio = (trabajo, necesidad) => necesidad > 0 || (trabajo !== 'minero' && hayEspacio(trabajo));
  const crearOpcion = (trabajo, estado, pensamiento, necesidad, saturacionK) => {
    const denominador = 1 + conteos[trabajo] * saturacionK;
    const contextoEdad = pesosEdad[trabajo] || 0;
    const contextoEstacion = (pesosEstacion[trabajo] || 0)
      + (trabajo === 'minero' && sinPan ? pesosEstacion.mineroSinPan || 0 : 0);
    // Los bonos de carácter solo cuentan si hace falta ese recurso: si no, empujarían a trabajar sin necesidad.
    const bonoCaracter = necesidad > 0
      ? efectosCaracter.reduce((total, efectos) => total + (efectos.bonoTodos || 0) + (efectos.bonoTrabajo?.[trabajo] || 0), 0)
      : 0;
    const factores = {
      necesidad,
      saturacion: (necesidad / denominador - necesidad) * multSaturacion,
      // La investigación (iaBonoRasgo) suma al peso de la especialidad; se calcula solo en investigacion.js.
      // Cuenta si hace falta el recurso o si aún cabe en el almacén: antes un hortelano cultivaba con el granero lleno.
      // (Solo con necesidad > 0 la aldea se estancaba: producción −26 %, población 6,2 → 4,4 en simular-poblacion.)
      rasgo: trabajoPreferido === trabajo && sirveSuOficio(trabajo, necesidad) ? 0.28 + efectos.iaBonoRasgo : 0,
      inercia: aldeano.trabajo === trabajo && aldeano.trabajo !== 'libre' ? 0.10 * multInercia : 0,
      variedad: (aleatorio(semillaVariedad, trabajo) - 0.5) * 0.1 * multVariedad,
      contexto: contextoEdad + contextoEstacion,
      caracter: bonoCaracter,
      // Años en el oficio: 0,03 por nivel (máximo 0,12, menos que la especialidad). Inclina a seguir en lo
      // que domina sin congelarlo, y solo si el trabajo sirve (misma condición que la especialidad).
      experiencia: sirveSuOficio(trabajo, necesidad) ? 0.03 * nivelOficio(experienciaEn(aldeano, trabajo)) : 0,
      // Lo que aprendió en años anteriores (memoriaTrasAnio en cicloVida.js); puede ser negativo.
      memoria: Number(aldeano.memoria?.[trabajo]) || 0,
      // Lo que la aldea recuerda de un desastre (recuerdoEn en cicloVida.js); solo si falta el recurso o aún cabe.
      recuerdo: necesidad > 0 || hayEspacio(trabajo) ? recuerdoEn(aldea.recuerdos, trabajo) : 0,
      // El oficio que pide el jugador (aldea.pregon). Pesa menos que la especialidad y el carácter decide cuánto
      // caso hace cada uno (multPregon): es una petición, no una orden. Sin pan los mineros no producen: no se piden.
      pregon: aldea.pregon === trabajo && !(trabajo === 'minero' && sinPan) && (necesidad > 0 || hayEspacio(trabajo)) ? 0.25 * multiplicador('multPregon') : 0,
    };
    const puntaje = Object.values(factores).reduce((total, factor) => total + factor, 0);
    return { trabajo, estado, pensamiento, puntaje, factores };
  };
  const necesidad = (objetivo, actual) => objetivo > 0
    ? clamp((objetivo - actual) / objetivo)
    : 0;

  const opciones = [
    crearOpcion(
      'lenador',
      'talando',
      'La madera empieza a escasear; voy al bosque.',
      necesidad(objetivos.madera, recursos.madera || 0),
      0.8
    ),
    crearOpcion(
      'agricultor',
      'cultivando',
      'Quiero que las reservas de comida estén seguras.',
      necesidad(objetivos.comida, recursos.comida || 0),
      0.8
    ),
  ];

  const tieneMina = (aldea.edificios || []).some((edificio) => edificio.tipoId === 'mina');
  const hierro = recursos.hierro || 0;
  const inviernoSinPan = estacionId === 'invierno' && sinPan;
  if (tieneMina && (recursos.pan || 0) >= 1 && hierro < capacidades.hierro) {
    opciones.push(crearOpcion(
      'minero',
      'minando',
      'Hay pan y espacio en el almacén; bajo a la mina.',
      necesidad(objetivos.hierro, hierro),
      0.9
    ));
  } else if (tieneMina && inviernoSinPan && hierro < capacidades.hierro) {
    opciones.push(crearOpcion(
      'minero',
      'minando',
      'Hay espacio en el almacén; espero pan para bajar a la mina.',
      necesidad(objetivos.hierro, hierro),
      0.9
    ));
  }

  const hayEvento = Boolean(aldea.eventoNocturno?.tipo);
  if ((hayEvento || esInvierno(ciclo.segundos || 0)) && efectos.reduccionDanoEventos > 0) {
    opciones.push(crearOpcion(
      'guardia',
      'vigilando',
      hayEvento
        ? 'Oigo ruidos en el lindero; me quedo de guardia.'
        : 'La noche cae; vigilo las casas y los cultivos.',
      hayEvento ? 1.2 : 0.62,
      1.3
    ));
  }

  const orden = (indice + (ciclo.dia || 1)) % 2 === 0
    ? ['agricultor', 'lenador', 'minero', 'guardia']
    : ['lenador', 'agricultor', 'minero', 'guardia'];
  opciones.sort((primera, segunda) => {
    const diferencia = segunda.puntaje - primera.puntaje;
    return Math.abs(diferencia) > 0.0001
      ? diferencia
      : orden.indexOf(primera.trabajo) - orden.indexOf(segunda.trabajo);
  });
  return opciones;
}

// Un factor es decisivo si, sin él, habría ganado otro oficio o ninguno habría llegado a 0,2.
// `opciones` va de mejor a peor; `orden` desempata (sin él, gana la que ya iba primero).
export function esFactorDecisivo(opciones, factor, orden = opciones.map((opcion) => opcion.trabajo)) {
  const mejor = opciones[0];
  if (!mejor?.factores?.[factor]) return false;
  const puntajeSin = (opcion) => opcion.puntaje - opcion.factores[factor];
  const mejorSin = [...opciones].sort((primera, segunda) => {
    const diferencia = puntajeSin(segunda) - puntajeSin(primera);
    return Math.abs(diferencia) > 0.0001
      ? diferencia
      : orden.indexOf(primera.trabajo) - orden.indexOf(segunda.trabajo);
  })[0];
  return mejorSin.trabajo !== mejor.trabajo || (puntajeSin(mejorSin) < 0.2 && mejor.puntaje >= 0.2);
}

export function decidir(aldea, aldeano, indice = 0, catalogo = {}) {
  const opciones = evaluarOpciones(aldea, aldeano, indice, catalogo);
  const mejor = opciones[0];
  const libre = !mejor || mejor.puntaje < 0.2;
  const ciclo = aldea.ciclo || { segundos: 0, dia: 1 };
  const estacionId = estacionEn(ciclo.segundos || 0).id;
  const orden = (indice + (ciclo.dia || 1)) % 2 === 0
    ? ['agricultor', 'lenador', 'minero', 'guardia']
    : ['lenador', 'agricultor', 'minero', 'guardia'];
  let pensamiento = mejor?.pensamiento;
  if (esFactorDecisivo(opciones, 'pregon', orden)) {
    pensamiento = PENSAMIENTOS_PREGON[mejor.trabajo];
  } else if (esFactorDecisivo(opciones, 'contexto', orden)) {
    if (mejor.trabajo === 'agricultor' && (aldea.edad?.id === 'hielo' || aldea.edad?.id === 'abundancia')) {
      pensamiento = `Es la ${catalogo.edades?.[aldea.edad.id]?.nombre || 'nueva edad'}; aseguro la cosecha.`;
    } else if (mejor.trabajo === 'lenador' && aldea.edad?.id === 'ceniza') {
      pensamiento = 'Es la Edad de la Ceniza; voy al bosque.';
    } else if (mejor.trabajo === 'minero' && aldea.edad?.id === 'ceniza') {
      pensamiento = 'Es la Edad de la Ceniza; bajo a la mina.';
    } else if (mejor.trabajo === 'guardia' && aldea.edad?.id === 'sombras') {
      pensamiento = 'Es la Edad de las Sombras; refuerzo la guardia.';
    } else if (mejor.trabajo === 'agricultor' && estacionId === 'otoño') {
      pensamiento = 'Es otoño; aseguro la cosecha.';
    } else if (mejor.trabajo === 'guardia' && estacionId === 'invierno') {
      pensamiento = 'Llega el invierno; me quedo de guardia.';
    }
  }
  return {
    eleccion: libre
      ? {
        trabajo: 'libre',
        estado: 'descansando',
        pensamiento: 'Las reservas están estables; aprovecho para descansar.',
      }
      : { ...mejor, pensamiento },
    opciones,
    libre,
  };
}