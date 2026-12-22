import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import PixelButton from './pixel/PixelButton';

// Tapa todas las pantallas mientras otra ventana tiene el mando (ver useAldea). Aquí la aldea no avanza ni se guarda.
export function OtraVentana() {
  const { otraVentana, retomarMando } = useGame();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const jugarAqui = async () => {
    setOcupado(true);
    setError('');
    try {
      await retomarMando();
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setOcupado(false);
    }
  };
  // Se monta recién al pausar: en la web, un Modal montado antes quedaría debajo de los que ya estén abiertos.
  if (!otraVentana) return null;
  return (
    <Modal visible animationType="none" onRequestClose={() => {}}>
      <View style={styles.pantalla}>
        <Text accessibilityRole="header" style={styles.titulo}>Tu aldea está abierta en otra ventana</Text>
        <Text style={styles.texto}>Aquí quedó en pausa para no perder tu progreso.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <PixelButton loading={ocupado} accessibilityLabel={ocupado ? 'Abriendo tu aldea aquí' : undefined} onPress={jugarAqui}>Jugar aquí</PixelButton>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing[16], padding: theme.spacing[24], backgroundColor: theme.colors.fondo },
  titulo: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.large, fontWeight: theme.typography.weights.heavy, textAlign: 'center' },
  texto: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, textAlign: 'center' },
  error: { color: theme.colors.peligro, fontSize: theme.typography.sizes.normal, textAlign: 'center' },
});
