import React, { memo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../../../theme';
import { useSonido } from '../../../src/servicios/sonidos';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const VARIANTS = {
  primario: { foreground: theme.colors.fondo, background: theme.colors.acento, border: theme.colors.cobre },
  secundario: { foreground: theme.colors.textoPrimario, background: theme.colors.superficieAlta, border: theme.colors.borde },
  peligro: { foreground: theme.colors.fondo, background: theme.colors.peligro, border: theme.colors.adobeOscuro },
  fantasma: { foreground: theme.colors.textoPrimario, background: 'transparent', border: theme.colors.borde },
};

function PixelButton({
  children,
  onPress,
  variant = 'primario',
  disabled = false,
  loading = false,
  selected,
  accessibilityLabel,
  style,
  textStyle,
}) {
  const [pressed, setPressed] = useState(false);
  const colors = VARIANTS[variant] || VARIANTS.primario;
  const unavailable = disabled || loading;
  const sonido = useSonido();
  // Sensación al tocar: se encoge un poco al presionar y vuelve con un leve rebote al soltar.
  const reducido = useReducedMotion();
  const escala = useSharedValue(1);
  const estiloEscala = useAnimatedStyle(() => ({ transform: [{ scale: escala.value }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: unavailable, busy: loading, selected }}
      // react-native-web ignora accessibilityState; en un botón, «seleccionado» se anuncia con aria-pressed.
      aria-pressed={selected}
      disabled={unavailable}
      onPress={() => { sonido.reproducir('clic'); onPress?.(); }}
      onPressIn={() => {
        setPressed(true);
        if (!reducido) escala.set(withTiming(0.95, { duration: 70 }));
      }}
      onPressOut={() => {
        setPressed(false);
        escala.set(reducido ? 1 : withSpring(1, { damping: 10, stiffness: 420 }));
      }}
      style={({ focused }) => [
        styles.pressable,
        pressed && !unavailable && styles.pressed,
        unavailable && styles.disabled,
        Platform.OS === 'web' && styles.web,
        focused && Platform.OS === 'web' && styles.focused,
        style,
      ]}
    >
      {/* `hovered` solo existe en la web y con puntero real: el dedo no lo activa. */}
      {({ hovered }) => <>
      <Animated.View style={[styles.escalable, estiloEscala]}>
      {variant === 'primario' && !unavailable ? (
        <LinearGradient
          colors={hovered ? [theme.colors.oro, theme.colors.oro] : [theme.colors.oro, theme.colors.acento, theme.colors.cobre]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.fill, { borderColor: colors.border }]}
        >
          {loading ? <ActivityIndicator color={colors.foreground} /> : <Text style={[styles.label, { color: colors.foreground }, textStyle]}>{children}</Text>}
        </LinearGradient>
      ) : (
        <View style={[styles.fill, { backgroundColor: colors.background, borderColor: colors.border }, hovered && !unavailable && styles.encima]}>
          {loading ? <ActivityIndicator color={colors.foreground} /> : <Text style={[styles.label, { color: colors.foreground }, textStyle]}>{children}</Text>}
        </View>
      )}
      </Animated.View>
      {!pressed && !unavailable ? <View pointerEvents="none" style={styles.shadow} /> : null}
      </>}
    </Pressable>
  );
}

export default memo(PixelButton);

const styles = StyleSheet.create({
  escalable: { alignSelf: 'stretch' },
  pressable: { minHeight: 44, minWidth: 44, justifyContent: 'center', position: 'relative', marginBottom: 3 },
  // alignSelf stretch: el relleno ocupa todo el botón aunque quien lo use pase alignItems: 'center'.
  fill: { alignSelf: 'stretch', minHeight: 44, paddingHorizontal: theme.spacing[16], alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: 4 },
  encima: { borderColor: theme.colors.acento, backgroundColor: theme.colors.superficieAlta },
  shadow: { position: 'absolute', left: 2, right: -2, bottom: -5, height: 5, backgroundColor: theme.colors.troncoOscuro, zIndex: -1 },
  pressed: { transform: [{ translateY: 2 }] },
  disabled: { opacity: 0.45 },
  label: { ...theme.typography.cuerpoNegrita, textAlign: 'center' },
  web: { cursor: 'pointer', userSelect: 'none' },
  focused: { outlineWidth: 3, outlineColor: theme.colors.hielo, outlineStyle: 'solid', outlineOffset: 2 },
});
