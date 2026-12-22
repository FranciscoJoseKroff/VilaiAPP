import { useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { useHapticsFeedback } from '../context/HapticsContext';
import { OPCIONES_PREGON, avisoPregon, hayAdultos, textoResultado, textoVigente } from '../game/pregon';
import { AppIcon } from './icons';

// Sección «El pregón» de PanelMetas: pide un oficio a toda la aldea y cada aldeano decide si hace caso.
export function Pregon({ onElegir }) {
  const { aldea, anunciarPregon } = useGame();
  const haptics = useHapticsFeedback();
  const [resultado, setResultado] = useState(null);
  if (!hayAdultos(aldea)) return null;
  const vigente = aldea.pregon ?? null;

  function elegir(oficio) {
    const respuesta = anunciarPregon(oficio);
    if (!respuesta) return; // Ya sonaba ese, o es un doble toque.
    const texto = textoResultado({ ...aldea, pregon: oficio }, respuesta);
    setResultado(texto);
    haptics.light();
    // iOS no tiene regiones vivas; en Android y web lo anuncia accessibilityLiveRegion.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
    onElegir?.(respuesta);
  }

  return (
    <View style={styles.seccion}>
      <View style={styles.encabezado}>
        <AppIcon name="bullhorn" size={20} color={theme.colors.acento} />
        <Text accessibilityRole="header" style={styles.titulo}>El pregón</Text>
      </View>
      <Text style={styles.detalle}>Pide qué hace falta. Cada uno decide si hace caso.</Text>
      {/* Arriba de las opciones: debajo quedaba fuera de la vista en teléfonos. */}
      <Text accessibilityLiveRegion="polite" style={styles.resultado}>{resultado ?? textoVigente(aldea)}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="El pregón" style={styles.opciones}>
        {OPCIONES_PREGON.map(({ oficio, nombre, icono }) => {
          const elegida = vigente === oficio;
          const aviso = avisoPregon(aldea, oficio);
          const apagada = Boolean(aviso?.impide);
          return (
            <Pressable
              key={nombre}
              accessibilityRole="radio"
              // aria-checked y no accessibilityState: react-native-web ignora el segundo.
              aria-checked={elegida}
              accessibilityLabel={aviso ? `${nombre}. ${aviso.texto}` : nombre}
              disabled={apagada}
              style={({ pressed }) => [styles.opcion, elegida && styles.elegida, apagada && styles.apagada, pressed && styles.presionada]}
              onPress={() => elegir(oficio)}
            >
              <AppIcon name={apagada ? 'lock-outline' : icono} size={22} color={elegida ? theme.colors.acento : theme.colors.textoSecundario} />
              <View style={styles.textos}>
                <Text style={[styles.nombre, apagada && styles.nombreApagado]}>{nombre}</Text>
                {aviso ? <Text style={styles.detalle}>{aviso.texto}</Text> : null}
              </View>
              {elegida ? (
                <View style={styles.marca}>
                  <AppIcon name="check-circle" size={20} color={theme.colors.acento} />
                  <Text style={styles.marcaTexto}>Elegido</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  seccion: { marginTop: theme.spacing[16], gap: theme.spacing[8] },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8] },
  titulo: { ...theme.typography.cuerpoNegrita, color: theme.colors.acento },
  detalle: { ...theme.typography.cuerpo, color: theme.colors.textoSecundario },
  opciones: { gap: theme.spacing[8] },
  opcion: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing[12], paddingHorizontal: theme.spacing[12], paddingVertical: theme.spacing[8], borderRadius: theme.radius[10], borderWidth: 2, borderColor: theme.colors.bordeCampo, backgroundColor: theme.colors.superficieAlta },
  elegida: { borderColor: theme.colors.acento },
  apagada: { borderStyle: 'dashed', backgroundColor: theme.colors.superficie },
  presionada: { backgroundColor: theme.colors.borde },
  textos: { flex: 1, minWidth: 0 },
  nombre: { ...theme.typography.cuerpoNegrita, color: theme.colors.textoPrimario },
  nombreApagado: { color: theme.colors.textoSecundario },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  marcaTexto: { ...theme.typography.cuerpoNegrita, color: theme.colors.acento },
  resultado: { ...theme.typography.cuerpo, color: theme.colors.textoPrimario },
});
