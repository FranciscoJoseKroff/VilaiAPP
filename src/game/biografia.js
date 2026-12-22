// Biografía de un aldeano: frases deterministas (sin azar ni LLM) a partir de sus datos, del linaje
// y de la crónica. La crónica solo complementa: se recorta a 50 entradas y nombra por nombre, que se repite.
import { etapaVida, experienciaEn, nivelOficio, NIVELES_OFICIO, NOMBRES_ETAPA } from './cicloVida.js';
import { familiaDe } from './linaje.js';
import { CARACTERES } from './caracter.js';
import { retratoDe } from './relatos.js';

const OFICIOS = { lenador: 'leñador', agricultor: 'agricultor', minero: 'minero', guardia: 'guardia' };

const conCruz = (persona) => (persona.vivo ? persona.nombre : `${persona.nombre} ✝`);
const enumerar = (nombres) => (nombres.length <= 1 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`);
const escaparRegex = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function biografiaDe(aldea, aldeano, catalogo = {}) {
  if (!aldeano) return [];
  const frases = [];
  const nombre = aldeano.nombre || 'Este aldeano';
  const anioActual = Number(aldea?.ciclo?.dia || 1);
  const edad = Number(aldeano.edadAnios ?? aldeano.edad ?? 0);
  const linajeId = String(aldeano.linajeId ?? '');
  const cronica = Array.isArray(aldea?.cronica) ? aldea.cronica : [];
  const { padres, hijos } = familiaDe(aldea, aldeano);

  // Origen: el linajeId guarda el año de nacimiento o de llegada; si no, se busca "Llegó <nombre>" en la crónica.
  const nacimiento = linajeId.match(/^nacimiento-(\d+)$/);
  const forastero = linajeId.match(/^forastero-(\d+)-/);
  const conLaAppAbierta = linajeId.match(/^llegada-(\d+)-/);
  let desde = anioActual - edad;
  if (nacimiento) {
    desde = Number(nacimiento[1]);
    frases.push(padres.length
      ? `Nació en la aldea el año ${desde}. Sus padres son ${enumerar(padres.map(conCruz))}.`
      : `Nació en la aldea el año ${desde}.`);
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

  const etapa = etapaVida(aldeano);
  frases.push(`Hoy tiene ${edad} ${edad === 1 ? 'año' : 'años'} y es ${NOMBRES_ETAPA[etapa].toLowerCase()}.`);

  // Etapas vividas: solo entradas con su nombre exacto y desde que llegó, para no mezclar homónimos.
  const patronEtapa = new RegExp(`^${escaparRegex(nombre)} pasó de (\\S+) a (\\S+)\\.$`);
  for (const entrada of cronica) {
    const coincide = entrada.tipo === 'etapa_vida' && Number(entrada.anio) >= desde && entrada.texto.match(patronEtapa);
    if (coincide) frases.push(`El año ${entrada.anio} pasó de ${coincide[1]} a ${coincide[2]}.`);
  }

  const rasgo = catalogo.rasgosAldeano?.[aldeano.rasgo];
  if (rasgo) {
    const bono = Math.round((rasgo.bono || 0) * 100);
    const efecto = rasgo.trabajo ? `rinde un ${bono} % más como ${OFICIOS[rasgo.trabajo]}` : `rinde un ${bono} % más en cualquier oficio`;
    frases.push(`Su especialidad es ${rasgo.nombre.toLowerCase()}: ${efecto}.`);
  }

  // Carácter (`rasgos`) y de qué padre viene cada rasgo, si alguno lo tiene.
  const catalogoCaracter = catalogo.caracteresAldeano || CARACTERES;
  const caracter = (Array.isArray(aldeano.rasgos) ? aldeano.rasgos : []).filter((id) => catalogoCaracter[id]);
  if (caracter.length) {
    frases.push(`Es ${enumerar(caracter.map((id) => catalogoCaracter[id].nombre.toLowerCase()))}.`);
    const herencias = caracter
      .map((id) => [id, padres.filter((padre) => padre.rasgos?.includes(id)).map((padre) => padre.nombre)])
      .filter(([, deQuien]) => deQuien.length)
      .map(([id, deQuien]) => `lo ${catalogoCaracter[id].nombre.toLowerCase()} de ${enumerar(deQuien)}`);
    if (herencias.length) frases.push(`Heredó ${enumerar(herencias)}.`);
  }

  const oficio = OFICIOS[aldeano.trabajo];
  if (etapa === 'nino') {
    frases.push('Aún es niño y no trabaja.');
  } else if (!oficio) {
    frases.push('Por ahora no tiene oficio.');
  } else if (aldeano.modoTrabajo === 'manual') {
    frases.push(`Trabaja como ${oficio} porque tú se lo asignaste.`);
  } else {
    const pensamiento = aldeano.pensamientoActual ? ` Piensa: «${aldeano.pensamientoActual}»` : '';
    frases.push(`Trabaja como ${oficio} por decisión propia.${pensamiento}`);
  }

  // Experiencia: el oficio que más domina (desde oficial), y si alcanzó el último nivel, se dice.
  const mejor = Object.keys(OFICIOS)
    .map((id) => ({ id, anios: experienciaEn(aldeano, id) }))
    .sort((a, b) => b.anios - a.anios)[0];
  const nivelMejor = nivelOficio(mejor.anios);
  if (nivelMejor > 0) {
    const tiempo = `${mejor.anios} ${mejor.anios === 1 ? 'año' : 'años'}`;
    frases.push(nivelMejor === NIVELES_OFICIO.length - 1
      ? `Tras ${tiempo} como ${OFICIOS[mejor.id]}, es de los maestros del oficio en la aldea.`
      : `Lleva ${tiempo} como ${OFICIOS[mejor.id]} y ya es ${NIVELES_OFICIO[nivelMejor].nombre.toLowerCase()}.`);
  }

  frases.push(hijos.length
    ? `${hijos.length === 1 ? 'Tiene 1 hijo' : `Tiene ${hijos.length} hijos`}: ${enumerar(hijos.map(conCruz))}.`
    : 'Aún no tiene hijos.');

  if (Number(aldeano.dueloAniosRestantes || 0) > 0) frases.push('Está de luto por un familiar.');
  // Cierre con gramática: una frase que cambia de aldeano en aldeano («Cuentan en Valdomar que…»).
  frases.push(retratoDe(aldea, aldeano, etapa === 'nino'));
  return frases;
}
