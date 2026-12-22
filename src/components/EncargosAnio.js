import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { useHapticsFeedback } from '../context/HapticsContext';
import { useSonido } from '../servicios/sonidos';
import { encargosDelAnio, premioEncargo } from '../game/encargos';
import { formatoEspera } from '../game/estimacion';
import { puedePagar } from '../game/simulation';
import { ANIO_SEGUNDOS } from '../game/tiempo';
import { AppIcon } from './icons';
import PixelButton from './pixel/PixelButton';

const lista = (cantidades) => Object.entries(cantidades)
  .map(([recurso, cantidad]) => (recurso === 'puntosInvestigacion' ? `${cantidad} puntos de investigación` : `${cantidad} de ${recurso}`))
  .join(' y ');

// Por qué no conviene (o no se puede) entregar ahora. `impide` apaga el botón: nadie paga a cambio de nada.
function avisoDe(encargo, aldea, catalogo) {
  const falta = Object.entries(encargo.pide).find(([recurso, cantidad]) => Number(aldea.recursos?.[recurso] || 0) < cantidad);
  if (falta) return { impide: true, texto: `Tienes ${Math.floor(aldea.recursos?.[falta[0]] || 0)} de ${falta[1]} de ${falta[0]}.` };
  const [recurso, sobra] = Object.entries(premioEncargo(aldea, encargo, catalogo).sobrante)[0] || [];
  if (!recurso) return null;
  const caben = Math.floor(encargo.da[recurso] - sobra);
  if (caben < 1) return { impide: true, texto: `No te cabe más ${recurso}: gasta un poco antes.` };
  return { impide: false, texto: `Solo caben ${caben} de ${encargo.da[recurso]} de ${recurso}.` };
}

// Sección «Encargos del año» de PanelMetas: trueques opcionales que se renuevan cada primavera.
export function EncargosAnio() {
  const { aldea, catalogo, entregar } = useGame();
  const haptics = useHapticsFeedback();
  const sonido = useSonido();
  const encargos = encargosDelAnio(aldea, catalogo);
  if (!encargos.length) return null;
  const restante = Math.max(0, ANIO_SEGUNDOS - Number(aldea.ciclo?.segundos || 0));

  return (
    <View style={styles.seccion}>
      <Text accessibilityRole="header" style={styles.titulo}>Encargos del año {aldea.ciclo?.dia}</Text>
      <Text style={styles.detalle}>Se renuevan en primavera ({formatoEspera(restante).visible}).</Text>
      {encargos.map((encargo) => {
        const aviso = encargo.entregado ? null : avisoDe(encargo, aldea, catalogo);
        const trato = `Pide ${lista(encargo.pide)} y da ${lista(encargo.da)}.`;
        return (
          <View key={encargo.id} style={[styles.encargo, encargo.entregado && styles.entregado]}>
            <Text style={styles.quien}>{encargo.quien}</Text>
            <Text style={styles.detalle}>«{encargo.texto}»</Text>
            <Text style={styles.trato}>{trato}</Text>
            {encargo.entregado ? (
              <View style={styles.fila}>
                <AppIcon name="check-circle" size={20} color={theme.colors.exito} />
                <Text style={styles.hecho}>Entregado</Text>
              </View>
            ) : (
              <>
                {aviso ? <Text style={styles.aviso}>{aviso.texto}</Text> : null}
                <PixelButton
                  accessibilityLabel={`Entregar encargo: ${encargo.quien}. ${trato}${aviso ? ` ${aviso.texto}` : ''}`}
                  disabled={Boolean(aviso?.impide) || !puedePagar(aldea.recursos, encargo.pide)}
                  style={styles.boton}
                  onPress={() => {
                    if (!entregar(encargo.id)) return;
                    haptics.success();
                    sonido.reproducir('reclamar');
                  }}
                >
                  Entregar
                </PixelButton>
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  seccion: { marginTop: theme.spacing[16], gap: theme.spacing[8] },
  titulo: { ...theme.typography.cuerpoNegrita, color: theme.colors.acento },
  encargo: { padding: theme.spacing[12], gap: 4, borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficieAlta },
  entregado: { borderColor: theme.colors.exito },
  quien: { ...theme.typography.cuerpoNegrita, color: theme.colors.textoPrimario },
  detalle: { ...theme.typography.cuerpo, color: theme.colors.textoSecundario },
  trato: { ...theme.typography.cuerpo, color: theme.colors.textoPrimario },
  aviso: { ...theme.typography.cuerpo, color: theme.colors.aviso },
  fila: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8], marginTop: 4 },
  hecho: { ...theme.typography.cuerpoNegrita, color: theme.colors.exito },
  boton: { marginTop: theme.spacing[8] },
});
