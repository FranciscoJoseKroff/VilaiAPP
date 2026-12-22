import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { resumenLibro, tituloAldea } from '../game/libro';
import { nombreDeAldea } from '../game/nombres';
import { semillaAldea } from '../game/relatos';
import { cantidad } from '../game/format';
import { idLibro, libroVisto } from '../components/CronicaSheet';
import { AppIcon } from '../components/icons';
import PixelBar from '../components/pixel/PixelBar';
import PixelBadge from '../components/pixel/PixelBadge';
export { ErrorPantalla as ErrorBoundary } from '../components/ErrorBoundaryGlobal';

// Memorizada y con props simples: el juego cambia cada segundo y las 22 páginas casi nunca.
const Pagina = memo(function Pagina({ titulo, texto, pista, icono, anio, nueva, dosColumnas }) {
  const nombre = anio ? titulo : 'Página en blanco';
  const detalle = anio ? texto : `${pista}.`;
  return (
    <View
      accessible
      accessibilityLabel={`${nombre}. ${detalle}${anio ? ` Año ${anio}.` : ''}${nueva ? ' Página nueva' : ''}`}
      style={[styles.pagina, dosColumnas && styles.mitad, Boolean(anio) && styles.paginaAnotada]}
    >
      <AppIcon name={anio ? icono : 'help'} size={32} color={anio ? theme.colors.acento : theme.colors.textoSecundario} />
      <View style={styles.flex}>
        <View style={styles.filaTitulo}>
          <Text style={[styles.paginaTitulo, !anio && styles.enBlanco]}>{nombre}</Text>
          {nueva ? <PixelBadge label="nuevo" /> : null}
        </View>
        <Text style={anio ? styles.texto : styles.pista}>{detalle}</Text>
        {anio ? <Text style={styles.anio}>Año {anio}</Text> : null}
      </View>
    </View>
  );
});

