// Inicio con Google en web: ventana de Google con expo-auth-session (flujo de ID token).
// Misma interfaz que google.js (Android); Metro elige este archivo al compilar para web.
import { useCallback } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';

// Cierra la ventana emergente cuando Google vuelve a la app con el token.
WebBrowser.maybeCompleteAuthSession();

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

export function useGoogleSignIn() {
  // El hook exige un ID de cliente; sin configurar, el botón simplemente no se muestra.
  const [solicitud, , abrirVentana] = Google.useIdTokenAuthRequest({ webClientId: WEB_CLIENT_ID || 'sin-configurar' });

  // Devuelve el ID token, o null si el jugador cerró la ventana.
  const obtenerIdToken = useCallback(async () => {
    const resultado = await abrirVentana();
    if (resultado.type !== 'success') return null;
    const idToken = resultado.params?.id_token;
    if (!idToken) throw new Error('Google no entregó el token de identidad.');
    return idToken;
  }, [abrirVentana]);

  return { disponible: Boolean(WEB_CLIENT_ID && solicitud), obtenerIdToken };
}
