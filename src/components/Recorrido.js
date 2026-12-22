import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { useToast } from '../context/ToastContext';
import { useEscapeWeb } from '../hooks/useEscapeWeb';
import { nombreDeAldea } from '../game/nombres';
import { semillaAldea } from '../game/relatos';
import { TOQUES_AUTOR, cintaDePaso, conTope, crearRecorrido, pasoRecorrido, resumenVisita, sumarToque, vistaRecorrido } from '../game/recorrido';
import { AppIcon } from './icons';
import { Pregon } from './Pregon';
import PixelPanel from './pixel/PixelPanel';
import PixelButton from './pixel/PixelButton';
import PixelBar from './pixel/PixelBar';

const LIMITE_RED_MS = 8000;

export const recorrido = crearRecorrido(AsyncStorage);

export function useRecorrido() {
  const { aldea, tieneRespaldo } = useGame();
  const { leido, aldeaId, visita: guardada, hoja } = useSyncExternalStore(recorrido.suscribir, recorrido.leer, recorrido.leer);
  useEffect(() => { recorrido.cargar(); }, []);
  // Mientras carga la aldea no se sabe de quién es: se bloquea igual, para que /chat no se abra ese segundo.
  const activo = aldeaId !== null && (!aldea || String(aldea._id) === aldeaId);
  // Sin respaldo no hay escenario (otro teléfono volvió a la aldea real): nadie debe jugar la del autor.
  const visita = activo && aldea && tieneRespaldo ? guardada : null;
  const paso = visita ? pasoRecorrido(aldea, visita) : null;
  return { leido, activo, visita, paso, vista: activo ? vistaRecorrido({ hoja, visita, paso }) : null };
}

// Envuelve las pantallas que un visitante no debe abrir (ajustes, chat y ranking), aunque escriba su dirección.
export function FueraDelRecorrido({ children }) {
  const { leido, activo } = useRecorrido();
  if (!leido) return null;
  return activo ? <Redirect href="/" /> : children;
}

// Ocupa el lugar de la cinta de metas. El texto va siempre en el mismo nodo: el lector anuncia cada paso una vez.
export function CintaRecorrido({ style }) {
  const { aldea } = useGame();
  const { visita, paso } = useRecorrido();
  if (!visita) return null;
  const { texto, icono, avance, accion } = cintaDePaso(paso, aldea, visita);
  const tocar = { pregon: () => recorrido.abrir('pregon'), siguiente: recorrido.siguiente }[accion];
  return (
    <Pressable
      accessible={Boolean(accion)}
      accessibilityRole={accion ? 'button' : undefined}
      disabled={!accion}
      style={({ pressed }) => [styles.cinta, accion && styles.cintaActiva, pressed && styles.presionada, style]}
      onPress={tocar}
    >
      <AppIcon name={icono} size={22} color={theme.colors.acento} />
      <View style={styles.cintaTexto}>
        <Text accessibilityLiveRegion="polite" style={styles.fuerte}>{texto}</Text>
        {avance === undefined ? null : <PixelBar value={avance} continuous color="acento" height={10} accessibilityLabel="Avance de la estación" />}
      </View>
      {accion ? <AppIcon name="chevron-right" size={24} color={theme.colors.acento} /> : null}
    </Pressable>
  );
}

// El autor sale con 5 toques aquí. Es una traba contra accidentes, no una protección.
function Version() {
  const toques = useRef({ cantidad: 0, ultimo: 0 });
  const tocar = () => {
    toques.current = sumarToque(toques.current, Date.now());
    if (toques.current.cantidad < TOQUES_AUTOR) return;
    toques.current = { cantidad: 0, ultimo: 0 };
    recorrido.abrir('salida');
  };
  return (
    <Pressable style={styles.version} onPress={tocar}>
      <Text style={styles.suave}>Vilai {Constants.expoConfig?.version || '1.0.0'}</Text>
    </Pressable>
  );
}

function cerrarHoja(vista) {
  if (vista === 'bienvenida') return;
  // Cerrar el pregón sin tocar nada también es decidir: que cada uno haga lo suyo.
  if (vista === 'pregon') recorrido.anotar({ eligio: true });
  if (vista === 'cierre') recorrido.anotar({ cerrada: true });
  recorrido.abrir(null);
}

