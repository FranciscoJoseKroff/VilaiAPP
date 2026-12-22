// Un sprite del atlas de la escena (assets/escena/aldea.png, generado por scripts/generar-escena.mjs).
// Todo sale de una sola imagen: cada sprite es un recorte que se copia con su punto de apoyo en (x, y).
import { memo, useMemo } from 'react';
import { Atlas, FilterMode, loadData, MipmapMode, Skia } from '@shopify/react-native-skia';
import { ESCENA } from '../../data/escena';

const ATLAS = require('../../../assets/escena/aldea.png');
// Vecino más cercano y sin mipmaps: al ampliar, cada píxel del dibujo queda como un cuadrado nítido.
export const PIXELADO = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

let atlasEscena = null;

// Se carga una sola vez, antes de montar la escena. Si falla, lanza: sin atlas la aldea se vería vacía.
export async function cargarAtlasEscena() {
  atlasEscena ??= await loadData(ATLAS, (datos) => Skia.Image.MakeImageFromEncoded(datos));
  if (!atlasEscena) throw new Error('No se pudo cargar el dibujo de la aldea.');
}

export const atlasDeEscena = () => atlasEscena;

// `tinte`: pinta la silueta entera de ese color (el destello de daño).
export const Sprite = memo(function Sprite({ atlas, nombre, x = 0, y = 0, tinte }) {
  const [recorte, lugar] = useMemo(() => {
    const s = ESCENA[nombre];
    return [[Skia.XYWHRect(s.x, s.y, s.ancho, s.alto)], [Skia.RSXform(1, 0, x - s.apoyo[0], y - s.apoyo[1])]];
  }, [nombre, x, y]);
  const color = useMemo(() => (tinte ? { colors: [Skia.Color(tinte)], colorBlendMode: 'dstIn' } : null), [tinte]);
  if (!atlas) return null;
  return <Atlas image={atlas} sprites={recorte} transforms={lugar} sampling={PIXELADO} {...color} />;
});
