import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { theme } from '../theme';
import { AppIcon } from './icons';
import PixelBar from './pixel/PixelBar';
import PixelButton from './pixel/PixelButton';
import { AvatarAldeano } from './AvatarAldeano';
import { EtapaVidaIcon, datosEtapaVida } from './EtapaVidaIcon';
import { FamiliaAldeano } from './FamiliaAldeano';
import { BiografiaAldeano } from './BiografiaAldeano';
import { CaracterAldeano } from './CaracterAldeano';
import { OficioAldeano } from './OficioAldeano';
import { SeguirFamilia } from './SeguirFamilia';
import { useEscapeWeb } from '../hooks/useEscapeWeb';
import { useEscritorio } from '../hooks/useEscritorio';
import { cantidad } from '../game/format';
import { globo } from '../utils/globo';
import { PanelLateral } from './PanelLateral';

const NOMBRES_PROFESION = { lenador: 'Leñador', granjero: 'Granjero', agricultor: 'Agricultor', minero: 'Minero', guardia: 'Guardia', sin_oficio: 'Sin oficio' };

// En computador el encabezado de la escena mide 64 px (HudAldea): la ficha empieza debajo.
const ALTO_ENCABEZADO = 64;

function Barra({ nombre, valor, color }) {
  const porcentaje = Math.round(Math.max(0, Math.min(100, Number(valor || 0))));
  return <View style={styles.bar}><View style={styles.barLabel}><Text style={styles.barName}>{nombre}</Text><Text style={styles.barValue}>{porcentaje}%</Text></View><PixelBar value={porcentaje / 100} continuous color={color} height={10} accessibilityLabel={nombre} /></View>;
}

