import React, { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { AppIcon } from './icons';
import { useEscapeWeb } from '../hooks/useEscapeWeb';

const PASOS = [
  { icono: 'account-group', titulo: 'La aldea crece sola', texto: 'Los aldeanos llegan cuando juntan suficiente comida.' },
  { icono: 'home-variant', titulo: 'Construye casas', texto: 'Las casas aumentan la población máxima de tu aldea.' },
  { icono: 'hammer-wrench', titulo: 'Mejora tus edificios', texto: 'Cada nivel cuesta un 15 % más que el anterior.' },
];

export function OnboardingModal({ visible, onClose }) {
  const [paso, setPaso] = useState(0);
  const actual = PASOS[paso];
  const terminar = async () => { await AsyncStorage.setItem('vilai_onboarding_visto', '1'); onClose(); };
  // Escape equivale a «Saltar», igual que el botón Atrás de Android (onRequestClose).
  useEscapeWeb(visible, terminar);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={terminar}>
      <View style={styles.overlay}><View style={styles.card}>
        <View style={styles.topRow}><Text style={styles.progress}>{paso + 1} de {PASOS.length}</Text><Pressable accessibilityRole="button" accessibilityLabel="Saltar el tutorial" style={styles.skipButton} onPress={terminar}><Text style={styles.skip}>Saltar</Text></Pressable></View>
        <View style={styles.iconCircle}><AppIcon name={actual.icono} size={42} /></View>
        <Text style={styles.title}>{actual.titulo}</Text><Text style={styles.text}>{actual.texto}</Text>
        <View style={styles.dots}>{PASOS.map((_, index) => <View key={index} style={[styles.dot, index === paso && styles.dotActive]} />)}</View>
        <View style={styles.actions}>
          {paso > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Volver al paso anterior" style={styles.backButton} onPress={() => setPaso(paso - 1)}><Text style={styles.backText}>Atrás</Text></Pressable>
          ) : null}
          <Pressable accessibilityRole="button" style={styles.button} onPress={() => paso === PASOS.length - 1 ? terminar() : setPaso(paso + 1)}><Text style={styles.buttonText}>{paso === PASOS.length - 1 ? 'Empezar' : 'Siguiente'}</Text></Pressable>
        </View>
      </View></View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay:{flex:1,backgroundColor:theme.colors.fondo,alignItems:'center',justifyContent:'center',padding:theme.spacing[24]},
  card:{width:'100%',maxWidth:390,backgroundColor:theme.colors.superficie,borderWidth:1,borderColor:theme.colors.borde,borderRadius:theme.radius[16],padding:theme.spacing[24],alignItems:'center'},
  topRow:{width:'100%',flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:theme.spacing[16]}, progress:{color:theme.colors.textoSecundario,fontSize:theme.typography.sizes.small}, skip:{color:theme.colors.acento,fontSize:theme.typography.sizes.small,fontWeight:theme.typography.weights.bold}, iconCircle:{width:88,height:88,borderRadius:44,alignItems:'center',justifyContent:'center',backgroundColor:theme.colors.superficieAlta,borderWidth:2,borderColor:theme.colors.acento,marginBottom:theme.spacing[16]}, title:{color:theme.colors.textoPrimario,fontSize:theme.typography.sizes.large,fontWeight:theme.typography.weights.heavy,textAlign:'center'}, text:{color:theme.colors.textoSecundario,fontSize:theme.typography.sizes.normal,textAlign:'center',marginTop:theme.spacing[8],lineHeight:22}, dots:{flexDirection:'row',gap:theme.spacing[8],marginVertical:theme.spacing[24]}, dot:{width:8,height:8,borderRadius:4,backgroundColor:theme.colors.borde}, dotActive:{width:22,backgroundColor:theme.colors.acento}, actions:{width:'100%',flexDirection:'row',gap:theme.spacing[8]}, skipButton:{minHeight:44,minWidth:44,justifyContent:'center',paddingHorizontal:theme.spacing[8]}, backButton:{flex:1,minHeight:48,borderRadius:theme.radius[10],borderWidth:1,borderColor:theme.colors.acento,alignItems:'center',justifyContent:'center'}, backText:{color:theme.colors.acento,fontSize:theme.typography.sizes.normal,fontWeight:theme.typography.weights.bold}, button:{flex:2,minHeight:48,backgroundColor:theme.colors.acento,borderRadius:theme.radius[10],paddingVertical:14,alignItems:'center',justifyContent:'center'},   buttonText:{color:theme.colors.tintaProfunda,fontSize:theme.typography.sizes.normal,fontWeight:theme.typography.weights.bold},
});