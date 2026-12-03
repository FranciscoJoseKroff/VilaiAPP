import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { arbolLinaje } from '../game/linaje';
import { NOMBRES_ETAPA, etapaVida } from '../game/cicloVida';
import { AvatarAldeano } from '../components/AvatarAldeano';
import { AppIcon } from '../components/icons';
import { cantidad } from '../game/format';
export { ErrorPantalla as ErrorBoundary } from '../components/ErrorBoundaryGlobal';

// Más allá de esta profundidad la sangría deja de crecer, para que no se aplaste en un teléfono.
const SANGRIA_MAXIMA = 5;

function detallePersona(persona) {
  if (!persona.vivo) return `Murió el año ${persona.fallecioAnio}, a los ${cantidad(persona.edadAnios, 'año', 'años')}`;
  return `${cantidad(persona.edadAnios, 'año', 'años')} · ${NOMBRES_ETAPA[etapaVida(persona)]}`;
}

function Rama({ nodo, profundidad }) {
  const { persona, otrosPadres, hijos } = nodo;
  const textoPadres = profundidad > 0 && otrosPadres.length ? ` · con ${otrosPadres.join(' y ')}` : '';
  return (
    <View style={profundidad > 0 && profundidad <= SANGRIA_MAXIMA ? styles.hijo : null}>
      <View
        accessible
        // La sangría no se ve con lector de pantalla: la generación va en la etiqueta.
        accessibilityLabel={`${persona.nombre}${persona.vivo ? '' : ', fallecido'}, generación ${profundidad + 1}. ${detallePersona(persona)}${textoPadres}`}
        style={styles.persona}
      >
        <AvatarAldeano aldeano={persona.vivo ? persona : { _id: persona.linajeId, nombre: persona.nombre }} size={36} />
        <View style={styles.copy}>
          <Text style={[styles.nombre, !persona.vivo && styles.textoDifunto]}>
            {persona.nombre}{persona.vivo ? '' : ' ✝'}
          </Text>
          <Text style={styles.detalle}>{detallePersona(persona)}{textoPadres}</Text>
        </View>
      </View>
      {hijos.map((hijo) => <Rama key={hijo.persona.linajeId} nodo={hijo} profundidad={profundidad + 1} />)}
    </View>
  );
}

export default function LinajeScreen() {
  const game = useGame();
  const arbol = arbolLinaje(game.aldea);
  const vivos = game.aldea?.aldeanos?.length || 0;
  const difuntos = game.aldea?.difuntos?.length || 0;
  const familias = arbol.filter((rama) => rama.hijos.length);
  const sinDescendencia = arbol.filter((rama) => !rama.hijos.length);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" style={styles.backButton} onPress={() => router.back()}>
          <AppIcon name="arrow-left" size={20} color={theme.colors.acento} />
          <Text style={styles.backText}>Volver</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Linaje</Text>
        <Text style={styles.subtitle}>
          {vivos} {vivos === 1 ? 'vivo' : 'vivos'} · {difuntos} {difuntos === 1 ? 'fallecido' : 'fallecidos'}. Cada hijo aparece bajo su primer padre; el otro se nombra al lado.
        </Text>

        {familias.length ? familias.map((rama) => (
          <View key={rama.persona.linajeId} style={styles.card}>
            <Rama nodo={rama} profundidad={0} />
          </View>
        )) : (
          <Text style={styles.empty}>Aún no nace nadie en la aldea. Cuando dos adultos tengan un hijo, su familia aparecerá aquí.</Text>
        )}

        {sinDescendencia.length ? (
          <View style={styles.card}>
            <Text style={styles.section}>Sin descendencia</Text>
            {sinDescendencia.map((rama) => <Rama key={rama.persona.linajeId} nodo={rama} profundidad={0} />)}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.colors.fondo },
  container: { width: '100%', maxWidth: 960, alignSelf: 'center', padding: theme.spacing[16], paddingBottom: theme.spacing[32], gap: theme.spacing[12] },
  backButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 44, paddingHorizontal: 8 },
  backText: { color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  title: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.large, fontWeight: theme.typography.weights.heavy },
  subtitle: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, lineHeight: 22 },
  card: { padding: theme.spacing[12], borderRadius: theme.radius[16], borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficie },
  section: { color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold, marginBottom: 4 },
  hijo: { marginLeft: 10, paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: theme.colors.borde },
  persona: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 4 },
  copy: { flex: 1 },
  nombre: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  textoDifunto: { color: theme.colors.textoSecundario },
  detalle: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small, lineHeight: 19 },
  empty: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, textAlign: 'center', padding: theme.spacing[16] },
});
