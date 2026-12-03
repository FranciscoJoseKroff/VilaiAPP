// Efecto pixel art de pixelfx (sprite sheet generado por scripts/generar-efectos.mjs) dentro de la
// escena de Skia. La hoja es una sola imagen: se recorta al cuadro que toca y se desplaza para
// mostrarlo. El cuadro sale de un SharedValue de Reanimated, así la animación no re-renderiza React.
import { FilterMode, Group, Image, MipmapMode, useImage } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';
import { EFECTOS } from '../../data/efectos';
import { cuadroDeEfecto, origenDeCuadro } from '../../game/efectosSprite';

const FUENTES = {
  polvo: require('../../../assets/efectos/polvo.png'),
  destello: require('../../../assets/efectos/destello.png'),
  mariposa: require('../../../assets/efectos/mariposa.png'),
};
// Pixel art: sin suavizado al escalar (si no, los bordes se ven borrosos al hacer zoom).
const PIXELADO = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

// Carga las tres hojas una sola vez para toda la escena (no una por edificio).
export function useHojasEfectos() {
  const polvo = useImage(FUENTES.polvo);
  const destello = useImage(FUENTES.destello);
  const mariposa = useImage(FUENTES.mariposa);
  return { polvo, destello, mariposa };
}

const leer = (valor) => {
  'worklet';
  return typeof valor === 'number' ? valor : valor.value;
};

// `x`, `y`: dónde se apoya el pivote del efecto (número o SharedValue). `progreso`: SharedValue
// (0 a 1 en los de una vez; en los bucles cada unidad es una vuelta). `desfase` corre el bucle.
export function SpriteEfecto({ id, imagen, x, y, progreso, desfase = 0 }) {
  const datos = EFECTOS[id];
  const filas = Math.ceil(datos.cuadros / datos.columnas);
  const caja = useDerivedValue(() => ({ x: leer(x) - datos.pivote[0], y: leer(y) - datos.pivote[1], width: datos.ancho, height: datos.alto }));
  const cuadro = useDerivedValue(() => cuadroDeEfecto(datos, progreso.value + desfase));
  const imagenX = useDerivedValue(() => caja.value.x - origenDeCuadro(datos, Math.max(0, cuadro.value)).x);
  const imagenY = useDerivedValue(() => caja.value.y - origenDeCuadro(datos, Math.max(0, cuadro.value)).y);
  const opacidad = useDerivedValue(() => (cuadro.value < 0 ? 0 : 1));
  if (!imagen) return null;
  return (
    <Group clip={caja} opacity={opacidad}>
      <Image image={imagen} x={imagenX} y={imagenY} width={datos.columnas * datos.ancho} height={filas * datos.alto} sampling={PIXELADO} />
    </Group>
  );
}
