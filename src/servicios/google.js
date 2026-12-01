// Inicio con Google en Android (APK): ventana nativa de Google. En web se usa google.web.js.
// Devuelve el ID token de Google; el servidor lo verifica en POST /api/auth/google.
import { useCallback } from 'react';
import Constants from 'expo-constants';

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
// Expo Go no incluye el módulo nativo de Google: cargarlo ahí cerraría la app.
const enExpoGo = Constants.executionEnvironment === 'storeClient';

let google = null;
if (!enExpoGo && WEB_CLIENT_ID) {
  try {
    google = require('@react-native-google-signin/google-signin');
    // El ID token se pide para el cliente Web: es la audiencia que el servidor acepta.
    google.GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
  } catch {
    google = null;
  }
}

export function useGoogleSignIn() {
  // Devuelve el ID token, o null si el jugador cerró la ventana.
  const obtenerIdToken = useCallback(async () => {
    await google.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const respuesta = await google.GoogleSignin.signIn();
    if (!google.isSuccessResponse(respuesta)) return null;
    if (!respuesta.data.idToken) throw new Error('Google no entregó el token de identidad.');
    return respuesta.data.idToken;
  }, []);
  return { disponible: Boolean(google), obtenerIdToken };
}
