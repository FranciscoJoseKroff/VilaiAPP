import { StyleSheet } from 'react-native';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { idDe } from '../game/linaje';
import { AppIcon } from './icons';
import PixelButton from './pixel/PixelButton';
import { useRecorrido } from './Recorrido';

// Botón de las dos fichas del aldeano: marca a la persona cuya familia se sigue (una sola a la vez).
export function SeguirFamilia({ aldeano }) {
  const { aldea, seguirFamilia } = useGame();
  const { activo: enRecorrido } = useRecorrido();
  if (enRecorrido) return null;
  const id = idDe(aldeano);
  const siguiendo = aldea.favorito === id;
  const texto = siguiendo ? 'Sigues a su familia' : 'Seguir a su familia';

  // Sin aviso aparte: el botón ya cambia de texto y estrella, y en la pestaña Aldeanos la ficha lo tapaba.
  return (
    <PixelButton variant="secundario" selected={siguiendo} accessibilityLabel={texto} style={styles.boton} textStyle={siguiendo ? styles.siguiendo : null} onPress={() => seguirFamilia(siguiendo ? null : id)}>
      <AppIcon name={siguiendo ? 'star' : 'star-outline'} size={20} color={theme.colors.acento} />{`  ${texto}`}
    </PixelButton>
  );
}

const styles = StyleSheet.create({
  boton: { marginTop: theme.spacing[12] },
  siguiendo: { color: theme.colors.acento },
});
