import React, { memo, useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PARTICULAS_AMBIENTALES_BASE } from '../../game/calidadGrafica';
import { theme } from '../../../theme';

// El doble de la base: la nevada fuerte usa más copos que el invierno despejado.
const PARTICULAS = Array.from({ length: PARTICULAS_AMBIENTALES_BASE * 2 }, (_, indice) => ({
  left: 4 + ((indice * 47) % 92),
  delay: (indice * 370) % 2600,
  duration: 3200 + (indice * 230) % 2800,
  drift: indice % 2 === 0 ? 18 : -18,
  size: 3 + (indice % 3),
}));

const ESTILOS_ESTACION = {
  primavera: { color: '#f2b09a', opacity: 0.8, rotacion: 70 },
  verano: { color: '#fff2e8', opacity: 0.18, rotacion: 0 },
  otoño: { color: '#c89558', opacity: 0.9, rotacion: 45 },
  invierno: { color: '#f2ecd8', opacity: 0.95, rotacion: 0 },
};
// En la web, Animated.loop con useNativeDriver da una sola vuelta.
const NATIVO = Platform.OS !== 'web';
// Lluvia (clima de src/game/clima.js): gotas finas y rápidas, en cualquier estación.
const ESTILO_LLUVIA = { color: theme.colors.escena.primavera.aguaLuz, opacity: 0.7, rotacion: 0 };

// Alto de caída con el que se eligieron las duraciones; en una pantalla más alta tardan más, no caen más rápido.
const CAIDA_BASE = 440;

function Particula({ particle, estacion, lluvia, reducidas, caida }) {
  const [progreso] = useState(() => new Animated.Value(0));
  const estilo = lluvia ? ESTILO_LLUVIA : ESTILOS_ESTACION[estacion] || ESTILOS_ESTACION.verano;
  // La lluvia cae tres veces más rápido y casi recta.
  const duracion = Math.round((lluvia ? particle.duration / 3 : particle.duration) * caida / CAIDA_BASE);
  const deriva = lluvia ? particle.drift / 6 : particle.drift;

  useEffect(() => {
    if (reducidas || (estacion === 'verano' && !lluvia)) return undefined;
    progreso.setValue(0);
    // La espera va dentro del timing: en la web, un loop con sequence no vuelve al inicio y todo quedaba congelado.
    const animacion = Animated.loop(Animated.timing(progreso, { toValue: 1, duration: duracion, delay: particle.delay, easing: Easing.linear, useNativeDriver: NATIVO }));
    animacion.start();
    return () => animacion.stop();
  }, [particle.delay, duracion, progreso, estacion, lluvia, reducidas]);

  const translateY = progreso.interpolate({ inputRange: [0, 1], outputRange: [-24, caida] });
  const translateX = progreso.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, deriva, -deriva * 0.6] });
  const rotate = progreso.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${estilo.rotacion * 4}deg`] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.particula, {
        left: `${particle.left}%`,
        width: lluvia ? 1.5 : particle.size,
        height: lluvia ? particle.size * 3 : estacion === 'otoño' ? particle.size * 0.65 : particle.size,
        borderRadius: lluvia || estacion === 'otoño' ? 1 : particle.size / 2,
        backgroundColor: estilo.color,
        opacity: estilo.opacity,
        transform: [{ translateX }, { translateY }, { rotate }],
      }]}
    />
  );
}

// `clima` viene de climaDe (src/game/clima.js): con lluvia caen gotas; con nevada, el doble de copos.
function ParticulasAmbienteComponent({ estacion, clima = 'despejado', enabled = true, ahorroBateria = false, cantidad = PARTICULAS_AMBIENTALES_BASE }) {
  const { height } = useWindowDimensions();
  const lluvia = clima === 'lluvia';
  if (!enabled || ahorroBateria || (estacion === 'verano' && !lluvia)) return null;
  const total = clima === 'nevada' ? cantidad * 2 : cantidad;
  return (
    <View pointerEvents="none" style={styles.contenedor}>
      {PARTICULAS.slice(0, Math.max(0, Math.min(PARTICULAS.length, total))).map((particle, indice) => (
        <Particula key={`${clima}-${indice}`} particle={particle} estacion={estacion} lluvia={lluvia} reducidas={ahorroBateria} caida={height} />
      ))}
    </View>
  );
}

export const ParticulasAmbiente = memo(ParticulasAmbienteComponent);

const styles = StyleSheet.create({
  contenedor: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  particula: { position: 'absolute', top: 12 },
});
