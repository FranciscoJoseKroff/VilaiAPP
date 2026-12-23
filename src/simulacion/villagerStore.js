export function crearStoreAldeanos(iniciales = []) {
  let aldeanos = [...iniciales];
  const suscriptores = new Set();

  const avisar = () => suscriptores.forEach((suscriptor) => suscriptor(aldeanos));

  return {
    getState: () => aldeanos,
    setState: (siguientes) => {
      aldeanos = [...siguientes];
      avisar();
    },
    subscribe: (suscriptor) => {
      suscriptores.add(suscriptor);
      return () => suscriptores.delete(suscriptor);
    },
    registrarAccion: (id, texto) => {
      aldeanos = aldeanos.map((aldeano) => aldeano.id === id ? {
        ...aldeano,
        historial: [texto, ...(Array.isArray(aldeano.historial) ? aldeano.historial : [])].slice(0, 5),
      } : aldeano);
      avisar();
    },
    bendecir: (id, animo = 20) => {
      aldeanos = aldeanos.map((aldeano) => aldeano.id === id ? {
        ...aldeano,
        necesidades: {
          ...aldeano.necesidades,
          animo: Math.min(100, Number(aldeano.necesidades?.animo || 0) + animo),
        },
        historial: [`Recibió una bendición`, ...(Array.isArray(aldeano.historial) ? aldeano.historial : [])].slice(0, 5),
      } : aldeano);
      avisar();
    },
  };
}

export const aldeanosStore = crearStoreAldeanos();
