import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import PixelButton from './pixel/PixelButton';

// Cuenta regresiva hasta el próximo reintento (se actualiza cada segundo solo en esta pantalla).
function useSegundosHasta(instante) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!instante) return undefined;
    const intervalo = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(intervalo);
  }, [instante]);
  return instante ? Math.max(0, Math.ceil((instante - ahora) / 1000)) : 0;
}

const MENSAJES_CONEXION = {
  despertando: 'Despertando la aldea… El servidor gratuito puede tardar hasta un minuto la primera vez.',
  sinRed: 'No hay conexión con Vilai. Revisa tu internet.',
  error: 'No se pudo cargar el juego. Inténtalo más tarde.',
};

export function LoadingVilai({ message, conexion }) {
  const segundos = useSegundosHasta(conexion?.reintentaEn);
  const texto = message || MENSAJES_CONEXION[conexion?.tipo];
  return (
    <SafeAreaView style={styles.center} edges={['top', 'bottom']}>
      <View style={styles.brandMark}>
        <Text style={styles.brandText}>VILAI</Text>
        <ActivityIndicator color={theme.colors.acento} />
        {texto ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.loadingMessage}>{texto}</Text> : null}
        {conexion?.reintentar ? (
          <>
            <Text style={styles.loadingMessage}>{segundos ? `Reintentando en ${segundos} s.` : 'Reintentando…'}</Text>
            <PixelButton variant="secundario" onPress={conexion.reintentar} accessibilityLabel="Reintentar la conexión ahora">Reintentar ahora</PixelButton>
          </>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo },
  brandMark: { alignItems: 'center', gap: theme.spacing[16] },
  brandText: { color: theme.colors.acento, fontSize: theme.typography.sizes.hero, fontWeight: theme.typography.weights.heavy, letterSpacing: 6 },
  loadingMessage: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, textAlign: 'center', maxWidth: 320 },
});
