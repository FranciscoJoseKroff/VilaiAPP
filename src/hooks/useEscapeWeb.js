import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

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
