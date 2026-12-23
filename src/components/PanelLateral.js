import { useEffect, useRef } from 'react';
import { useIsFocused } from 'expo-router';
import { BackHandler, Platform, ScrollView, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { theme } from '../../theme';
import { hayVentana, useEscapeWeb } from '../hooks/useEscapeWeb';
import { useReducedMotion } from '../hooks/useReducedMotion';

export const ANCHO_PANEL_LATERAL = 420;
const ARRASTRE_PX = 6;

// Solo un panel a la vez: abrir la ficha de un edificio con el teclado cierra la del aldeano.
let cerrarAnterior = null;

// Ficha de computador: columna a la derecha que no oscurece ni bloquea lo de al lado. Se cierra con
// Escape o con un clic fuera (arrastrar el mapa no cuenta, ni una ventana encima, ni lo marcado con dataSet={{ conservaFicha: '' }}).
// `clave` identifica lo que se muestra: al cambiar, vuelve arriba y el foco va otra vez a «Cerrar».
export function PanelLateral({ clave, etiqueta, onClose, style, children }) {
  const panel = useRef(null);
  const cerrar = useRef(onClose);
  const reducido = useReducedMotion();
  // Con `entering`, Reanimated deja el panel oculto un momento en la web y el foco no podía entrar.
  const desplazamiento = useSharedValue(reducido ? 0 : 40);
  const entrada = useAnimatedStyle(() => ({ transform: [{ translateX: desplazamiento.value }] }));
  useEffect(() => { desplazamiento.set(withTiming(0, { duration: 200 })); }, [desplazamiento]);
  useEffect(() => { cerrar.current = onClose; }, [onClose]);
  // Atrás del navegador cambia de pestaña sin ningún clic: la ficha no debe quedar abierta y tapada.
  const enfocada = useIsFocused();
  useEffect(() => { if (!enfocada) cerrar.current(); }, [enfocada]);
  // Con una ventana encima (metas, evento), Escape cierra solo esa.
  useEscapeWeb(true, () => { if (!hayVentana('[aria-modal="true"]')) onClose(); });

  useEffect(() => {
    const propio = () => cerrar.current();
    cerrarAnterior?.();
    cerrarAnterior = propio;
    return () => { if (cerrarAnterior === propio) cerrarAnterior = null; };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const atras = BackHandler.addEventListener('hardwareBackPress', () => { cerrar.current(); return true; });
    return () => atras.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const origen = document.activeElement;
    panel.current?.querySelector('[aria-label^="Cerrar"]')?.focus();
    return () => {
      // Si el foco ya está en otra parte (otro aldeano, otro botón), no se le quita.
      if (document.activeElement === document.body && origen?.isConnected) origen.focus();
    };
  }, [clave]);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    let inicio = null;
    const alBajar = (evento) => { inicio = { x: evento.clientX, y: evento.clientY }; };
    const alClic = (evento) => {
      // detail 0: «clic» del teclado sobre un botón.
      if (!evento.detail || !inicio || Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y) > ARRASTRE_PX) return;
      if (panel.current?.contains(evento.target) || evento.target.closest?.('[data-conserva-ficha], [aria-modal="true"]')) return;
      cerrar.current();
    };
    // En captura: corre antes que el botón tocado, así un clic en otro aldeano cierra y vuelve a abrir.
    window.addEventListener('pointerdown', alBajar, true);
    window.addEventListener('click', alClic, true);
    return () => {
      window.removeEventListener('pointerdown', alBajar, true);
      window.removeEventListener('click', alClic, true);
    };
  }, []);

  return (
    <Animated.View ref={panel} role="dialog" accessibilityLabel={etiqueta} style={[styles.panel, style, entrada]}>
      <ScrollView key={clave} contentContainerStyle={styles.contenido}>{children}</ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', top: 0, right: 0, bottom: 0, width: ANCHO_PANEL_LATERAL, borderLeftWidth: 2, borderLeftColor: theme.colors.acento, backgroundColor: theme.colors.superficie },
  contenido: { padding: theme.spacing[16], paddingBottom: theme.spacing[32] },
});
