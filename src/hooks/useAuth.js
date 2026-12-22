import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch, guardarToken, leerTokenGuardado } from '../api/client';

// La escribe GameFeedback mientras se juega. Si falta, en este navegador nunca se entró: el ingreso abre en «Crear cuenta».
export const CLAVE_ULTIMA_VISITA = 'vilai_last_active';

export function useAuth() {
  const [token, setToken] = useState(null);
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [error, setError] = useState('');
  const [modoRegistro, setModoRegistro] = useState(false);
  const [nombre, setNombre] = useState('');
  const [apodo, setApodo] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let activo = true;
    Promise.all([leerTokenGuardado(), AsyncStorage.getItem(CLAVE_ULTIMA_VISITA).catch(() => 'desconocida')]).then(([tokenGuardado, visita]) => {
      if (!activo) return;
      if (tokenGuardado) setToken(tokenGuardado);
      setModoRegistro(!visita);
      setVerificandoSesion(false);
    });
    return () => { activo = false; };
  }, []);

  const cerrarSesion = useCallback(async () => {
    await guardarToken(null);
    setToken(null);
    setModoRegistro(false);
    setVerificandoSesion(false);
  }, []);

  async function enviarFormulario() {
    setEnviando(true);
    setError('');
    try {
      const ruta = modoRegistro ? '/auth/registro' : '/auth/login';
      const cuerpo = modoRegistro
        ? { email, password, nombre, ...(apodo.trim() ? { apodo: apodo.trim() } : {}) }
        : { email, password };
      const respuesta = await apiFetch(ruta, { method: 'POST', body: cuerpo });
      await guardarToken(respuesta.token);
      setToken(respuesta.token);
    } catch (e) {
      const mensaje = String(e.message || '').toLowerCase();
      if (e.status === 409 && mensaje.includes('apodo')) setError('Ese apodo ya está en uso.');
      else if (mensaje.includes('google')) setError(e.message.replace(/ \(\d+\)$/, ''));
      else if (mensaje.includes('apodo')) setError(e.message.replace(/ \(\d+\)$/, ''));
      else if (mensaje.includes('credencial') || mensaje.includes('password') || mensaje.includes('contraseña')) setError('El correo o la contraseña no son correctos.');
      else if (mensaje.includes('email') || mensaje.includes('correo') || mensaje.includes('usuario')) setError('Ese correo ya está registrado o no es válido.');
      else if (!e.status) setError(e.message);
      else setError('No se pudo completar la solicitud. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  // obtenerIdToken abre la ventana de Google (src/servicios/google*.js) y devuelve su ID token.
  async function iniciarConGoogle(obtenerIdToken) {
    setEnviando(true);
    setError('');
    try {
      const idToken = await obtenerIdToken();
      if (!idToken) return; // El jugador cerró la ventana de Google.
      const respuesta = await apiFetch('/auth/google', { method: 'POST', body: { idToken } });
      await guardarToken(respuesta.token);
      setToken(respuesta.token);
    } catch (e) {
      setError(String(e.message || '').replace(/ \(\d+\)$/, '') || 'No se pudo iniciar sesión con Google.');
    } finally {
      setEnviando(false);
    }
  }

  return { iniciarConGoogle, token, setToken, verificandoSesion, setVerificandoSesion, error, setError, modoRegistro, setModoRegistro, nombre, setNombre, apodo, setApodo, email, setEmail, password, setPassword, enviando, enviarFormulario, cerrarSesion };
}
