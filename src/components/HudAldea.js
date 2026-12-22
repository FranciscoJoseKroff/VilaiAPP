import { memo } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { theme } from '../../theme';
import { AppIcon } from './icons';
import { FilaRecursos } from './FilaRecursos';
import { estilosEncabezado } from './EncabezadoPestana';
import PixelBar from './pixel/PixelBar';
import { useDiagnostico } from '../diagnostico/useDiagnostico';
import { cantidad } from '../game/format';
import { useLibro } from './CronicaSheet';

// Barra fija de la pantalla Aldea: estación y año, accesos rápidos y recursos siempre visibles.
// paddingRight deja libre el engranaje de ajustes, que (tabs)/_layout dibuja en posición absoluta.
export const HudAldea = memo(function HudAldea({ estacion, onCronica, onEstadisticas, onLogros, onChat }) {
  const angosto = useWindowDimensions().width < 400;

  return (
    <View style={styles.hud}>
      <View style={styles.filaSuperior}>
        <View
          style={[styles.estacion, estacion.advertencia && styles.estacionAviso]}
          accessible
          accessibilityLabel={`${estacion.titulo}, año ${estacion.anio}. ${estacion.restante === 1 ? 'Queda' : 'Quedan'} ${cantidad(estacion.restante, 'segundo', 'segundos')}${estacion.advertencia ? '. Se acerca el invierno' : ''}`}
        >
          {/* En teléfonos angostos (<400 px) el recuadro mide ~70 px: no caben ícono, nombre y año («I…», «AÑ…»).
              Ahí va el año arriba y la barra con la nube de guardado abajo; la escena ya se tiñe según la
              estación y su nombre sigue en la etiqueta accesible. */}
          {angosto ? null : <AppIcon name={estacion.icono} size={20} color={estacion.advertencia ? theme.colors.aviso : theme.colors.acento} />}
          {angosto ? (
            <View style={styles.estacionTexto}>
              {/* Sin numberOfLines: a 320 px «AÑO 25» no cabe en una línea y pasa a dos en vez de cortarse. */}
              <Text style={styles.estacionAnio}>AÑO {estacion.anio}</Text>
              <View style={styles.estacionFila}>
                <View style={styles.flex}><PixelBar value={estacion.progreso} segments={8} continuous color={estacion.advertencia ? 'aviso' : 'acento'} height={10} /></View>
                <EstadoGuardado />
              </View>
            </View>
          ) : (
            <View style={styles.estacionTexto}>
              <View style={styles.estacionFila}>
                <Text style={[styles.estacionTitulo, styles.flex]} numberOfLines={1}>{estacion.titulo}</Text>
                <EstadoGuardado />
              </View>
              <View style={styles.estacionFila}>
                <Text style={styles.estacionAnio} numberOfLines={1}>AÑO {estacion.anio}</Text>
                <View style={styles.flex}><PixelBar value={estacion.progreso} segments={8} continuous color={estacion.advertencia ? 'aviso' : 'acento'} height={10} /></View>
              </View>
            </View>
          )}
        </View>
        <BotonCronica onPress={onCronica} />
        <BotonHud icono="chart-line" etiqueta="Ver estadísticas de la aldea" onPress={onEstadisticas} />
        <BotonHud icono="trophy" etiqueta="Ver logros de la aldea" onPress={onLogros} />
        {onChat ? <BotonHud icono="chat-processing" etiqueta="Abrir el chat con otras aldeas" onPress={onChat} /> : null}
      </View>

      <FilaRecursos />
    </View>
  );
});

// Estado del sistema (heurística 1 de Nielsen): el guardado automático era invisible.
// Lee el registro de diagnóstico, que ya se actualiza con cada guardado y cada fallo de red,
// así que solo este ícono se vuelve a dibujar, no el HUD entero.
function EstadoGuardado() {
  const { conexion, ultimoGuardado } = useDiagnostico();
  const hora = ultimoGuardado ? new Date(ultimoGuardado).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : null;
  const [icono, color, etiqueta] = conexion === 'Sin conexión'
    ? ['cloud-off-outline', theme.colors.aviso, 'Sin conexión: el progreso se guardará al reconectar']
    : hora
      ? ['cloud-check-outline', theme.colors.exito, `Partida guardada a las ${hora}`]
      : ['cloud-outline', theme.colors.textoSecundario, 'Conectando con el servidor'];
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={etiqueta}>
      <AppIcon name={icono} size={16} color={color} />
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
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} style={({ pressed }) => [styles.boton, pressed && styles.presionado]} onPress={onPress}>
      <AppIcon name={icono} size={20} />
      {conPunto ? <View style={styles.punto} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hud: estilosEncabezado.franja,
  filaSuperior: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[4], paddingRight: 52 },
  estacion: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing[8],
    paddingHorizontal: theme.spacing[8],
    borderRadius: 4,
    borderWidth: 2,
    borderTopColor: theme.colors.borde,
    borderLeftColor: theme.colors.borde,
    borderBottomColor: theme.colors.troncoOscuro,
    borderRightColor: theme.colors.troncoOscuro,
    backgroundColor: theme.colors.fondo,
  },
  estacionAviso: { borderTopColor: theme.colors.aviso, borderLeftColor: theme.colors.aviso },
  estacionTexto: { flex: 1, gap: 2, minWidth: 0 },
  estacionTitulo: { ...theme.typography.cuerpoNegrita, color: theme.colors.textoPrimario, lineHeight: 20 },
  estacionFila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  estacionAnio: { fontFamily: theme.typography.cifra.fontFamily, fontSize: 8, lineHeight: 12, color: theme.colors.acento },
  flex: { flex: 1 },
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
  presionado: { transform: [{ translateY: 1 }], opacity: 0.85 },
});
