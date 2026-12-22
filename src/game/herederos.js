// Quiénes conocía el jugador antes de una ausencia, quién sigue de su familia y a quién sigue el jugador.
// Es lógica pura, sin interfaz: un filtro por año y una búsqueda hacia abajo en el árbol familiar.
import { cantidad } from './format.js';
import { NOMBRES_ETAPA, NOMBRES_OFICIO, PAREJA, etapaVida } from './cicloVida.js';
import { familiaDe, personasDelLinaje } from './linaje.js';
import { personaDelAnio } from './personaDelAnio.js';

// El año de llegada viene escrito en el linajeId («nacimiento-12», «forastero-12-0», «llegada-12-4»).
// Los demás ids son de fundadores y de partidas anteriores a «llegada»: el jugador ya los conocía.
function anioDeLlegada(linajeId) {
  return Number(/^(?:nacimiento|forastero|llegada)-(\d+)/.exec(linajeId)?.[1] || 0);
}

function hijosPorPadre(personas) {
  const hijosDe = new Map();
  for (const persona of personas) {
    for (const padre of persona.padres) hijosDe.set(padre, [...(hijosDe.get(padre) || []), persona]);
  }
  return hijosDe;
}

// Descendientes vivos, del más cercano al más lejano (`generacion`: 1 hijos, 2 nietos…).
// Baja también a través de los difuntos.
function descendientesVivos(ids, hijosDe) {
  const vistos = new Set(ids);
  const cola = ids.map((id) => ({ id, generacion: 0 }));
  const vivos = [];
  for (const { id, generacion } of cola) {
    for (const hijo of hijosDe.get(id) || []) {
      if (vistos.has(hijo.linajeId)) continue;
      vistos.add(hijo.linajeId);
      cola.push({ id: hijo.linajeId, generacion: generacion + 1 });
      if (hijo.vivo) vivos.push({ ...hijo, generacion: generacion + 1 });
    }
  }
  return vivos;
}

// `anios`: los que pasaron durante la ausencia (resumenTiempo.anios).
export function conocidosTrasAusencia(aldea, anios = 0) {
  const salida = Number(aldea?.ciclo?.dia || 1) - Number(anios || 0);
  const personas = personasDelLinaje(aldea);
  const hijosDe = hijosPorPadre(personas);
  const conocidos = personas.filter((persona) => anioDeLlegada(persona.linajeId) <= salida
    && (persona.vivo || persona.fallecioAnio > salida));
  const fallecidos = conocidos
    .filter((persona) => !persona.vivo)
    .map(({ linajeId, nombre, edadAnios }) => ({ linajeId, nombre, edadAnios, herederos: descendientesVivos([linajeId], hijosDe) }))
    .sort((a, b) => b.herederos.length - a.herederos.length || b.edadAnios - a.edadAnios);
  const siguen = conocidos.length - fallecidos.length;
  const nadieConocido = siguen === 0 && fallecidos.every((persona) => !persona.herederos.length);
  return {
    total: conocidos.length,
    siguen,
    fallecidos,
    // Solo cuando no queda nadie conocido ni de su familia: alguien nuevo a quien presentar.
    nuevo: nadieConocido ? personas.find((persona) => persona.vivo && etapaVida(persona) !== 'nino') || null : null,
  };
}

export function fraseConocidos({ total, siguen, fallecidos }) {
  if (!total) return '';
  if (siguen === total) return total === 1 ? 'Sigue aquí: 1 persona.' : `Siguen todos: ${total} personas.`;
  if (siguen) return `${siguen === 1 ? 'Sigue' : 'Siguen'} ${siguen} de ${total}.`;
  return fallecidos.some((persona) => persona.herederos.length)
    ? 'Pasó una vida entera. Hoy la cuidan sus familias.'
    : 'Pasó una vida entera. Gente nueva cuida lo que construiste.';
}

export function frasePersona({ nombre, edadAnios, herederos }) {
  const vida = `${nombre} vivió ${cantidad(edadAnios, 'año', 'años')}.`;
  if (!herederos.length) return `${vida} Su nombre está en el linaje.`;
  const resto = herederos.length - 1;
  return `${vida} Su familia sigue con ${herederos[0].nombre}${resto ? ` y ${resto} más` : ''}.`;
}