// Las hojas del recorrido, en un solo Modal: Bienvenida, pregón, menú del engranaje, cierre y salida del autor.
export function Recorrido() {
  const game = useGame();
  const { limpiar } = useToast();
  const { visita, vista } = useRecorrido();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  // Peticiones que siguen en camino tras el tope: reintentar las espera en vez de mandar otra.
  const carga = useRef(null);
  const vuelta = useRef(null);
  const intento = useRef(false);
  const cerrar = () => { setError(''); cerrarHoja(vista); };
  useEscapeWeb(vista !== null, cerrar);
  if (!vista) return null;
  const nombre = nombreDeAldea(semillaAldea(game.aldea));

  const conRed = async (accion, textoError) => {
    setOcupado(true);
    setError('');
    try {
      await accion();
    } catch (fallo) {
      setError(textoError(fallo));
    } finally {
      setOcupado(false);
    }
  };

  const empezar = () => conRed(async () => {
    intento.current = true;
    carga.current ??= game.aplicarEscenario('recorrido').finally(() => { carga.current = null; });
    const aldea = await conTope(carga.current, LIMITE_RED_MS);
    if (!aldea) return; // Se cerró la sesión.
    game.cambiarVelocidadDemo(1);
    limpiar(); // Los avisos duran 3 s: el siguiente no debe ver los del anterior.
    recorrido.empezarVisita(Number(aldea.ciclo.dia));
    router.navigate('/');
  }, (fallo) => (fallo.status === 429 ? 'Hubo muchos inicios seguidos. Espera un minuto.' : 'No pudimos preparar la aldea.'));

  const terminar = () => conRed(async () => {
    vuelta.current ??= (async () => {
      const cargado = await carga.current?.catch(() => null);
      // Sin escenario cargado ya está en su aldea: no hay nada que restaurar.
      if (cargado || game.tieneRespaldo) await game.restaurarAldea();
      // «Empezar» falló, pero el servidor pudo cargar el escenario y perderse la respuesta. 404: no lo cargó.
      else if (intento.current) await game.restaurarAldea().catch((fallo) => { if (fallo.status !== 404) throw fallo; });
    })().finally(() => { vuelta.current = null; });
    await conTope(vuelta.current, LIMITE_RED_MS);
    intento.current = false;
    limpiar();
    recorrido.terminar();
    router.navigate('/');
  }, () => 'Tu aldea sigue guardada. Inténtalo con conexión.');

  const aviso = error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null;

  if (vista === 'bienvenida') {
    return (
      <Modal key="bienvenida" visible animationType="none" onRequestClose={() => {}}>
        <SafeAreaView style={styles.pantalla}>
          <ScrollView contentContainerStyle={styles.bienvenida}>
            <AppIcon name="home-group" size={64} color={theme.colors.acento} />
            <Text accessibilityRole="header" style={styles.titulo}>{nombre}</Text>
            <Text style={styles.texto}>Esta aldea vive sola. Tú decides qué le hace falta.</Text>
            <Text style={styles.suave}>Unos 3 minutos</Text>
            {aviso}
            <PixelButton loading={ocupado} accessibilityLabel={ocupado ? 'Preparando la aldea' : undefined} style={styles.boton} onPress={empezar}>{error ? 'Reintentar' : 'Empezar'}</PixelButton>
            <Version />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    );
  }

  return (
    <Modal key="hoja" visible transparent animationType="none" onRequestClose={cerrar}>
      <SafeAreaView style={styles.fondo}>
        <PixelPanel variant="acento" accessibilityViewIsModal style={styles.panel}>
          <ScrollView contentContainerStyle={styles.contenido}>
            {vista === 'pregon' ? (
              <>
                <Pregon onElegir={({ cambiaron }) => recorrido.anotar({ eligio: true, cambiaron, oficio: game.aldeaRef.current?.pregon ?? null })} />
                <PixelButton onPress={cerrar}>Ver la aldea</PixelButton>
              </>
            ) : null}
            {vista === 'menu' ? (
              <>
                <Text accessibilityRole="header" style={styles.titulo}>Recorrido</Text>
                <PixelButton onPress={cerrar}>Seguir</PixelButton>
                <PixelButton variant="secundario" onPress={recorrido.siguiente}>Siguiente visitante</PixelButton>
                <Version />
              </>
            ) : null}
            {vista === 'cierre' ? (
              <>
                <Text accessibilityRole="header" style={styles.titulo}>Tu año en {nombre}</Text>
                {resumenVisita(game.aldea, visita).map((linea) => <Text key={linea} style={styles.texto}>{linea}</Text>)}
                <PixelButton onPress={recorrido.siguiente}>Siguiente visitante</PixelButton>
                <PixelButton variant="secundario" onPress={cerrar}>Seguir mirando</PixelButton>
              </>
            ) : null}
            {vista === 'salida' ? (
              <>
                <Text accessibilityRole="header" style={styles.titulo}>¿Terminar el recorrido?</Text>
                <Text style={styles.texto}>Vuelves a tu aldea, tal como la dejaste.</Text>
                {aviso}
                <PixelButton loading={ocupado} accessibilityLabel={ocupado ? 'Volviendo a tu aldea' : undefined} onPress={terminar}>Terminar</PixelButton>
                <PixelButton variant="secundario" disabled={ocupado} onPress={cerrar}>Seguir</PixelButton>
              </>
            ) : null}
          </ScrollView>
        </PixelPanel>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: theme.colors.fondo },
  bienvenida: { flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: theme.spacing[16], padding: theme.spacing[24] },
  boton: { alignSelf: 'stretch' },
  fondo: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing[16], backgroundColor: 'rgba(0,0,0,0.68)' },
  panel: { width: '100%', maxWidth: 640, maxHeight: '100%' },
  contenido: { gap: theme.spacing[12], padding: theme.spacing[4] },
  titulo: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.large, fontWeight: theme.typography.weights.heavy, textAlign: 'center' },
  texto: { ...theme.typography.cuerpo, color: theme.colors.textoPrimario, textAlign: 'center' },
  suave: { ...theme.typography.cuerpo, color: theme.colors.textoSecundario, textAlign: 'center' },
  fuerte: { ...theme.typography.cuerpoNegrita, color: theme.colors.textoPrimario },
  error: { ...theme.typography.cuerpo, color: theme.colors.peligro, textAlign: 'center' },
  version: { minHeight: 44, minWidth: 120, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  cinta: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: theme.spacing[12], paddingHorizontal: theme.spacing[12], paddingVertical: theme.spacing[8], borderRadius: 4, borderWidth: 2, borderColor: theme.colors.troncoOscuro, backgroundColor: theme.colors.superficie },
  cintaActiva: { borderColor: theme.colors.acento },
  presionada: { transform: [{ translateY: 2 }] },
  cintaTexto: { flex: 1, minWidth: 0, gap: 6 },
});
