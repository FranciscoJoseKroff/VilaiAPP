import { Stack, router, useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GameProvider, useGame } from '../context/GameContext';
import { CalidadGraficaProvider } from '../context/CalidadGraficaContext';
import { ToastProvider } from '../context/ToastContext';
import { HapticsProvider } from '../context/HapticsContext';
import { SonidoProvider } from '../servicios/sonidos';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFonts } from 'expo-font';
import { PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { cargarSkiaWeb } from '../utils/cargarSkiaWeb';
import { theme } from '../../theme';
import { LoadingVilai } from '../components/LoadingVilai';
import { OtraVentana } from '../components/OtraVentana';
import { ErrorBoundaryGlobal } from '../components/ErrorBoundaryGlobal';
import { instalarCapturaErroresWeb, registrarError } from '../diagnostico/registro';

// (tabs) muestra el ingreso por su cuenta; créditos y la dirección inexistente no necesitan partida.
const PANTALLAS_LIBRES = ['(tabs)', 'creditos', '+not-found', '_sitemap'];

// Chat, ranking y demás se pueden abrir por su dirección, sin sesión o antes de que cargue la aldea.
// Sin sesión se vuelve a la raíz, que muestra el ingreso. Abierta desde el juego, las pestañas ya están debajo:
// reemplazar la pantalla las montaría dos veces.
function AlIngreso() {
  const enfocada = useIsFocused();
  useEffect(() => {
    if (!enfocada) return;
    if (router.canDismiss()) router.dismissAll();
    else router.replace('/');
  }, [enfocada]);
  return <LoadingVilai />;
}

function ConPartida({ children }) {
  const game = useGame();
  if (game.verificandoSesion) return <LoadingVilai conexion={game.conexion} />;
  if (!game.token) return <AlIngreso />;
  if (!game.aldea || !game.catalogo) return <LoadingVilai message={game.error || undefined} conexion={game.conexion} />;
  return children;
}

const conGuardia = ({ route, children }) => (PANTALLAS_LIBRES.includes(route.name) ? children : <ConPartida>{children}</ConPartida>);

export default function RootLayout() {
  const [fontsLoaded, fontsError] = useFonts({
    PressStart2P_400Regular,
    Inter_400Regular,
    Inter_700Bold,
  });

  // Se adelanta la descarga del motor gráfico (8 MB), pero solo la escena la espera (ver (tabs)/index).
  useEffect(() => {
    cargarSkiaWeb().catch((error) => {
      console.error('No se pudo cargar Skia Web:', error);
      registrarError('Skia Web', error?.message || 'No se pudo cargar el motor gráfico.');
    });
  }, []);

  useEffect(() => instalarCapturaErroresWeb(), []);

  if (!fontsLoaded && !fontsError) {
    return (
      <View style={loadingStyles.container}>
        <Text style={loadingStyles.name}>VILAI</Text>
        <ActivityIndicator color={theme.colors.acento} />
      </View>
    );
  }

  return (
    <ErrorBoundaryGlobal>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <HapticsProvider>
            <SonidoProvider>
              <ToastProvider>
                <CalidadGraficaProvider>
                  <GameProvider>
                    <StatusBar style="light" />
                    <BottomSheetModalProvider>
                      <Stack screenLayout={conGuardia} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.fondo } }} />
                    </BottomSheetModalProvider>
                    <OtraVentana />
                  </GameProvider>
                </CalidadGraficaProvider>
              </ToastProvider>
            </SonidoProvider>
          </HapticsProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundaryGlobal>
  );
}

const loadingStyles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing[16],
    backgroundColor: theme.colors.fondo,
  },
  name: {
    color: theme.colors.acento,
    fontSize: theme.typography.sizes.hero,
    fontWeight: theme.typography.weights.bold,
    letterSpacing: 6,
  },
});
