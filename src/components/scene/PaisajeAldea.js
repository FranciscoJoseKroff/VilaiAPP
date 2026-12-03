import { memo, useMemo } from 'react';
import { createPicture, Picture, Skia } from '@shopify/react-native-skia';
import { AREA_PAISAJE, MAPA, rectangulosPaisaje } from './paisajeRects';

export { AREA_PAISAJE, MAPA };
export { ruido } from './paisajeRects';

// El paisaje tiene miles de rectángulos. Antes cada uno era un nodo <Rect> y Skia los recorría todos
// cada vez que la escena se redibujaba (en cada tick de 1 s): ~100 ms bloqueados por segundo.
// Ahora se graban una sola vez por estación (y aldea) en un Picture y la escena dibuja un único nodo.
function grabarPaisaje(estacion, semilla, nivel) {
  const rectangulos = rectangulosPaisaje(estacion, semilla, nivel);
  const limites = Skia.XYWHRect(AREA_PAISAJE.x0, AREA_PAISAJE.y0, AREA_PAISAJE.x1 - AREA_PAISAJE.x0, AREA_PAISAJE.y1 - AREA_PAISAJE.y0);
  return createPicture((canvas) => {
    const pintura = Skia.Paint();
    for (const [x, y, ancho, alto, color] of rectangulos) {
      pintura.setColor(Skia.Color(color));
      canvas.drawRect(Skia.XYWHRect(x, y, ancho, alto), pintura);
    }
  }, limites);
}

export const PaisajeAldea = memo(function PaisajeAldea({ estacion, semilla = 0, nivel = 0 }) {
  const imagen = useMemo(() => grabarPaisaje(estacion, semilla, nivel), [estacion, semilla, nivel]);
  return <Picture picture={imagen} />;
});
