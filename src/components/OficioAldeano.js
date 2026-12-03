import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import PixelBar from './pixel/PixelBar';
import {
  BONO_EXPERIENCIA_POR_NIVEL,
  NIVELES_OFICIO,
  OFICIOS_EXPERIENCIA,
  etapaVida,
  experienciaEn,
  nivelOficio,
} from '../game/cicloVida';
import { cantidad } from '../game/format';

const NOMBRES = { lenador: 'Leñador', agricultor: 'Agricultor', minero: 'Minero', guardia: 'Guardia' };

// Experiencia por oficio (ver nivelOficio en game/cicloVida.js): el oficio actual primero, con la barra
// hasta el siguiente nivel; debajo, en una línea, los otros oficios que ya practicó.
export function OficioAldeano({ aldeano }) {
  if (!aldeano || etapaVida(aldeano) === 'nino') return null;
  const actual = OFICIOS_EXPERIENCIA.includes(aldeano.trabajo) ? aldeano.trabajo : null;
  const otros = OFICIOS_EXPERIENCIA.filter((oficio) => oficio !== actual && experienciaEn(aldeano, oficio) > 0);
  if (!actual && !otros.length) return null;
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.title}>Oficio</Text>
      {actual ? <FilaOficio aldeano={aldeano} oficio={actual} /> : null}
      {otros.length ? (
        <Text style={styles.detalle}>
          {actual ? 'También: ' : ''}
          {otros.map((oficio) => `${NOMBRES[oficio]} (${NIVELES_OFICIO[nivelOficio(experienciaEn(aldeano, oficio))].nombre.toLowerCase()}, ${cantidad(experienciaEn(aldeano, oficio), 'año', 'años')})`).join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}

function FilaOficio({ aldeano, oficio }) {
  const anios = experienciaEn(aldeano, oficio);
  const nivel = nivelOficio(anios);
  const siguiente = NIVELES_OFICIO[nivel + 1];
  const desde = NIVELES_OFICIO[nivel].anios;
  const progreso = siguiente ? (anios - desde) / (siguiente.anios - desde) : 1;
  const bono = Math.round(nivel * BONO_EXPERIENCIA_POR_NIVEL * 100);
  const resumen = `${NOMBRES[oficio]} · ${NIVELES_OFICIO[nivel].nombre} · ${cantidad(anios, 'año', 'años')}`;
  const falta = siguiente
    ? `${cantidad(siguiente.anios - anios, 'año', 'años')} para ${siguiente.nombre.toLowerCase()}`
    : 'Nivel máximo';
  return (
    <View style={styles.fila}>
      <View style={styles.etiqueta}>
        <Text style={styles.nombre}>{resumen}</Text>
        <Text style={styles.bono}>{bono > 0 ? `+${bono} %` : 'Sin bono'}</Text>
      </View>
      <PixelBar value={progreso} continuous color={theme.colors.acento} height={10} accessibilityLabel={`${resumen}. ${falta}`} />
      <Text style={styles.detalle}>{falta}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: theme.spacing[12], gap: 6 },
  title: { color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  fila: { gap: 4 },
  etiqueta: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing[8] },
  nombre: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, flexShrink: 1 },
  bono: { color: theme.colors.exito, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  detalle: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small, lineHeight: 20 },
});
