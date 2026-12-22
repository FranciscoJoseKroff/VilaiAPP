// Nombre que muestra el navegador al dejar el puntero sobre un botón de solo ícono. React Native Web
// no pasa el atributo `title`, así que se pone en el nodo; en Android no hace nada. Uso: ref={globo('Cerrar')}.
const refs = new Map();

export function globo(nombre) {
  if (!refs.has(nombre)) refs.set(nombre, (nodo) => { nodo?.setAttribute?.('title', nombre); });
  return refs.get(nombre);
}
