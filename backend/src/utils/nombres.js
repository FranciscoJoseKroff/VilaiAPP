// Nombres generados por sílabas (skill procedural-gen). Deterministas: el mismo azar da el mismo nombre.
// Copia de src/game/nombres.js (la app) (el servidor nombra a quienes nacen o llegan mientras la
// app está cerrada); solo cambia la sintaxis de módulos. La paridad se prueba en cicloVida.test.js.
//
// Antes los nombres salían de un banco de 40 («Ana», «Pedro»…) y, agotado, se numeraban («Lucas 2»).
// Con sílabas hay miles de combinaciones y suenan a aldea medieval: «Belmira», «Tarsén», «Odalio».

const INICIOS = Object.freeze([
  'Al', 'Ar', 'Ba', 'Bel', 'Ber', 'Cas', 'Cel', 'Da', 'Dar', 'Ed', 'El', 'Fa', 'Fer', 'Ga', 'Gal',
  'Hel', 'Il', 'Jor', 'Le', 'Lor', 'Lu', 'Ma', 'Mar', 'Mi', 'Ne', 'Nor', 'O', 'Ol', 'Per', 'Ra', 'Ros',
  'Sal', 'Ser', 'Si', 'Te', 'Ti', 'Tor', 'Ul', 'Val', 'Vi',
]);
const MEDIOS = Object.freeze(['ba', 'ce', 'da', 'do', 'go', 'la', 'li', 'lo', 'ma', 'mi', 'na', 'ne', 'ra', 'ri', 'si', 'te', 'vi']);
const FINALES = Object.freeze([
  'bel', 'da', 'dín', 'dor', 'lena', 'lia', 'lio', 'mar', 'mira', 'mo', 'món', 'na', 'no', 'ra', 'rel', 'ria',
  'rio', 'ris', 'ro', 'rón', 'sa', 'sén', 'so', 'tán', 'ven', 'lián', 'nia', 'nio',
]);
const PREFIJOS_ALDEA = Object.freeze(['Val', 'Villa', 'Mon', 'Bel', 'Ros', 'Cas', 'Tor', 'Al', 'Fuen', 'Pra']);

// Palabras que no deben aparecer dentro de un nombre (se comparan sin tildes y en minúsculas).
const PROHIBIDAS = Object.freeze([
  'puta', 'puto', 'culo', 'caca', 'pene', 'mierd', 'cago', 'cona', 'teta', 'pico', 'raja', 'tula',
  'pija', 'verga', 'nazi', 'mongo', 'zorra', 'perra', 'marac', 'choro', 'poto', 'weon', 'gil',
]);

const sinTildes = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Generador pequeño (mulberry32) a partir del azar en [0, 1): da una secuencia de números en [0, 1).
function secuencia(azar) {
  let estado = Math.floor((Number(azar) || 0) * 4294967296) >>> 0;
  return () => {
    estado = (estado + 0x6D2B79F5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const elegir = (lista, siguiente) => lista[Math.floor(siguiente() * lista.length)];

// Se descarta lo que no se puede pronunciar bien o contiene una palabra prohibida.
function nombreAceptable(nombre, largoMaximo = 9) {
  const plano = sinTildes(nombre);
  if (plano.length < 3 || plano.length > largoMaximo) return false;
  // Tres consonantes seguidas, una letra triple, una sílaba repetida («Dardodor») o dos vocales al inicio.
  if (/[^aeiou]{3}/.test(plano) || /(.)\1\1/.test(plano) || /(..)\1/.test(plano) || /^[aeiou]{2}/.test(plano)) return false;
  return !PROHIBIDAS.some((palabra) => plano.includes(palabra));
}

function candidato(siguiente) {
  const medio = siguiente() < 0.4 ? elegir(MEDIOS, siguiente) : '';
  return `${elegir(INICIOS, siguiente)}${medio}${elegir(FINALES, siguiente)}`;
}

// Nombre para un aldeano nuevo que no use nadie de `ocupados` (vivos y difuntos recientes).
function nombreLibre(azar, ocupados) {
  const usados = new Set(ocupados);
  const siguiente = secuencia(azar);
  let primero = null;
  for (let intento = 0; intento < 60; intento += 1) {
    const nombre = candidato(siguiente);
    if (!nombreAceptable(nombre)) continue;
    primero ??= nombre;
    if (!usados.has(nombre)) return nombre;
  }
  // Prácticamente imposible (miles de combinaciones), pero el bucle está acotado: se numera.
  const base = primero ?? 'Aldeano';
  let sufijo = 2;
  while (usados.has(`${base} ${sufijo}`)) sufijo += 1;
  return `${base} ${sufijo}`;
}

// Nombre de la aldea, a partir de su semilla. No se guarda: se calcula al mostrarlo («Valdomar»).
function nombreDeAldea(semilla) {
  const siguiente = secuencia(((Number(semilla) >>> 0) / 4294967296 + 0.5) % 1);
  for (let intento = 0; intento < 60; intento += 1) {
    const medio = siguiente() < 0.5 ? elegir(MEDIOS, siguiente) : '';
    const nombre = `${elegir(PREFIJOS_ALDEA, siguiente)}${medio}${elegir(FINALES, siguiente)}`;
    if (nombreAceptable(nombre, 11)) return nombre;
  }
  return 'Vilai';
}

// Lugares de la aldea (el estanque y el bosque que la rodea), para la crónica.
function lugaresDeAldea(semilla) {
  const base = (Number(semilla) >>> 0) / 4294967296;
  return {
    estanque: `la laguna ${nombreLibre((base + 0.13) % 1, [])}`,
    bosque: `el bosque de ${nombreLibre((base + 0.71) % 1, [])}`,
  };
}

module.exports = { nombreAceptable, nombreLibre, nombreDeAldea, lugaresDeAldea };
