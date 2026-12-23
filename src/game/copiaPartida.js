const CAMPOS_PRIVADOS = [
  '_id',
  'id',
  'usuario',
  '__v',
  'createdAt',
  'updatedAt',
  'ultimoGuardado',
  'marcaDemo',
  'sospechosa',
  'poblacionRanking',
  'anclaAntiTrampas',
  'ubicacion', // coordenadas GPS del jugador: la copia se comparte
];

function clonarAldea(aldea) {
  const copia = JSON.parse(JSON.stringify(aldea));
  for (const campo of CAMPOS_PRIVADOS) delete copia[campo];
  return copia;
}

export function exportarPartida(aldea) {
  if (!aldea || typeof aldea !== 'object' || Array.isArray(aldea)) {
    throw new Error('No hay una aldea válida para exportar.');
  }
  return JSON.stringify({
    formato: 'vilai-partida',
    version: 1,
    aldea: clonarAldea(aldea),
  }, null, 2);
}
