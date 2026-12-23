import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { RESOURCE_ICONS, ResourceIcon } from './icons';
import { ResourceChip } from './ResourceChip';
import { formatoCorto } from '../game/format';
import { useGame } from '../context/GameContext';
import { calcularCapacidadesAldea } from '../game/simulation';
import { estacionEn } from '../game/tiempo';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useEscritorio } from '../hooks/useEscritorio';
import { esSubidaNotoria } from '../game/sensacion';

// Primero los recursos del inicio de la partida; los de la cadena del pan quedan al final de la fila.
const ORDEN_RECURSOS = ['madera', 'comida', 'oro', 'hierro', 'trigo', 'harina', 'pan'];

// Fila de recursos siempre visible (HUD de Aldea y encabezado de las demás pestañas).
// Tocar un recurso muestra su detalle: capacidad, tasa y efecto de la estación.
// `antes` y `despues` van a los lados cuando el encabezado es una sola fila (computador y celular acostado).
export function FilaRecursos({ antes, despues }) {
  const game = useGame();
  const [detalleId, setDetalleId] = useState(null);
  const aldea = game.aldea;
  const capacidades = calcularCapacidadesAldea(aldea, game.catalogo);
  const estacion = estacionEn(aldea.ciclo?.segundos || 0);
  const estacionCatalogo = game.catalogo?.estaciones?.[estacion.id === 'otoño' ? 'otono' : estacion.id];
  const recursos = ORDEN_RECURSOS.map((id) => {
    const cantidad = Number(aldea.recursos?.[id] || 0);
    return {
      id,
      cantidad,
      capacidad: Number(capacidades[id] || 0),
      tasa: Math.round((Number(game.produccion[id] || 0) - cantidad) * 10) / 10,
      factorEstacional: estacionCatalogo?.recursos?.[id],
    };
  });
  const detalle = recursos.find((recurso) => recurso.id === detalleId);

  return (
    <>
      <View style={styles.fila}>
        {antes}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.lista} contentContainerStyle={styles.recursos}>
          {recursos.map((recurso) => (
            <PildoraRecurso key={recurso.id} recurso={recurso} activa={recurso.id === detalleId} onPress={() => setDetalleId((actual) => actual === recurso.id ? null : recurso.id)} />
          ))}
        </ScrollView>
        {despues}
      </View>
      {detalle ? (
        <ResourceChip resource={detalle.id} amount={detalle.cantidad} capacity={detalle.capacidad} rate={detalle.tasa} seasonFactor={detalle.factorEstacional} />
      ) : null}
    </>
  );
}

function PildoraRecurso({ recurso, activa, onPress }) {
  const { id, cantidad, capacidad, tasa } = recurso;
  const escritorio = useEscritorio();
  // La ficha «late» (crece y vuelve con rebote) cuando el recurso sube de golpe.
  const reducido = useReducedMotion();
  const escala = useSharedValue(1);
  const anterior = useRef(cantidad);
  useEffect(() => {
    const previo = anterior.current;
    anterior.current = cantidad;
    if (reducido || !esSubidaNotoria(previo, cantidad, tasa)) return;
    escala.set(withSequence(withTiming(1.15, { duration: 90 }), withSpring(1, { damping: 8, stiffness: 300 })));
  }, [cantidad, tasa, reducido, escala]);
  const estiloLatido = useAnimatedStyle(() => ({ transform: [{ scale: escala.value }] }));
  const lleno = capacidad > 0 && cantidad >= capacidad;
  const proporcion = capacidad > 0 ? Math.min(1, cantidad / capacidad) : 0;
  const nombre = RESOURCE_ICONS[id]?.label || id;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${nombre}: ${Math.floor(cantidad)}${capacidad > 0 ? ` de ${Math.floor(capacidad)}` : ''}${lleno ? ', lleno' : ''}. Toca para ver el detalle`}
      accessibilityState={{ expanded: activa }}
      aria-expanded={activa}
      onPress={onPress}
      style={({ pressed, hovered }) => [styles.pildora, lleno && styles.pildoraLlena, (activa || hovered) && styles.pildoraActiva, pressed && styles.presionado]}
    >
      <Animated.View style={[styles.pildoraFila, estiloLatido]}>
        <ResourceIcon resource={id} size={16} />
        {/* «MÁX» y no solo el color rojo: se entiende también con daltonismo. La cantidad sigue en la etiqueta y en el detalle. */}
        <Text style={[styles.cantidad, escritorio && styles.cantidadEscritorio, lleno && styles.cantidadLlena]} numberOfLines={1}>{lleno ? 'MÁX' : formatoCorto(cantidad)}</Text>
      </Animated.View>
      {capacidad > 0 ? (
        <View style={styles.capacidad}>
          <View style={[styles.capacidadRelleno, { width: `${proporcion * 100}%` }, lleno && styles.capacidadLlena]} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8] },
  lista: { flex: 1, minWidth: 0 },
  recursos: { flexGrow: 1, gap: theme.spacing[4] },
  presionado: { transform: [{ translateY: 1 }], opacity: 0.85 },
  // 44 de ancho mínimo: los 7 recursos caben desde 360 px; si hay lugar se reparten.
  pildora: {
    flexGrow: 1,
    flexShrink: 0,
    flexBasis: 44,
    maxWidth: 84,
    height: 44,
    justifyContent: 'center',
    gap: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: theme.colors.borde,
    backgroundColor: theme.colors.fondo,
  },
  pildoraLlena: { borderColor: theme.colors.peligro },
  pildoraActiva: { borderColor: theme.colors.acento, backgroundColor: theme.colors.superficieAlta },
  pildoraFila: { alignItems: 'center' },
  cantidad: { ...theme.typography.cuerpoNegrita, fontSize: 14, lineHeight: 17, color: theme.colors.textoPrimario },
  cantidadEscritorio: { fontSize: 16 },
  cantidadLlena: { color: theme.colors.peligro },
  capacidad: { height: 3, marginHorizontal: 4, backgroundColor: theme.colors.superficieAlta, overflow: 'hidden' },
  capacidadRelleno: { height: '100%', backgroundColor: theme.colors.exito },
  capacidadLlena: { backgroundColor: theme.colors.peligro },
});
