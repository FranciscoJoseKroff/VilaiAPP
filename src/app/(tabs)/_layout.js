import { useEffect, useState } from 'react';
import { Tabs, router, usePathname } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../../../theme';
import { AppIcon } from '../../components/icons';
import { useGame } from '../../context/GameContext';
import { LoginScreen } from '../../screens/LoginScreen';
import { GameFeedback } from '../../components/GameFeedback';
import { Recorrido, recorrido, useRecorrido } from '../../components/Recorrido';
import { useMetas } from '../../hooks/useMetas';
import { useAcostado } from '../../hooks/useAcostado';
import { useEscritorio } from '../../hooks/useEscritorio';
import { useTeclasPestanas } from '../../hooks/useEscapeWeb';
import { PESTANAS } from '../../game/teclas';
import { globo } from '../../utils/globo';
import { PanelMetas } from '../../components/PanelMetas';
import { hayConstruccionDisponible } from '../../game/construccion';
import { elegirMetaDestacada, esperaDeMeta } from '../../game/metasLogica';
import { encargosDelAnio } from '../../game/encargos';
import { puedeInvestigar } from '../../game/investigacion';
import { MetaDestacadaContext } from '../../components/CintaMeta';
import PixelButton from '../../components/pixel/PixelButton';

// Cuenta regresiva hasta el próximo reintento (se actualiza cada segundo solo en esta pantalla).
function useSegundosHasta(instante) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!instante) return undefined;
    const intervalo = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(intervalo);
  }, [instante]);
  return instante ? Math.max(0, Math.ceil((instante - ahora) / 1000)) : 0;
}

const MENSAJES_CONEXION = {
  despertando: 'Despertando la aldea… El servidor gratuito puede tardar hasta un minuto la primera vez.',
  sinRed: 'No hay conexión con Vilai. Revisa tu internet.',
  error: 'No se pudo cargar el juego. Inténtalo más tarde.',
};

