import { aplicarLogros } from './logros.js';
import { sumarRecursosConCapacidad } from './recompensas.js';
import { calcularCapacidadesAldea } from './simulation.js';

// Entrega el premio de una meta. Si llega `metasReclamadas`, viaja en la misma aldea que el premio: así el
// servidor guarda las dos cosas o ninguna. null si la aldea ya la tenía reclamada.
export function aplicarPremioMeta(aldea, meta, catalogo, metasReclamadas) {
  if (!aldea || aldea.metasReclamadas?.includes(meta.id)) return null;
  // Respeta la capacidad: el servidor rechaza recursos sobre el tope y, al resincronizar, se perdía
  // la recompensa entera (la meta ya quedaba marcada como reclamada).
  const { recursos, sobrante } = sumarRecursosConCapacidad(
    aldea.recursos || {},
    meta.recompensa.recursos,
    calcularCapacidadesAldea(aldea, catalogo || {}),
  );

  const puntos = Number(meta.recompensa.puntosInvestigacion || 0);
  const actualizada = {
    ...aldea,
    recursos,
    puntosInvestigacion: Number(aldea.puntosInvestigacion || 0) + puntos,
    ...(metasReclamadas ? { metasReclamadas } : {}),
  };

  const sinEspacio = Object.entries(sobrante).map(([recurso, cantidad]) => `${Math.round(cantidad)} ${recurso}`).join(', ');
  const base = puntos > 0 ? `Meta completada: +${puntos} puntos de investigación` : `Meta completada: ${meta.titulo}`;
  return {
    aldea: aplicarLogros(actualizada, catalogo?.logros),
    mensaje: sinEspacio ? `${base} · el almacén no tenía espacio para ${sinEspacio}` : base,
  };
}
