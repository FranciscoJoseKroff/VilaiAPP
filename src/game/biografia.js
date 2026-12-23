// Biografía de un aldeano: frases deterministas (sin azar ni LLM) a partir de sus datos, del linaje
// y de la crónica. Solo cuenta lo que la ficha no muestra ya en otro bloque.
// La crónica solo complementa: se recorta a 50 entradas y nombra por nombre, que se repite.
import { etapaVida } from './cicloVida.js';
import { familiaDe } from './linaje.js';
import { CARACTERES } from './caracter.js';
import { retratoDe } from './relatos.js';

// «y» pasa a «e» antes del sonido i («Ana e Inés»), salvo en diptongo («madera y hierro»).
const enumerar = (nombres) => (nombres.length <= 1 ? nombres.join('')
  : `${nombres.slice(0, -1).join(', ')} ${/^h?[ií](?![aeoáéó])/i.test(nombres.at(-1)) ? 'e' : 'y'} ${nombres.at(-1)}`);
const escaparRegex = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function biografiaDe(aldea, aldeano, catalogo = {}) {
  if (!aldeano) return [];
  const frases = [];
  const nombre = aldeano.nombre || 'Este aldeano';
  const anioActual = Number(aldea?.ciclo?.dia || 1);
  const edad = Number(aldeano.edadAnios ?? aldeano.edad ?? 0);
  const linajeId = String(aldeano.linajeId ?? '');
  const cronica = Array.isArray(aldea?.cronica) ? aldea.cronica : [];
  const { padres } = familiaDe(aldea, aldeano);

  // Origen: el linajeId guarda el año de nacimiento o de llegada; si no, se busca "Llegó <nombre>" en la crónica.
  const nacimiento = linajeId.match(/^nacimiento-(\d+)$/);
  const forastero = linajeId.match(/^forastero-(\d+)-/);
  const conLaAppAbierta = linajeId.match(/^llegada-(\d+)-/);
  let desde = anioActual - edad;
  if (nacimiento) {
    desde = Number(nacimiento[1]);
    frases.push(`Nació en la aldea el año ${desde}.`);
  } else if (forastero) {
    desde = Number(forastero[1]);
    frases.push(`Llegó a la aldea como forastero el año ${desde}.`);
  } else if (conLaAppAbierta) {
    desde = Number(conLaAppAbierta[1]);
    frases.push(`Llegó a la aldea el año ${desde}.`);
  } else {
    const llegada = cronica.filter((e) => e.tipo === 'aldeano' && e.texto === `Llegó ${nombre}` && Number(e.anio) >= desde).at(-1);
    if (llegada) desde = Number(llegada.anio);
    frases.push(llegada ? `Llegó a la aldea el año ${llegada.anio}.` : 'Vive en la aldea desde sus primeros días.');
  }

  // Etapas vividas: solo entradas con su nombre exacto y desde que llegó, para no mezclar homónimos.
  const patronEtapa = new RegExp(`^${escaparRegex(nombre)} pasó de (\\S+) a (\\S+)\\.$`);
  for (const entrada of cronica) {
    const coincide = entrada.tipo === 'etapa_vida' && Number(entrada.anio) >= desde && entrada.texto.match(patronEtapa);
    if (coincide) frases.push(`El año ${entrada.anio} pasó de ${coincide[1]} a ${coincide[2]}.`);
  }

  // De qué padre viene cada rasgo de su carácter, si alguno lo tiene.
  const catalogoCaracter = catalogo.caracteresAldeano || CARACTERES;
  const caracter = (Array.isArray(aldeano.rasgos) ? aldeano.rasgos : []).filter((id) => catalogoCaracter[id]);
  if (caracter.length) {
    const herencias = caracter
      .map((id) => [id, padres.filter((padre) => padre.rasgos?.includes(id)).map((padre) => padre.nombre)])
      .filter(([, deQuien]) => deQuien.length)
      .map(([id, deQuien]) => `lo ${catalogoCaracter[id].nombre.toLowerCase()} de ${enumerar(deQuien)}`);
    if (herencias.length) frases.push(`Heredó ${enumerar(herencias)}.`);
  }

  if (Number(aldeano.dueloAniosRestantes || 0) > 0) frases.push('Está de luto por un familiar.');
  // Cierre con gramática: una frase que cambia de aldeano en aldeano («Cuentan en Valdomar que…»).
  frases.push(retratoDe(aldea, aldeano, etapaVida(aldeano) === 'nino'));
  return frases;
}
