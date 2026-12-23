import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import { AppIcon } from './icons';
import PixelBar from './pixel/PixelBar';

const PASO = 10;
const acotar = (valor) => Math.max(0, Math.min(100, Math.round(valor / PASO) * PASO));

// Barra de volumen de 0 a 100 % en pasos de 10, sin librerías: se toca o se arrastra sobre la barra,
// o se usan los botones − y +. Con lector de pantalla es "ajustable" (deslizar arriba o abajo).
export function BarraVolumen({ valor, onCambiar, deshabilitada = false }) {
  const [ancho, setAncho] = useState(0);
  const desdeToque = (evento) => {
    if (!ancho || deshabilitada) return;
    onCambiar(acotar((evento.nativeEvent.locationX / ancho) * 100));
  };
  const cambiar = (delta) => !deshabilitada && onCambiar(acotar(valor + delta));

  return (
    <View style={[styles.fila, deshabilitada && styles.apagada]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Bajar volumen" disabled={deshabilitada || valor <= 0} style={styles.boton} onPress={() => cambiar(-PASO)}>
        <AppIcon name="volume-minus" size={22} color={theme.colors.textoPrimario} />
      </Pressable>
      <View
        style={styles.zona}
        onLayout={(evento) => setAncho(evento.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !deshabilitada}
        onMoveShouldSetResponder={() => !deshabilitada}
        onResponderGrant={desdeToque}
        onResponderMove={desdeToque}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Volumen"
        accessibilityValue={{ min: 0, max: 100, now: valor, text: `${valor} %` }}
        accessibilityState={{ disabled: deshabilitada }}
        aria-disabled={deshabilitada}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(evento) => cambiar(evento.nativeEvent.actionName === 'increment' ? PASO : -PASO)}
      >
        {/* La barra solo dibuja: el toque lo recibe la zona de 44 pt que la rodea. */}
        <View pointerEvents="none" style={styles.barra}>
          <PixelBar value={valor / 100} segments={10} color="acento" height={14} />
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Subir volumen" disabled={deshabilitada || valor >= 100} style={styles.boton} onPress={() => cambiar(PASO)}>
        <AppIcon name="volume-plus" size={22} color={theme.colors.textoPrimario} />
      </Pressable>
      <Text style={styles.porcentaje}>{valor} %</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8], marginTop: theme.spacing[12] },
  apagada: { opacity: 0.5 },
  boton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficieAlta },
  zona: { flex: 1, minHeight: 44, justifyContent: 'center' },
  barra: { width: '100%' },
  porcentaje: { minWidth: 48, textAlign: 'right', color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
});