// A quién sigue hoy el jugador, a partir de `aldea.favorito`. `seguida` es la persona que marcó y `actual`, a quien
// toca mirar: ella misma si vive, su relevo si murió o null si no queda nadie de su familia.
// Devuelve null si no sigue a nadie o el id no se conoce.
export function relevoDe(aldea, linajeId) {
  if (!linajeId) return null;
  const personas = personasDelLinaje(aldea);
  const seguida = personas.find((persona) => persona.linajeId === linajeId) || null;
  if (seguida?.vivo) return { seguida, actual: seguida };
  const hijosDe = hijosPorPadre(personas);
  const descendientes = descendientesVivos([linajeId], hijosDe);
  // Sin descendientes se busca desde sus padres: hermanos y después sobrinos.
  const familia = descendientes.length ? descendientes : descendientesVivos(seguida?.padres || [], hijosDe);
  // Se guardan 200 difuntos: la persona puede haberse olvidado, pero sus hijos aún la nombran como padre.
  if (!seguida && !familia.length) return null;
  const [actual = null] = familia
    .filter((persona) => persona.generacion === familia[0].generacion)
    .sort((a, b) => b.edadAnios - a.edadAnios);
  return { seguida, actual };
}

const vidaDe = (seguida) => (seguida ? `${seguida.nombre} vivió ${cantidad(seguida.edadAnios, 'año', 'años')}.` : 'Pasaron muchos años.');
const SIN_FAMILIA = 'Su nombre queda en el árbol familiar.';

// Aviso al cambiar de año, con la app abierta.
export function avisoRelevo({ seguida, actual }) {
  return `${vidaDe(seguida)} ${actual ? `Ahora sigues a ${actual.nombre}, de su familia.` : SIN_FAMILIA}`;
}

// Sección del informe «Mientras no estabas». null si no sigue a nadie o si el final ya se contó antes de salir.
export function familiaTrasAusencia(aldea, anios = 0) {
  const relevo = relevoDe(aldea, aldea?.favorito);
  if (!relevo) return null;
  const { seguida, actual } = relevo;
  const salida = Number(aldea.ciclo?.dia || 1) - Number(anios || 0);
  if (!actual && seguida.fallecioAnio <= salida) return null;
  const base = { linajeId: aldea.favorito, titulo: seguida ? `La familia de ${seguida.nombre}` : 'La familia que sigues' };
  if (actual === seguida) {
    return { ...base, texto: `${actual.nombre} sigue aquí. Tiene ${cantidad(actual.edadAnios, 'año', 'años')}.`, enlace: null };
  }
  const persona = actual || personaDelAnio(aldea)?.persona;
  return {
    ...base,
    texto: `${vidaDe(seguida)} ${actual ? `${actual.nombre} sigue la familia.` : SIN_FAMILIA}`,
    enlace: persona ? { persona, texto: `${actual ? 'Ver' : 'Conoce'} a ${persona.nombre}, ${cantidad(persona.edadAnios, 'año', 'años')}` } : null,
  };
}

// Texto bajo «Tu familia» cuando la persona no es la de hoy.
export function textoTuFamilia(aldea, persona) {
  const { hijos } = familiaDe(aldea, persona);
  const vivos = hijos.filter((hijo) => hijo.vivo).length;
  if (vivos) return `Tiene ${cantidad(vivos, 'hijo', 'hijos')} en la aldea.`;
  const etapa = etapaVida(persona);
  const aldeaLlena = aldea.aldeanos.length >= Number(aldea.poblacionMaxima || 0);
  if (!hijos.length && etapa === 'adulto' && persona.edadAnios >= PAREJA.edadMinima && aldeaLlena) {
    return 'Sin hijos todavía. Hacen falta casas libres.';
  }
  if (etapa === 'nino') return 'Está creciendo. Elegirá oficio a los 6 años.';
  return `${NOMBRES_ETAPA[etapa]} · ${NOMBRES_OFICIO[persona.trabajo] || 'sin oficio'}`;
}
