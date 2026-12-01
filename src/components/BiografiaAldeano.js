import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { biografiaDe } from '../game/biografia';

// Sección "Historia" de la hoja del aldeano: su vida contada en frases (ver src/game/biografia.js).
export function BiografiaAldeano({ aldea, aldeano, catalogo }) {
  const frases = biografiaDe(aldea, aldeano, catalogo);
  if (!frases.length) return null;
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.title}>Historia</Text>
      <Text style={styles.texto}>{frases.join(' ')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: theme.spacing[16], gap: 6 },
  title: { color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  texto: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, lineHeight: 24 },
});
