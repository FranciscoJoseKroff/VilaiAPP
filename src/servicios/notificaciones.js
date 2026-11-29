// Avisos locales mientras el jugador no está: se programan al salir de la app con el
// pronóstico de la ausencia (tope de 8 h) y se cancelan al volver, porque el informe
// "Mientras no estabas" ya cuenta lo que pasó.
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { avisosDeAusencia, pronosticarAusencia } from '../game/pronostico';

const AVISOS_AUSENCIA_KEY = 'vilai_avisos_ausencia';
// expo-notifications no puede programar avisos en web.
export const AVISOS_DISPONIBLES = Platform.OS !== 'web';

async function avisosHabilitados() {
  try {
    return (await AsyncStorage.getItem(AVISOS_AUSENCIA_KEY)) === 'true';
  } catch {
    return false;
  }
}

async function pedirPermiso() {
  if (Platform.OS === 'android') {
    // Android 8+ exige un canal antes de mostrar notificaciones.
    await Notifications.setNotificationChannelAsync('aldea', {
      name: 'Avisos de la aldea',
      // eslint-disable-next-line import/namespace -- sí existe (export * de NotificationChannelManager.types); el plugin no lo detecta.
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const actual = await Notifications.getPermissionsAsync();
  if (actual.granted) return true;
  if (!actual.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function cancelarAvisosAusencia() {
  if (!AVISOS_DISPONIBLES) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function programarAvisosAusencia(aldea, catalogo) {
  if (!AVISOS_DISPONIBLES || !aldea || !catalogo || !(await avisosHabilitados())) return 0;
  await cancelarAvisosAusencia();
  const avisos = avisosDeAusencia(pronosticarAusencia(aldea, catalogo));
  for (const aviso of avisos) {
    await Notifications.scheduleNotificationAsync({
      content: { title: aviso.titulo, body: aviso.cuerpo },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(aviso.segundos)),
        channelId: 'aldea',
      },
    });
  }
  return avisos.length;
}

// Interruptor de Ajustes: apagado por defecto; al encenderlo se pide el permiso del sistema.
export function useAvisosAusencia() {
  const [habilitado, setHabilitado] = useState(false);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    avisosHabilitados().then(setHabilitado);
  }, []);

  const cambiar = useCallback(async (valor) => {
    setMensaje('');
    if (valor && !(await pedirPermiso().catch(() => false))) {
      setMensaje('Activa las notificaciones de Vilai en los ajustes del teléfono.');
      return;
    }
    setHabilitado(valor);
    await AsyncStorage.setItem(AVISOS_AUSENCIA_KEY, String(valor)).catch(() => {});
    if (!valor) await cancelarAvisosAusencia().catch(() => {});
  }, []);

  return { disponible: AVISOS_DISPONIBLES, habilitado, cambiar, mensaje };
}

// Se usa una vez, en GameProvider: lee la aldea más reciente desde las refs.
export function useProgramarAvisosAusencia(aldeaRef, catalogoRef, activo) {
  useEffect(() => {
    if (!AVISOS_DISPONIBLES || !activo) return undefined;
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') {
        programarAvisosAusencia(aldeaRef.current, catalogoRef.current).catch(() => {});
      } else if (estado === 'active') {
        cancelarAvisosAusencia().catch(() => {});
      }
    });
    return () => suscripcion.remove();
  }, [aldeaRef, catalogoRef, activo]);
}
