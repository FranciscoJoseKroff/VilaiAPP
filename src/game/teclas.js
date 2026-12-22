// Pestañas en el orden de la barra: las teclas 1 a 4 las abren en la web.
export const PESTANAS = ['/', '/aldeanos', '/construir', '/investigacion'];

// Ruta que abre la tecla, o null si no corresponde: con Ctrl, Alt o Cmd el atajo es del navegador,
// y al escribir en un campo el número es texto.
export function rutaDeTecla({ key, repeat, ctrlKey, altKey, metaKey, target }) {
  if (repeat || ctrlKey || altKey || metaKey) return null;
  if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName)) return null;
  return /^[1-4]$/.test(key) ? PESTANAS[key - 1] : null;
}
