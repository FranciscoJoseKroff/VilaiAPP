import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import { CARACTERES } from '../game/caracter';

// Carácter del aldeano (`aldeano.rasgos`): fichas con el nombre y una línea con el efecto de cada rasgo.
// No confundir con la especialidad (`aldeano.rasgo`), que se muestra aparte.
export function CaracterAldeano({ aldeano, catalogo }) {
  const catalogoCaracter = catalogo?.caracteresAldeano || CARACTERES;
  const rasgos = (Array.isArray(aldeano?.rasgos) ? aldeano.rasgos : []).map((id) => catalogoCaracter[id]).filter(Boolean);
  if (!rasgos.length) return null;
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.title}>Carácter</Text>
      <View style={styles.fichas}>
        {rasgos.map((rasgo) => (
          <View key={rasgo.nombre} style={styles.ficha} accessible accessibilityLabel={`${rasgo.nombre}: ${rasgo.descripcion}`}>
            <Text style={styles.fichaTexto}>{rasgo.nombre}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.detalle}>{rasgos.map((rasgo) => rasgo.descripcion).join(' ')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: theme.spacing[12], gap: 6 },
  title: { color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  fichas: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing[8] },
  ficha: { backgroundColor: theme.colors.superficieAlta, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 6 },
  fichaTexto: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.small, fontWeight: theme.typography.weights.bold },
  detalle: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small, lineHeight: 20 },
});
