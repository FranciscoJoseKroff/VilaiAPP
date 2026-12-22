import { puedePagar } from './simulation.js';
import { nivelTope } from './antesYDespues.js';

const NOMBRES_TECNOLOGIAS = { planosAntiguos: 'Planos antiguos', metalurgia: 'Metalurgia' };
const NOMBRES_EDIFICIOS = { centroInvestigacion: 'Centro de Investigación' };

// Precio de pasar de `nivel` al siguiente, igual que costoSiguienteNivel del servidor (lo vigila construccion.test.js).
// Sin el factor (servidor anterior) devuelve null y el precio se pide por red.
export function costoMejora(info, nivel, factor) {
  if (!factor) return null;
  return Object.fromEntries(Object.entries(info.costoBase).map(([recurso, valor]) => [recurso, Math.ceil(valor * factor ** nivel - 1e-9)]));
}

// Estado de cada edificio del catálogo para la aldea actual. Lo usan la pestaña Construir
// y la insignia de la barra de pestañas, para que ambas digan lo mismo.
export function datosConstruccion(aldea, catalogo, costosMejora = {}) {
  const recursos = aldea?.recursos || {};
  const edificios = aldea?.edificios || [];
  return Object.entries(catalogo?.tiposEdificio || {}).map(([id, info]) => {
    const existente = edificios.find((e) => e.tipoId === id);
    const bloqueoTecnologia = info.requiereTecnologia
      && !(aldea?.tecnologias?.[info.requiereTecnologia] || 0)
      ? `Requiere ${NOMBRES_TECNOLOGIAS[info.requiereTecnologia] || info.requiereTecnologia}.`
      : '';
    const bloqueoEdificio = (info.requiereEdificio || []).find((requisito) => {
      const requerido = edificios.find((edificio) => edificio.tipoId === requisito.tipoId);
      return !requerido || Number(requerido.nivel || 1) < requisito.nivel;
    });
    const bloqueo = bloqueoTecnologia || (bloqueoEdificio
      ? `Requiere ${NOMBRES_EDIFICIOS[bloqueoEdificio.tipoId] || bloqueoEdificio.tipoId} nivel ${bloqueoEdificio.nivel}.`
      : '');
    const bloqueado = Boolean(bloqueo);
    const maximo = Boolean(existente && existente.nivel >= nivelTope(info));
    const precio = costosMejora[id];
    const loading = Boolean(existente && !maximo && !precio?.error && (!precio || precio.nivel !== existente.nivel));
    const costo = maximo ? null : existente ? (precio?.nivel === existente.nivel ? precio.costo : null) : info.costoBase;
    const puede = Boolean(costo && puedePagar(recursos, costo));
    const faltante = costo ? Object.entries(costo).reduce((total, [recurso, cantidad]) => total + Math.max(0, cantidad - (recursos[recurso] || 0)), 0) : Infinity;
    return { id, info, existente, bloqueado, bloqueo, maximo, loading, costo, puede, faltante };
  });
}

// Reparte los edificios en las secciones de Construir. Cada uno cae en una sola: ninguno desaparece de la lista.
// `orden` (idsPorSeccion de un reparto anterior) deja cada tarjeta donde estaba, aunque ya no alcance para pagarla.
export function seccionesConstruccion(items, orden = null) {
  if (orden) return Object.fromEntries(Object.entries(orden).map(([seccion, ids]) => [seccion, ids.map((id) => items.find((item) => item.id === id))]));
  const secciones = { disponibles: [], casi: [], cargando: [], sinPrecio: [], bloqueados: [], maximos: [] };
  for (const item of items) {
    if (item.bloqueado) secciones.bloqueados.push(item);
    else if (item.maximo) secciones.maximos.push(item);
    else if (item.loading) secciones.cargando.push(item);
    else if (!item.costo) secciones.sinPrecio.push(item);
    else if (item.puede) secciones.disponibles.push(item);
    else secciones.casi.push(item);
  }
  secciones.disponibles.sort((a, b) => a.info.nombre.localeCompare(b.info.nombre));
  secciones.casi.sort((a, b) => a.faltante - b.faltante);
  return secciones;
}

export function idsPorSeccion(secciones) {
  return Object.fromEntries(Object.entries(secciones).map(([seccion, items]) => [seccion, items.map(({ id }) => id)]));
}

export function hayConstruccionDisponible(aldea, catalogo, costosMejora) {
  return datosConstruccion(aldea, catalogo, costosMejora).some((item) => !item.bloqueado && !item.maximo && !item.loading && item.puede);
}
