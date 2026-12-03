// Matemática de las hojas de efectos (sprite sheets de pixelfx, ver src/data/efectos.js).
// Son 'worklet': corren en el hilo de UI dentro de useDerivedValue, sin re-renderizar React.

// Cuadro que toca con un progreso dado. Efectos de una vez: progreso de 0 a 1 y -1 cuando ya
// terminaron (o no empezaron). Bucles: cada unidad de progreso es una vuelta completa.
export function cuadroDeEfecto(datos, progreso) {
  'worklet';
  if (!datos.bucle && (progreso < 0 || progreso >= 1)) return -1;
  const fraccion = datos.bucle ? progreso - Math.floor(progreso) : progreso;
  return Math.min(datos.cuadros - 1, Math.floor(fraccion * datos.cuadros));
}

// Esquina superior izquierda de un cuadro dentro de la hoja (cuadrícula de `columnas` de ancho).
export function origenDeCuadro(datos, cuadro) {
  'worklet';
  return { x: (cuadro % datos.columnas) * datos.ancho, y: Math.floor(cuadro / datos.columnas) * datos.alto };
}

export function duracionEfectoMs(datos) {
  return Math.round((datos.cuadros / datos.fps) * 1000);
}
