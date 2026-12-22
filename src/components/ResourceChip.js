import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { RESOURCE_ICONS } from './icons';

const entero = (valor) => Math.floor(Number(valor) || 0).toLocaleString('es-CL');

// Detalle de un recurso en una franja: la ficha de arriba ya muestra el ícono y la barra.
export const ResourceChip = memo(function ResourceChip({ resource, amount = 0, capacity, rate = 0, seasonFactor }) {
  const capacidad = Number(capacity) || 0;
  const lleno = capacidad > 0 && amount >= capacidad;
  const factorEstacional = Number(seasonFactor ?? 1);
  const tasa = `${rate >= 0 ? '+' : ''}${Number(rate).toFixed(1).replace('.', ',')}/s`;
  return (
    <View style={styles.franja}>
      <Text style={styles.texto}>
        <Text style={styles.nombre}>{RESOURCE_ICONS[resource]?.label || resource}</Text>
        {` ${entero(amount)}${capacidad > 0 ? ` de ${entero(capacidad)}` : ''} · `}
        <Text style={lleno ? styles.lleno : styles.tasa}>{lleno ? 'Lleno' : tasa}</Text>
        {factorEstacional === 1 ? null : (
          <Text style={factorEstacional > 1 ? styles.tasa : styles.baja}>{factorEstacional > 1 ? ' · ▲ por la estación' : ' · ▼ por la estación'}</Text>
        )}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  franja: { minHeight: 32, justifyContent: 'center' },
  texto: { ...theme.typography.cuerpo, color: theme.colors.textoPrimario },
  nombre: { ...theme.typography.cuerpoNegrita },
  tasa: { color: theme.colors.exito },
  baja: { color: theme.colors.aviso },
  lleno: { color: theme.colors.peligro },
});
