import { useEffect, useSyncExternalStore } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { theme } from '../../theme';
import { AppIcon } from './icons';
import { AvatarAldeano } from './AvatarAldeano';
import { useEscapeWeb } from '../hooks/useEscapeWeb';
import { cantidad } from '../game/format';
import { relatoDeEntrada } from '../game/relatos';
import { nombreDeAldea } from '../game/nombres';
import { textoUbicacion } from './UbicacionAldea';
import { useGame } from '../context/GameContext';
import { crearLibroVisto, resumenLibro, tituloAldea } from '../game/libro';

const ICONOS = { evento: 'weather-lightning', construccion: 'hammer', edad: 'crown', oficio: 'school' };

// Lo visto en un escenario (id con «:demo») queda solo en memoria: no toca el libro de la aldea real.
const esDemo = (clave) => clave.includes(':demo');
export const libroVisto = crearLibroVisto({
  getItem: async (clave) => (esDemo(clave) ? null : AsyncStorage.getItem(clave)),
  setItem: async (clave, valor) => (esDemo(clave) ? undefined : AsyncStorage.setItem(clave, valor)),
});

// El escenario comparte _id con la aldea real; con la sesión, además, cada visitante lo abre sin ver.
export function idLibro({ aldea, tieneRespaldo, sesionAldea }) {
  if (!aldea?._id) return null;
  return tieneRespaldo ? `${aldea._id}:demo:${sesionAldea}` : String(aldea._id);
}

// Resumen del Libro para el HUD y esta hoja. `total` es 0 si el servidor aún no lo trae: la función se oculta.
export function useLibro() {
  const game = useGame();
  const { aldea, catalogo } = game;
  const aldeaId = idLibro(game);
  const vistas = useSyncExternalStore(libroVisto.suscribir, () => libroVisto.leer(aldeaId), () => undefined);
  useEffect(() => {
    libroVisto.cargar(aldeaId);
  }, [aldeaId]);
  return resumenLibro(aldea, catalogo, vistas);
}

