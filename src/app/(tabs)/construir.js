import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../../theme';
import { useGame } from '../../context/GameContext';
import { puedePagar } from '../../game/simulation';
import { datosConstruccion, idsPorSeccion, seccionesConstruccion } from '../../game/construccion';
import { tiempoHasta, vozEspera } from '../../game/estimacion';
import { LineaEspera, TarjetaConstruccion } from '../../components/BuildingCard';
import { CostChips } from '../../components/CostChips';
import PixelPanel from '../../components/pixel/PixelPanel';
import PixelBar from '../../components/pixel/PixelBar';
import PixelButton from '../../components/pixel/PixelButton';
import { Rejilla } from '../../components/Rejilla';
import { ANCHO_REJILLA, useColumnas } from '../../hooks/useColumnas';
import { EncabezadoPestana } from '../../components/EncabezadoPestana';
import { AppIcon } from '../../components/icons';
export { ErrorPantalla as ErrorBoundary } from '../../components/ErrorBoundaryGlobal';

// Al comprar, el orden de las tarjetas queda fijo hasta que se deja de tocar un momento: si se movían
// bajo el dedo, un toque repetido pagaba otro edificio.
const ORDEN_FIJO_MS = 1500;

export default function ConstruirTab() {
  const game = useGame();
  const recursos = game.aldea?.recursos || {};
  const columnas = useColumnas(300);
  const [verBloqueados, setVerBloqueados] = useState(false);
  const [orden, setOrden] = useState(null);
  const soltarOrden = useRef(null);
  const secciones = seccionesConstruccion(datosConstruccion(game.aldea, game.catalogo, game.costosMejora), orden);
  const { disponibles, casi, cargando, sinPrecio, bloqueados, maximos } = secciones;
  const alargarOrden = () => {
    clearTimeout(soltarOrden.current);
    soltarOrden.current = setTimeout(() => setOrden(null), ORDEN_FIJO_MS);
  };
  const fijarOrden = () => { setOrden(idsPorSeccion(secciones)); alargarOrden(); };
  const esperaDe = (costo) => tiempoHasta(costo, game.aldea, game.produccion, game.capacidades, game.catalogo.factorCrecimientoUmbral);
  const edificados = game.aldea.edificios || [];

  const renderCard = (item) => <TarjetaConstruccion key={item.id} item={item} alComprar={fijarOrden} />;

  const damaged = edificados.filter((e) => (e.integridad ?? 100) < 100);

  return (
    <View style={styles.pantalla} onStartShouldSetResponderCapture={() => { if (orden) alargarOrden(); return false; }}>
    <EncabezadoPestana titulo="Construir" />
    <ScrollView contentContainerStyle={[styles.container, { maxWidth: ANCHO_REJILLA, width: '100%', alignSelf: 'center' }]}>
      {!edificados.length ? (
        <PixelPanel variant="normal" style={styles.empty}>
          <Text style={styles.emptyTitle}>Empieza por el Aserradero</Text>
          <Text style={styles.emptyText}>Tienes la madera justa. Los aldeanos eligen su oficio solos.</Text>
        </PixelPanel>
      ) : null}

      {disponibles.length ? <><Text style={styles.section}>Disponibles ahora</Text><Rejilla columnas={columnas}>{disponibles.map(renderCard)}</Rejilla></> : null}
      {casi.length ? <><Text style={styles.section}>Casi disponibles</Text><Rejilla columnas={columnas}>{casi.map(renderCard)}</Rejilla></> : null}
      {cargando.length ? <><Text style={styles.section}>Calculando mejoras</Text><Rejilla columnas={columnas}>{cargando.map(renderCard)}</Rejilla></> : null}
      {sinPrecio.length ? <><Text style={styles.section}>Sin precio</Text><Rejilla columnas={columnas}>{sinPrecio.map(renderCard)}</Rejilla></> : null}
      {bloqueados.length ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: verBloqueados }}
            aria-expanded={verBloqueados}
            accessibilityLabel={`${verBloqueados ? 'Ocultar' : 'Ver'} bloqueados, ${bloqueados.length}`}
            style={styles.plegable}
            onPress={() => setVerBloqueados((actual) => !actual)}
          >
            <Text style={styles.section}>Bloqueados ({bloqueados.length})</Text>
            <AppIcon name={verBloqueados ? 'chevron-up' : 'chevron-down'} size={22} color={theme.colors.acento} />
          </Pressable>
          {verBloqueados ? <Rejilla columnas={columnas}>{bloqueados.map(renderCard)}</Rejilla> : null}
        </>
      ) : null}

      {maximos.length ? <><Text style={styles.section}>Nivel máximo</Text><Rejilla columnas={columnas}>{maximos.map(renderCard)}</Rejilla></> : null}

      {damaged.length ? <>
        <Text style={styles.section}>Reparaciones</Text>
        <Rejilla columnas={columnas}>{damaged.map((edificio) => {
          const info = game.catalogo.tiposEdificio[edificio.tipoId];
          const integridad = edificio.integridad ?? 100;
          const costo = { madera: Math.ceil((100 - integridad) / 20) * 8 };
          const puedeReparar = puedePagar(recursos, costo);
          const espera = esperaDe(costo);
          const accion = `Reparar ${info?.nombre || edificio.tipoId}`;
          return (
            <PixelPanel key={edificio.tipoId} variant="elevada" style={styles.repair}>
              <View style={styles.repairHeader}><Text style={styles.repairName}>{info?.nombre || edificio.tipoId}</Text><Text style={styles.repairValue}>{integridad}%</Text></View>
              <PixelBar value={integridad / 100} continuous color="aviso" height={12} accessibilityLabel={`Integridad de ${info.nombre}`} />
              <CostChips resources={costo} available={recursos} />
              {puedeReparar ? null : <View style={styles.repairWait}><LineaEspera espera={espera} /></View>}
              <PixelButton accessibilityLabel={puedeReparar ? accion : `${accion}. ${vozEspera(espera)}`} disabled={!puedeReparar} style={styles.repairButton} onPress={() => game.repararEdificio(edificio.tipoId)}>Reparar</PixelButton>
            </PixelPanel>
          );
        })}</Rejilla>
      </> : null}

    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: theme.colors.fondo },
  container: { flexGrow: 1, backgroundColor: theme.colors.fondo, padding: theme.spacing[12], paddingBottom: 88 },
  section: { fontFamily: theme.typography.titulo.fontFamily, fontSize: 12, lineHeight: 18, color: theme.colors.acento, marginTop: theme.spacing[12], marginBottom: theme.spacing[8] },
  plegable: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  empty: { backgroundColor: theme.colors.superficie, borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius[16], padding: theme.spacing[16], marginBottom: theme.spacing[8] },
  emptyTitle: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.title, fontWeight: theme.typography.weights.bold },
  emptyText: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, marginTop: theme.spacing[8] },
  repair: { flexGrow: 1, backgroundColor: theme.colors.superficie, borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius[16], padding: theme.spacing[16], marginBottom: theme.spacing[12] },
  repairHeader: { flexDirection: 'row', justifyContent: 'space-between' }, repairName: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold }, repairValue: { color: theme.colors.textoSecundario, fontSize: 14 },
  integrityTrack: { height: 6, borderRadius: theme.radius[6], overflow: 'hidden', backgroundColor: theme.colors.superficieAlta, marginTop: theme.spacing[8] }, integrityFill: { height: '100%', backgroundColor: theme.colors.aviso },
  repairWait: { flexDirection: 'row', marginTop: theme.spacing[8] },
  repairButton: { marginTop: theme.spacing[12] }, buttonDisabled: { backgroundColor: theme.colors.superficieAlta, opacity: 0.75 }, repairText: { color: theme.colors.superficie, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  message: { color: theme.colors.textoPrimario, backgroundColor: theme.colors.superficieAlta, padding: theme.spacing[12], borderRadius: theme.radius[10], marginTop: theme.spacing[8], fontSize: 14 },
});
