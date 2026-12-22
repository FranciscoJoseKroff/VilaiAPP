import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { theme } from '../../theme';
import { familiaDe } from '../game/linaje';
import { parejaDe } from '../game/cicloVida';
import PixelButton from './pixel/PixelButton';

function nombreConEstado(persona) {
  return persona.vivo ? persona.nombre : `${persona.nombre} ✝`;
}

// Sección "Familia" de la hoja del aldeano: padres, hijos y acceso al árbol completo.
export function FamiliaAldeano({ aldea, aldeano, onVerLinaje }) {
  if (!aldeano) return null;
  const { padres, hijos } = familiaDe(aldea, aldeano);
  const pareja = parejaDe(aldea.aldeanos, aldeano);
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.title}>Familia</Text>
      <Text style={styles.line}>
        <Text style={styles.label}>Padres: </Text>
        {padres.length ? padres.map(nombreConEstado).join(' y ') : 'llegó a la aldea sin familia (fundador de su rama)'}
      </Text>
      {pareja ? <Text style={styles.line}><Text style={styles.label}>Pareja: </Text>{pareja.nombre}</Text> : null}
      <Text style={styles.line}>
        <Text style={styles.label}>Hijos: </Text>
        {hijos.length ? hijos.map(nombreConEstado).join(', ') : 'todavía ninguno'}
      </Text>
      <PixelButton
        variant="secundario"
        style={styles.button}
        accessibilityLabel="Ver el árbol familiar de la aldea"
        onPress={() => {
          onVerLinaje?.();
          router.push('/linaje');
        }}
      >
        Ver árbol familiar
      </PixelButton>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: theme.spacing[16], gap: 6 },
  title: { color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  line: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, lineHeight: 22 },
  label: { color: theme.colors.textoSecundario },
  button: { marginTop: theme.spacing[8], alignSelf: 'flex-start' },
});
