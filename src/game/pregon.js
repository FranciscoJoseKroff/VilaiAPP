import { decidir } from './cerebro.js';
import { etapaVida } from './cicloVida.js';

// Los mismos oficios que acepta el servidor (OFICIOS_PREGON en villageDefaults.js), más «ninguno».
export const OPCIONES_PREGON = [
  { oficio: 'lenador', nombre: 'Hace falta leña', corto: 'leña', icono: 'tree' },
  { oficio: 'agricultor', nombre: 'A la cosecha', corto: 'cosecha', icono: 'sprout' },
  { oficio: 'minero', nombre: 'Bajen a la mina', corto: 'mina', icono: 'pickaxe' },
  { oficio: null, nombre: 'Sin pregón', icono: 'volume-off' },
];

const OFICIO_FIJO = 'Les diste oficio fijo: el pregón no los mueve.';

const esAdulto = (aldeano) => etapaVida(aldeano) !== 'nino';
const decideSolo = (aldeano) => esAdulto(aldeano) && aldeano.modoTrabajo === 'automatico';
const tieneMina = (aldea) => (aldea?.edificios || []).some((edificio) => edificio.tipoId === 'mina');

export const hayAdultos = (aldea) => (aldea?.aldeanos || []).some(esAdulto);

// Hace decidir a todos en el acto, sin esperar la decisión que la IA toma cada 10 s.
export function aplicarDecisionesAutomaticas(aldea, catalogo) {
  if (!aldea) return aldea;
  const aldeanos = (aldea.aldeanos || []).map((aldeano) => ({ ...aldeano }));
  const aldeaActualizada = { ...aldea, aldeanos };
  for (let index = 0; index < aldeanos.length; index += 1) {
    const aldeano = aldeanos[index];
    if (etapaVida(aldeano) === 'nino') {
      aldeano.trabajo = 'libre';
      aldeano.estado = 'descansando';
      aldeano.pensamientoActual = 'Aún es niño y no tiene oficio.';
      aldeano.decision = null;
      continue;
    }
    if (aldeano.modoTrabajo !== 'automatico') continue;
    const resultado = decidir(aldeaActualizada, aldeano, index, catalogo || {});
    aldeano.trabajo = resultado.eleccion.trabajo;
    aldeano.estado = resultado.eleccion.estado;
    aldeano.pensamientoActual = resultado.eleccion.pensamiento;
    aldeano.decision = {
      anio: aldea.ciclo?.dia || 1,
      segundos: aldea.ciclo?.segundos || 0,
      elegida: resultado.eleccion.trabajo,
      libre: resultado.libre,
      opciones: resultado.opciones.map((opcion) => ({
        trabajo: opcion.trabajo,
        puntaje: opcion.puntaje,
        factores: opcion.factores,
      })),
    };
  }
  return { ...aldea, aldeanos };
}

// null si no hay nada que hacer: ya suena ese pregón (o llegó un doble toque), no existe o falta la Mina.
export function aplicarPregon(aldea, oficio, catalogo) {
  if (!aldea || (aldea.pregon ?? null) === oficio) return null;
  if (!OPCIONES_PREGON.some((opcion) => opcion.oficio === oficio)) return null;
  if (oficio === 'minero' && !tieneMina(aldea)) return null;
  const nueva = aplicarDecisionesAutomaticas({ ...aldea, pregon: oficio }, catalogo);
  const antes = aldea.aldeanos || [];
  // Solo cuentan los que mueve el pregón hacia lo pedido, no los que iban a cambiar de todos modos.
  const sinCambio = aplicarDecisionesAutomaticas(aldea, catalogo).aldeanos || [];
  return {
    aldea: nueva,
    cambiaron: antes.filter((aldeano, i) => (
      decideSolo(aldeano) && nueva.aldeanos[i].trabajo !== aldeano.trabajo && nueva.aldeanos[i].trabajo !== sinCambio[i].trabajo
      && (oficio === null || nueva.aldeanos[i].trabajo === oficio)
    )).length,
    adultos: antes.filter(decideSolo).length,
  };
}

// Por qué una opción no sirve ahora. `impide` la apaga; sin pan se puede pedir igual, para cuando haya.
export function avisoPregon(aldea, oficio) {
  if (oficio !== 'minero') return null;
  if (!tieneMina(aldea)) return { impide: true, texto: 'Necesitas una Mina' };
  return Number(aldea.recursos?.pan || 0) < 1 ? { impide: false, texto: 'Sin pan nadie baja' } : null;
}

export function textoResultado(aldea, { cambiaron, adultos }) {
  if (!adultos) return OFICIO_FIJO;
  const conteo = `${cambiaron} de ${adultos} ${cambiaron === 1 ? 'cambió' : 'cambiaron'} de oficio.`;
  if (!aldea.pregon) return `El pregonero guarda silencio.${cambiaron ? ` ${conteo}` : ''}`;
  if (avisoPregon(aldea, aldea.pregon)) return 'Sin pan nadie baja a la mina. El pregón seguirá sonando para cuando haya.';
  if (cambiaron) return conteo;
  return 'Nadie cambió por ahora: ya están en eso, no hace falta o prefieren lo suyo. El pregón sigue sonando.';
}

// Lo que se lee al abrir el panel, antes de elegir.
export function textoVigente(aldea) {
  if (!(aldea?.aldeanos || []).some(decideSolo)) return OFICIO_FIJO;
  return aldea.pregon ? 'Sigue sonando hasta que lo cambies.' : 'No suena ninguno: cada uno decide por su cuenta.';
}

// Cinta sobre la escena cuando ya no quedan metas.
export function textoCinta(pregon, encargosPendientes = 0) {
  const corto = OPCIONES_PREGON.find((opcion) => opcion.oficio === pregon)?.corto;
  if (!corto) return encargosPendientes ? `Encargos del año: ${encargosPendientes} por entregar` : 'Sin pregón · elige qué pedir';
  if (!encargosPendientes) return `Pregón: ${corto}`;
  return `Pregón: ${corto} · ${encargosPendientes} ${encargosPendientes === 1 ? 'encargo' : 'encargos'}`;
}
