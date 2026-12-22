import { memo } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { theme } from '../../theme';
import { AppIcon } from './icons';
import { FilaRecursos } from './FilaRecursos';
import { ANCHO_BLOQUE, Franja } from './EncabezadoPestana';
import { useDiagnostico } from '../diagnostico/useDiagnostico';
import { useAcostado } from '../hooks/useAcostado';
import { useEscritorio } from '../hooks/useEscritorio';
import { cantidad } from '../game/format';
import { globo } from '../utils/globo';
import { useLibro } from './CronicaSheet';

// Barra fija de la pantalla Aldea: estación y año, accesos rápidos y recursos siempre visibles.
// Dos filas en celular; una sola en computador y con el celular acostado, para dejarle el alto a la aldea.
export const HudAldea = memo(function HudAldea({ estacion, onCronica, onEstadisticas, onLogros, onChat }) {
  const { width } = useWindowDimensions();
  const escritorio = useEscritorio();
  const acostado = useAcostado();
  const unaFila = escritorio || acostado;
  const bloque = (
    <Estacion
      estacion={estacion}
      ancho={width}
      conNombre={escritorio || (width >= 600 && !acostado)}
      style={escritorio ? styles.estacionEscritorio : acostado ? styles.estacionAcostada : styles.estacionCelular}
    />
  );
  const botones = (
    <View style={styles.botones}>
      <BotonCronica onPress={onCronica} />
      <BotonHud icono="chart-line" etiqueta="Ver estadísticas de la aldea" onPress={onEstadisticas} />
      <BotonHud icono="trophy" etiqueta="Ver logros de la aldea" onPress={onLogros} />
      {onChat ? <BotonHud icono="chat-processing" etiqueta="Abrir el chat con otras aldeas" onPress={onChat} /> : null}
    </View>
  );

  return (
    <Franja>
      {unaFila ? null : <View style={styles.filaSuperior}>{bloque}{botones}</View>}
      <FilaRecursos antes={unaFila ? bloque : null} despues={unaFila ? botones : null} />
    </Franja>
  );
});

// Bajo 340 px el número va sin la palabra «Año», y bajo 320 (letra agrandada) también sin ícono.
function Estacion({ estacion, ancho, conNombre, style }) {
  const color = estacion.advertencia ? theme.colors.aviso : theme.colors.acento;
  return (
    <View
      style={[styles.estacion, style]}
      accessible
      accessibilityLabel={`${estacion.titulo}, año ${estacion.anio}. ${estacion.restante === 1 ? 'Queda' : 'Quedan'} ${cantidad(estacion.restante, 'segundo', 'segundos')}${estacion.advertencia ? '. Se acerca el invierno' : ''}`}
    >
      <View style={styles.estacionFila}>
        {ancho < 320 ? null : <IconoEstacion icono={estacion.icono} color={color} />}
        {conNombre ? <Text style={[styles.estacionTexto, styles.estacionNombre]} numberOfLines={1}>{estacion.titulo}</Text> : null}
        <Text style={[styles.estacionTexto, conNombre && styles.estacionAnio]} numberOfLines={1}>{ancho < 340 ? estacion.anio : `Año ${estacion.anio}`}</Text>
      </View>
      <View style={styles.barra}><View style={[styles.barraRelleno, { width: `${estacion.progreso * 100}%`, backgroundColor: color }]} /></View>
    </View>
  );
}

// El guardado solo se nota cuando falla: sin conexión, la nube ocupa el lugar del ícono de la estación
// (la hora del último guardado está en Ajustes). Lee el registro de diagnóstico, que cambia con cada
// guardado y cada fallo de red, así que solo este ícono se vuelve a dibujar, no el HUD entero.
function IconoEstacion({ icono, color }) {
  const { conexion } = useDiagnostico();
  if (conexion !== 'Sin conexión') return <AppIcon name={icono} size={18} color={color} />;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Sin conexión: el progreso se guardará al reconectar">
      <AppIcon name="cloud-off-outline" size={18} color={theme.colors.aviso} />
    </View>
  );
}

// Componente aparte para que una página nueva solo redibuje este botón y no el HUD entero.
function BotonCronica({ onPress }) {
  const { nuevas } = useLibro();
  const aviso = nuevas ? `, ${cantidad(nuevas, 'página nueva', 'páginas nuevas')} en el libro` : '';
  return <BotonHud icono="book-open-page-variant" etiqueta={`Ver la crónica y la edad de la aldea${aviso}`} conPunto={nuevas > 0} onPress={onPress} />;
}

function BotonHud({ icono, etiqueta, conPunto = false, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} ref={globo(etiqueta)} style={({ pressed, hovered }) => [styles.boton, hovered && styles.encima, pressed && styles.presionado]} onPress={onPress}>
      <AppIcon name={icono} size={20} />
      {conPunto ? <View style={styles.punto} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filaSuperior: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing[4] },
  // paddingRight deja libre el engranaje de ajustes, que (tabs)/_layout dibuja en posición absoluta.
  botones: { flexDirection: 'row', gap: theme.spacing[4], paddingRight: 48 },
  estacion: { height: 44, justifyContent: 'center', gap: theme.spacing[4] },
  estacionCelular: { flex: 1, minWidth: 0, maxWidth: ANCHO_BLOQUE },
  estacionAcostada: { width: 112 },
  estacionEscritorio: { width: ANCHO_BLOQUE },
  // Separación de 2: «Año 1000» cabe justo a 360 px.
  estacionFila: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  estacionNombre: { flex: 1, marginLeft: 2 },
  estacionTexto: { ...theme.typography.cuerpoNegrita, lineHeight: 20, color: theme.colors.textoPrimario },
  estacionAnio: { color: theme.colors.acento },
  barra: { height: 6, backgroundColor: theme.colors.superficieAlta },
  barraRelleno: { height: '100%' },
  boton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    borderWidth: 2,
    borderTopColor: theme.colors.borde,
    borderLeftColor: theme.colors.borde,
    borderBottomColor: theme.colors.troncoOscuro,
    borderRightColor: theme.colors.troncoOscuro,
    backgroundColor: theme.colors.superficieAlta,
  },
  punto: { position: 'absolute', top: 4, right: 4, width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: theme.colors.fondo, backgroundColor: theme.colors.acento },
  // Puntero encima (solo web y con ratón).
  encima: { borderTopColor: theme.colors.acento, borderLeftColor: theme.colors.acento, borderBottomColor: theme.colors.acento, borderRightColor: theme.colors.acento },
  presionado: { transform: [{ translateY: 1 }], opacity: 0.85 },
});
