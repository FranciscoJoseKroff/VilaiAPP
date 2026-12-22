import { memo, useEffect, useMemo } from 'react';
import { FilterMode, Image, MipmapMode, Skia } from '@shopify/react-native-skia';
import { ESCENA, PASTO } from '../../data/escena';
import { MAPA, areaPaisaje, spritesPaisaje } from './paisajeSprites';
import { PIXELADO } from './Sprite';

export { MAPA };

// El paisaje son unos 5.000 sprites que no se mueven: se copian una sola vez por estación (y aldea) en una
// imagen, y cada vez que la escena se redibuja solo se pinta esa imagen.
function pintarPaisaje(atlas, estacion, semilla, nivel) {
  const area = areaPaisaje(nivel);
  const superficie = Skia.Surface.Make(area.ancho, area.alto);
  if (!superficie) return null;
  const lienzo = superficie.getCanvas();
  lienzo.clear(Skia.Color(PASTO[estacion] || PASTO.primavera)); // el verano usa el pasto de primavera
  lienzo.translate(-area.x, -area.y);
  for (const [nombre, x, y] of spritesPaisaje(estacion, semilla, nivel)) {
    const { x: ax, y: ay, ancho, alto, apoyo } = ESCENA[nombre];
    lienzo.drawImageRectOptions(atlas, Skia.XYWHRect(ax, ay, ancho, alto), Skia.XYWHRect(x - apoyo[0], y - apoyo[1], ancho, alto), FilterMode.Nearest, MipmapMode.None);
  }
  superficie.flush();
  const imagen = superficie.makeImageSnapshot();
  superficie.dispose();
  return imagen;
}

export const PaisajeAldea = memo(function PaisajeAldea({ atlas, estacion, semilla = 0, nivel = 0 }) {
  const imagen = useMemo(() => (atlas ? pintarPaisaje(atlas, estacion, semilla, nivel) : null), [atlas, estacion, semilla, nivel]);
  // Son ~9 MB por estación y en la web nadie los libera solo. Se espera un segundo porque un cuadro ya en
  // camino todavía puede usar la imagen anterior.
  useEffect(() => () => { if (imagen) setTimeout(() => imagen.dispose(), 1000); }, [imagen]);
  const area = areaPaisaje(nivel);
  return imagen ? <Image image={imagen} x={area.x} y={area.y} width={area.ancho} height={area.alto} fit="fill" sampling={PIXELADO} /> : null;
});
