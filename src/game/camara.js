// Cámara de la escena de la aldea: matemática pura (sin React), para probarla con node --test.
// Las funciones con 'worklet' también corren en el hilo de UI de Reanimated, dentro de los gestos.
//
// Modelo: la cámara es un desplazamiento en píxeles de pantalla (x, y) más un zoom. Un punto del
// mapa m se ve en  pantalla = marco/2 + cámara + (m − mapa/2) · escala,  con escala = base · zoom.

export const ZOOM_MINIMO = 1;
export const ZOOM_MAXIMO = 2.5;
// Duración de los movimientos suaves de la cámara (seguir a un aldeano, volver, zoom con botones).
export const DURACION_CAMARA_MS = 350;
export const DURACION_ZOOM_MS = 200;

export function acotarZoom(zoom) {
  'worklet';
  return Math.max(ZOOM_MINIMO, Math.min(ZOOM_MAXIMO, zoom));
}

// Cuánto se puede mover la cámara sin mostrar lo que hay fuera del mapa. Se acota la VISTA, no el
// centro: si el mapa es más chico que el marco en un eje, ese eje queda centrado (límite 0).
export function limitesCamara(marco, mapa, escala) {
  'worklet';
  return {
    x: Math.max(0, (mapa.ancho * escala - marco.ancho) / 2),
    y: Math.max(0, (mapa.alto * escala - marco.alto) / 2),
  };
}

export function acotarCamara(camara, marco, mapa, escala) {
  'worklet';
  const limite = limitesCamara(marco, mapa, escala);
  return {
    x: Math.max(-limite.x, Math.min(limite.x, camara.x)),
    y: Math.max(-limite.y, Math.min(limite.y, camara.y)),
  };
}

// Cámara que deja el punto del mapa en el centro del marco (o lo más cerca posible sin salir).
export function camaraCentradaEn(punto, marco, mapa, escala) {
  'worklet';
  return acotarCamara({
    x: -(punto.x - mapa.ancho / 2) * escala,
    y: -(punto.y - mapa.alto / 2) * escala,
  }, marco, mapa, escala);
}

// Zoom anclado: el punto de la pantalla `ancla` (relativo al marco) muestra el mismo lugar del mapa
// antes y después del zoom. Con el pellizco el ancla es el punto entre los dedos; con los botones,
// el centro. Sin esto, acercar desplazaba la vista hacia un lado.
export function zoomAnclado(camara, escalaAntes, escalaDespues, ancla, marco, mapa) {
  'worklet';
  const ax = ancla.x - marco.ancho / 2;
  const ay = ancla.y - marco.alto / 2;
  const factor = escalaDespues / escalaAntes;
  return acotarCamara({
    x: ax - (ax - camara.x) * factor,
    y: ay - (ay - camara.y) * factor,
  }, marco, mapa, escalaDespues);
}

// Punto de la pantalla (relativo al marco) donde se ve un punto del mapa.
export function aPantalla(punto, camara, marco, mapa, escala) {
  'worklet';
  return {
    x: marco.ancho / 2 + camara.x + (punto.x - mapa.ancho / 2) * escala,
    y: marco.alto / 2 + camara.y + (punto.y - mapa.alto / 2) * escala,
  };
}

// Foco de la aldea: el centro de los edificios. Antes se promediaban también los aldeanos, que
// caminan solos, y la cámara se movía un poco con cada paso aunque nadie la tocara.
export function focoDeEdificios(posiciones, mapa) {
  if (!posiciones.length) return { x: mapa.ancho / 2, y: mapa.alto / 2 };
  const suma = posiciones.reduce((total, p) => ({ x: total.x + p.x, y: total.y + p.y }), { x: 0, y: 0 });
  return { x: suma.x / posiciones.length, y: suma.y / posiciones.length };
}
