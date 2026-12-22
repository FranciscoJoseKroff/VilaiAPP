// Recorrido de visitante para el demo-day: cada persona juega el mismo año de un escenario preparado.
// Aquí vive la lógica sin interfaz; la pantalla está en components/Recorrido.js.
const SEGUNDO_INVIERNO = 120;
const DURACION_INVIERNO = 60;

export const VISITA_NUEVA = Object.freeze({ eligio: false, oficio: null, cambiaron: 0, miro: false, cerrada: false });

// El paso se calcula de la aldea y de lo que hizo la persona; ninguno la bloquea.
export function pasoRecorrido(aldea, visita) {
  if (aldea.eventoNocturno?.tipo) return 'evento';
  if (Number(aldea.ciclo?.dia || 1) > visita.anio) return 'cierre';
  // Si no eligió antes del invierno no se le reclama: el evento es su decisión.
  if (Number(aldea.ciclo?.segundos || 0) >= SEGUNDO_INVIERNO) return 'pasar';
  if (!visita.eligio) return 'decidir';
  return visita.miro ? 'esperar' : 'mirar';
}

// Texto de la cinta, avance de su barra (null = sin barra) y si tocarla hace algo.
export function cintaDePaso(paso, aldea, visita) {
  const segundos = Number(aldea.ciclo?.segundos || 0);
  switch (paso) {
    case 'decidir': return { texto: '¿Qué hace falta este año? Elige', icono: 'bullhorn', accion: 'pregon' };
    case 'mirar': return { texto: visita.oficio ? 'Toca a un aldeano: ¿te oyó?' : 'Toca a un aldeano: mira qué piensa', icono: 'account-search' };
    case 'esperar': return { texto: 'Se acerca el invierno', icono: 'snowflake', avance: segundos / SEGUNDO_INVIERNO };
    case 'evento': return { texto: 'Llegó el invierno', icono: 'snowflake' };
    case 'pasar': return { texto: 'Termina el invierno', icono: 'snowflake', avance: (segundos - SEGUNDO_INVIERNO) / DURACION_INVIERNO };
    default: return { texto: 'Siguiente visitante', icono: 'account-arrow-right', accion: 'siguiente' };
  }
}

// Qué hoja va encima del juego. Solo una a la vez, y mientras hay alguna el evento del año espera.
export function vistaRecorrido({ hoja, visita, paso }) {
  if (hoja === 'salida') return 'salida';
  if (!visita) return 'bienvenida';
  return hoja || (paso === 'cierre' && !visita.cerrada ? 'cierre' : null);
}

const PEDIDOS = { lenador: 'leña', agricultor: 'más cosecha', minero: 'bajar a la mina' };

// Las líneas del cierre: lo que pidió y cómo terminó su evento (la entrada de la crónica, sin cambios).
export function resumenVisita(aldea, visita) {
  const pedido = PEDIDOS[visita.oficio];
  let eleccion = 'Dejaste que cada uno decidiera.';
  if (pedido) {
    eleccion = visita.cambiaron
      ? `Pediste ${pedido} y ${visita.cambiaron} ${visita.cambiaron === 1 ? 'vecino cambió' : 'vecinos cambiaron'} de oficio.`
      : `Pediste ${pedido}; cada vecino siguió su idea.`;
  }
  const evento = (aldea.cronica || []).find((entrada) => entrada.tipo === 'evento' && Number(entrada.anio) >= visita.anio);
  return [eleccion, evento?.texto].filter(Boolean);
}

// Cinco toques seguidos (menos de 2,5 s entre uno y otro) abren lo que solo usa el autor.
export const TOQUES_AUTOR = 5;
export function sumarToque({ cantidad, ultimo }, ahora) {
  return { cantidad: ahora - ultimo > 2500 ? 1 : cantidad + 1, ultimo: ahora };
}

// Rechaza si `promesa` tarda más de `ms`. La promesa sigue su curso: quien llama decide si la espera de nuevo.
export function conTope(promesa, ms) {
  let temporizador;
  const tope = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new Error('Tardó demasiado.')), ms);
  });
  return Promise.race([promesa, tope]).finally(() => clearTimeout(temporizador));
}

const CLAVE = 'vilai_recorrido';

// Estado compartido por las pantallas (no todas cuelgan de (tabs)/_layout). En el teléfono solo se guarda en qué
// aldea está el recorrido: al reabrir la app se vuelve a la Bienvenida y otra cuenta no lo hereda.
export function crearRecorrido(almacen) {
  let estado = { leido: false, aldeaId: null, visita: null, hoja: null };
  let lectura = null;
  const oyentes = new Set();
  const fijar = (cambios) => {
    estado = { ...estado, ...cambios };
    oyentes.forEach((oyente) => oyente());
  };
  return {
    leer: () => estado,
    suscribir: (oyente) => {
      oyentes.add(oyente);
      return () => oyentes.delete(oyente);
    },
    cargar() {
      lectura ??= almacen.getItem(CLAVE).catch(() => null).then((aldeaId) => {
        // Iniciar o terminar mientras se leía ya dejó el valor correcto.
        if (!estado.leido) fijar({ leido: true, aldeaId: aldeaId || null });
      });
      return lectura;
    },
    iniciar(aldeaId) {
      fijar({ leido: true, aldeaId, visita: null, hoja: null });
      return almacen.setItem(CLAVE, aldeaId).catch(() => {});
    },
    terminar() {
      fijar({ leido: true, aldeaId: null, visita: null, hoja: null });
      return almacen.removeItem(CLAVE).catch(() => {});
    },
    empezarVisita: (anio) => fijar({ visita: { ...VISITA_NUEVA, anio }, hoja: null }),
    anotar: (cambios) => { if (estado.visita) fijar({ visita: { ...estado.visita, ...cambios } }); },
    siguiente: () => fijar({ visita: null, hoja: null }),
    abrir: (hoja) => fijar({ hoja }),
  };
}
