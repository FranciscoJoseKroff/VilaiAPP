import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import { AppIcon } from './icons';
import PixelButton from './pixel/PixelButton';
import { useGame } from '../context/GameContext';
import { abrirAjustesTelefono, guardarUbicacion, leerUbicacion, olvidarUbicacion } from '../servicios/ubicacion';

const formatoCoordenada = (valor) => `${Number(valor).toFixed(2).replace('.', ',')}°`;

// Texto para la crónica y la ficha: «Castro, Los Lagos» o, sin nombre, las coordenadas.
export function textoUbicacion(ubicacion) {
  if (!ubicacion) return '';
  return ubicacion.lugar || `${formatoCoordenada(ubicacion.latitud)}, ${formatoCoordenada(ubicacion.longitud)}`;
}

// «Fundar la aldea aquí»: GPS del teléfono → PUT /api/aldea/ubicacion → se guarda en la aldea (MongoDB).
// Estados: buscando (botón desactivado, evita duplicados), error con «Reintentar», permiso rechazado y guardada.
export function UbicacionAldea() {
  const game = useGame();
  const ubicacion = game.aldea?.ubicacion;
  const [estado, setEstado] = useState('listo');
  const [mensaje, setMensaje] = useState('');
  const [puedePreguntar, setPuedePreguntar] = useState(true);

  const fundarAqui = async () => {
    setEstado('buscando');
    setMensaje('');
    try {
      const lectura = await leerUbicacion();
      if (lectura.estado === 'denegado') {
        setPuedePreguntar(lectura.puedePreguntar);
        setEstado('denegado');
        return;
      }
      const { ubicacion: guardada } = await guardarUbicacion(game.token, lectura);
      game.aplicarUbicacion(guardada);
      setEstado('listo');
    } catch (error) {
      setMensaje(error?.message || 'No se pudo obtener la ubicación.');
      setEstado('error');
    }
  };

  const olvidar = async () => {
    setEstado('buscando');
    setMensaje('');
    try {
      await olvidarUbicacion(game.token);
      game.aplicarUbicacion(null);
      setEstado('listo');
    } catch (error) {
      setMensaje(error?.message || 'No se pudo borrar la ubicación.');
      setEstado('error');
    }
  };

  const ocupado = estado === 'buscando';
  return (
    <View style={styles.card}>
      <View style={styles.fila}>
        <AppIcon name="map-marker-radius" size={24} color={theme.colors.acento} />
        <View style={styles.flex}>
          <Text style={styles.label}>{ubicacion ? `Fundada en ${textoUbicacion(ubicacion)}` : 'Tu aldea aún no tiene lugar'}</Text>
          <Text style={styles.detail}>
            {ubicacion
              ? `${ubicacion.lugar ? `${formatoCoordenada(ubicacion.latitud)}, ${formatoCoordenada(ubicacion.longitud)} · ` : ''}El clima de la aldea sigue la latitud de tu lugar.`
              : 'Usa el GPS una sola vez para fundarla donde estás. La latitud cambia el clima (más nieve y niebla lejos del ecuador).'}
          </Text>
        </View>
      </View>

      {estado === 'denegado' ? (
        <View style={styles.aviso} accessibilityRole="alert">
          <Text style={styles.avisoTexto}>
            Sin permiso de ubicación tu aldea sigue igual, con el clima de siempre.
            {puedePreguntar ? ' Puedes volver a intentarlo cuando quieras.' : ' Para activarlo, abre los ajustes del teléfono.'}
          </Text>
          {!puedePreguntar && Platform.OS !== 'web'
            ? <PixelButton variant="fantasma" style={styles.boton} onPress={abrirAjustesTelefono}>Abrir ajustes del teléfono</PixelButton>
            : null}
        </View>
      ) : null}
      {estado === 'error' ? <Text accessibilityRole="alert" style={styles.error}>{mensaje}</Text> : null}

      <PixelButton style={styles.boton} loading={ocupado} disabled={ocupado} onPress={fundarAqui}
        accessibilityLabel={ubicacion ? 'Actualizar la ubicación de la aldea con el GPS' : 'Fundar la aldea aquí con el GPS'}>
        {estado === 'error' ? 'Reintentar' : ubicacion ? 'Actualizar con el GPS' : 'Fundar aquí'}
      </PixelButton>
      {ubicacion ? (
        <PixelButton variant="fantasma" style={styles.boton} disabled={ocupado} onPress={olvidar} accessibilityLabel="Olvidar la ubicación de la aldea">
          Olvidar ubicación
        </PixelButton>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.superficie, borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.borde, padding: theme.spacing[16], marginBottom: theme.spacing[16] },
  fila: { flexDirection: 'row', gap: theme.spacing[12], alignItems: 'flex-start' },
  flex: { flex: 1 },
  label: { color: theme.colors.textoPrimario, fontWeight: theme.typography.weights.bold, fontSize: theme.typography.sizes.normal },
  detail: { color: theme.colors.textoSecundario, marginTop: theme.spacing[8], fontSize: theme.typography.sizes.normal },
  aviso: { backgroundColor: theme.colors.superficieAlta, borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.aviso, padding: theme.spacing[12], marginTop: theme.spacing[12] },
  avisoTexto: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal },
  error: { color: theme.colors.peligro, marginTop: theme.spacing[12], fontSize: theme.typography.sizes.normal },
  boton: { marginTop: theme.spacing[12] },
});
