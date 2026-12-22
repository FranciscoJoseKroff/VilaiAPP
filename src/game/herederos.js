// Quiénes conocía el jugador antes de una ausencia y quién sigue de su familia al volver.
// Es lógica pura, sin interfaz: un filtro por año y una búsqueda hacia abajo en el árbol familiar.
import { cantidad } from './format.js';
import { etapaVida } from './cicloVida.js';
import { personasDelLinaje } from './linaje.js';

// El año de llegada viene escrito en el linajeId («nacimiento-12», «forastero-12-0»).
// Los demás ids son de quienes llegaron con la app abierta: el jugador ya los conocía.
function anioDeLlegada(linajeId) {
  return Number(/^(?:nacimiento|forastero)-(\d+)/.exec(linajeId)?.[1] || 0);
}

// Descendientes vivos, del más cercano al más lejano. Baja también a través de los difuntos.
function descendientesVivos(id, hijosDe) {
  const vistos = new Set([id]);
  const cola = [id];
  const vivos = [];
  for (const actual of cola) {
    for (const hijo of hijosDe.get(actual) || []) {
      if (vistos.has(hijo.linajeId)) continue;
      vistos.add(hijo.linajeId);
      cola.push(hijo.linajeId);
      if (hijo.vivo) vivos.push(hijo);
    }
  }
  return vivos;
}

// `anios`: los que pasaron durante la ausencia (resumenTiempo.anios).
export function conocidosTrasAusencia(aldea, anios = 0) {
  const salida = Number(aldea?.ciclo?.dia || 1) - Number(anios || 0);
  const personas = personasDelLinaje(aldea);
  const hijosDe = new Map();
  for (const persona of personas) {
    for (const padre of persona.padres) hijosDe.set(padre, [...(hijosDe.get(padre) || []), persona]);
  }
  const conocidos = personas.filter((persona) => anioDeLlegada(persona.linajeId) <= salida
    && (persona.vivo || persona.fallecioAnio > salida));
  const fallecidos = conocidos
    .filter((persona) => !persona.vivo)
    .map(({ linajeId, nombre, edadAnios }) => ({ linajeId, nombre, edadAnios, herederos: descendientesVivos(linajeId, hijosDe) }))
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
