import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { AppIcon, BuildingIcon } from './icons';
import { CostChips } from './CostChips';
import { useSonido } from '../servicios/sonidos';
import PixelPanel from './pixel/PixelPanel';
import PixelButton from './pixel/PixelButton';
import PixelBar from './pixel/PixelBar';
import { textoEspera, tiempoHasta, vozEspera } from '../game/estimacion';
import { antesYDespues } from '../game/antesYDespues';
import { useGame } from '../context/GameContext';

const ICONOS_ESPERA = { noCabe: 'warehouse', enBaja: 'trending-down', sinProduccion: 'pause-circle-outline', espera: 'clock-outline' };

// «Falta ~2 min (madera)» o por qué no se puede esperar. También la usan las reparaciones y PanelMetas.
export function LineaEspera({ espera, verbo, proximoNivel = false }) {
  const texto = textoEspera(espera, verbo);
  if (!texto) return null;
  const enEspera = espera.estado === 'espera';
  const color = enEspera ? theme.colors.textoSecundario : theme.colors.aviso;
  const conPrefijo = (frase) => (proximoNivel && enEspera ? `Próximo nivel: f${frase.slice(1)}` : frase);
  return (
    <View style={styles.espera}>
      <AppIcon name={ICONOS_ESPERA[espera.estado]} size={18} color={color} importantForAccessibility="no" />
      <Text style={[styles.reason, { color }]} accessibilityLabel={conPrefijo(vozEspera(espera, verbo))}>{conPrefijo(texto)}</Text>
    </View>
  );
}

export function BuildingCard({ buildingId, info, existente, cost, available = {}, costLoading = false, blocked = false, blockedReason, maxLevelReached = false, canPay = false, espera, effect, effectLabel, onAction, style }) {
  const sonido = useSonido();
  const integridad = existente ? (existente.integridad ?? 100) : null;
  const nextLevel = existente ? existente.nivel + 1 : null;
  const tecnologiaBonita = ({ planosAntiguos: 'Planos antiguos', metalurgia: 'Metalurgia' })[info.requiereTecnologia] || info.requiereTecnologia;
  // Cuánto del costo ya se tiene (0 a 1), para la barra del costo.
  const costoTotal = cost ? Object.values(cost).reduce((total, cantidad) => total + Number(cantidad || 0), 0) : 0;
  const reunido = cost ? Object.entries(cost).reduce((total, [recurso, cantidad]) => total + Math.min(Number(available[recurso] || 0), Number(cantidad || 0)), 0) : 0;
  const progresoCosto = costoTotal > 0 ? reunido / costoTotal : 0;
  const destacada = !blocked && !maxLevelReached && !costLoading && canPay;
  const reason = blocked ? (blockedReason || `Requiere: ${tecnologiaBonita}`) : maxLevelReached ? (info.maxNivel ? `Nivel máximo: ${info.maxNivel}` : 'Nivel máximo') : costLoading ? 'Calculando costo...' : !cost ? 'No se pudo cargar el precio.' : null;
  const faltaPagar = Boolean(cost) && !canPay && !maxLevelReached && !costLoading;
  const accion = existente ? `Mejorar ${info.nombre} a nivel ${nextLevel}` : `Construir ${info.nombre}`;

  return (
    <PixelPanel variant={blocked ? 'normal' : destacada ? 'acento' : 'elevada'} style={[styles.card, blocked && styles.blocked, style]} accessibilityLabel={`Edificio ${info.nombre}`}>
      <View style={styles.header}>
        <View style={styles.iconWrap}><BuildingIcon buildingId={buildingId} size={32} /></View>
        <View style={styles.identity}>
          <Text style={styles.name} maxFontSizeMultiplier={1.3}>{info.nombre}</Text>
          <Text style={styles.level}>{existente ? `Nv. ${existente.nivel}` : 'Sin construir'}</Text>
        </View>
        {blocked ? <AppIcon name="lock" size={20} color={theme.colors.textoSecundario} accessibilityLabel="Bloqueado" /> : null}
      </View>

      {integridad !== null ? (
        <View style={styles.integrityBlock}>
          <View style={styles.integrityHeading}><Text style={styles.integrityLabel}>Integridad</Text><Text style={styles.integrityValue}>{integridad}%</Text></View>
          <PixelBar value={integridad / 100} segments={20} color="exito" height={8} accessibilityLabel={`Integridad de ${info.nombre}`} />
        </View>
      ) : null}

      <Text style={styles.effect} accessibilityLabel={effectLabel}>{effect}</Text>

      {blocked ? (
        <Text style={styles.lockedText}>{reason}</Text>
      ) : costLoading ? (
        <View style={styles.skeletonRow}><View style={styles.skeletonChip} /><View style={styles.skeletonChip} /></View>
      ) : cost ? (
        <CostChips resources={cost} available={available} />
      ) : null}

      {/* En la rejilla, los botones de una fila quedan alineados al pie. */}
      <View style={styles.aire} />
      {blocked ? null : (
        <>
          {reason && !costLoading ? <View style={styles.reasonRow}><Text style={styles.reason}>{reason}</Text></View> : null}
          {faltaPagar ? (
            <View style={styles.reasonRow}>
              <LineaEspera espera={espera} />
              <Text style={styles.reasonPct}>{Math.floor(progresoCosto * 100)}%</Text>
            </View>
          ) : null}
          {faltaPagar ? <PixelBar value={progresoCosto} continuous color="acento" height={10} accessibilityLabel={`Recursos reunidos para ${info.nombre}`} /> : null}
          {maxLevelReached ? null : (
            <PixelButton
              accessibilityLabel={faltaPagar ? `${accion}. ${vozEspera(espera)}` : accion}
              disabled={costLoading || !cost || !canPay}
              style={styles.button}
              // Sin vibrar aquí: vibra el aviso del resultado (GameFeedback) y serían dos seguidas.
              onPress={() => { sonido.reproducir(existente ? 'mejorar' : 'construir'); onAction(); }}
            >
              {existente ? `Mejorar a Nv. ${nextLevel}` : 'Construir'}
            </PixelButton>
          )}
        </>
      )}
    </PixelPanel>
  );
}

