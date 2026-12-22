import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { rutaDeTecla } from '../game/teclas';

// En la web, el Modal de React Native no llama a onRequestClose al pulsar Escape (en Android sí lo hace
// el botón Atrás). Este hook agrega ese atajo mientras `activo` sea true. La función se guarda en un ref:
// suele llegar nueva en cada render y así el listener no se reinstala en cada tick.
export function useEscapeWeb(activo, alPresionar) {
  const accion = useRef(alPresionar);
  useEffect(() => { accion.current = alPresionar; }, [alPresionar]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !activo || typeof window === 'undefined') return undefined;
    const alTeclear = (evento) => { if (evento.key === 'Escape') accion.current?.(); };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [activo]);
}

export const hayVentana = (selector) => [...document.querySelectorAll(selector)].some((ventana) => ventana.getClientRects().length);

// Teclas 1 a 4 para cambiar de pestaña en la web. `role="dialog"` lo ponen el Modal de React Native Web
// y las fichas: con una ventana a la vista no se cambia lo que hay detrás.
export function useTeclasPestanas(activo) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !activo || typeof window === 'undefined') return undefined;
    const alTeclear = (evento) => {
      const ruta = rutaDeTecla(evento);
      if (ruta && !hayVentana('[role="dialog"], [aria-modal="true"]')) router.navigate(ruta);
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [activo]);
}
