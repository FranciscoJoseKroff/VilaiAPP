// Los puntos de investigación (premio de metas y encargos) adelantan la próxima investigación: 1 punto = 1 segundo.
// Devuelve cuántos segundos adelanta, que son también los puntos que gasta; lo que sobra queda para la siguiente.
export function segundosAdelantados(aldea, nivelObjetivo, duracionBase = 60) {
  return Math.max(0, Math.min(Math.floor(Number(aldea?.puntosInvestigacion) || 0), duracionBase * nivelObjetivo));
}