export const VillagerBottomSheet = forwardRef(function VillagerBottomSheet({ aldeano, aldea, catalogo, trabajosDisponibles = [], oro = 0, onAsignar, onBendecir, onClose }, ref) {
  const sheet = useRef(null);
  const escritorio = useEscritorio();
  const snaps = useMemo(() => ['58%', '92%'], []);
  useImperativeHandle(ref, () => ({
    abrir: () => sheet.current?.snapToIndex(0),
    cerrar: () => sheet.current?.close(),
  }), []);

  // En web, Escape cierra la hoja (antes solo se cerraba arrastrándola hacia abajo).
  useEscapeWeb(Boolean(aldeano) && !escritorio, () => sheet.current?.close());

  if (!aldeano) return null;
  const necesidades = aldeano.necesidades || {};
  const especialidad = catalogo?.rasgosAldeano?.[aldeano.rasgo]?.nombre;
  const profesion = aldeano.profesion || aldeano.trabajo || 'sin_oficio';
  const edad = Number(aldeano.edadAnios ?? aldeano.edad ?? 18);
  const nombreProfesion = NOMBRES_PROFESION[profesion] || profesion;
  const bendicionDisponible = oro >= 10;

  const contenido = (
    <>
        <View style={styles.header}>
          <AvatarAldeano aldeano={aldeano} size={64} />
          <Text style={styles.name}>{aldeano.nombre || 'Aldeano'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar la ficha del aldeano" ref={globo('Cerrar')} style={styles.cerrar} onPress={() => (escritorio ? onClose() : sheet.current?.close())}>
            <AppIcon name="close" size={24} color={theme.colors.textoPrimario} />
          </Pressable>
        </View>
        {/* Etiqueta propia: sin ella el lector leía «19 años · · Sin oficio» (el ícono y la etapa quedaban fuera). */}
        <Text style={styles.meta} accessibilityLabel={`${cantidad(edad, 'año', 'años')}, ${datosEtapaVida(aldeano).nombre}, ${nombreProfesion}`}>{cantidad(edad, 'año', 'años')} · <EtapaVidaIcon aldeano={aldeano} mostrarNombre /> · {nombreProfesion}</Text>
        <SeguirFamilia aldeano={aldeano} />
        {especialidad ? <Text style={styles.especialidad}>Especialidad: {especialidad}</Text> : null}
        <CaracterAldeano aldeano={aldeano} catalogo={catalogo} />
        <OficioAldeano aldeano={aldeano} />
        <Text style={styles.activityTitle}>Ahora mismo</Text>
        <View style={styles.activity}><AppIcon name="account-hard-hat-outline" size={22} color={theme.colors.acento} /><Text style={styles.activityText}>{aldeano.pensamientoActual || aldeano.actividadActual || 'Descansando en la aldea'}</Text></View>
        <Barra nombre="Hambre" valor={necesidades.hambre} color={theme.colors.aviso} />
        <Barra nombre="Energía" valor={necesidades.energia} color={theme.colors.estacionVeranoCielo} />
        <Barra nombre="Ánimo" valor={necesidades.animo} color={theme.colors.exito} />
        <Text style={styles.section}>Profesión</Text>
        <View style={styles.jobs}>{trabajosDisponibles.map((trabajo) => <PixelButton key={trabajo.id} style={escritorio && styles.jobMitad} disabled={trabajo.id === profesion} variant={trabajo.id === profesion ? 'secundario' : 'fantasma'} onPress={() => onAsignar(trabajo.id)}>{trabajo.nombre}</PixelButton>)}</View>
        <PixelButton disabled={!bendicionDisponible} style={styles.bless} onPress={onBendecir}>Bendecir · 10 oro</PixelButton>
        <BiografiaAldeano aldea={aldea} aldeano={aldeano} catalogo={catalogo} />
        <FamiliaAldeano aldea={aldea} aldeano={aldeano} onVerLinaje={() => (escritorio ? onClose() : sheet.current?.close())} />
        <Text style={styles.section}>Últimas acciones</Text>
        {(Array.isArray(aldeano.historial) ? aldeano.historial : []).slice(0, 5).map((accion, indice) => <View key={`${accion}-${indice}`} style={styles.history}><View style={styles.historyDot} /><Text style={styles.historyText}>{accion}</Text></View>)}
        {!aldeano.historial?.length ? <Text style={styles.empty}>Todavía no hay acciones registradas.</Text> : null}
    </>
  );

  if (escritorio) {
    return (
      <PanelLateral clave={String(aldeano.id)} etiqueta={`Ficha de ${aldeano.nombre || 'aldeano'}`} onClose={onClose} style={styles.bajoEncabezado}>{contenido}</PanelLateral>
    );
  }
  return (
    // La hoja solo existe mientras hay un aldeano seleccionado, así que nace abierta (index 0).
    // Antes nacía cerrada y un efecto llamaba a snapToIndex antes de que la hoja se midiera: no abría.
    <BottomSheet ref={sheet} index={0} snapPoints={snaps} enablePanDownToClose onClose={onClose} backgroundStyle={styles.background} handleIndicatorStyle={styles.handle}>
      <BottomSheetScrollView contentContainerStyle={styles.content}>{contenido}</BottomSheetScrollView>
    </BottomSheet>
  );
});

const styles = StyleSheet.create({
  bajoEncabezado: { top: ALTO_ENCABEZADO },
  background: { backgroundColor: theme.colors.superficie, borderTopLeftRadius: theme.radius[16], borderTopRightRadius: theme.radius[16] },
  handle: { backgroundColor: theme.colors.borde, width: 44 },
  content: { paddingHorizontal: theme.spacing[16], paddingBottom: theme.spacing[32] },
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[12], minHeight: 64 },
  name: { flex: 1, color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.title, fontWeight: theme.typography.weights.bold },
  cerrar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius[10] },
  meta: { color: theme.colors.textoSecundario, marginTop: 4 },
  especialidad: { color: theme.colors.acento, fontWeight: theme.typography.weights.bold, fontSize: theme.typography.sizes.normal, marginTop: theme.spacing[12] },
  activityTitle: { color: theme.colors.acento, fontWeight: theme.typography.weights.bold, marginTop: theme.spacing[24] },
  activity: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, marginTop: 8, borderRadius: theme.radius[10], backgroundColor: theme.colors.superficieAlta, padding: 10 },
  activityText: { flex: 1, color: theme.colors.textoPrimario },
  bar: { marginTop: theme.spacing[12] },
  barLabel: { flexDirection: 'row', justifyContent: 'space-between' },
  barName: { color: theme.colors.textoSecundario },
  barValue: { color: theme.colors.textoPrimario },
  track: { height: 8, marginTop: 4, overflow: 'hidden', borderRadius: 4, backgroundColor: theme.colors.borde },
  fill: { height: '100%', borderRadius: 4 },
  section: { color: theme.colors.acento, fontWeight: theme.typography.weights.bold, marginTop: theme.spacing[24], marginBottom: 8 },
  jobs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  jobMitad: { width: '48%' },
  jobActive: { borderColor: theme.colors.acento, backgroundColor: theme.colors.superficieAlta },
  jobText: { color: theme.colors.textoPrimario },
  bless: { marginTop: theme.spacing[16] },
  disabled: { opacity: 0.45 },
  blessText: { color: theme.colors.superficie, fontWeight: theme.typography.weights.bold },
  history: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  historyDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.acento },
  historyText: { color: theme.colors.textoSecundario },
  empty: { color: theme.colors.textoSecundario },
});
