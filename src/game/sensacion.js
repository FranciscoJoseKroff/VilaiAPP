// «Sensación de juego» (game feel): respuestas visuales breves que acompañan a un evento.
// Es lógica pura y sin React para poder probarla con node --test; las funciones con 'worklet'
// también corren en el hilo de UI de Reanimated.

// Trauma por nivel de evento: la sacudida es trauma², así un evento pequeño casi no mueve nada
// y uno grande se nota. Los eventos pequeños y medianos no sacuden (en un juego idle cansaría).
export const TRAUMA = Object.freeze({ pequeno: 0, medio: 0, grande: 0.6, edad: 0.4 });
// Trauma que se pierde por segundo: una sacudida de trauma 0,6 dura 0,5 s.
export const DECAIMIENTO_TRAUMA = 1.2;
// Con trauma 0,6 (daño) el pico es de ~6 px: se nota sin marear.
const DESPLAZAMIENTO_MAXIMO = { x: 16, y: 10 };

// Duración (ms) hasta que un trauma vuelve a 0.
export function duracionSacudida(trauma) {
  return Math.round((Math.max(0, Math.min(1, trauma)) / DECAIMIENTO_TRAUMA) * 1000);
}

// Desplazamiento de la escena para un trauma y un instante t (segundos). Senos a ritmos distintos:
// se ve suave, no como un zumbido aleatorio en cada cuadro. Con trauma 0 vuelve exactamente a 0.
export function desplazamientoSacudida(trauma, t) {
  'worklet';
  const sacudida = trauma * trauma;
  if (sacudida <= 0) return { x: 0, y: 0 };
  return {
    x: DESPLAZAMIENTO_MAXIMO.x * sacudida * Math.sin(t * 51),
    y: DESPLAZAMIENTO_MAXIMO.y * sacudida * Math.sin(t * 69),
  };
}

// Canal para pedir una sacudida desde cualquier parte (un evento, un cambio de edad) sin pasar
// props: la escena se suscribe y anima solo su propio contenedor, sin re-renderizar la pantalla.
const oyentes = new Set();
export function sacudirEscena(trauma) {
  if (trauma > 0) oyentes.forEach((oyente) => oyente(trauma));
}
export function suscribirSacudida(oyente) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

// Mismo canal para el destello dorado de pixelfx (reclamar una meta, desbloquear un logro).
const oyentesCelebracion = new Set();
export function celebrarEnEscena() {
  oyentesCelebracion.forEach((oyente) => oyente());
}
export function suscribirCelebracion(oyente) {
  oyentesCelebracion.add(oyente);
  return () => oyentesCelebracion.delete(oyente);
}

// La ficha de un recurso «late» con una subida de golpe (recompensa, informe de ausencia),
// no con la producción normal de cada segundo.
export function esSubidaNotoria(anterior, actual, tasaPorSegundo) {
  return actual - anterior > Math.max(5, Math.abs(tasaPorSegundo) * 3);
}
