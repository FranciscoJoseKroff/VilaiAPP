import { useWindowDimensions } from 'react-native';

// Celular acostado: hay tan poco alto que el encabezado va en una sola fila y las pestañas más bajas.
export function useAcostado() {
  const { width, height } = useWindowDimensions();
  return width > height && height < 480;
}
