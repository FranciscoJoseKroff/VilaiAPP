import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { theme } from '../../theme';
import { exportarPartida } from '../game/copiaPartida';
import { registrarError } from '../diagnostico/registro';

// Solo exportar: la opción de importar se quitó (mejoras.txt). La ruta POST /api/aldea/importar
// sigue en el servidor por la regla de API aditiva, pero la app ya no la usa.
export function HerramientasPartida({ aldea }) {
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');

  const exportar = async () => {
    setProcesando(true);
    setMensaje('');
    setError('');
    try {
      const json = exportarPartida(aldea);
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = 'vilai-partida.json';
        enlace.click();
        URL.revokeObjectURL(url);
        setMensaje('Se descargó vilai-partida.json.');
      } else {
        await Clipboard.setStringAsync(json);
        setMensaje('Partida copiada al portapapeles.');
      }
    } catch (fallo) {
      registrarError('Exportación de partida', fallo.message);
      setError(fallo.message || 'No se pudo exportar la partida.');
    } finally {
      setProcesando(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Copia de partida</Text>
      <Text style={styles.detail}>Exporta un JSON sin correo ni identificadores personales.</Text>
      <Pressable accessibilityRole="button" disabled={procesando || !aldea} onPress={exportar} style={[styles.button, procesando && styles.disabled]}>
        <Text style={styles.buttonText}>{procesando ? 'Procesando…' : Platform.OS === 'web' ? 'Descargar partida' : 'Copiar partida'}</Text>
      </Pressable>
      {mensaje ? <Text accessibilityRole="status" style={styles.success}>{mensaje}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius[10], backgroundColor: theme.colors.superficie, padding: theme.spacing[16], marginBottom: theme.spacing[16] },
  title: { color: theme.colors.acento, fontWeight: theme.typography.weights.bold, fontSize: theme.typography.sizes.normal },
  detail: { color: theme.colors.textoSecundario, marginTop: theme.spacing[8] },
  button: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius[10], backgroundColor: theme.colors.superficieAlta, padding: theme.spacing[8], marginTop: theme.spacing[12] },
  buttonText: { color: theme.colors.textoPrimario, fontWeight: theme.typography.weights.bold },
  disabled: { opacity: 0.5 },
  success: { color: theme.colors.exito, marginTop: theme.spacing[8] },
  error: { color: theme.colors.peligro, marginTop: theme.spacing[8] },
});
