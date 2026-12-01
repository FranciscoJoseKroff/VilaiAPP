// Reintentos para las cargas iniciales (catálogo y aldea) cuando no hay red o el servidor está dormido.
// Lógica sin interfaz, para poder probarla con node --test.

// sinRed: el fetch no llegó (apiFetch lanza sin status). despertando: Render responde 502/503/504
// mientras arranca. definitivo: cualquier otra respuesta del servidor (401, 400…); reintentar no sirve.
export function clasificarError(error) {
  const status = Number(error?.status || 0);
  if (!status) return 'sinRed';
  if ([502, 503, 504].includes(status)) return 'despertando';
  return 'definitivo';
}

// Espera antes del intento n (empieza en 0): 2, 4, 8 y luego 15 segundos como máximo.
export function esperaReintento(intento) {
  return Math.min(15, 2 ** (intento + 1));
}

// Repite `peticion` hasta que funcione o el error sea definitivo. alEstado recibe:
// - { tipo: 'despertando' } si una petición tarda más de msDespertando;
// - { tipo: 'sinRed' | 'despertando', reintentaEn, reintentar } mientras espera el próximo intento;
// - null cuando la petición funcionó.
export async function conReintentos(peticion, {
  alEstado = () => {},
  cancelado = () => false,
  msDespertando = 4000,
  msEspera = (intento) => esperaReintento(intento) * 1000,
} = {}) {
  for (let intento = 0; ; intento += 1) {
    const aviso = setTimeout(() => alEstado({ tipo: 'despertando' }), msDespertando);
    try {
      const resultado = await peticion();
      alEstado(null);
      return resultado;
    } catch (error) {
      const tipo = clasificarError(error);
      if (tipo === 'definitivo' || cancelado()) {
        alEstado(null);
        throw error;
      }
      const ms = msEspera(intento);
      // "Reintentar ahora" resuelve la espera antes de tiempo.
      await new Promise((resolve) => {
        const temporizador = setTimeout(resolve, ms);
        alEstado({ tipo, reintentaEn: Date.now() + ms, reintentar: () => { clearTimeout(temporizador); resolve(); } });
      });
      if (cancelado()) throw error;
    } finally {
      clearTimeout(aviso);
    }
  }
}
