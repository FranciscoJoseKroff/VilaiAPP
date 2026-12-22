import { incrementarContador } from './estadisticas.js';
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

  let aldeanos = aldea.aldeanos || [];
  const cantidadAldeanos = Number(meta.recompensa.aldeanos || 0);
  if (cantidadAldeanos > 0) {
    const nuevos = Array.from({ length: cantidadAldeanos }, (_, indice) => ({
      nombre: `Nuevo aldeano ${aldeanos.length + indice + 1}`,
      x: 400 + indice * 24,
      y: 300 + indice * 24,
      trabajo: 'libre',
      modoTrabajo: 'automatico',
      rasgo: 'polivalente',
      estado: 'buscando_arbol',
      pensamientoActual: 'Estoy listo para ayudar.',
    }));
    aldeanos = [...aldeanos, ...nuevos];
  }

  const puntos = Number(meta.recompensa.puntosInvestigacion || 0);
  let actualizada = {
    ...aldea,
    recursos,
    aldeanos,
    desbloqueos: meta.recompensa.desbloqueo
      ? [...new Set([...(aldea.desbloqueos || []), meta.recompensa.desbloqueo])]
      : aldea.desbloqueos,
    puntosInvestigacion: Number(aldea.puntosInvestigacion || 0) + puntos,
    // Los aldeanos de premio también suben el máximo; si no, la aldea quedaba en "3 de 1 habitantes".
    poblacionMaxima: Number(aldea.poblacionMaxima || 1) + cantidadAldeanos,
    ...(metasReclamadas ? { metasReclamadas } : {}),
  };
  for (let indice = 0; indice < cantidadAldeanos; indice += 1) {
    actualizada = incrementarContador(actualizada, 'aldeanosLlegados');
  }

  const sinEspacio = Object.entries(sobrante).map(([recurso, cantidad]) => `${Math.round(cantidad)} ${recurso}`).join(', ');
  const base = puntos > 0 ? `Meta completada: +${puntos} puntos de investigación` : `Meta completada: ${meta.titulo}`;
  return {
    aldea: aplicarLogros(actualizada, catalogo?.logros),
    mensaje: sinEspacio ? `${base} · el almacén no tenía espacio para ${sinEspacio}` : base,
  };
}
