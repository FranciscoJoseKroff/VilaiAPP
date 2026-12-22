import { decidir, esNoche } from './decidir.js';
import { buscarRuta, caminoLibre } from './pathfinding.js';
import { MAPA, posicionEdificio } from './mundo.js';
import { cajaEdificio, generarTrazado } from './trazado.js';
import { ESCENA } from '../data/escena.js';

const MAX_INDIVIDUAL = 30;

function distancia(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function aplicarNecesidades(aldeano, segundos, noche) {
  const necesidad = { ...aldeano.necesidades };
  necesidad.hambre = Math.min(100, necesidad.hambre + segundos * 0.025);
  necesidad.energia = Math.max(0, necesidad.energia - segundos * 0.018 + (noche && aldeano.estado === 'descansar' ? segundos * 0.8 : 0));
  if (necesidad.hambre >= 85) necesidad.animo = Math.max(0, necesidad.animo - segundos * 0.12);
  aldeano.necesidades = necesidad;
}

const TIPO_DE_PROFESION = { lenador: 'aserradero', granjero: 'granja', minero: 'mina' };
const PUESTOS_POR_FILA = 4;
const RADIO_PASEO = { x: 50, y: 30 };

function objetivoTrabajo(profesion, edificios) {
  const indice = edificios.findIndex((edificio) => edificio.tipoId === TIPO_DE_PROFESION[profesion] && edificio.completo !== false);
  return indice < 0 ? null : { edificio: edificios[indice], indice };
}

// Huella del edificio en coordenadas del mapa (y hacia arriba): lo que ocupa su sprite.
function huellaEdificio(edificio, indice, semilla = 0) {
  const { x, y } = posicionEdificio(edificio, indice, semilla);
  const caja = cajaEdificio(edificio.tipoId, x, MAPA.alto - y, edificio.nivel);
  return { x: caja.x, y: MAPA.alto - caja.y - caja.alto, width: caja.ancho, height: caja.alto };
}

// Cada trabajador tiene su puesto frente a la puerta (4 por fila, 14 px de separación), con los pies
// justo debajo de la huella: así se dibuja delante del edificio y no quedan todos en el mismo punto.
// Las filas van corridas porque, abajo del mapa, varias quedan a la misma altura.
export function puestoDeTrabajo(objetivo, puesto, semilla = 0) {
  if (!objetivo) return null;
  const huella = huellaEdificio(objetivo.edificio, objetivo.indice, semilla);
  const fila = Math.floor(puesto / PUESTOS_POR_FILA);
  return {
    x: huella.x + 10 + (puesto % PUESTOS_POR_FILA) * 14 + (fila % 2) * 7,
    y: Math.max(2, huella.y - 8 - fila * 14),
  };
}

const acotar = (valor, minimo, maximo) => Math.max(minimo, Math.min(maximo, valor));

// Paseo: un punto cercano y dentro del mapa. `random` es mundo.random (aleatorio de tiempo.js, entre -5 y 5).
// `mapa` es el mapa ampliado por población (trazado.mapaDe); sin él, el mapa base.
function destinoDePaseo(aldeano, random, mapa = MAPA) {
  const id = aldeano.id || aldeano.nombre || 'aldeano';
  const dx = (Number(random?.(`${id}:paseo-x`)) || 0) / 5 * RADIO_PASEO.x;
  const dy = (Number(random?.(`${id}:paseo-y`)) || 0) / 5 * RADIO_PASEO.y;
  if (!dx && !dy) return null;
  return {
    x: acotar(aldeano.posicion.x + dx, 16, mapa.ancho - 28),
    y: acotar(aldeano.posicion.y + dy, 40, MAPA.alto - 20),
  };
}

// Un punto (y hacia arriba) con los pies en el estanque pasa a la orilla, en línea desde el centro. El
// estanque es ovalado y se le suman 4 px de orilla.
export function fueraDelAgua(punto, semilla = 0) {
  const { x, y } = generarTrazado(semilla).estanque;
  const { ancho, alto } = ESCENA.estanque_primavera;
  const dx = punto.x - x;
  const dy = punto.y - (MAPA.alto - y);
  const lejania = Math.hypot(dx / (ancho / 2 + 4), dy / (alto / 2 + 4));
  if (lejania >= 1) return punto;
  if (!lejania) return { x: x + ancho / 2 + 4, y: punto.y };
  return { x: x + dx / lejania, y: MAPA.alto - y + dy / lejania };
}

export function simularAldeanos(store, mundo, deltaSegundos = 0.1) {
  const individuales = store.getState().slice(0, MAX_INDIVIDUAL);
  const agregados = Math.max(0, store.getState().length - individuales.length);
  // Mismo filtro e índices que el dibujo (PixelVillage), para que posicionEdificio coincida.
  const edificiosMundo = (mundo.edificios || []).filter((edificio) => edificio?.tipoId);
  const edificios = edificiosMundo.map((edificio, indice) => huellaEdificio(edificio, indice, mundo.semilla));
  const puestosOcupados = {};
  for (let indice = 0; indice < individuales.length; indice += 1) {
    const aldeano = individuales[indice];
    const hora = Number(mundo.hora || 0);
    const noche = esNoche(hora);
    aplicarNecesidades(aldeano, deltaSegundos, noche);
    if (aldeano.progresoDecision == null || aldeano.progresoDecision >= 2) {
      const decision = decidir(aldeano, { ...mundo, hora, random: mundo.random });
      aldeano.accion = decision.accion;
      aldeano.estadoVida = decision.accion;
      aldeano.progresoDecision = 0;
      if (decision.accion === 'vagar' && !aldeano.destino) aldeano.destino = destinoDePaseo(aldeano, mundo.random, mundo.mapa);
    }
    aldeano.progresoDecision += deltaSegundos;

    const objetivo = objetivoTrabajo(aldeano.profesion, edificiosMundo);
    const clavePuesto = objetivo ? `${objetivo.indice}` : null;
    const puesto = clavePuesto == null ? 0 : (puestosOcupados[clavePuesto] = (puestosOcupados[clavePuesto] ?? -1) + 1);
    const trabajo = puestoDeTrabajo(objetivo, puesto, mundo.semilla);
    if (aldeano.accion === 'comer' && mundo.recursos?.comida > 0) {
      // Solo animación, como llevar_recurso: `mundo.recursos` son los recursos reales de la aldea.
      aldeano.necesidades.hambre = Math.max(0, aldeano.necesidades.hambre - 5 * deltaSegundos);
      aldeano.necesidades.animo = Math.min(100, aldeano.necesidades.animo + 0.4 * deltaSegundos);
    } else if (aldeano.accion === 'descansar') {
      aldeano.necesidades.energia = Math.min(100, aldeano.necesidades.energia + 4 * deltaSegundos);
      aldeano.necesidades.animo = Math.min(100, aldeano.necesidades.animo + 0.1 * deltaSegundos);
    } else if (aldeano.accion === 'trabajar' || (aldeano.accion === 'ir_al_trabajo' && trabajo && distancia(aldeano.posicion, trabajo) <= 12)) {
      // Va antes que "ir_al_trabajo": quien ya llegó a su puesto sigue con esa acción, y como esa rama
      // estaba primero, nunca se llegaba a esta y no se veía la animación de trabajar.
      aldeano.estadoVida = 'trabajar';
      aldeano.progresoTrabajo = (aldeano.progresoTrabajo || 0) + deltaSegundos;
      if (aldeano.progresoTrabajo >= 10) {
        const bonus = Math.max(0.8, aldeano.necesidades.animo / 100);
        aldeano.carga = 2 * bonus;
        aldeano.progresoTrabajo = 0;
        aldeano.accion = 'llevar_recurso';
      }
    } else if (aldeano.accion === 'ir_al_trabajo' && trabajo) {
      const destino = trabajo;
      if (caminoLibre(aldeano.posicion, destino, edificios, 8, 6)) {
        aldeano.destino = destino;
      } else {
        const ruta = buscarRuta(aldeano.posicion, destino, edificios);
        aldeano.destino = ruta[0] || destino;
      }
    } else if (aldeano.accion === 'socializar') {
      const otro = individuales.find((candidato) => candidato !== aldeano && distancia(candidato.posicion, aldeano.posicion) < 40);
      if (otro && aldeano.progresoDecision >= 1) {
        aldeano.emote = '💬';
        otro.emote = '💬';
        aldeano.necesidades.animo = Math.min(100, aldeano.necesidades.animo + 2);
        aldeano.progresoDecision = 0;
      }
    } else if (aldeano.accion === 'llevar_recurso' && trabajo) {
      aldeano.destino = trabajo;
      if (distancia(aldeano.posicion, aldeano.destino) <= 8 && aldeano.carga > 0) {
        // Solo animación: la producción la calcula simulation.js por `trabajo`, igual que el servidor.
        aldeano.carga = 0;
      }
    }

    if (aldeano.destino) {
      aldeano.destino = fueraDelAgua(aldeano.destino, mundo.semilla);
      const avance = Math.max(0.1, Number(aldeano.velocidad || 18)) * deltaSegundos;
      const dx = aldeano.destino.x - aldeano.posicion.x;
      const dy = aldeano.destino.y - aldeano.posicion.y;
      const distanciaRestante = Math.hypot(dx, dy);
      if (distanciaRestante <= avance) {
        aldeano.posicion = { ...aldeano.destino };
        aldeano.destino = null;
      } else {
        aldeano.posicion = {
          x: aldeano.posicion.x + dx / distanciaRestante * avance,
          y: aldeano.posicion.y + dy / distanciaRestante * avance,
        };
      }
      aldeano.destino = aldeano.destino && aldeano.accion === 'ir_al_trabajo' && trabajo
        && distancia(aldeano.posicion, trabajo) <= 12
        ? null : aldeano.destino;
    }
    // También a quien aparece ahí o corta camino por la orilla.
    aldeano.posicion = fueraDelAgua(aldeano.posicion, mundo.semilla);

    if (aldeano.emote) aldeano.emoteTiempo = (aldeano.emoteTiempo || 2) - deltaSegundos;
    if ((aldeano.emoteTiempo || 0) <= 0) {
      aldeano.emote = null;
      aldeano.emoteTiempo = 0;
    }
  }

  return { individuales: individuales.length, agregados };
}
