// Ausencia con la app abierta pero en segundo plano: el teléfono detiene los temporizadores y nadie simula ese
// tiempo. Lo acredita el servidor, igual que al abrir la app. Lógica pura, sin interfaz (la usa useAldea.js).
import { MINIMO_SEGUNDOS_INFORME } from './informeAusencia.js';

// `pendientes`: segundos ausentes que el servidor todavía no acreditó. `ocultoDesde`: ms en que se ocultó la app.
export const SIN_AUSENCIA = Object.freeze({ pendientes: 0, ocultoDesde: null, reintentarDesde: 0 });

// Va en cada guardado: así un guardado hecho antes de acreditar no borra la ausencia (reconocerAusencia, en el servidor).
export function segundosSinAcreditar({ pendientes, ocultoDesde }, ahora) {
  return pendientes + (ocultoDesde ? Math.max(0, (ahora - ocultoDesde) / 1000) : 0);
}

// Las ausencias de hasta 60 s se ignoran: el juego sigue donde estaba, sin informe.
export function alVolver(ausencia, ahora) {
  const pausa = segundosSinAcreditar({ ...ausencia, pendientes: 0 }, ahora);
  return {
    ...ausencia,
    ocultoDesde: null,
    pendientes: ausencia.pendientes + (pausa > MINIMO_SEGUNDOS_INFORME ? pausa : 0),
  };
}

export function debeAcreditar({ pendientes, ocultoDesde, reintentarDesde }, ahora) {
  return pendientes > 0 && !ocultoDesde && ahora >= reintentarDesde;
}