export default function LibroScreen() {
  const game = useGame();
  const { aldea, catalogo } = game;
  const dosColumnas = useWindowDimensions().width >= 820;
  const aldeaId = idLibro(game);
  // Lo visto antes de entrar: así «NUEVO» sigue en pantalla aunque la visita ya quede guardada.
  const [vistasAlEntrar, setVistasAlEntrar] = useState(undefined);
  useEffect(() => {
    let activo = true;
    libroVisto.cargar(aldeaId).then((vistas) => activo && setVistasAlEntrar(vistas));
    return () => { activo = false; };
  }, [aldeaId]);

  const { total, anotadas } = resumenLibro(aldea, catalogo);
  const claveAnotadas = anotadas.join(',');
  useEffect(() => {
    if (vistasAlEntrar !== undefined && claveAnotadas) libroVisto.marcar(aldeaId, claveAnotadas.split(','));
  }, [aldeaId, vistasAlEntrar, claveAnotadas]);

  const capitulos = useMemo(() => {
    const anios = new Map((aldea?.libro || []).map((pagina) => [pagina.id, pagina.anio]));
    const grupos = new Map();
    for (const pagina of catalogo?.libro || []) {
      if (!grupos.has(pagina.capitulo)) grupos.set(pagina.capitulo, []);
      grupos.get(pagina.capitulo).push({ ...pagina, anio: anios.get(pagina.id) });
    }
    return [...grupos];
  }, [aldea?.libro, catalogo?.libro]);

  const titulo = tituloAldea(anotadas.length);
  const faltan = titulo.siguiente ? titulo.siguiente.desde - anotadas.length : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver a la aldea" style={styles.volver} onPress={() => router.back()}>
          <AppIcon name="arrow-left" size={20} color={theme.colors.acento} />
          <Text style={styles.volverTexto}>Aldea</Text>
        </Pressable>
        <View style={styles.encabezado}>
          <Text accessibilityRole="header" style={[styles.titulo, styles.flex]}>Libro de la aldea</Text>
          {total ? <Text accessibilityLabel={`${anotadas.length} de ${total} páginas`} style={styles.contador}>{anotadas.length}/{total}</Text> : null}
        </View>
        {total ? (
          <>
            <Text style={styles.pista}>Lo que {nombreDeAldea(semillaAldea(aldea))} ha vivido.{anotadas.length <= 3 ? ' Se escribe solo, a medida que la aldea vive.' : ''}</Text>
            <PixelBar value={anotadas.length / total} continuous color="acento" height={12} style={styles.barra} accessibilityLabel="Páginas descubiertas" />
            <Text style={styles.texto}>
              <Text style={styles.tituloAldea}>{titulo.nombre}</Text>
              {titulo.siguiente
                ? ` · ${faltan === 1 ? 'falta' : 'faltan'} ${cantidad(faltan, 'página', 'páginas')} para «${titulo.siguiente.nombre}»`
                : ' · El libro está completo.'}
            </Text>
            {capitulos.map(([capitulo, paginas]) => {
              const hechas = paginas.filter((pagina) => pagina.anio).length;
              return (
                <View key={capitulo} style={styles.capitulo}>
                  <View accessible accessibilityRole="header" accessibilityLabel={`${capitulo}, ${hechas} de ${paginas.length}`} style={styles.encabezado}>
                    <Text style={styles.capituloTitulo}>{capitulo}</Text>
                    <Text style={styles.tituloAldea}>{hechas}/{paginas.length}</Text>
                  </View>
                  <View style={[styles.lista, dosColumnas && styles.listaDoble]}>
                    {paginas.map((pagina) => (
                      <Pagina
                        key={pagina.id}
                        titulo={pagina.titulo}
                        texto={pagina.texto}
                        pista={pagina.pista}
                        icono={pagina.icono}
                        anio={pagina.anio}
                        nueva={Boolean(pagina.anio && vistasAlEntrar && !vistasAlEntrar.includes(pagina.id))}
                        dosColumnas={dosColumnas}
                      />
                    ))}
                  </View>
                </View>
              );
            })}
          </>
        ) : (
          <Text style={styles.pista}>El libro se abrirá cuando cargue el catálogo.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.colors.fondo },
  container: { width: '100%', maxWidth: 960, alignSelf: 'center', padding: theme.spacing[16], paddingBottom: theme.spacing[32] },
  volver: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: theme.spacing[8], minHeight: 44, paddingHorizontal: theme.spacing[8] },
  volverTexto: { ...theme.typography.cuerpoNegrita, color: theme.colors.acento },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing[12], marginVertical: theme.spacing[8] },
  titulo: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.large, fontWeight: theme.typography.weights.heavy },
  contador: { color: theme.colors.acento, fontSize: theme.typography.sizes.large, fontWeight: theme.typography.weights.heavy },
  barra: { marginVertical: theme.spacing[8] },
  tituloAldea: { ...theme.typography.cuerpoNegrita, color: theme.colors.acento },
  capitulo: { marginTop: theme.spacing[16] },
  capituloTitulo: { ...theme.typography.cuerpoNegrita, fontSize: theme.typography.sizes.title, color: theme.colors.textoPrimario },
  lista: { gap: theme.spacing[8] },
  listaDoble: { flexDirection: 'row', flexWrap: 'wrap' },
  pagina: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[12], width: '100%', padding: theme.spacing[12], borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficie },
  mitad: { width: '49%' },
  paginaAnotada: { borderColor: theme.colors.acento },
  flex: { flex: 1 },
  // El título se acorta antes que la etiqueta; si no caben juntos a 320 px, «NUEVO» baja a su línea.
  filaTitulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing[8] },
  paginaTitulo: { ...theme.typography.cuerpoNegrita, flexShrink: 1, color: theme.colors.acento },
  enBlanco: { color: theme.colors.textoPrimario },
  texto: { ...theme.typography.cuerpo, color: theme.colors.textoPrimario },
  pista: { ...theme.typography.cuerpo, color: theme.colors.textoSecundario },
  anio: { ...theme.typography.cuerpo, color: theme.colors.textoSecundario },
});
