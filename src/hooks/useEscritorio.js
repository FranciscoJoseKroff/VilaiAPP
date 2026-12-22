import { useWindowDimensions } from 'react-native';

// Única condición de «pantalla de computador»: desde aquí las pestañas van a la izquierda y las fichas a la derecha.
export const ANCHO_ESCRITORIO = 1024;

export function useEscritorio() {
  return useWindowDimensions().width >= ANCHO_ESCRITORIO;
}
