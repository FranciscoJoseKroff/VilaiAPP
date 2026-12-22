import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { cantidad } from '../game/format';
import { relevoDe, textoTuFamilia } from '../game/herederos';
import { idDe } from '../game/linaje';
import { MINIMO_PERSONAS, personaDelAnio } from '../game/personaDelAnio';
import { AvatarAldeano } from './AvatarAldeano';
import { AppIcon } from './icons';
import PixelButton from './pixel/PixelButton';
import PixelPanel from './pixel/PixelPanel';

// La persona del año se elige una vez y se mantiene hasta el año siguiente, aunque la aldea cambie cada segundo.
// Se vuelve a elegir si cambia la aldea, si llega la tercera persona o si la elegida ya no está (partida importada).
function usePersonaDelAnio({ aldea, sesionAldea }) {
  const [guardada, setGuardada] = useState({ clave: '', hoy: null });
  const clave = `${sesionAldea}:${aldea.ciclo?.dia}:${aldea.aldeanos.length >= MINIMO_PERSONAS}`;
  const sigue = !guardada.hoy || aldea.aldeanos.some((aldeano) => idDe(aldeano) === guardada.hoy.persona.linajeId);
  if (guardada.clave === clave && sigue) return guardada.hoy;
  const hoy = personaDelAnio(aldea);
  setGuardada({ clave, hoy });
  return hoy;
}

function Fila({ titulo, linajeId, texto, seguida = false, onAbrir }) {
  const { aldeanos } = useGame().aldea;
  const indice = aldeanos.findIndex((aldeano) => idDe(aldeano) === linajeId);
  const aldeano = aldeanos[indice];
  const nombre = `${aldeano.nombre}, ${cantidad(Number(aldeano.edadAnios ?? 18), 'año', 'años')}`;
  return (
    <View>
      <Text accessibilityRole="header" style={styles.titulo}>{titulo}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${titulo}. ${nombre}. ${texto}`}
        accessibilityHint="Abre su ficha"
        style={({ pressed, hovered }) => [styles.fila, (pressed || hovered) && styles.presionada]}
        onPress={() => onAbrir(aldeano, indice)}
      >
        <AvatarAldeano aldeano={aldeano} indice={indice} size={48} />
        <View style={styles.textos}>
          <Text style={styles.nombre}>{seguida ? <><AppIcon name="star" size={16} color={theme.colors.acento} />{' '}</> : null}{nombre}</Text>
          <Text style={styles.texto}>{texto}</Text>
        </View>
        <AppIcon name="chevron-right" size={22} color={theme.colors.textoSecundario} />
      </Pressable>
    </View>
  );
}

function FamiliaTerminada({ nombre }) {
  const { seguirFamilia } = useGame();
  return (
    <View>
      <Text accessibilityRole="header" style={styles.titulo}>La familia de {nombre}</Text>
      <Text style={styles.texto}>Su historia queda en el árbol familiar.</Text>
      <View style={styles.botones}>
        <PixelButton variant="secundario" onPress={() => router.push('/linaje')}>Ver árbol</PixelButton>
        <PixelButton variant="secundario" onPress={() => seguirFamilia(null)}>Entendido</PixelButton>
      </View>
    </View>
  );
}

// Panel de la pestaña Aldeanos: la familia que se sigue (si hay) y la persona del año. `onAbrir(aldeano, indice)`.
export function HoyEnLaAldea({ onAbrir }) {
  const game = useGame();
  const { aldea } = game;
  const hoy = usePersonaDelAnio(game);
  if (aldea.aldeanos.length < MINIMO_PERSONAS) return null;
  const relevo = relevoDe(aldea, aldea.favorito);
  if (!hoy && !relevo) return null;
  const familiar = relevo?.actual;
  const esLaMisma = Boolean(familiar) && familiar.linajeId === hoy?.persona.linajeId;
  return (
    <PixelPanel style={styles.panel}>
      {familiar ? (
        <Fila seguida titulo="Tu familia" linajeId={familiar.linajeId} texto={esLaMisma ? hoy.texto : textoTuFamilia(aldea, familiar)} onAbrir={onAbrir} />
      ) : null}
      {relevo && !familiar ? <FamiliaTerminada nombre={relevo.seguida.nombre} /> : null}
      {relevo && hoy && !esLaMisma ? <View style={styles.separador} /> : null}
      {hoy && !esLaMisma ? <Fila titulo="Hoy en la aldea" linajeId={hoy.persona.linajeId} texto={hoy.texto} onAbrir={onAbrir} /> : null}
    </PixelPanel>
  );
}

const styles = StyleSheet.create({
  panel: { marginBottom: theme.spacing[12] },
  titulo: { ...theme.typography.cuerpoNegrita, color: theme.colors.acento, textTransform: 'uppercase' },
  fila: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: theme.spacing[12], borderRadius: theme.radius[10] },
  presionada: { backgroundColor: theme.colors.superficieAlta },
  textos: { flex: 1, minWidth: 0 },
  nombre: { ...theme.typography.cuerpoNegrita, color: theme.colors.textoPrimario },
  texto: { ...theme.typography.cuerpo, color: theme.colors.textoSecundario },
  separador: { height: 1, marginVertical: theme.spacing[8], backgroundColor: theme.colors.borde },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing[12], marginTop: theme.spacing[8] },
});
