import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { theme } from '../../theme';
import { AppIcon } from './icons';
import { CostChips } from './CostChips';
import PixelPanel from './pixel/PixelPanel';
import PixelButton from './pixel/PixelButton';
import GameIcon from './GameIcon';
import { useReducedMotion } from '../hooks/useReducedMotion';

export const ICONOS_EVENTO = { bestias: 'paw', helada: 'snowflake', recaudador: 'cash', incendio: 'fire' };
export const TITULOS_EVENTO = { bestias: 'Bestias en el lindero', helada: 'Helada invernal', recaudador: 'Recaudador del camino', incendio: 'Incendio' };

// Quien estaba tocando la pantalla cuando llegó el invierno respondía sin leer.
const IGNORAR_TOQUES_MS = 600;
const ALTO_BAJO = 480;

export function EventoModal({ evento, tipo, recursos, puedeDefender, onDefender, onAceptar, visible }) {
  const costo = evento?.costoDefensa || {};
  const reducido = useReducedMotion();
  const [entrada] = useState(() => new Animated.Value(0));

  const { width, height } = useWindowDimensions();
  const bajo = height < ALTO_BAJO;
  const aceptaToques = useRef(false);
  const alTocar = (accion) => () => { if (aceptaToques.current) accion(); };

  useEffect(() => {
    if (!visible) return undefined;
    const temporizador = setTimeout(() => { aceptaToques.current = true; }, IGNORAR_TOQUES_MS);
    return () => {
      clearTimeout(temporizador);
      aceptaToques.current = false;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    entrada.setValue(reducido ? 1 : 0);
    if (reducido) return;
    Animated.spring(entrada, { toValue: 1, tension: 80, friction: 10, useNativeDriver: true }).start();
  }, [entrada, visible, reducido]);

  if (!evento) return null;
  const consecuenciaAceptar = tipo === 'incendio'
    ? 'Daño en aserraderos y graneros.'
    : tipo === 'helada'
    ? 'Daño en granjas y hornos.'
    : tipo === 'bestias'
      ? 'Daño en edificios y posible pérdida de integridad.'
      : `Pérdida de hasta ${evento.perdidaMadera || 15} de madera.`;

  return (
    <Modal visible={visible} transparent animationType={reducido ? 'none' : 'fade'}>
      <View style={styles.overlay}>
        <Animated.View style={{ width: '100%', maxWidth: bajo ? 640 : 440, maxHeight: '100%', transform: [{ translateY: entrada.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }, { scale: entrada }] }}>
          <PixelPanel variant="elevada" style={[styles.modal, bajo && styles.modalBajo]}>
            {/* Solo se desplaza el texto: los botones quedan siempre a la vista. */}
            <ScrollView style={styles.contenido} contentContainerStyle={styles.contenidoInterior}>
            {bajo ? null : <View style={styles.icono}>
              {tipo === 'incendio'
                ? <GameIcon id="burningEmbers" size={32} color={theme.colors.aviso} />
                : <AppIcon name={ICONOS_EVENTO[tipo] || 'weather-lightning'} size={32} color={theme.colors.aviso} />}
            </View>}
            {/* tabIndex -1: al abrirse, el foco cae en el título y no en «Defender». */}
            <Text accessibilityRole="header" tabIndex={-1} style={styles.titulo}>{evento.nombre || TITULOS_EVENTO[tipo] || tipo}</Text>
            <Text style={styles.descripcion}>{tipo === 'recaudador' ? 'El recaudador exige tributo antes de continuar por el camino.' : evento.descripcion || 'Una amenaza obliga a la aldea a tomar una decisión.'}</Text>

            <View style={[styles.opciones, bajo && width > height && styles.opcionesEnFila]}>
            <View style={[styles.opcion, bajo && width > height && styles.opcionEnFila]}>
              <Text style={styles.opcionTitulo}>Defender la aldea</Text>
              <Text style={styles.opcionConsecuencia}>Evita el daño a cambio de recursos.</Text>
              {Object.keys(costo).length > 0 ? <CostChips resources={costo} available={recursos} compact /> : null}
            </View>
            <View style={[styles.opcion, bajo && width > height && styles.opcionEnFila]}>
              <Text style={styles.opcionTitulo}>Aceptar las consecuencias</Text>
              <Text style={styles.consecuencia}>{consecuenciaAceptar}</Text>
            </View>
            </View>
            </ScrollView>

            <View style={styles.botones}>
              <PixelButton disabled={!puedeDefender} variant="primario" style={styles.boton} onPress={alTocar(onDefender)}>Defender</PixelButton>
              <PixelButton variant="secundario" style={styles.boton} onPress={alTocar(onAceptar)}>No defender</PixelButton>
            </View>
          </PixelPanel>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: theme.spacing[16], backgroundColor: 'rgba(0,0,0,0.68)' },
  modal: { width: '100%', borderRadius: theme.radius[16], borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficie, padding: theme.spacing[16], flexShrink: 1 },
  modalBajo: { padding: theme.spacing[12] },
  contenido: { flexGrow: 0, flexShrink: 1 },
  contenidoInterior: { alignItems: 'center' },
  opciones: { width: '100%' },
  opcionesEnFila: { flexDirection: 'row', gap: theme.spacing[8] },
  opcionEnFila: { flex: 1, width: undefined },
  icono: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.superficieAlta, marginBottom: theme.spacing[12] },
  titulo: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.large, fontWeight: theme.typography.weights.heavy, textAlign: 'center', ...Platform.select({ web: { outlineStyle: 'none' } }) },
  descripcion: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, textAlign: 'center', marginTop: theme.spacing[8] },
  opcion: { width: '100%', borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.borde, padding: theme.spacing[12], marginTop: theme.spacing[12] },
  opcionTitulo: { color: theme.colors.textoPrimario, fontWeight: theme.typography.weights.bold },
  opcionConsecuencia: { color: theme.colors.textoSecundario, fontSize: 14, marginTop: 4 },
  consecuencia: { color: theme.colors.aviso, fontSize: 14, marginTop: 4 },
  botones: { flexDirection: 'row', gap: theme.spacing[8], width: '100%', marginTop: theme.spacing[16] },
  boton: { flex: 1 },
});
