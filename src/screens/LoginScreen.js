import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../../theme';
import { AppIcon } from '../components/icons';
import PixelPanel from '../components/pixel/PixelPanel';
import PixelButton from '../components/pixel/PixelButton';
import { ERROR_CLAVE } from '../hooks/useAuth';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useGoogleSignIn } from '../servicios/google';

// Render gratis se duerme sin uso: si el login tarda más que esto, avisamos que está despertando.
const MS_AVISO_SERVIDOR_LENTO = 4000;
const PROMESAS = [
  { icono: 'account-group', texto: 'Aldeanos que deciden solos' },
  { icono: 'weather-partly-snowy', texto: 'Estaciones y edades' },
  { icono: 'clock-outline', texto: 'Avanza 8 h sin ti' },
];

function Nube({ top, desde, duracion, quieta }) {
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (quieta) return undefined;
    const animacion = Animated.loop(Animated.timing(x, { toValue: 1, duration: duracion, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    animacion.start();
    return () => animacion.stop();
  }, [x, duracion, quieta]);
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [desde, desde + 420] });
  return (
    <Animated.View pointerEvents="none" style={[styles.nube, { top, transform: [{ translateX: quieta ? desde + 120 : translateX }] }]}>
      <View style={styles.nubeArriba} />
      <View style={styles.nubeBase} />
    </Animated.View>
  );
}

function Paisaje({ reducirAnimaciones }) {
  return (
    <View style={styles.paisaje} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={[theme.colors.estacionVeranoCielo, theme.colors.nieblaPrimavera]} style={StyleSheet.absoluteFill} />
      <View style={styles.sol} />
      <Nube top={22} desde={-140} duracion={38000} quieta={reducirAnimaciones} />
      <Nube top={58} desde={-320} duracion={52000} quieta={reducirAnimaciones} />
      <View style={[styles.colina, styles.colinaLejana]} />
      <View style={[styles.colina, styles.colinaCercana]} />
      <Image source={require('../../assets/escena/portada.png')} style={styles.portada} accessible={false} />
      <View style={styles.suelo} />
    </View>
  );
}

function Campo({ etiqueta, error, ayuda, children }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{etiqueta}</Text>
      {children}
      {error ? <Text style={styles.validation}>{error}</Text> : ayuda ? <Text style={styles.hint}>{ayuda}</Text> : null}
    </View>
  );
}

