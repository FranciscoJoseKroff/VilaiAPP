// Funcionalidad nativa (Avance N°2): GPS del teléfono con expo-location para fundar la aldea en tu lugar.
// Recorrido: pantalla (UbicacionAldea) → este servicio → apiFetch → PUT /api/aldea/ubicacion → MongoDB Atlas.
import * as Location from 'expo-location';
import { Linking } from 'react-native';
import { apiFetch } from '../api/client';

const ESPERA_GPS_MS = 15000;

// Nombre corto del lugar («Castro, Los Lagos») a partir de la geocodificación inversa.
export function textoLugar(direccion) {
  return [direccion?.city || direccion?.subregion || direccion?.district, direccion?.region]
    .filter(Boolean)
    .filter((parte, indice, partes) => partes.indexOf(parte) === indice)
    .join(', ')
    .slice(0, 80);
}

// Pide el permiso y lee la posición UNA vez (solo «mientras se usa la app», nunca en segundo plano).
// Devuelve { estado: 'ok', latitud, longitud, lugar } o { estado: 'denegado', puedePreguntar }.
// Si el GPS está apagado o tarda más de 15 s, lanza un error (la pantalla muestra «Reintentar»).
export async function leerUbicacion() {
  const permiso = await Location.requestForegroundPermissionsAsync();
  if (permiso.status !== 'granted') return { estado: 'denegado', puedePreguntar: permiso.canAskAgain !== false };
  let temporizador;
  const espera = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new Error('El GPS tardó demasiado. Sal al aire libre o revisa que esté encendido.')), ESPERA_GPS_MS);
  });
  try {
    const posicion = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      espera,
    ]);
    const { latitude: latitud, longitude: longitud } = posicion.coords;
    let lugar = '';
    try {
      const [direccion] = await Location.reverseGeocodeAsync({ latitude: latitud, longitude: longitud });
      lugar = textoLugar(direccion);
    } catch {
      // En la web no existe la geocodificación inversa: se guardan solo las coordenadas.
    }
    return { estado: 'ok', latitud, longitud, lugar };
  } finally {
    clearTimeout(temporizador);
  }
}

export function guardarUbicacion(token, { latitud, longitud, lugar }) {
  return apiFetch('/aldea/ubicacion', { method: 'PUT', token, body: { latitud, longitud, lugar } });
}

export function olvidarUbicacion(token) {
  return apiFetch('/aldea/ubicacion', { method: 'DELETE', token });
}

// Si el jugador rechazó el permiso para siempre, solo se puede cambiar desde los ajustes del teléfono.
export function abrirAjustesTelefono() {
  return Linking.openSettings();
}
