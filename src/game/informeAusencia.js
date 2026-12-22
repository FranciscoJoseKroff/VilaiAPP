// Arma el informe "Mientras no estabas" con lo que ya manda GET /api/aldea:
// resumenTiempo (años, edades y entradas nuevas de la crónica), resumenOffline
// (tiempo ausente, recursos, logros) y la aldea (evento del año pendiente).
// Es lógica pura, sin interfaz, para poder probarla con node --test.

import { conocidosTrasAusencia, familiaTrasAusencia } from './herederos.js';

export const MINIMO_SEGUNDOS_INFORME = 60;
// Solo de presentación: antes de este tiempo basta un aviso breve, salvo que haya algo importante que contar.
export const SEGUNDOS_INFORME_COMPLETO = 600;

export function formatearAusencia(segundos) {
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  if (horas > 0) return `${horas} h${minutos ? ` ${minutos} min` : ''}`;
  if (minutos > 0) return `${minutos} min`;
  return 'menos de 1 min';
}

const segundosDeAusencia = ({ resumenTiempo, resumenOffline }) => Number(resumenOffline?.segundosAusente || resumenTiempo?.segundos || 0);

// true si hay un informe sin leer (al cerrarlo, la app borra resumenOffline).
export function informePendiente(resumenes) {
  return Boolean(resumenes.resumenOffline) && segundosDeAusencia(resumenes) > MINIMO_SEGUNDOS_INFORME;
}

export function armarInformeAusencia({ resumenTiempo, resumenOffline, aldea } = {}) {
  const cambios = Array.isArray(resumenTiempo?.cambios) ? resumenTiempo.cambios : [];
  const deTipo = (...tipos) => cambios.filter((c) => tipos.includes(c.tipo));
  const segundosAusente = segundosDeAusencia({ resumenTiempo, resumenOffline });
  const anios = Number(resumenTiempo?.anios || 0);
  const { edadAnterior, edadNueva } = resumenTiempo || {};
  const recursos = Object.entries(resumenOffline?.recursosGenerados || {})
    .filter(([, cantidad]) => typeof cantidad === 'number' && cantidad >= 1)
    .map(([recurso, cantidad]) => ({ recurso, cantidad }));
  const evento = aldea?.eventoNocturno?.tipo
    ? { tipo: aldea.eventoNocturno.tipo, anio: Number(aldea.eventoNocturno.dia || 0) }
    : null;

  const cambioEdad = edadAnterior && edadNueva && edadAnterior !== edadNueva ? { de: edadAnterior, a: edadNueva } : null;
  const alcanzoTope8h = Boolean(resumenOffline?.alcanzoTope8h);
  const edades = deTipo('edad');
  const reliquias = deTipo('reliquia');
  const poblacion = deTipo('aldeano', 'nacimiento', 'fallecimiento');
  const investigaciones = deTipo('investigacion');
  const logros = resumenOffline?.logrosDesbloqueados || [];
  const cambiosDeEtapa = deTipo('etapa_vida').length;

  return {
    // Solo si la ausencia fue larga: con "o pasó un año", unos segundos que cruzaban el cambio de año
    // (179 s → 181 s) mostraban el informe con "menos de 1 min", p. ej. al pulsar Reintentar (QA 2 dic).
    mostrar: segundosAusente > MINIMO_SEGUNDOS_INFORME,
    completo: segundosAusente >= SEGUNDOS_INFORME_COMPLETO || Boolean(cambioEdad) || edades.length > 0
      || deTipo('nacimiento', 'fallecimiento').length > 0,
    tiempo: formatearAusencia(segundosAusente),
    anios,
    cambioEdad,
    alcanzoTope8h,
    // Cada edad que empezó durante la ausencia (las edades pueden repetirse en ciclo).
    edades,
    evento,
    reliquias,
    // Llegadas, nacimientos y fallecimientos en el orden en que ocurrieron.
    poblacion,
    investigaciones,
    logros,
    // Las etapas de vida son muchas y poco importantes: solo se cuentan.
    cambiosDeEtapa,
    recursos,
    // Filas de «Todo lo que pasó (N)»: las reliquias y los cambios de etapa ocupan una sola cada uno.
    hechos: [cambioEdad, alcanzoTope8h, reliquias.length, cambiosDeEtapa].filter(Boolean).length
      + edades.length + investigaciones.length + logros.length + poblacion.length,
    familia: familiaTrasAusencia(aldea, anios),
    conocidos: conocidosTrasAusencia(aldea, anios),
    // Sin un cupo libre no nacen hijos (avanzarAnioVida, en cicloVida.js).
    aldeaLlena: Boolean(aldea?.aldeanos?.length) && aldea.aldeanos.length >= Number(aldea.poblacionMaxima || 0),
  };
}

// Aviso de una ausencia corta: lo que más se ganó y lo que ocurrió. '' si no hay nada que contar.
export function avisoBreve({ recursos, investigaciones, poblacion }) {
  const ganado = [...recursos].sort((a, b) => b.cantidad - a.cantidad).slice(0, 3)
    .map(({ recurso, cantidad }) => `+${Math.round(cantidad)} ${recurso}`).join(', ');
  return [ganado && `${ganado} mientras no mirabas`, ...[...investigaciones, ...poblacion].map(({ texto }) => texto)]
    .filter(Boolean).map((frase) => `${frase}.`).join(' ');
}
