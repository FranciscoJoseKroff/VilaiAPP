import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { theme } from '../../../theme';
import { useGame } from '../../context/GameContext';
import { datosConstruccion } from '../../game/construccion';
import { describirEdificio } from '../../game/format';
import { useEscapeWeb } from '../../hooks/useEscapeWeb';
import { useEscritorio } from '../../hooks/useEscritorio';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { globo } from '../../utils/globo';
import { TarjetaConstruccion } from '../BuildingCard';
import { AppIcon } from '../icons';
import { PanelLateral } from '../PanelLateral';

// Ficha de un edificio al tocarlo en la escena: la misma tarjeta de Construir, para mejorarlo ahí mismo.
export function EdificioBottomSheet({ tipoId, onClose }) {
  const game = useGame();
  const escritorio = useEscritorio();
  const reducido = useReducedMotion();
  const item = datosConstruccion(game.aldea, game.catalogo, game.costosMejora).find((edificio) => edificio.id === tipoId);
  // Otra aldea (escenario, visitante o vuelta a la real) o un edificio que ya no está: se cierra.
  const [sesion] = useState(game.sesionAldea);
  const vigente = Boolean(item?.existente) && sesion === game.sesionAldea;
  useEffect(() => { if (!vigente) onClose(); }, [vigente, onClose]);
  useEscapeWeb(vigente && !escritorio, onClose);
  if (!vigente) return null;

  const contenido = (
    <>
      <View style={styles.cabecera}>
        <Text style={styles.descripcion}>{item.info.descripcion || describirEdificio(item.info)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar la ficha del edificio" ref={globo('Cerrar')} style={styles.cerrar} onPress={onClose}>
          <AppIcon name="close" size={24} color={theme.colors.textoPrimario} />
        </Pressable>
      </View>
      <TarjetaConstruccion item={item} />
    </>
  );

  if (escritorio) return <PanelLateral clave={tipoId} etiqueta={item.info.nombre} onClose={onClose}>{contenido}</PanelLateral>;
  return (
    <Modal visible transparent animationType={reducido ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={styles.fondo}>
        <Pressable accessible={false} tabIndex={-1} style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View entering={reducido ? undefined : FadeInDown.duration(220)} style={styles.hoja}>
          <ScrollView contentContainerStyle={styles.contenido}>{contenido}</ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  hoja: { width: '100%', maxWidth: 640, maxHeight: '80%', alignSelf: 'center', backgroundColor: theme.colors.superficie, borderTopLeftRadius: theme.radius[16], borderTopRightRadius: theme.radius[16], borderWidth: 1, borderColor: theme.colors.borde },
  contenido: { padding: theme.spacing[16] },
  cabecera: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing[8], marginBottom: theme.spacing[12] },
  descripcion: { flex: 1, color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, lineHeight: 22 },
  cerrar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