// Tarjeta conectada a la partida. `item` sale de datosConstruccion (game/construccion.js). La usan la
// pestaña Construir y la ficha de un edificio en la escena, para que digan y hagan lo mismo.
export function TarjetaConstruccion({ item, style, alComprar }) {
  const game = useGame();
  const efecto = antesYDespues(item.info, item.existente, game.aldea, game.capacidades);
  return <BuildingCard
    buildingId={item.id}
    info={item.info}
    existente={item.existente}
    cost={item.costo}
    available={game.aldea.recursos}
    costLoading={item.loading}
    blocked={item.bloqueado}
    blockedReason={item.bloqueo}
    maxLevelReached={item.maximo}
    canPay={item.puede}
    espera={tiempoHasta(item.costo, game.aldea, game.produccion, game.capacidades, game.catalogo.factorCrecimientoUmbral)}
    effect={efecto.texto}
    effectLabel={efecto.voz}
    onAction={() => { alComprar?.(); game.tocarEdificio(item.id); }}
    style={style}
  />;
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, marginBottom: theme.spacing[12] },
  aire: { flexGrow: 1 },
  blocked: { opacity: 0.58 },
  header: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }, iconWrap: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius[10], backgroundColor: theme.colors.superficieAlta, marginRight: theme.spacing[12] },
  identity: { flex: 1 }, name: { fontFamily: theme.typography.titulo.fontFamily, fontSize: 13, lineHeight: 20, color: theme.colors.textoPrimario }, level: { color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold, marginTop: 2 },
  integrityBlock: { marginTop: theme.spacing[8] }, integrityHeading: { flexDirection: 'row', justifyContent: 'space-between' }, integrityLabel: { color: theme.colors.textoSecundario, fontSize: 14 }, integrityValue: { color: theme.colors.textoPrimario, fontSize: 14, fontWeight: theme.typography.weights.bold },
  integrityTrack: { height: 5, borderRadius: theme.radius[6], overflow: 'hidden', backgroundColor: theme.colors.superficieAlta, marginTop: 4 }, integrityFill: { height: '100%', backgroundColor: theme.colors.exito },
  effect: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, marginTop: theme.spacing[8] }, lockedText: { color: theme.colors.peligro, fontSize: 14, fontWeight: theme.typography.weights.bold, marginTop: theme.spacing[12] },
  skeletonRow: { flexDirection: 'row', gap: theme.spacing[8], marginTop: theme.spacing[12] }, skeletonChip: { width: 92, height: 30, borderRadius: theme.radius[6], backgroundColor: theme.colors.superficieAlta },
  reasonRow: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing[8], marginTop: theme.spacing[8], marginBottom: 4 }, espera: { flexDirection: 'row', flex: 1, gap: 6 }, reason: { flex: 1, color: theme.colors.aviso, fontSize: theme.typography.sizes.normal }, reasonPct: { fontFamily: theme.typography.cifra.fontFamily, fontSize: 12, lineHeight: 18, flexShrink: 0, color: theme.colors.aviso }, button: { marginTop: theme.spacing[12] }, buttonDisabled: { backgroundColor: theme.colors.superficieAlta, opacity: 0.75 }, buttonText: { color: theme.colors.superficie, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
});