function LoadingVilai({ message, conexion }) {
  const segundos = useSegundosHasta(conexion?.reintentaEn);
  const texto = message || MENSAJES_CONEXION[conexion?.tipo];
  return (
    <SafeAreaView style={styles.center} edges={['top', 'bottom']}>
      <View style={styles.brandMark}>
        <Text style={styles.brandText}>VILAI</Text>
        <ActivityIndicator color={theme.colors.acento} />
        {texto ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.loadingMessage}>{texto}</Text> : null}
        {conexion?.reintentar ? (
          <>
            <Text style={styles.loadingMessage}>{segundos ? `Reintentando en ${segundos} s.` : 'Reintentando…'}</Text>
            <PixelButton variant="secundario" onPress={conexion.reintentar} accessibilityLabel="Reintentar la conexión ahora">Reintentar ahora</PixelButton>
          </>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

export default function TabsLayout() {
  const game = useGame();
  const pathname = usePathname();
  // Con 4 pestañas en menos de 400 px, «Investigación» se cortaba («Investiga…»).
  const { width } = useWindowDimensions();
  const escritorio = useEscritorio();
  const acostado = useAcostado();
  const etiquetaInvestigacion = width < 400 || escritorio ? 'Investigar' : 'Investigación';
  const [mostrarMetas, setMostrarMetas] = useState(false);
  // Al cambiar de ruta (por ejemplo, con Atrás) el panel de metas no queda abierto sobre otra pantalla.
  const [rutaVista, setRutaVista] = useState(pathname);
  if (rutaVista !== pathname) {
    setRutaVista(pathname);
    setMostrarMetas(false);
  }

  const sistemaMetas = useMetas(game);
  const visitante = useRecorrido();
  // Solo con las pestañas a la vista: chat, ranking y demás se abren encima y no las muestran.
  useTeclasPestanas(Boolean(game.token && game.aldea && !game.acreditando) && (PESTANAS.includes(pathname) || pathname === '/ajustes'));

  // Sin sesión no hay recorrido: la siguiente cuenta (o el autor al volver) entra a su aldea de siempre.
  const sinSesion = !game.verificandoSesion && !game.token;
  useEffect(() => {
    if (sinSesion) recorrido.terminar();
  }, [sinSesion]);

  if (game.verificandoSesion) {
    return <LoadingVilai conexion={game.conexion} />;
  }
  if (!game.token) {
    return (
      <SafeAreaView style={styles.login} edges={['top', 'bottom']}>
        <LoginScreen
          modoRegistro={game.modoRegistro}
          nombre={game.nombre} setNombre={game.setNombre}
          apodo={game.apodo} setApodo={game.setApodo}
          email={game.email} setEmail={game.setEmail}
          password={game.password} setPassword={game.setPassword}
          error={game.error} enviando={game.enviando}
          enviarFormulario={game.enviarFormulario}
          iniciarConGoogle={game.iniciarConGoogle}
          cambiarModo={() => { game.setModoRegistro(!game.modoRegistro); game.setError(''); }}
        />
      </SafeAreaView>
    );
  }
  if (game.cargandoAldea || !game.aldea || !game.catalogo) {
    return <LoadingVilai message={game.error || undefined} conexion={game.conexion} />;
  }

  // Insignias: avisan desde cualquier pestaña que hay algo que hacer en Construir o Investigación.
  const puedeConstruir = hayConstruccionDisponible(game.aldea, game.catalogo, game.costosMejora);
  const puedeInvestigarAlgo = game.arbolDesbloqueado && (game.catalogo.arbol || []).some((nodo) => puedeInvestigar(game.aldea, nodo).ok);
  const metaDestacada = elegirMetaDestacada(sistemaMetas.metas); // la misma que muestra PanelMetas
  const encargos = encargosDelAnio(game.aldea, game.catalogo);
  // Sin metas por cumplir, la cinta resume el pregón y los encargos.
  const abrir = () => setMostrarMetas(true);
  const metaDestacadaValor = metaDestacada
    ? { meta: metaDestacada, progreso: sistemaMetas.progresoMeta(metaDestacada), porReclamar: sistemaMetas.porReclamar, abrir }
    : { encargosPendientes: encargos.filter((encargo) => !encargo.entregado).length, abrir };
  // En la Bienvenida del recorrido no se avisa nada: ni lo del visitante anterior ni «Mientras no estabas».
  const conAvisos = !game.acreditando && visitante.leido && (!visitante.activo || visitante.visita);

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <Pressable
        accessibilityLabel={visitante.activo ? 'Abrir el menú del recorrido' : 'Abrir ajustes'}
        accessibilityHint={visitante.activo ? undefined : 'Abre los ajustes de la aldea'}
        accessibilityRole="button"
        ref={globo(visitante.activo ? 'Menú del recorrido' : 'Ajustes')}
        style={({ hovered }) => [styles.botonEncabezado, escritorio && styles.botonEscritorio, hovered && styles.encima]}
        onPress={() => (visitante.activo ? recorrido.abrir('menu') : router.push('/ajustes'))}
      >
        <AppIcon name="cog" size={20} />
      </Pressable>
      {game.modoDemo && !visitante.activo ? (
        <View pointerEvents="none" style={[styles.demoBadgeContainer, escritorio && styles.demoBadgeEscritorio]}>
          <Text style={styles.demoBadge}>MODO DEMO</Text>
        </View>
      ) : null}
      {/* Se monta de nuevo tras acreditar una ausencia (muestra el informe y no avisa uno por uno de lo que ya
          cuenta) y con cada cambio de aldea (sin avisos ni eventos de la anterior). */}
      {conAvisos ? <GameFeedback key={game.sesionAldea} enPausa={visitante.vista !== null} porReclamar={sistemaMetas.porReclamar} /> : null}
      <Recorrido />
      {/* En Aldea las metas se abren con la cinta, y en Ajustes no hacen falta. */}
      {pathname === '/' || !PESTANAS.includes(pathname) || visitante.activo ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Metas de la aldea${sistemaMetas.porReclamar ? `, ${sistemaMetas.porReclamar} por reclamar` : ''}`}
          ref={globo('Metas de la aldea')}
          style={({ hovered }) => [styles.botonEncabezado, styles.goalsButton, escritorio && styles.botonEscritorio, hovered && styles.encima]}
          onPress={() => setMostrarMetas(true)}
        >
          <AppIcon name="flag-checkered" size={20} color={theme.colors.acento} />
          {sistemaMetas.porReclamar > 0 ? (
            <View style={styles.goalsBadge}><Text style={styles.goalsBadgeText}>{sistemaMetas.porReclamar}</Text></View>
          ) : null}
        </Pressable>
      )}
      <PanelMetas
        visible={mostrarMetas && !game.acreditando && !visitante.activo}
        metas={sistemaMetas.metas}
        progresoMeta={sistemaMetas.progresoMeta}
        esperaDeMeta={(meta) => esperaDeMeta(meta, game)}
        porReclamar={sistemaMetas.porReclamar}
        sugerencias={sistemaMetas.sugerencias}
        hayEncargos={encargos.length > 0}
        onReclamar={sistemaMetas.reclamar}
        onClose={() => setMostrarMetas(false)}
      />
      <MetaDestacadaContext.Provider value={metaDestacadaValor}>
      {/* sceneStyle: mientras una pestaña se arma se veía el fondo claro por defecto (QA #9, Ajustes en blanco). */}
      {/* backBehavior: Atrás vuelve a la pestaña anterior y no siempre a Aldea. */}
      <Tabs
        backBehavior="history"
        screenOptions={({ route }) => ({
          headerShown: false,
          sceneStyle: { backgroundColor: theme.colors.fondo },
          tabBarActiveTintColor: theme.colors.acento,
          tabBarInactiveTintColor: theme.colors.textoSecundario,
          tabBarLabelStyle: styles.tabLabel,
          ...(escritorio ? {
            tabBarPosition: 'left',
            tabBarVariant: 'material',
            tabBarLabelPosition: 'below-icon',
            tabBarStyle: styles.riel,
            tabBarActiveBackgroundColor: 'transparent', // el fondo va en rielActiva, a todo el ancho
            tabBarItemStyle: [styles.rielPestana, pathname === `/${route.name === 'index' ? '' : route.name}` && styles.rielActiva],
          } : {
            tabBarStyle: [styles.tabBar, acostado && styles.tabBarAcostada],
          }),
        })}
      >
        <Tabs.Screen name="index" options={{ title: 'Aldea', tabBarIcon: ({ color }) => <AppIcon name="home-variant" size={20} color={color} /> }} />
        <Tabs.Screen name="aldeanos" options={{ title: 'Aldeanos', tabBarIcon: ({ color }) => <AppIcon name="account-group" size={20} color={color} /> }} />
        <Tabs.Screen name="construir" options={{ title: 'Construir', tabBarBadge: puedeConstruir ? '!' : undefined, tabBarBadgeStyle: styles.tabBadge, tabBarAccessibilityLabel: puedeConstruir ? 'Construir, hay edificios que puedes pagar' : 'Construir', tabBarIcon: ({ color }) => <AppIcon name="hammer-wrench" size={20} color={color} /> }} />
        <Tabs.Screen name="investigacion" options={{ title: 'Investigación', tabBarLabel: etiquetaInvestigacion, tabBarBadge: puedeInvestigarAlgo ? '!' : undefined, tabBarBadgeStyle: styles.tabBadge, tabBarAccessibilityLabel: puedeInvestigarAlgo ? 'Investigación, hay investigaciones disponibles' : 'Investigación', tabBarIcon: ({ color }) => <AppIcon name={game.arbolDesbloqueado ? 'flask' : 'lock'} size={20} color={color} /> }} />
        {/* Ajustes se abre con el engranaje, no desde la barra. tabBarButton: () => null ocultaba el botón pero
            dejaba su espacio (un hueco a la derecha que cortaba los nombres); display: 'none' quita también ese
            espacio. No se usa href: null porque en esta versión deja la ruta /ajustes inaccesible. */}
        <Tabs.Screen name="ajustes" options={{ tabBarButton: () => null, tabBarItemStyle: { display: 'none' }, title: 'Ajustes' }} />
      </Tabs>
      </MetaDestacadaContext.Provider>
      {game.acreditando ? <View accessibilityViewIsModal style={[styles.capaCarga, !game.cargaVisible && styles.invisible]}><LoadingVilai message="Poniendo tu aldea al día…" /></View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.fondo },
  // Sigue bloqueando los clics, pero no se ve si la carga dura menos de 400 ms.
  invisible: { opacity: 0 },
  capaCarga: { ...StyleSheet.absoluteFillObject, zIndex: 100, elevation: 100 },
  login: { flex: 1, backgroundColor: theme.colors.fondo },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo },
  brandMark: { alignItems: 'center', gap: theme.spacing[16] }, brandText: { color: theme.colors.acento, fontSize: theme.typography.sizes.hero, fontWeight: theme.typography.weights.heavy, letterSpacing: 6 }, loadingMessage: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, textAlign: 'center', maxWidth: 320 },
  // Ajustes y metas: misma forma que los botones del HUD y centrados en la primera fila del encabezado.
  botonEncabezado: { position: 'absolute', top: 6, right: 12, zIndex: 30, width: 44, height: 44, borderRadius: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.superficieAlta, borderWidth: 2, borderTopColor: theme.colors.borde, borderLeftColor: theme.colors.borde, borderBottomColor: theme.colors.troncoOscuro, borderRightColor: theme.colors.troncoOscuro },
  botonEscritorio: { top: 9 },
  encima: { borderTopColor: theme.colors.acento, borderLeftColor: theme.colors.acento, borderBottomColor: theme.colors.acento, borderRightColor: theme.colors.acento },
  // Abajo a la izquierda, sobre la cinta de metas: arriba tapaba la estación y el año del HUD en teléfonos.
  demoBadgeContainer: { position: 'absolute', left: 12, bottom: 132, zIndex: 30 },
  demoBadgeEscritorio: { left: 100, bottom: 72 },
  demoBadge: { overflow: 'hidden', borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.acento, backgroundColor: theme.colors.superficie, color: theme.colors.acento, fontSize: theme.typography.sizes.small, fontWeight: theme.typography.weights.bold, paddingHorizontal: theme.spacing[12], paddingVertical: theme.spacing[8] },
  tabBar: { backgroundColor: theme.colors.superficie, borderColor: theme.colors.borde, height: 60, paddingTop: 2, paddingBottom: 2 },
  tabBarAcostada: { height: 52 },
  riel: { width: 88, paddingStart: 0, paddingEnd: 0, backgroundColor: theme.colors.superficie, borderColor: theme.colors.borde },
  rielPestana: { marginVertical: 4, borderRadius: 0, borderLeftWidth: 4, borderLeftColor: 'transparent' },
  rielActiva: { borderLeftColor: theme.colors.acento, backgroundColor: theme.colors.fondo },
  tabLabel: { fontSize: 14, lineHeight: 18, fontWeight: theme.typography.weights.semibold },
  goalsButton: { right: 64 },
  goalsBadge: { position: 'absolute', top: -5, right: -5, minWidth: 22, height: 22, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: theme.colors.peligro },
  goalsBadgeText: { color: theme.colors.fondo, fontSize: 12, fontWeight: theme.typography.weights.bold },
  tabBadge: { backgroundColor: theme.colors.acento, color: theme.colors.fondo, fontWeight: theme.typography.weights.bold },
});