function EntradaLibro({ libro, onAbrir }) {
  const { total, anotadas, nuevas } = libro;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Libro de la aldea, ${anotadas.length} de ${total} páginas${nuevas ? `, ${cantidad(nuevas, 'página nueva', 'páginas nuevas')}` : ''}. Abre el libro`}
      style={styles.libro}
      onPress={onAbrir}
    >
      <AppIcon name="book-open-variant" size={24} color={theme.colors.acento} />
      <View style={styles.flex}>
        <Text style={styles.libroTitulo}>Libro de la aldea</Text>
        <Text style={styles.texto}>{anotadas.length} de {total} páginas</Text>
      </View>
      {nuevas ? <View style={styles.punto} /> : null}
      <AppIcon name="chevron-right" size={24} color={theme.colors.textoSecundario} />
    </Pressable>
  );
}

// Hoja inferior con la edad actual y la crónica completa (antes ocupaban la pantalla Aldea).
export function CronicaSheet({ visible, onClose, edad, entradas, semilla = 0, ubicacion }) {
  const insets = useSafeAreaInsets();
  const libro = useLibro();
  useEscapeWeb(visible, onClose);
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar la crónica" style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: theme.spacing[16] + insets.bottom }]}>
          <View style={styles.handle} />
          <View style={styles.encabezado}>
            <View style={styles.flex}>
              <Text accessibilityRole="header" style={styles.titulo} numberOfLines={2}>Crónica de {nombreDeAldea(semilla)}</Text>
              {libro.total ? <Text style={styles.tituloAldea}>{tituloAldea(libro.anotadas.length).nombre}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} onPress={onClose}>
              <AppIcon name="close" size={22} />
            </Pressable>
          </View>

          {libro.total ? <EntradaLibro libro={libro} onAbrir={() => { onClose(); router.push('/libro'); }} /> : null}
          {ubicacion ? (
            <View style={styles.lugar}>
              <AppIcon name="map-marker-radius" size={18} color={theme.colors.acento} />
              <Text style={[styles.texto, styles.flex]}>Aldea fundada en {textoUbicacion(ubicacion)}</Text>
            </View>
          ) : null}
          {edad ? (
            <View style={styles.edad} accessible accessibilityLabel={`${edad.nombre}. ${edad.quedan === 1 ? 'Queda' : 'Quedan'} ${cantidad(edad.quedan, 'año', 'años')}. ${edad.descripcion}`}>
              <View style={styles.edadFila}>
                <AppIcon name={edad.icono || 'weather-partly-cloudy'} size={28} color={theme.colors.acento} />
                <View style={styles.flex}>
                  <Text style={styles.edadNombre}>{edad.nombre}</Text>
                  <Text style={styles.edadQuedan}>Quedan {edad.quedan} año{edad.quedan === 1 ? '' : 's'}</Text>
                </View>
              </View>
              <Text style={styles.texto}>{edad.descripcion}</Text>
              <Text style={styles.edadEfectos}>{edad.efectos.length ? edad.efectos.join(' · ') : 'Sin modificaciones'}</Text>
            </View>
          ) : null}

          <FlatList
            data={entradas}
            keyExtractor={(entrada, indice) => `${entrada.anio}-${entrada.tipo}-${indice}`}
            contentContainerStyle={styles.lista}
            ListEmptyComponent={(
              <View style={styles.vacio}>
                <AppIcon name="book-open-outline" size={24} color={theme.colors.textoSecundario} />
                <Text style={[styles.texto, styles.flex]}>La historia de tu aldea comienza aquí.</Text>
              </View>
            )}
            renderItem={({ item }) => {
              // El texto guardado es simple; la gramática lo adorna solo al mostrarlo (src/game/relatos.js).
              const relato = relatoDeEntrada(item, semilla);
              return (
              <View style={styles.entrada} accessible accessibilityLabel={`Año ${item.anio}. ${relato}`}>
                {item.tipo === 'aldeano'
                  ? <AvatarAldeano aldeano={{ nombre: item.texto.replace(/^Llegó\s+/i, '') }} size={32} />
                  : <View style={styles.icono}><AppIcon name={ICONOS[item.tipo] || 'book-open-page-variant'} size={20} color={theme.colors.acento} /></View>}
                <View style={styles.flex}>
                  <Text style={styles.anio}>Año {item.anio}</Text>
                  <Text style={styles.texto}>{relato}</Text>
                </View>
              </View>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  lugar: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8], marginBottom: theme.spacing[12] },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.62)' },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    maxHeight: '85%',
    backgroundColor: theme.colors.superficie,
    borderTopLeftRadius: theme.radius[16],
    borderTopRightRadius: theme.radius[16],
    borderWidth: 1,
    borderColor: theme.colors.borde,
    paddingHorizontal: theme.spacing[16],
    paddingTop: theme.spacing[8],
  },
  handle: { width: 42, height: 4, alignSelf: 'center', borderRadius: 4, backgroundColor: theme.colors.textoSecundario, marginBottom: theme.spacing[12] },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing[12] },
  titulo: { ...theme.typography.titulo, color: theme.colors.textoPrimario },
  tituloAldea: { ...theme.typography.cuerpo, color: theme.colors.acento },
  libro: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[12], minHeight: 56, padding: theme.spacing[8], borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficieAlta, marginBottom: theme.spacing[12] },
  libroTitulo: { ...theme.typography.cuerpoNegrita, color: theme.colors.textoPrimario },
  punto: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.acento },
  cerrar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius[10], backgroundColor: theme.colors.superficieAlta },
  flex: { flex: 1 },
  edad: { gap: theme.spacing[8], padding: theme.spacing[12], borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.fondo, marginBottom: theme.spacing[16] },
  edadFila: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8] },
  edadNombre: { ...theme.typography.titulo, fontSize: 16, lineHeight: 24, color: theme.colors.textoPrimario },
  edadQuedan: { ...theme.typography.cuerpo, color: theme.colors.acento },
  edadEfectos: { ...theme.typography.cuerpoNegrita, color: theme.colors.exito },
  lista: { paddingBottom: theme.spacing[8] },
  entrada: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing[12], paddingVertical: theme.spacing[8], borderBottomWidth: 1, borderBottomColor: theme.colors.borde },
  icono: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  anio: { ...theme.typography.cuerpoNegrita, color: theme.colors.acento },
  texto: { ...theme.typography.cuerpo, color: theme.colors.textoPrimario },
  vacio: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8], minHeight: 44 },
});
