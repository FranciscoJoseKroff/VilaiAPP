// Carácter de los aldeanos (fase A1): 6 rasgos de personalidad, 2 por aldeano.
// Distinto de `rasgo` (la especialidad: maderero, hortelano…). Se guarda en `aldeano.rasgos`.
// Paridad: este archivo existe igual en src/game/caracter.js (solo cambia la sintaxis de módulos).

// Efectos sobre la IA de oficios (cerebro.js), con tipos cerrados:
// - bonoTodos: suma a todos los oficios; bonoTrabajo: suma a un oficio. Solo se aplican si la necesidad > 0.
// - multSaturacion, multInercia, multVariedad, multPregon: multiplican esos factores (1 si no se indica).
const CARACTERES = Object.freeze({
  trabajador: Object.freeze({ nombre: 'Trabajador', descripcion: 'Rara vez se queda sin oficio.', efectos: Object.freeze({ bonoTodos: 0.06, multPregon: 1.5 }) }),
  perezoso: Object.freeze({ nombre: 'Perezoso', descripcion: 'Se queda sin oficio más a menudo.', efectos: Object.freeze({ bonoTodos: -0.06, multPregon: 0 }) }),
  valiente: Object.freeze({ nombre: 'Valiente', descripcion: 'Prefiere hacer guardia cuando hay peligro.', efectos: Object.freeze({ bonoTrabajo: Object.freeze({ guardia: 0.25 }) }) }),
  sociable: Object.freeze({ nombre: 'Sociable', descripcion: 'No le molesta trabajar donde ya hay gente.', efectos: Object.freeze({ multSaturacion: 0.5, multPregon: 1.5 }) }),
  gloton: Object.freeze({ nombre: 'Glotón', descripcion: 'Se preocupa de que haya comida.', efectos: Object.freeze({ bonoTrabajo: Object.freeze({ agricultor: 0.12 }) }) }),
  inquieto: Object.freeze({ nombre: 'Inquieto', descripcion: 'Cambia de oficio con facilidad.', efectos: Object.freeze({ multInercia: 0.5, multVariedad: 2, multPregon: 0.5 }) }),
});

const IDS_CARACTER = Object.freeze(Object.keys(CARACTERES));
const CARACTERES_POR_ALDEANO = 2;
// Pares que no pueden ir juntos.
const INCOMPATIBLES = Object.freeze([Object.freeze(['trabajador', 'perezoso'])]);

function sonCompatibles(primero, segundo) {
  return primero !== segundo && !INCOMPATIBLES.some(([a, b]) => (a === primero && b === segundo) || (a === segundo && b === primero));
}

// true si `rasgos` ya es un carácter válido: 2 ids del catálogo, distintos y compatibles.
function caracterValido(rasgos) {
  return Array.isArray(rasgos)
    && rasgos.length === CARACTERES_POR_ALDEANO
    && rasgos.every((id) => IDS_CARACTER.includes(id))
    && sonCompatibles(rasgos[0], rasgos[1]);
}

// Completa el carácter a 2 rasgos: conserva los válidos que ya tenga (p. ej. un `trabajador` antiguo)
// y elige el resto con `azar(n)`, un número en [0, 1) determinista que entrega quien llama.
function completarCaracter(rasgos, azar) {
  const elegidos = [];
  for (const id of Array.isArray(rasgos) ? rasgos : []) {
    if (elegidos.length < CARACTERES_POR_ALDEANO && IDS_CARACTER.includes(id) && elegidos.every((otro) => sonCompatibles(otro, id))) elegidos.push(id);
  }
  for (let n = 0; elegidos.length < CARACTERES_POR_ALDEANO; n += 1) {
    const candidatos = IDS_CARACTER.filter((id) => elegidos.every((otro) => sonCompatibles(otro, id)));
    elegidos.push(candidatos[Math.floor(azar(n) * candidatos.length)]);
  }
  return elegidos;
}

// Herencia al nacer: cada uno de los 2 rasgos se hereda de los padres con probabilidad 0,6;
// si no, es un rasgo "propio" que ninguno de los padres tiene (si queda alguno compatible).
// `azar(clave)` entrega un número en [0, 1) determinista para cada clave.
const PROBABILIDAD_HERENCIA_CARACTER = 0.6;

function heredarCaracter(rasgosPadres, azar) {
  const herencia = [...new Set(rasgosPadres.flat().filter((id) => IDS_CARACTER.includes(id)))];
  const elegidos = [];
  for (let n = 0; n < CARACTERES_POR_ALDEANO; n += 1) {
    const compatibles = IDS_CARACTER.filter((id) => elegidos.every((otro) => sonCompatibles(otro, id)));
    const heredables = compatibles.filter((id) => herencia.includes(id));
    const propios = compatibles.filter((id) => !herencia.includes(id));
    const hereda = heredables.length && (azar(`hereda:${n}`) < PROBABILIDAD_HERENCIA_CARACTER || !propios.length);
    const opciones = hereda ? heredables : (propios.length ? propios : compatibles);
    elegidos.push(opciones[Math.floor(azar(`elige:${n}`) * opciones.length)]);
  }
  return elegidos;
}

module.exports = {
  CARACTERES, IDS_CARACTER, CARACTERES_POR_ALDEANO, INCOMPATIBLES, PROBABILIDAD_HERENCIA_CARACTER,
  sonCompatibles, caracterValido, completarCaracter, heredarCaracter,
};
