import { catalogoMetas } from '../metas/metas.js';
import { datosConstruccion } from './construccion.js';
import { tasaDe, tiempoHasta } from './estimacion.js';

function nivelEdificio(aldea, edificioId) {
  return Number((aldea?.edificios || []).find((edificio) => edificio.tipoId === edificioId)?.nivel || 0);
}

function tieneEdificio(aldea, edificioId) {
  return (aldea?.edificios || []).some((edificio) => edificio.tipoId === edificioId);
}

export function progresoMeta(meta, aldea) {
  const condicion = meta.condicion;
  let actual = 0;

  switch (condicion.tipo) {
    case 'recurso':
      actual = Number(aldea?.recursos?.[condicion.recurso] || 0);
      break;
    case 'nivelEdificio':
      actual = nivelEdificio(aldea, condicion.edificio);
      break;
    case 'cantidadEdificio':
      actual = tieneEdificio(aldea, condicion.edificio) ? 1 : 0;
      break;
    case 'aldeanos':
      actual = (aldea?.aldeanos || []).length;
      break;
    case 'investigacion':
      actual = Number(aldea?.tecnologias?.[condicion.tecnologia] || aldea?.investigaciones?.[condicion.tecnologia] || 0);
      break;
    case 'cadenaPan':
      actual = ['granja', 'molino', 'horno'].filter((edificio) => tieneEdificio(aldea, edificio)).length;
      break;
    default:
      actual = 0;
  }

  return {
    // Los recursos tienen decimales: sin Math.floor se leía «123.4/200».
    actual: Math.floor(Math.min(actual, condicion.objetivo)),
    objetivo: condicion.objetivo,
    proporcion: condicion.objetivo > 0 ? Math.min(1, actual / condicion.objetivo) : 0,
    cumplida: actual >= condicion.objetivo,
  };
}

// Estado de cada meta a partir de lo guardado en el teléfono (texto JSON o null si es la primera vez).
export function leerEstadosGuardados(texto) {
  let guardados;
  try {
    guardados = JSON.parse(texto) || {};
  } catch {
    guardados = {};
  }
  return Object.fromEntries(catalogoMetas.map(({ id }) => [
    id,
    ['lista', 'reclamada'].includes(guardados[id]) ? guardados[id] : 'activa',
  ]));
}

// Lo cobrado lo decide la aldea (viaja con el premio en el mismo guardado); el teléfono solo recuerda cuáles
// llegaron a cumplirse. Una marcada aquí como reclamada que la aldea no tiene es un premio que el servidor
// rechazó: vuelve a estar lista.
export function estadosDeMetas(guardados, reclamadas) {
  return Object.fromEntries(catalogoMetas.map(({ id }) => {
    if (reclamadas.includes(id)) return [id, 'reclamada'];
    return [id, guardados[id] === 'activa' ? 'activa' : 'lista'];
  }));
}

export function idsReclamadas(estados) {
  return Object.keys(estados).filter((id) => estados[id] === 'reclamada');
}

// Pasa a «lista» las activas ya cumplidas. Una lista no vuelve atrás aunque se gaste el recurso.
// Devuelve el mismo objeto si nada cambió, para no guardar ni volver a dibujar.
export function marcarCumplidas(estados, aldea) {
  const cumplidas = catalogoMetas.filter((meta) => estados[meta.id] === 'activa' && progresoMeta(meta, aldea).cumplida);
  if (!cumplidas.length) return estados;
  return { ...estados, ...Object.fromEntries(cumplidas.map(({ id }) => [id, 'lista'])) };
}

// La meta que muestran la cinta y el panel: primero una que se pueda reclamar (sea o no principal), luego la principal.
export function elegirMetaDestacada(metas) {
  const listas = metas.filter((meta) => meta.estado === 'lista');
  const candidatas = listas.length ? listas : metas;
  return candidatas.find((meta) => meta.categoria === 'principal') || candidatas[0] || null;
}

// Espera de una meta, o null si no hay estimación honesta (población, investigación, cadena del pan).
// `juego` trae aldea, catalogo, costosMejora, produccion y capacidades (el valor de useGame).
export function esperaDeMeta(meta, juego) {
  const { tipo, recurso, edificio, objetivo } = meta.condicion;
  let costo = null;
  if (tipo === 'recurso') {
    costo = { [recurso]: objetivo };
  } else if (tipo === 'cantidadEdificio' || tipo === 'nivelEdificio') {
    const item = datosConstruccion(juego.aldea, juego.catalogo, juego.costosMejora).find(({ id }) => id === edificio);
    costo = item && !item.bloqueado ? item.costo : null;
  }
  if (!costo) return null;
  return tiempoHasta(costo, juego.aldea, juego.produccion, juego.capacidades, juego.catalogo?.factorCrecimientoUmbral);
}

export function sugerenciasDinamicas(aldea, capacidades = {}, produccion = {}) {
  const sugerencias = [];
  const recursosLlave = ['comida', 'madera', 'oro'];

  for (const recurso of recursosLlave) {
    const cantidad = Number(aldea?.recursos?.[recurso] || 0);
    const capacidad = Number(capacidades[recurso] || 0);
    if (capacidad > 0 && cantidad >= capacidad * 0.95) {
      sugerencias.push({
        id: `espacio-${recurso}`,
        titulo: `Gasta o amplía tu reserva de ${recurso}`,
        descripcion: `La reserva está al ${Math.round((cantidad / capacidad) * 100)}%. Construye mejoras o usa el excedente.`,
      });
    }
  }

  const cadena = ['granja', 'molino', 'horno'];
  const faltantes = cadena.filter((edificio) => !tieneEdificio(aldea, edificio));
  if (faltantes.length > 0 && faltantes.length < cadena.length) {
    sugerencias.push({
      id: 'completar-cadena-pan',
      titulo: 'Termina la cadena del pan',
      descripcion: `Falta construir: ${faltantes.join(', ')}.`,
    });
  }

  // Un recurso lleno da tasa 0 por falta de espacio, no por producir poco: no cuenta. El oro casi nunca se produce.
  const estancado = ['comida', 'madera'].some((recurso) => recurso in produccion
    && Number(aldea?.recursos?.[recurso] || 0) < (capacidades[recurso] ?? Infinity)
    && tasaDe(recurso, aldea?.recursos, produccion) <= 0);
  if (estancado && (aldea?.aldeanos || []).length >= 3) {
    sugerencias.push({
      id: 'mejorar-produccion',
      titulo: 'Mejorar la producción',
      descripcion: 'La comida o la madera no están creciendo. Mejora edificios o reasigna aldeanos.',
    });
  }

  return sugerencias;
}
