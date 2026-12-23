// Chat global. Los mensajes llegan en tiempo real por Socket.IO mientras esta pantalla está abierta;
// enviar, reportar y moderar van por la API REST, que es donde el servidor valida todo.
import { useCallback, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { volver } from '../utils/volver';
import { io } from 'socket.io-client';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { FueraDelRecorrido } from '../components/Recorrido';
import { API_URL, apiFetch } from '../api/client';
import { AppIcon } from '../components/icons';
import PixelButton from '../components/pixel/PixelButton';
import { globo } from '../utils/globo';
export { ErrorPantalla as ErrorBoundary } from '../components/ErrorBoundaryGlobal';

const MAX_CARACTERES = 100;
const MAX_EN_PANTALLA = 200;
const sinCodigo = (mensaje) => String(mensaje || '').replace(/ \(\d+\)$/, '');
const hora = (fecha) => new Date(fecha).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });

function Mensaje({ mensaje, moderador, abierto, onAbrir, onAccion }) {
  const acciones = [
    !mensaje.propio && { id: 'reportar', texto: 'Reportar' },
    moderador && mensaje.oculto && { id: 'restaurar', texto: 'Restaurar' },
    moderador && { id: 'borrar', texto: 'Borrar' },
    moderador && !mensaje.propio && { id: 'silenciar', texto: 'Silenciar' },
  ].filter(Boolean);
  return (
    <View style={[styles.fila, mensaje.propio && styles.filaPropia]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${mensaje.apodo}, ${hora(mensaje.fecha)}: ${mensaje.texto}${mensaje.oculto ? '. Oculto por reportes' : ''}`}
        accessibilityHint={acciones.length ? 'Toca para ver opciones' : undefined}
        disabled={!acciones.length}
        onPress={onAbrir}
        style={[styles.burbuja, mensaje.propio && styles.burbujaPropia, mensaje.oculto && styles.burbujaOculta]}
      >
        <View style={styles.cabecera}>
          <Text style={[styles.apodo, mensaje.propio && styles.apodoPropio]}>{mensaje.propio ? 'Tú' : mensaje.apodo}</Text>
          <Text style={styles.hora}>{hora(mensaje.fecha)}</Text>
        </View>
        <Text style={styles.texto}>{mensaje.texto}</Text>
        {mensaje.oculto ? <Text style={styles.oculto}>Oculto por reportes ({mensaje.reportes})</Text> : null}
      </Pressable>
      {abierto ? (
        <View style={styles.acciones}>
          {acciones.map((accion) => (
            <Pressable key={accion.id} accessibilityRole="button" style={styles.accion} onPress={() => onAccion(accion.id, mensaje)}>
              <Text style={[styles.accionTexto, accion.id !== 'restaurar' && accion.id !== 'reportar' && styles.accionPeligro]}>{accion.texto}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function ChatScreen() {
  return <FueraDelRecorrido><Chat /></FueraDelRecorrido>;
}

function Chat() {
  const { token, cerrarSesion } = useGame();
  const [mensajes, setMensajes] = useState([]);
  const [moderador, setModerador] = useState(false);
  const [impedimento, setImpedimento] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [conectado, setConectado] = useState(false);
  const [seCayo, setSeCayo] = useState(false);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [abierto, setAbierto] = useState(null);
  const ultimoId = useRef(null);

  // Une mensajes nuevos o actualizados por id; los ids de MongoDB se ordenan por fecha de creación.
  const mezclar = useCallback((nuevos) => setMensajes((actuales) => {
    const porId = new Map(actuales.map((m) => [m.id, m]));
    nuevos.forEach((m) => porId.set(m.id, m));
    const lista = [...porId.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).slice(-MAX_EN_PANTALLA);
    ultimoId.current = lista.at(-1)?.id ?? null;
    return lista;
  }), []);

  const cargar = useCallback(async () => {
    try {
      const despues = ultimoId.current ? `?despues=${ultimoId.current}` : '';
      const respuesta = await apiFetch(`/chat${despues}`, { token });
      mezclar(respuesta.mensajes);
      setModerador(respuesta.moderador);
      setImpedimento(respuesta.puedeEscribir);
    } catch (error) {
      setAviso(sinCodigo(error.message) || 'No se pudo cargar el chat.');
    } finally {
      setCargando(false);
    }
  }, [token, mezclar]);

  // Conectado solo mientras la pantalla está visible; al reconectar se recupera lo que llegó entretanto.
  useFocusEffect(useCallback(() => {
    // Sin esperar al tiempo real: si la red lo bloquea, los mensajes igual se leen.
    cargar();
    const socket = io(API_URL.replace(/\/api\/?$/, ''), { path: '/api/socket', auth: { token } });
    socket.on('connect', () => { setConectado(true); setSeCayo(false); cargar(); });
    // Socket.IO reconecta solo; aquí solo se informa.
    socket.on('disconnect', () => { setConectado(false); setSeCayo(true); });
    // Si el servidor rechaza el token (cuenta borrada o sesión vencida) Socket.IO no reintenta:
    // antes el chat quedaba en «Conectando…» para siempre.
    socket.on('connect_error', (error) => {
      if (error.message === 'No autorizado') {
        socket.disconnect();
        // Sin sesión, la guardia de src/app/_layout.js vuelve al ingreso.
        cerrarSesion('Tu sesión expiró. Inicia sesión de nuevo.');
        return;
      }
      setSeCayo(true);
    });
    socket.on('mensaje', (mensaje) => mezclar([mensaje]));
    socket.on('mensaje-retirado', ({ id }) => setMensajes((actuales) => actuales.filter((m) => m.id !== id)));
    return () => socket.disconnect();
  }, [token, cargar, mezclar, cerrarSesion]));

  const enviar = async () => {
    const limpio = texto.trim();
    if (!limpio || enviando) return;
    setEnviando(true);
    setAviso('');
    try {
      const { mensaje } = await apiFetch('/chat', { method: 'POST', token, body: { texto: limpio } });
      mezclar([mensaje]);
      setTexto('');
    } catch (error) {
      setAviso(sinCodigo(error.message));
      if (error.status === 403) cargar();
    } finally {
      setEnviando(false);
    }
  };

  const accionar = async (accion, mensaje) => {
    setAbierto(null);
    const rutas = {
      reportar: [`/chat/${mensaje.id}/reportar`, 'POST', 'Gracias. Si 3 personas lo reportan, se oculta.'],
      restaurar: [`/chat/${mensaje.id}/restaurar`, 'POST', 'Mensaje restaurado.'],
      borrar: [`/chat/${mensaje.id}`, 'DELETE', 'Mensaje borrado.'],
      silenciar: [`/chat/silenciar/${mensaje.autorId}`, 'POST', `${mensaje.apodo} ya no puede escribir en el chat.`],
    };
    const [ruta, method, exito] = rutas[accion];
    try {
      const respuesta = await apiFetch(ruta, { method, token, body: method === 'POST' ? {} : undefined });
      setAviso(respuesta.yaReportado ? 'Ya habías reportado este mensaje.' : exito);
      if (accion === 'borrar') setMensajes((actuales) => actuales.filter((m) => m.id !== mensaje.id));
    } catch (error) {
      setAviso(sinCodigo(error.message));
    }
  };

  const caracteres = [...texto].length;
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.columna, styles.encabezado]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver a la aldea" ref={globo('Volver a la aldea')} style={styles.volver} onPress={() => volver()}>
            <AppIcon name="arrow-left" size={20} color={theme.colors.acento} />
          </Pressable>
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={styles.titulo}>Chat de Vilai</Text>
            <Text style={styles.subtitulo} accessibilityLiveRegion="polite">
              {conectado ? 'En vivo · ' : seCayo ? 'Sin conexión, reintentando… · ' : 'Conectando… · '}los mensajes se borran a los 7 días
            </Text>
          </View>
          {/* Decorativo: el subtítulo ya dice el estado en palabras. */}
          <View style={[styles.punto, conectado && styles.puntoActivo]} accessible={false} importantForAccessibility="no" aria-hidden />
        </View>

        <FlatList
          style={styles.flex}
          contentContainerStyle={[styles.columna, styles.lista]}
          // Invertida: los mensajes nuevos quedan abajo, junto al campo de texto.
          inverted
          data={[...mensajes].reverse()}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Mensaje
              mensaje={item}
              moderador={moderador}
              abierto={abierto === item.id}
              onAbrir={() => setAbierto((actual) => (actual === item.id ? null : item.id))}
              onAccion={accionar}
            />
          )}
          ListEmptyComponent={<Text style={styles.vacio}>{cargando ? 'Cargando mensajes…' : 'Todavía no hay mensajes. ¡Saluda a las otras aldeas!'}</Text>}
        />

        {aviso ? <Text accessibilityRole="alert" style={[styles.columna, styles.aviso]}>{aviso}</Text> : null}
        {impedimento ? (
          <View style={[styles.columna, styles.bloqueo]}>
            <Text style={styles.bloqueoTexto}>{impedimento.error}</Text>
            {impedimento.motivo !== 'silenciado' ? (
              <PixelButton variant="secundario" onPress={() => router.push('/ajustes')}>Ir a Ajustes</PixelButton>
            ) : null}
          </View>
        ) : (
          <View style={[styles.columna, styles.redactor]}>
            <View style={styles.flex}>
              <TextInput
                style={styles.input}
                value={texto}
                onChangeText={setTexto}
                placeholder="Escribe a las otras aldeas…"
                placeholderTextColor={theme.colors.placeholder}
                maxLength={MAX_CARACTERES}
                multiline
                accessibilityLabel="Mensaje para el chat"
                onSubmitEditing={enviar}
                // En la web, un campo multilínea no envía con Enter (agregaba un salto de línea):
                // Enter envía y Shift+Enter hace el salto, como en cualquier chat.
                onKeyPress={(evento) => {
                  if (Platform.OS !== 'web' || evento.nativeEvent.key !== 'Enter' || evento.nativeEvent.shiftKey) return;
                  evento.preventDefault();
                  enviar();
                }}
              />
              <Text style={styles.contador}>{caracteres}/{MAX_CARACTERES}</Text>
            </View>
            <PixelButton style={styles.enviar} loading={enviando} disabled={!texto.trim()} onPress={enviar} accessibilityLabel="Enviar mensaje">Enviar</PixelButton>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.colors.fondo },
  flex: { flex: 1 },
  // En cada parte y no en el conjunto: así la rueda desplaza los mensajes también desde los márgenes.
  columna: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8], paddingHorizontal: theme.spacing[12], paddingVertical: theme.spacing[8], borderBottomWidth: 1, borderBottomColor: theme.colors.borde },
  volver: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  titulo: { ...theme.typography.titulo, fontSize: 16, lineHeight: 24, color: theme.colors.acento },
  subtitulo: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small },
  punto: { width: 12, height: 12, marginRight: theme.spacing[8], backgroundColor: theme.colors.textoSecundario },
  puntoActivo: { backgroundColor: theme.colors.exito },
  lista: { padding: theme.spacing[12], gap: theme.spacing[8], flexGrow: 1 },
  fila: { alignItems: 'flex-start' },
  filaPropia: { alignItems: 'flex-end' },
  burbuja: { maxWidth: '85%', minHeight: 44, padding: theme.spacing[8], paddingHorizontal: theme.spacing[12], borderRadius: 4, borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficie },
  burbujaPropia: { borderColor: theme.colors.acento, backgroundColor: theme.colors.superficieAlta },
  burbujaOculta: { borderStyle: 'dashed', borderColor: theme.colors.peligro },
  cabecera: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing[12] },
  apodo: { color: theme.colors.exito, fontSize: theme.typography.sizes.small, fontWeight: theme.typography.weights.bold },
  apodoPropio: { color: theme.colors.acento },
  hora: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small },
  texto: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, lineHeight: 22, marginTop: 2 },
  oculto: { color: theme.colors.peligro, fontSize: theme.typography.sizes.small, marginTop: 4 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing[8], marginTop: 4 },
  accion: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing[12], borderRadius: 4, borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficie },
  accionTexto: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.small, fontWeight: theme.typography.weights.bold },
  accionPeligro: { color: theme.colors.peligro },
  vacio: { color: theme.colors.textoSecundario, textAlign: 'center', fontSize: theme.typography.sizes.normal, padding: theme.spacing[24], transform: [{ scaleY: -1 }] },
  aviso: { color: theme.colors.aviso, fontSize: theme.typography.sizes.small, paddingHorizontal: theme.spacing[16], paddingVertical: theme.spacing[4] },
  bloqueo: { gap: theme.spacing[8], padding: theme.spacing[16], borderTopWidth: 1, borderTopColor: theme.colors.borde },
  bloqueoTexto: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal },
  redactor: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing[8], padding: theme.spacing[12], borderTopWidth: 1, borderTopColor: theme.colors.borde },
  input: { minHeight: 48, maxHeight: 120, backgroundColor: theme.colors.superficie, borderColor: theme.colors.bordeCampo, borderWidth: 2, borderRadius: 4, paddingHorizontal: theme.spacing[12], paddingVertical: theme.spacing[8], color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal },
  contador: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small, textAlign: 'right', marginTop: 2 },
  enviar: { minWidth: 88 },
});
