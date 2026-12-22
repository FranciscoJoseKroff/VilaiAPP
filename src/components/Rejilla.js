import { Children } from 'react';
import { StyleSheet, View } from 'react-native';
import { theme } from '../../theme';

// Celda con ancho en porcentaje y separación por dentro: la última fila incompleta no se estira.
export function Celda({ columnas, children }) {
  return <View style={[styles.celda, { width: `${100 / columnas}%` }]}>{children}</View>;
}

// Con una columna devuelve los hijos tal cual: en celular el diseño no cambia.
export function Rejilla({ columnas, children }) {
  if (columnas === 1) return children;
  return <View style={styles.rejilla}>{Children.map(children, (hijo) => <Celda columnas={columnas}>{hijo}</Celda>)}</View>;
}

const styles = StyleSheet.create({
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -theme.spacing[12] / 2 },
  celda: { paddingHorizontal: theme.spacing[12] / 2 },
});
