// Árbol familiar armado con los aldeanos vivos y aldea.difuntos (los crea cicloVida.js).
// Es lógica pura, sin interfaz, para poder probarla con node --test.

export const idDe = (persona) => String(persona?.linajeId ?? persona?._id ?? persona?.id ?? '');

export function personasDelLinaje(aldea) {
  const vivos = (aldea?.aldeanos || []).map((aldeano) => ({
    ...aldeano, linajeId: idDe(aldeano), padres: aldeano.padres || [], vivo: true,
  }));
  const difuntos = (aldea?.difuntos || []).map((difunto) => ({
    ...difunto, padres: difunto.padres || [], vivo: false,
  }));
  return [...vivos, ...difuntos];
}

// Padres e hijos de un aldeano, vivos o fallecidos.
export function familiaDe(aldea, aldeano) {
  const personas = personasDelLinaje(aldea);
  const porId = new Map(personas.map((persona) => [persona.linajeId, persona]));
  const id = idDe(aldeano);
  const padres = (aldeano?.padres || []).map((padreId) => porId.get(padreId)
    // Murió antes de que existiera el registro de difuntos.
    || { linajeId: padreId, nombre: 'Antepasado olvidado', vivo: false, olvidado: true });
  const hijos = personas.filter((persona) => persona.padres.includes(id));
  return { padres, hijos };
}

// Cada persona cuelga de su primer padre conocido (el que le da el apellido de familia);
// quien no tiene padres conocidos es la raíz de una rama (fundadores y forasteros).
export function arbolLinaje(aldea) {
  const personas = personasDelLinaje(aldea);
  const porId = new Map(personas.map((persona) => [persona.linajeId, persona]));
  const hijosDe = new Map();
  const raices = [];
  for (const persona of personas) {
    const padreId = persona.padres.find((id) => porId.has(id) && id !== persona.linajeId);
    if (!padreId) {
      raices.push(persona);
      continue;
    }
    if (!hijosDe.has(padreId)) hijosDe.set(padreId, []);
    hijosDe.get(padreId).push(persona);
  }
  const armar = (persona, colgadoDe, visitados) => {
    // Evita un ciclo infinito si llegaran datos corruptos.
    const visitadosAhora = new Set(visitados).add(persona.linajeId);
    return {
      persona,
      otrosPadres: persona.padres
        .filter((id) => id !== colgadoDe)
        .map((id) => porId.get(id)?.nombre || 'un antepasado olvidado'),
      hijos: (hijosDe.get(persona.linajeId) || [])
        .filter((hijo) => !visitadosAhora.has(hijo.linajeId))
        .map((hijo) => armar(hijo, persona.linajeId, visitadosAhora)),
    };
  };
  const contar = (nodo) => 1 + nodo.hijos.reduce((total, hijo) => total + contar(hijo), 0);
  // Primero las ramas con más descendientes; las personas sin familia quedan al final.
  return raices
    .map((raiz) => armar(raiz, null, new Set()))
    .sort((a, b) => contar(b) - contar(a));
}
