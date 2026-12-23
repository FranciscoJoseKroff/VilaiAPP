import { ESTADOS_ALDEANO, TRABAJOS_ALDEANO } from './aldeanoEnums.js';
import { asegurarAldeaVida } from '../game/cicloVida.js';
import { aleatorio, semillaDe } from '../game/tiempo.js';
import { MAPA, posicionEnLote } from './trazado.js';

// Tamaño del mapa de la escena (coordenadas con y hacia arriba). PaisajeAldea lo reexporta.
export { MAPA };

// Dónde se apoya un edificio (el centro de su base, con y hacia arriba). La usan el dibujo
// (PixelVillage) y la simulación visual. Sale del trazado procedural de la aldea (trazado.js), no de
// los x/y guardados: esos se calculaban mal y desde el 7.º edificio quedaban fuera del mapa.
// `indice` es su orden entre los edificios con tipoId; `semilla`, la de la aldea (semillaDe(_id)).
export function posicionEdificio(edificio, indice, semilla = 0) {
  const { x, y } = posicionEnLote(edificio.tipoId, indice, semilla);
  return { x, y: MAPA.alto - y };
}

// `trabajo` (lo que decide la IA o el jugador y guarda el servidor) es la fuente de verdad.
// `profesion` es solo la animación de la escena y siempre se deriva de él.
const PROFESION_DE_TRABAJO = { lenador: 'lenador', agricultor: 'granjero', minero: 'minero' };
export function profesionDeTrabajo(trabajo) {
  return PROFESION_DE_TRABAJO[trabajo] || 'sin_oficio';
}

// Campos que solo existen en la simulación visual y no se guardan.
const CAMPOS_DE_VIDA = [
  'posicion', 'destino', 'estadoVida', 'accion', 'necesidades', 'carga', 'historial',
  'emote', 'emoteTiempo', 'progresoDecision', 'progresoTrabajo', 'velocidad',
];

export function normalizarNecesidades(necesidades = {}) {
  const limitar = (valor, defecto) => Math.max(0, Math.min(100, Number(valor ?? defecto)));
  return {
    hambre: limitar(necesidades.hambre, 35),
    energia: limitar(necesidades.energia, 80),
    animo: limitar(necesidades.animo, 70),
  };
}

// Dónde aparece cada quien al abrir la escena: repartidos por el centro del mapa y siempre en el mismo punto.
function posicionInicial(id) {
  const semilla = semillaDe(id);
  return { x: 140 + Math.round(aleatorio(semilla, 'inicio-x') * 480), y: 60 + Math.round(aleatorio(semilla, 'inicio-y') * 240) };
}

export function crearAldeanoVida(aldeano, indice = 0, contextoAldea = {}) {
  const persona = asegurarAldeaVida({ ...contextoAldea, aldeanos: [aldeano] }).aldeanos[0];
  const necesidad = `aldeano-${String(persona._id || persona.id || persona.nombre || indice)}`;
  // Aldeas antiguas pueden traer solo `profesion`: en ese caso se traduce a `trabajo` una vez.
  const trabajo = TRABAJOS_ALDEANO.includes(persona.trabajo)
    ? persona.trabajo
    : ({ lenador: 'lenador', granjero: 'agricultor', agricultor: 'agricultor', minero: 'minero', guardia: 'guardia' }[persona.profesion] || 'libre');
  const profesion = profesionDeTrabajo(trabajo);
  // El carácter ya viene completo de asegurarAldeaVida (antes aquí se copiaba la especialidad por error).
  const rasgos = persona.rasgos;
  const id = String(persona._id || persona.id || necesidad);

  return {
    ...persona,
    id,
    nombre: persona.nombre || `Aldeano ${indice + 1}`,
    edad: persona.edadAnios,
    edadAnios: persona.edadAnios,
    esperanza: persona.esperanza,
    posicion: persona.posicion || posicionInicial(id),
    destino: null,
    estadoVida: persona.estadoVida || 'vagar',
    estado: ESTADOS_ALDEANO.includes(persona.estado) ? persona.estado : 'buscando_arbol',
    necesidades: normalizarNecesidades(persona.necesidades),
    rasgos,
    profesion,
    trabajo,
    carga: Number(persona.carga || 0),
    emote: null,
    historial: Array.isArray(persona.historial) ? persona.historial.slice(0, 5) : [],
  };
}

export function sincronizarAldeanoConVida(aldeano, vivo, indice = 0, contextoAldea = {}) {
  if (!vivo) return crearAldeanoVida(aldeano, indice, contextoAldea);
  // Lo guardado (oficio, modo, edad, carácter…) manda; de la simulación visual solo se conserva
  // lo que no se guarda (posición, necesidades, animación). Antes `...vivo` pisaba el oficio
  // recién asignado con el viejo, y el guardado automático lo devolvía al servidor.
  const deVida = Object.fromEntries(CAMPOS_DE_VIDA.filter((campo) => vivo[campo] !== undefined).map((campo) => [campo, vivo[campo]]));
  return {
    ...aldeano,
    ...deVida,
    id: vivo.id,
    estado: ESTADOS_ALDEANO.includes(aldeano.estado) ? aldeano.estado : 'buscando_arbol',
    trabajo: TRABAJOS_ALDEANO.includes(aldeano.trabajo) ? aldeano.trabajo : 'libre',
  };
}
