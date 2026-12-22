import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { theme } from '../../theme';
import { useAcostado } from '../hooks/useAcostado';
import { useEscritorio } from '../hooks/useEscritorio';
import { FilaRecursos } from './FilaRecursos';

// Franja superior de las pestañas Aldeanos, Construir e Investigación: título y recursos siempre
// visibles, con el mismo estilo que el HUD de Aldea. A la derecha queda libre el espacio de los
// botones de metas y ajustes, que (tabs)/_layout dibuja en posición absoluta.
export function EncabezadoPestana({ titulo, detalle }) {
  const { width } = useWindowDimensions();
  const escritorio = useEscritorio();
  const acostado = useAcostado();
  const unaFila = escritorio || acostado;
  const textos = (
    <>
      <Text accessibilityRole="header" style={[styles.titulo, width < 360 && styles.tituloAngosto]} numberOfLines={1}>{titulo}</Text>
      {detalle ? <Text style={styles.detalle}>{detalle}</Text> : null}
    </>
  );
  return (
    <Franja>
      {unaFila ? null : <View style={styles.filaTitulo}>{textos}</View>}
      <FilaRecursos
        antes={unaFila ? <View style={escritorio && styles.columnaEscritorio}>{textos}</View> : null}
        despues={unaFila ? <View style={styles.lugarBotones} /> : null}
      />
    </Franja>
  );
}

// Fondo, relleno y borde inferior compartidos con HudAldea: 58 px de alto en una fila y 64 en computador.
export function Franja({ children }) {
  const { width } = useWindowDimensions();
  const escritorio = useEscritorio();
  return <View style={[styles.franja, width < 340 && styles.franjaAngosta, escritorio && styles.franjaEscritorio]}>{children}</View>;
}

// Ancho del primer bloque en computador, igual en todas las pestañas para que los recursos no se muevan.
export const ANCHO_BLOQUE = 248;

const styles = StyleSheet.create({
  franja: {
    gap: theme.spacing[4],
    paddingHorizontal: theme.spacing[12],
    paddingVertical: 6,
    backgroundColor: theme.colors.superficie,
    borderBottomWidth: 2,
    borderBottomColor: theme.colors.troncoOscuro,
  },
  franjaAngosta: { paddingHorizontal: theme.spacing[8] },
  franjaEscritorio: { paddingVertical: 9 },
  // flexWrap: en teléfonos angostos el detalle baja a otra línea en vez de cortar el título («Aldean…»).
  filaTitulo: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: theme.spacing[8], paddingRight: 104 },
  columnaEscritorio: { width: ANCHO_BLOQUE },
  lugarBotones: { width: 96 },
  titulo: { fontFamily: theme.typography.titulo.fontFamily, fontSize: 16, lineHeight: 24, color: theme.colors.textoPrimario },
  tituloAngosto: { fontSize: 14 },
  detalle: { ...theme.typography.cuerpo, lineHeight: 20, color: theme.colors.textoSecundario },
});
