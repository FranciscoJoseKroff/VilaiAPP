// Ausencia con la app abierta pero en segundo plano: el teléfono detiene los temporizadores y nadie simula ese
// tiempo. Lo acredita el servidor, igual que al abrir la app. Lógica pura, sin interfaz (la usa useAldea.js).
import { MINIMO_SEGUNDOS_INFORME } from './informeAusencia.js';

// `pendientes`: segundos ausentes que el servidor todavía no acreditó. `ocultoDesde`: ms en que se ocultó la app.
// `latido`: ms del último tick de la simulación; null si está en pausa.
export const SIN_AUSENCIA = Object.freeze({ pendientes: 0, ocultoDesde: null, reintentarDesde: 0, latido: null });

// Computador suspendido con la pestaña a la vista: el navegador no avisa y solo queda el hueco entre dos ticks.
function huecoSinAviso({ ocultoDesde, latido }, ahora) {
  const hueco = latido && !ocultoDesde ? (ahora - latido) / 1000 : 0;
  return hueco > MINIMO_SEGUNDOS_INFORME ? hueco : 0;
}

// Va en cada guardado: así un guardado hecho antes de acreditar no borra la ausencia (reconocerAusencia, en el servidor).
export function segundosSinAcreditar(ausencia, ahora) {
  const { pendientes, ocultoDesde } = ausencia;
  return pendientes + huecoSinAviso(ausencia, ahora) + (ocultoDesde ? Math.max(0, (ahora - ocultoDesde) / 1000) : 0);
}

// Se llama en cada tick. Oculta, solo se mueve la marca: ese rato lo suma alVolver.
export function latir(ausencia, ahora) {
  return { ...ausencia, pendientes: ausencia.pendientes + huecoSinAviso(ausencia, ahora), latido: ahora };
}

// Las ausencias de hasta 60 s se ignoran: el juego sigue donde estaba, sin informe.
export function alVolver(ausencia, ahora) {
  const pausa = segundosSinAcreditar({ ...ausencia, pendientes: 0 }, ahora);
  return {
    ...ausencia,
    ocultoDesde: null,
    latido: ausencia.latido && ahora,
    pendientes: ausencia.pendientes + (pausa > MINIMO_SEGUNDOS_INFORME ? pausa : 0),
  };
}

// Pasa antes por alVolver: al despertar, el aviso de «oculta» puede llegar antes que el primer tick.
export function alOcultar(ausencia, ahora) {
  return { ...alVolver(ausencia, ahora), ocultoDesde: ahora };
}

export function debeAcreditar({ pendientes, ocultoDesde, reintentarDesde }, ahora) {
  return pendientes > 0 && !ocultoDesde && ahora >= reintentarDesde;
}