export function LoginScreen({ modoRegistro, apodo, setApodo, email, setEmail, password, setPassword, error, enviando, enviarFormulario, iniciarConGoogle, cambiarModo }) {
  const google = useGoogleSignIn();
  const reducirAnimaciones = useReducedMotion();
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [intento, setIntento] = useState(false);
  const [enfocado, setEnfocado] = useState(null);
  const [servidorLento, setServidorLento] = useState(false);
  const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const passwordValida = password.length >= 6;
  const apodoValido = !modoRegistro || !apodo.trim() || (apodo.trim().length >= 3 && apodo.trim().length <= 16);
  const validar = () => { setIntento(true); if (emailValido && passwordValida && apodoValido) enviarFormulario(); };
  const elegirModo = (registro) => { if (registro !== modoRegistro) { setIntento(false); cambiarModo(); } };
  const estiloCampo = (id) => [styles.input, enfocado === id && styles.inputFocused];
  const foco = (id) => ({ onFocus: () => setEnfocado(id), onBlur: () => setEnfocado(null) });

  useEffect(() => {
    if (!enviando) return undefined;
    const temporizador = setTimeout(() => setServidorLento(true), MS_AVISO_SERVIDOR_LENTO);
    return () => {
      clearTimeout(temporizador);
      setServidorLento(false);
    };
  }, [enviando]);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Paisaje reducirAnimaciones={reducirAnimaciones} />
        <View style={styles.container}>
          <View style={styles.brand}>
            <Image source={require('../../assets/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors accessible={false} />
            <Text accessibilityRole="header" style={styles.brandName}>VILAI</Text>
            <Text style={styles.tagline}>Una aldea que crece sola</Text>
          </View>

          <View style={styles.tabs} accessibilityRole="tablist">
            {[[false, 'Entrar'], [true, 'Crear cuenta']].map(([registro, texto]) => {
              const activa = registro === modoRegistro;
              return (
                <Pressable
                  key={texto}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: activa }}
                  aria-selected={activa}
                  accessibilityLabel={registro ? 'Crear cuenta nueva' : 'Iniciar sesión'}
                  style={[styles.tab, activa && styles.tabActiva]}
                  onPress={() => elegirModo(registro)}
                >
                  <Text style={[styles.tabTexto, activa && styles.tabTextoActiva]}>{texto}</Text>
                </Pressable>
              );
            })}
          </View>

          <PixelPanel style={styles.panel}>
            <Text style={styles.title}>{modoRegistro ? 'Funda tu aldea' : 'Bienvenido de vuelta'}</Text>
            <Text style={styles.subtitle}>{modoRegistro ? 'Tus primeros aldeanos te están esperando.' : 'Tu aldea siguió avanzando mientras no estabas.'}</Text>

            {modoRegistro ? (
              <Campo
                etiqueta="Apodo para el ranking (opcional)"
                error={intento && !apodoValido ? 'Usa entre 3 y 16 caracteres.' : null}
                ayuda="Letras, números, espacios o guion bajo. Podrás decidir si apareces."
              >
                <TextInput style={estiloCampo('apodo')} {...foco('apodo')} autoComplete="off" placeholder="Tu apodo público" placeholderTextColor={theme.colors.placeholder} autoCapitalize="words" maxLength={16} value={apodo} onChangeText={setApodo} accessibilityLabel="Apodo para el ranking, opcional" />
              </Campo>
            ) : null}
            <Campo etiqueta="Correo electrónico" error={intento && !emailValido ? 'Introduce un correo válido.' : null}>
              <TextInput style={estiloCampo('email')} {...foco('email')} autoComplete="email" placeholder="nombre@ejemplo.com" placeholderTextColor={theme.colors.placeholder} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} value={email} onChangeText={setEmail} accessibilityLabel="Correo electrónico" />
            </Campo>
            <Campo etiqueta="Contraseña" error={intento && !passwordValida ? 'La contraseña debe tener al menos 6 caracteres.' : null}>
              <View style={styles.passwordRow}>
                <TextInput style={[...estiloCampo('password'), styles.passwordInput]} {...foco('password')} autoComplete={modoRegistro ? 'new-password' : 'current-password'} spellCheck={false} placeholder="Mínimo 6 caracteres" placeholderTextColor={theme.colors.placeholder} secureTextEntry={!mostrarPassword} autoCapitalize="none" value={password} onChangeText={setPassword} onSubmitEditing={validar} accessibilityLabel="Contraseña" />
                <Pressable accessibilityRole="button" accessibilityLabel={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} hitSlop={8} style={styles.eye} onPress={() => setMostrarPassword((v) => !v)}>
                  <AppIcon name={mostrarPassword ? 'eye-off' : 'eye'} size={20} />
                </Pressable>
              </View>
            </Campo>

            {error ? <View style={styles.serverError} accessibilityRole="alert"><AppIcon name="alert-circle" size={18} color={theme.colors.peligro} /><Text style={styles.errorText}>{error}{google.disponible && !modoRegistro && error === ERROR_CLAVE ? ' ¿La olvidaste? Si tu correo es de Google, entra con Google: es la misma cuenta.' : ''}</Text></View> : null}

            <PixelButton style={styles.button} loading={enviando} onPress={validar} accessibilityLabel={modoRegistro ? 'Crear cuenta' : 'Entrar'}>
              {modoRegistro ? 'Fundar mi aldea' : 'Entrar a mi aldea'}
            </PixelButton>
            {modoRegistro ? (
              <Pressable accessibilityRole="link" style={styles.privacidad} onPress={() => Linking.openURL('/privacidad.html')}>
                <Text style={styles.privacidadTexto}>Qué datos guardamos</Text>
              </Pressable>
            ) : null}
            {google.disponible ? (
              <>
                <View style={styles.separador}>
                  <View style={styles.linea} /><Text style={styles.separadorTexto}>o</Text><View style={styles.linea} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Continuar con Google"
                  accessibilityState={{ disabled: enviando }}
                  aria-disabled={enviando}
                  disabled={enviando}
                  style={({ pressed }) => [styles.botonGoogle, (pressed || enviando) && styles.botonGooglePresionado]}
                  onPress={() => iniciarConGoogle(google.obtenerIdToken)}
                >
                  <AppIcon name="google" size={20} color={theme.colors.fondo} />
                  <Text style={styles.botonGoogleTexto}>Continuar con Google</Text>
                </Pressable>
              </>
            ) : null}
            {servidorLento ? (
              <View style={styles.lento} accessibilityRole="alert" accessibilityLiveRegion="polite">
                <ActivityIndicator size="small" color={theme.colors.acento} />
                <Text style={styles.lentoTexto}>Despertando la aldea… el servidor gratuito puede tardar hasta un minuto la primera vez.</Text>
              </View>
            ) : null}
          </PixelPanel>

          <View style={styles.promesas}>
            {PROMESAS.map((promesa) => (
              <View key={promesa.texto} style={styles.promesa}>
                <AppIcon name={promesa.icono} size={18} color={theme.colors.exito} />
                <Text style={styles.promesaTexto}>{promesa.texto}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const ALTO_PAISAJE = 150;

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.fondo },
  scroll: { flexGrow: 1, backgroundColor: theme.colors.fondo },
  paisaje: { height: ALTO_PAISAJE, overflow: 'hidden', width: '100%' },
  sol: { position: 'absolute', right: 34, top: 18, width: 26, height: 26, backgroundColor: theme.colors.oro },
  nube: { position: 'absolute', left: 0 },
  nubeArriba: { width: 28, height: 10, marginLeft: 12, backgroundColor: theme.colors.pergaminoClaro },
  nubeBase: { width: 56, height: 12, backgroundColor: theme.colors.pergaminoClaro },
  colina: { position: 'absolute', height: 80, borderTopLeftRadius: 120, borderTopRightRadius: 120 },
  colinaLejana: { left: -40, right: '35%', bottom: 10, backgroundColor: theme.colors.hojaVerde },
  colinaCercana: { left: '40%', right: -60, bottom: 4, height: 70, backgroundColor: theme.colors.pradera },
  portada: { position: 'absolute', left: 14, bottom: 14, width: 304, height: 98 },
  suelo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 16, backgroundColor: theme.colors.bosqueProfundo },
  container: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: theme.spacing[24], paddingBottom: theme.spacing[32] },
  brand: { alignItems: 'center', marginTop: -36, marginBottom: theme.spacing[16] },
  logo: { width: 72, height: 72, borderWidth: 3, borderColor: theme.colors.acento, borderRadius: 4 },
  brandName: { ...theme.typography.titulo, color: theme.colors.acento, letterSpacing: 4, marginTop: theme.spacing[12] },
  tagline: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, marginTop: theme.spacing[4] },
  tabs: { flexDirection: 'row', backgroundColor: theme.colors.superficie, borderWidth: 1, borderColor: theme.colors.borde, borderRadius: 6, padding: 4, marginBottom: theme.spacing[12] },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 4 },
  tabActiva: { backgroundColor: theme.colors.superficieAlta },
  tabTexto: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.semibold },
  tabTextoActiva: { color: theme.colors.acento, fontWeight: theme.typography.weights.bold },
  panel: { padding: theme.spacing[16] },
  title: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.title, fontWeight: theme.typography.weights.heavy },
  subtitle: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, marginTop: theme.spacing[4], marginBottom: theme.spacing[16] },
  field: { marginBottom: theme.spacing[12] },
  label: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.small, fontWeight: theme.typography.weights.semibold, marginBottom: theme.spacing[4] },
  input: { minHeight: 48, backgroundColor: theme.colors.fondo, borderColor: theme.colors.bordeCampo, borderWidth: 2, borderRadius: 4, paddingHorizontal: theme.spacing[12], color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal },
  inputFocused: { borderColor: theme.colors.acento },
  hint: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small, marginTop: theme.spacing[4] },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  passwordInput: { flex: 1, paddingRight: 52 },
  eye: { position: 'absolute', right: 0, width: 48, height: '100%', alignItems: 'center', justifyContent: 'center' },
  validation: { color: theme.colors.peligro, fontSize: theme.typography.sizes.small, marginTop: theme.spacing[4] },
  serverError: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: theme.colors.fondo, borderLeftWidth: 3, borderLeftColor: theme.colors.peligro, borderRadius: 4, padding: theme.spacing[12], marginBottom: theme.spacing[12] },
  errorText: { color: theme.colors.peligro, fontSize: theme.typography.sizes.small, marginLeft: theme.spacing[8], flex: 1 },
  button: { marginTop: theme.spacing[4] },
  privacidad: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: theme.spacing[4] },
  privacidadTexto: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small, textDecorationLine: 'underline' },
  separador: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8], marginVertical: theme.spacing[12] },
  linea: { flex: 1, height: 1, backgroundColor: theme.colors.borde },
  separadorTexto: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small },
  botonGoogle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing[8], backgroundColor: theme.colors.textoPrimario, borderRadius: 4 },
  botonGooglePresionado: { opacity: 0.8 },
  botonGoogleTexto: { color: theme.colors.fondo, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
  lento: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing[8], marginTop: theme.spacing[12] },
  lentoTexto: { flex: 1, color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.small, lineHeight: 20 },
  promesas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: theme.spacing[8], marginTop: theme.spacing[24] },
  promesa: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 4, borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.superficie },
  promesaTexto: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.small },
});
