// Encargos del año: hasta 2 trueques que piden los vecinos. Se eligen con la semilla de la aldea, así que
// salir y volver (o abrir otro teléfono) muestra los mismos.
import { sumarRecursosConCapacidad } from './recompensas.js';
import { semillaAldea } from './relatos.js';
import { calcularCapacidadesAldea, puedePagar, redondearADecima } from './simulation.js';
import { aleatorio } from './tiempo.js';

const MAXIMO = 2;
const nivelDe = (aldea, tipoId) => Number((aldea.edificios || []).find((item) => item.tipoId === tipoId)?.nivel || 0);
const porNivel = (cantidades, nivel) => Object.fromEntries(
  Object.entries(cantidades).map(([recurso, cantidad]) => [recurso, cantidad * nivel])
);
// Lo entregado en otro año ya no cuenta: por eso no hace falta reiniciar la lista al cambiar de año.
const entregadosEn = (aldea, anio) => (Number(aldea.encargos?.anio) === anio ? aldea.encargos.hechos || [] : []);

// Encargos de este año, con `pide` y `da` ya multiplicados por el nivel del Aserradero.
export function encargosDelAnio(aldea, catalogo) {
  const anio = Number(aldea?.ciclo?.dia || 1);
  const nivel = aldea ? nivelDe(aldea, 'aserradero') : 0;
  if (!catalogo?.encargos?.length || nivel < 1 || anio < 2) return [];
  const semilla = semillaAldea(aldea);
  const azar = (encargo) => aleatorio(semilla, `encargo:${anio}:${encargo.id}`);
  const ordenados = [...catalogo.encargos].sort((a, b) => azar(a) - azar(b));
  const hechos = entregadosEn(aldea, anio);
  const capacidades = calcularCapacidadesAldea(aldea, catalogo);
  // Sin granero, un Aserradero alto pediría más trigo del que cabe: ese encargo no se ofrece.
  const cabe = (encargo) => Object.entries(porNivel(encargo.pide, nivel)).every(([recurso, cantidad]) => cantidad <= (capacidades[recurso] ?? Infinity));
  // Los entregados ocupan su cupo: construir algo a mitad de año no ofrece un tercero.
  const pendientes = ordenados
    .filter((encargo) => !hechos.includes(encargo.id) && nivelDe(aldea, encargo.requiere) > 0 && cabe(encargo))
    .slice(0, Math.max(0, MAXIMO - hechos.length));
  return ordenados
    .filter((encargo) => hechos.includes(encargo.id) || pendientes.includes(encargo))
    .map((encargo) => ({
      ...encargo,
      pide: porNivel(encargo.pide, nivel),
      da: porNivel(encargo.da, nivel),
      entregado: hechos.includes(encargo.id),
    }));
}

// Suma el premio hasta la capacidad. `sobrante` sirve para avisar antes de tocar («Solo caben 40 de 66»).
export function premioEncargo(aldea, encargo, catalogo) {
  const { puntosInvestigacion = 0, ...recursos } = encargo.da;
  return {
    ...sumarRecursosConCapacidad(aldea.recursos, recursos, calcularCapacidadesAldea(aldea, catalogo)),
    puntosInvestigacion: Number(aldea.puntosInvestigacion || 0) + puntosInvestigacion,
  };
}

// Pago, premio y marca salen juntos en la misma aldea: se guardan los tres o ninguno. null = no procede.
export function entregarEncargo(aldea, id, catalogo) {
  const encargo = encargosDelAnio(aldea, catalogo).find((item) => item.id === id);
  if (!encargo || encargo.entregado || !puedePagar(aldea.recursos, encargo.pide)) return null;
  const { recursos, puntosInvestigacion } = premioEncargo(aldea, encargo, catalogo);
  for (const [recurso, cantidad] of Object.entries(encargo.pide)) {
    recursos[recurso] = redondearADecima(recursos[recurso] - cantidad);
  }
  const anio = Number(aldea.ciclo?.dia || 1);
  return {
    ...aldea,
    recursos,
    puntosInvestigacion,
    encargos: { anio, hechos: [...entregadosEn(aldea, anio), id] },
  };
}
